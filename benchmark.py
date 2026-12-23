"""Run with PYTHONPATH=src. Generates data in memory only."""

from time import perf_counter

import pandas as pd

from ml_data_doctor.preprocessing.engine import Plan, Settings, execute, split
from ml_data_doctor.validation.compare import assess

for n in (1000, 10000, 50000):
    frame = pd.DataFrame(
        {
            "x": range(n),
            "city": ["A", "B"] * (n // 2),
            "target": [0, 1, 1, 0] * (n // 4),
        }
    )
    cfg = Settings(task="classification", target="target", holdout=0.2)
    plan = Plan(
        steps=[
            {"action": "onehot", "column": "city"},
            {"action": "scale", "column": "x"},
        ]
    )
    start = perf_counter()
    parts = split(frame, cfg)
    before = assess(*parts, cfg)
    train, test, _ = execute(*parts, cfg, plan)
    after = assess(train, test, cfg)
    assert before["rows"] == after["rows"] == n * 0.8
    print(n, round(perf_counter() - start, 3), "seconds")
