"""Workspace locking, immutable full recipes and guarded branch navigation."""

import secrets
import time
from dataclasses import dataclass, field
from threading import RLock

import pandas as pd
from fastapi import HTTPException

from . import database as db
from .evaluation import comparison_limits
from .preprocessing.engine import Plan, Settings, execute, split
from .profiler.advanced import fingerprint
from .validation.compare import assess, distributions


@dataclass
class Workspace:
    source: pd.DataFrame
    owner: str | None = None
    key: str = field(default_factory=db.uid)
    options: dict = field(default_factory=dict)
    revision: int = 0
    touched: float = field(default_factory=time.monotonic)
    cfg: Settings | None = None
    parts: tuple = ()
    before: dict = field(default_factory=dict)
    pending: tuple = ()
    applied: tuple = ()
    history: list = field(default_factory=list)
    head: int = 0
    next_version: int = 1
    results: dict = field(default_factory=dict)
    name: str = "Dataset"
    runs: list = field(default_factory=list)
    tested: bool = False
    evaluated: set[int] = field(default_factory=set)
    contract: dict = field(default_factory=dict)
    mutex: RLock = field(default_factory=RLock)

    def configure(self, cfg):
        if self.cfg and cfg != self.cfg:
            raise HTTPException(409, "Start a new upload to change split or objective.")
        if not self.cfg:
            parts = split(self.source, cfg)
            report = assess(*parts, cfg)
            missing = int(self.source[cfg.target].isna().sum()) if cfg.target else 0
            if cfg.target:
                limit, problem = comparison_limits(parts[0], cfg)
                readiness = report["readiness"]
                readiness["maxFolds"] = limit
                if problem:
                    readiness["blockers"].append(problem)
                    readiness["status"] = "Blocked by critical issues"
                if limit < 5:
                    readiness["checks"].append(
                        dict(
                            title="Cross-validation",
                            state="Blocked" if problem else "Review",
                            detail=problem
                            or f"Choose at most {limit} folds given the training classes, dates or groups.",
                        )
                    )
                    if readiness["status"] == "Ready to train":
                        readiness["status"] = "Review recommended"
            report["unlabelled"] = missing
            report["duplicatesExcluded"] = (
                len(self.source) - report["rows"] - report["heldOut"] - missing
            )
            self.parts, self.before, self.cfg = parts, report, cfg
        return self.before

    def change_analysis(self, cfg):
        # Validate on a temporary view before replacing a working configuration.
        draft = Workspace(self.source)
        report = draft.configure(cfg)
        self.parts, self.before, self.cfg = draft.parts, report, cfg
        self.applied, self.pending, self.head = (), (), 0
        self.results.clear()
        return report

    def candidate(self, plan):
        if not self.cfg:
            raise HTTPException(409, "Analyze first.")
        try:
            train, test, model = execute(*self.parts, self.cfg, plan)
            after = assess(train, test, self.cfg)
        except (TypeError, KeyError, OverflowError) as exc:
            raise ValueError("Incompatible operation or invalid values.") from exc
        original = self.parts[0]
        changed = pd.Series(False, index=train.index)
        modified_cells = 0
        actions: dict[str, list[str]] = {}
        for op in plan.steps:
            if op.column and op.action != "indicator":
                actions.setdefault(op.column, []).append(op.action)
        for c in train:
            if c in original:
                s = original.loc[train.index, c]
                delta = ~(s.eq(train[c]).fillna(False) | (s.isna() & train[c].isna()))
                changed |= delta
                modified_cells += int(delta.sum())
        after["modifiedCells"] = modified_cells
        after["modifiedRows"] = int(changed.sum())
        after["impacts"] = (
            [len(original) - len(train)]
            if plan.steps and plan.steps[0].action == "deduplicate"
            else []
        ) + [step.affected_ for _, step in model.steps if hasattr(step, "op")]
        after["changes"] = []
        after["clipped"] = {}
        for _, step in model.steps:
            if hasattr(step, "examples_"):
                after["changes"].extend(step.examples_)
                after["clipped"][step.op.column] = step.clip_count_
                del step.examples_
        after["removedExamples"] = original.index.difference(train.index, sort=False)[
            :20
        ].tolist()
        # Never infer a personal identifier from high cardinality alone.
        key = next(
            (
                c["name"]
                for c in self.before["columns"]
                if c["role"] == "identifier"
                and c["name"].lower()
                in {"id", "employee_id", "student_id", "order_id", "customer_id"}
            ),
            None,
        )
        if key:
            after["removedKey"] = key
            after["removedKeys"] = [
                None if pd.isna(original.at[i, key]) else str(original.at[i, key])[:40]
                for i in after["removedExamples"]
            ]
        after["changedExamples"] = []
        for idx in changed[changed].index[:20]:
            differences = []
            for name in original.columns.intersection(train.columns):
                prior = original.at[idx, name]
                current = train.at[idx, name]
                if pd.isna(prior) and pd.isna(current):
                    continue
                if not pd.isna(prior) and not pd.isna(current) and prior == current:
                    continue
                differences.append(
                    dict(
                        column=name,
                        operation=actions[name][0]
                        if len(actions.get(name, [])) == 1
                        else None,
                        before=None if pd.isna(prior) else str(prior)[:120],
                        after=None if pd.isna(current) else str(current)[:120],
                    )
                )
                if len(differences) == 5:
                    break
            if differences:
                after["changedExamples"].append(dict(row=int(idx), cells=differences))
        after["removedColumns"] = [c for c in original if c not in train]
        after["addedColumns"] = [c for c in train if c not in original]
        after["distributions"] = distributions(
            original, train, self.before["columns"], after["columns"]
        )
        if after["addedColumns"] or after["removedColumns"]:
            changed[:] = True
        after["affected"] = int(changed.sum()) + len(original) - len(train)
        after["removed"] = len(original) - len(train)
        return secrets.token_urlsafe(20), plan, after, train, test, model

    def unchanged(self):
        """Only the active recipe in the same workspace and split can be a repeat."""
        if not self.head or not self.pending or not self.applied:
            return False
        entry = next(v for v in self.history if v["version"] == self.head)
        if (
            self.pending[1] != self.applied[1]
            or Settings(**entry["settings"]) != self.cfg
        ):
            return False
        return all(
            left is right
            or (left is not None and right is not None and left.equals(right))
            for left, right in zip(self.pending[3:5], self.applied[3:5])
        )

    def promote(self, ticket):
        if not self.pending or self.pending[0] != ticket:
            raise HTTPException(409, "Preview again before applying.")
        if self.unchanged():
            if self.owner:
                with db.transaction() as session:
                    if (
                        db.owned(session, self.owner, self.key).revision
                        != self.revision
                    ):
                        raise HTTPException(
                            409, "Dataset changed. Reopen from library."
                        )
            self.pending = ()
            return self.history
        _, plan, after, train, *_ = self.pending
        if len(self.history) >= 100:
            raise HTTPException(409, "Version limit reached.")
        entry = dict(
            version=self.next_version,
            dataset=self.key,
            parent=self.head,
            sourceVersion=0,
            trainingRows=len(self.parts[0]),
            testingRows=self.before["heldOut"],
            initialScore=self.before["score"],
            preparation=dict(
                blockers=self.before["readiness"]["blockers"],
                warnings=bool(
                    self.before["readiness"]["risks"]
                    or self.before["readiness"].get("maxFolds", 5) < 5
                    or after["readiness"]["status"] != "Ready to train"
                ),
                automatic=any(
                    c["state"] == "Automatic" for c in after["readiness"]["checks"]
                ),
            ),
            created=time.time(),
            settings=self.cfg.model_dump(mode="json"),
            steps=plan.model_dump()["steps"],
            rows=after["rows"],
            score=after["score"],
            affected=after["affected"],
            impacts=after["impacts"],
            columns=[op.column for op in plan.steps],
            input=self.parts[0].dtypes.astype(str).to_dict(),
            output=train.dtypes.astype(str).to_dict(),
            fingerprint=fingerprint(train),
            approved=True,
        )
        db.append(self, "version", entry)
        self.next_version += 1
        self.history.append(entry)
        self.head = entry["version"]
        self.applied, self.pending = self.pending, ()
        self.results.clear()
        return self.history

    def materialize(self, number):
        if not number:
            return ()
        entry = next((e for e in self.history if e["version"] == number), None)
        if not entry:
            raise HTTPException(404, "Unknown version.")
        view = Workspace(self.source)
        view.configure(Settings(**entry["settings"]))
        result = view.candidate(Plan(steps=entry["steps"]))
        if fingerprint(result[3]) != entry["fingerprint"]:
            raise HTTPException(409, "Recipe output changed. Check dependencies.")
        return result

    def restore(self, number, persist=True):
        result = self.materialize(number)
        cfg = (
            Settings(
                **next(v["settings"] for v in self.history if v["version"] == number)
            )
            if number
            else self.cfg
        )
        if persist:
            db.append(
                self,
                "head",
                {
                    "version": number,
                    "settings": cfg.model_dump(mode="json") if cfg else None,
                },
            )
        if cfg and cfg != self.cfg:
            self.change_analysis(cfg)
        self.applied, self.head, self.pending = result, number, ()
        self.results.clear()
        return dict(
            version=number,
            before=self.before,
            settings=self.cfg,
            after=result[2] if result else self.before,
            steps=result[1].model_dump()["steps"] if result else [],
        )

    def delete_version(self, number):
        if (
            not number
            or number == self.head
            or any(e["parent"] == number for e in self.history)
        ):
            raise HTTPException(409, "Keep active and parent versions.")
        if not any(e["version"] == number for e in self.history):
            raise HTTPException(404, "Unknown version.")
        db.append(self, "retired", {"version": number})
        self.history = [e for e in self.history if e["version"] != number]
        return self.history
