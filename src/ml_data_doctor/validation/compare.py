"""Surface remaining issues, including repeated rows across partitions."""

import numpy as np
import pandas as pd

from ..detectors.checks import fences
from ..preprocessing.engine import Settings
from ..profiler.advanced import augment
from ..profiler.report import profile
from ..recommendations.rules import finding
from ..roles import excluded, identifiers
from .readiness import assess_readiness


def assess(train: pd.DataFrame, test: pd.DataFrame | None, cfg: Settings) -> dict:
    keys_protected = identifiers(train, cfg)
    ignored = excluded(train, cfg)
    report = profile(train, cfg.target, cfg.task)
    report["heldOut"] = 0 if test is None else len(test)
    if test is not None:
        if not train.columns.equals(test.columns):
            raise ValueError("Feature schemas differ.")
        hashes = pd.util.hash_pandas_object
        keys = [c for c in train if c not in ignored]
        count = (
            0
            if not keys
            else (
                hashes(test[keys], index=False)
                .isin(hashes(train[keys], index=False))
                .sum()
            )
        )
        if count:
            report["issues"].append(finding("split overlap", count))
    augment(train, report, cfg)
    for col in report["columns"]:
        name = col["name"]
        col["role"] = (
            "identifier"
            if name in keys_protected
            else "target"
            if name == cfg.target
            else "excluded"
            if name in ignored
            else "feature"
        )
        if name in keys_protected:
            col["repeated"] = int(train[name].dropna().duplicated().sum())
            col["formats"] = int(
                train[name].dropna().astype("string").str.len().nunique()
            )
    report["issues"] = [
        i
        for i in report["issues"]
        if i["column"] not in keys_protected
        or i["kind"]
        in {"missing", "high cardinality", "potential sensitive data", "target copy"}
    ]
    for c in train:
        if c in keys_protected:
            report["issues"].append(
                dict(
                    kind="identifier",
                    column=c,
                    count=int(train[c].count()),
                    action=None,
                    reason="Declared key, identifier name or code pattern. Kept in exports and excluded from automatic training.",
                    cost="Verify its meaning before overriding this protection.",
                )
            )
    seen = set()
    # A deletion supersedes other treatments. Keep all evidence visible.
    deletions = {
        item["column"]
        for item in report["issues"]
        if item["action"] == "drop" and item["column"] not in ignored
    }
    if len(deletions) >= sum(c not in ignored for c in train):
        deletions.clear()
    for issue in report["issues"]:
        c = issue["column"]
        action = issue["action"]
        kind = issue["kind"]
        if kind == "duplicates":
            issue["examples"] = train.index[train.duplicated()][:8].tolist()
        elif kind in {"empty", "missing"}:
            issue["examples"] = train.index[train[c].isna()][:8].tolist()
        elif kind == "outliers":
            low, high = fences(train[c].dropna())
            issue["examples"] = train.index[(train[c] < low) | (train[c] > high)][
                :8
            ].tolist()
        elif kind == "identifier":
            issue["examples"] = train.index[train[c].duplicated() & train[c].notna()][
                :8
            ].tolist()
        if c is not None and c in ignored:
            issue["action"] = None
            if c in keys_protected and issue["kind"] in {"missing", "high cardinality"}:
                issue.update(
                    reason="Protected identifier. Verify missing or repeated keys at source.",
                    cost="Changing codes can break record matching.",
                )
            issue["risk"] = "Restricted"
        elif (action == "drop" and c not in deletions) or (
            c in deletions and action != "drop"
        ):
            issue.update(action=None, risk="Review")
        elif action == "numeric" and any(
            i["kind"] == "rare labels" and i["column"] == c for i in report["issues"]
        ):
            issue.update(action=None, risk="Review")
        elif not action or (action, c) in seen:
            issue.update(action=None, risk="Review")
        else:
            seen.add((action, c))
            issue["risk"] = (
                "Low"
                if action == "indicator"
                else "High"
                if action
                in {"drop", "clip", "numeric", "deduplicate", "rare", "normalize"}
                else "Moderate"
            )
    tails = pd.Series(False, index=train.index)
    for i in report["issues"]:
        if i["kind"] == "outliers":
            values = train[i["column"]]
            low, high = fences(values.dropna())
            tails |= (values < low) | (values > high)
    report["outlyingRows"] = int(tails.sum())
    report["readiness"] = assess_readiness(report, train, test, cfg)
    return report


def distributions(original, result, before_columns, after_columns):
    """Use common edges or labels so bar lengths are directly comparable."""
    columns = {c["name"]: c for c in after_columns}
    output = []
    for col in before_columns:
        name = col["name"]
        if (
            col["role"] != "feature"
            or name not in columns
            or col["numeric"] != columns[name]["numeric"]
        ):
            continue
        old, new = original[name].dropna(), result[name].dropna()
        if not len(old) or not len(new) or old.equals(new):
            continue
        if col["numeric"]:
            lo, hi = (
                min(float(old.min()), float(new.min())),
                max(float(old.max()), float(new.max())),
            )
            edges = np.unique(np.linspace(lo, hi, 9))
            if len(edges) < 2:
                continue
            counts = [
                np.histogram(x.to_numpy(dtype=float), bins=edges)[0].tolist()
                for x in (old, new)
            ]
            labels = [
                f"[{a:.8g}, {b:.8g}{']' if i == len(edges) - 2 else ')'}"
                for i, (a, b) in enumerate(zip(edges, edges[1:]))
            ]
        else:
            freq = [x.value_counts() for x in (old, new)]
            keys = freq[0].add(freq[1], fill_value=0).nlargest(8).index
            labels = list(map(str, keys))
            counts = [x.reindex(keys, fill_value=0).tolist() for x in freq]
            if any(len(x) > len(keys) or not x.index.isin(keys).all() for x in freq):
                labels.append("Remaining levels (combined)")
                for row, x in zip(counts, freq):
                    row.append(int(x.sum()) - sum(row))
        output.append(
            dict(column=name, labels=labels, before=counts[0], after=counts[1])
        )
    return output
