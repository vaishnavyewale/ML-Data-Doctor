"""Generate only the controlled public examples. No user input paths or saved sessions."""

import argparse
import json
from pathlib import Path

from ml_data_doctor import samples
from ml_data_doctor.evaluation import Experiment
from ml_data_doctor.exports import csv
from ml_data_doctor.jobs import experiment
from ml_data_doctor.preprocessing.engine import Plan, Settings
from ml_data_doctor.profiler.upload import read_upload
from ml_data_doctor.reports import pdf
from ml_data_doctor.versions import Workspace


def comparison(directory: Path, name: str, source, plan: Plan):
    """Reopen synthetic source rows and refit the approved recipe inside each fold."""
    task, target = {
        "employees": ("regression", "years"),
        "commerce": ("classification", "channel"),
        "students": ("regression", "score"),
    }[name]
    training = Workspace(source)
    cfg = Settings(
        task=task,
        target=target,
        holdout=0.2,
        deduplicate_before_split=name == "employees",
    )
    profile = training.configure(cfg)
    recipe = Plan(steps=[s for s in plan.steps if s.action != "deduplicate"])
    # Check the recipe against the split, then compare on the original training rows.
    training.candidate(recipe)
    run = experiment(training, recipe, Experiment(models=["linear", "tree"], folds=3))
    readiness = profile["readiness"]
    # These columns are already named in the encoding and variation checks.
    # Avoid repeating them under separate headings on an otherwise empty page.
    printable = {
        k: v for k, v in readiness.items() if k not in {"needsEncoding", "unusable"}
    }
    label = f"{name} - {task} / {target}"
    (directory / f"{name}-readiness.pdf").write_bytes(
        pdf(
            "readiness",
            dict(
                printable,
                dataset=label,
                objective=task,
                targetColumn=target,
                rows=run["training"],
                testing=run["testing"],
            ),
        )
    )
    (directory / f"{name}-evaluation.pdf").write_bytes(
        pdf("evaluation", dict(run, dataset=label))
    )
    # Publish aggregate scores and fold sizes only. No row assignments or run metadata.
    metric = run["metric"]
    models = []
    for row in run["results"]:
        folds = row["folds"]
        if row["summary"][metric] is None or any(
            f["metrics"][metric] is None for f in folds
        ):
            raise ValueError(f"{name} has incomplete comparison scores")
        models.append(
            dict(
                model=row["model"],
                strategy=row["strategy"],
                summary=row["summary"],
                folds=[
                    dict(
                        fold=f["fold"],
                        train=f["train"],
                        validation=f["validation"],
                        features=f["features"],
                        score=f["metrics"][metric],
                    )
                    for f in folds
                ],
            )
        )
    return dict(
        task=task,
        target=target,
        seed=cfg.seed,
        split=run["split"],
        training=run["training"],
        testing=run["testing"],
        duplicates=profile["duplicatesExcluded"],
        identifiers=run["identifiers"],
        steps=run["steps"],
        checks=readiness["checks"],
        status=readiness["status"],
        models=models,
        metric=metric,
        recommended=run["recommended"],
        reason=run["reason"],
    )


def generate(directory: Path):
    directory.mkdir(parents=True, exist_ok=False)
    cases = {
        "employees": (samples.employees(), [("deduplicate", None), ("median", "age")]),
        "commerce": (
            samples.commerce(),
            [("normalize", "department"), ("median", "unit_price")],
        ),
        "students": (samples.students(), [("median", "attendance")]),
    }
    for name, (raw, actions) in cases.items():
        ws = Workspace(read_upload(raw, ".csv"))
        before = ws.configure(Settings())
        plan = Plan(
            steps=[{"action": action, "column": column} for action, column in actions]
        )
        _, _, after, clean, *_ = ws.candidate(plan)
        report = dict(
            before=before,
            after=after,
            steps=plan.model_dump()["steps"],
            ml=comparison(directory, name, ws.source, plan),
        )
        (directory / f"{name}.json").write_text(
            json.dumps(
                report, allow_nan=False, ensure_ascii=False, separators=(",", ":")
            ),
            encoding="utf8",
        )
        (directory / f"{name}.csv").write_bytes(raw)
        (directory / f"{name}-clean.csv").write_bytes(csv(clean))
        (directory / f"{name}.pdf").write_bytes(
            pdf(
                "quality",
                dict(
                    after, before=before, steps=report["steps"], dataset=name, version=1
                ),
            )
        )


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "output",
        type=Path,
        nargs="?",
        default=Path(__file__).resolve().parents[1] / "frontend/demo/dist",
    )
    generate(parser.parse_args().output / "samples")
