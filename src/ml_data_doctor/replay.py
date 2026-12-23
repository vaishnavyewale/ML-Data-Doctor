"""Refit a reviewed plan from config.json on an original CSV or workbook."""

import argparse
import json
from pathlib import Path

import joblib

from .config import MAX_BYTES
from .preprocessing.engine import Plan, Settings, execute, split
from .profiler.upload import read_upload
from .validation.compare import assess


def replay(source: Path, config: Path, destination: Path) -> None:
    """Write to a new directory only. Refitting is distinct from inference."""
    if source.stat().st_size > MAX_BYTES:
        raise ValueError("Source exceeds upload budget.")
    df = read_upload(source.read_bytes(), source.suffix.lower())
    options = json.loads(config.read_text(encoding="utf-8"))
    cfg = Settings.model_validate(options.pop("settings"))
    plan = Plan.model_validate(options)
    train, test, model = execute(*split(df, cfg), cfg, plan)
    report = assess(train, test, cfg)
    destination.mkdir(exist_ok=False)
    train.to_csv(destination / "clean.csv", index=False, encoding="utf-8-sig")
    if test is not None:
        test.to_csv(destination / "test.csv", index=False, encoding="utf-8-sig")
    (destination / "after.json").write_text(
        json.dumps(report, indent=2), encoding="utf-8"
    )
    joblib.dump(model, destination / "pipeline.joblib")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    for key in ("source", "config", "destination"):
        parser.add_argument(key, type=Path)
    replay(**vars(parser.parse_args()))
