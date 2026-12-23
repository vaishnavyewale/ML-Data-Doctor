"""Refit a reviewed plan from config.json on an original CSV or workbook."""

import argparse
import json
from pathlib import Path

import joblib

from .config import MAX_BYTES
from .preprocessing.engine import Plan, Settings, execute, split
from .profiler.advanced import fingerprint
from .profiler.upload import Options, read_upload
from .validation.compare import assess


def replay(source: Path, config: Path, destination: Path) -> None:
    """Write to a new directory only. Refitting is distinct from inference."""
    if source.stat().st_size > MAX_BYTES:
        raise ValueError("Source exceeds upload budget.")
    options = json.loads(config.read_text(encoding="utf-8"))
    if options.pop("format", 1) not in (1, 2):
        raise ValueError("Unsupported recipe.")
    df = read_upload(
        source.read_bytes(), source.suffix.lower(), Options(**options.pop("input", {}))
    )
    if options.pop("fingerprint", fingerprint(df)) != fingerprint(df):
        raise ValueError("Source mismatch.")
    cfg = Settings.model_validate(options.pop("settings"))
    plan = Plan.model_validate(options)
    a, b = split(df, cfg)
    train, test, model = execute(a, b, cfg, plan)
    report = assess(train, test, cfg)
    destination.mkdir(exist_ok=False)
    from .exports import csv

    (destination / "clean.csv").write_bytes(csv(train))
    if test is not None:
        (destination / "test.csv").write_bytes(csv(test))
    (destination / "after.json").write_text(
        json.dumps(report, indent=2), encoding="utf-8"
    )
    joblib.dump(model, destination / "pipeline.joblib")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    for key in ("source", "config", "destination"):
        parser.add_argument(key, type=Path)
    replay(**vars(parser.parse_args()))
