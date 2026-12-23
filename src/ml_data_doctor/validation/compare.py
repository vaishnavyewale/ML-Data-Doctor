"""Surface remaining issues, including repeated rows across partitions."""

import pandas as pd

from ..preprocessing.engine import Settings
from ..profiler.advanced import augment
from ..profiler.report import profile
from ..recommendations.rules import finding
from .readiness import assess_readiness


def assess(train: pd.DataFrame, test: pd.DataFrame | None, cfg: Settings) -> dict:
    report = profile(train, cfg.target, cfg.task)
    report["heldOut"] = 0 if test is None else len(test)
    if test is not None:
        if not train.columns.equals(test.columns):
            raise ValueError("Feature schemas differ.")
        hashes = pd.util.hash_pandas_object
        keys = [c for c in train if c != cfg.target]
        count = (
            hashes(test[keys], index=False).isin(hashes(train[keys], index=False)).sum()
        )
        if count:
            report["issues"].append(finding("split overlap", count))
    augment(train, report, cfg)
    report["readiness"] = assess_readiness(report, train, test, cfg)
    return report
