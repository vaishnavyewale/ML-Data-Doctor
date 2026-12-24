"""Generate only the controlled public examples. No user input paths or saved sessions."""

import argparse
import json
from pathlib import Path

from ml_data_doctor import samples
from ml_data_doctor.exports import csv
from ml_data_doctor.preprocessing.engine import Plan, Settings
from ml_data_doctor.profiler.upload import read_upload
from ml_data_doctor.reports import pdf
from ml_data_doctor.versions import Workspace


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
        report = dict(before=before, after=after, steps=plan.model_dump()["steps"])
        (directory / f"{name}.json").write_text(
            json.dumps(report, allow_nan=False), encoding="utf8"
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
