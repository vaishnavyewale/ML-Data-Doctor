"""Bounded, deterministic, in-memory stage benchmark. Use scripts/benchmark.ps1 on Windows."""

import argparse
import faulthandler
import json
import os
import sys
import time
from pathlib import Path

import numpy as np
import pandas as pd
import psutil

if __name__ == "__main__":
    sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))
    for key in tuple(os.environ):
        if key.startswith("DOCTOR_"):
            os.environ.pop(key)
    os.environ["DOCTOR_MAX_ROWS"] = "100000"

from ml_data_doctor.detectors.checks import detect
from ml_data_doctor.evaluation import Experiment, evaluate
from ml_data_doctor.exports import csv
from ml_data_doctor.preprocessing.engine import Plan, Settings, execute, split
from ml_data_doctor.profiler.upload import Options, read_upload
from ml_data_doctor.validation.compare import assess


def synthetic(n, width, mode):
    rng = np.random.default_rng(42)
    return pd.DataFrame(
        {
            **{
                f"x{i}": rng.integers(0, 100000, n)
                if mode == "numeric" or (mode == "mixed" and i % 2 == 0)
                else rng.choice(["north", "south", "east", "west"], n)
                for i in range(width - 1)
            },
            "target": rng.integers(0, 2, n),
        }
    )


def run(n, width, mode, budget, api=False):
    proc = psutil.Process()
    start = time.perf_counter()
    cpu = time.process_time()
    stats = {"rows": n, "columns": width, "mode": mode}

    def stage(name, func, *args):
        now = time.perf_counter()
        if now - start > budget or psutil.virtual_memory().available < 512 * 1024**2:
            raise RuntimeError("Benchmark budget reached")
        result = func(*args)
        stats[name] = round(time.perf_counter() - now, 4)
        return result

    if budget <= 0 or psutil.virtual_memory().available < 512 * 1024**2:
        raise RuntimeError("Benchmark budget reached")
    raw = synthetic(n, width, mode).to_csv(index=False).encode()
    frame = stage("load", read_upload, raw, ".csv", Options())
    cfg = Settings(task="classification", target="target", holdout=0.2)
    plan = Plan(
        steps=[
            {
                "action": "frequency" if mode == "categorical" else "scale",
                "column": "x0",
            }
        ]
    )
    train, test = stage("split", split, frame, cfg)
    stage("profile_detection", assess, train, test, cfg)
    stage("coreDetection", detect, train, cfg.target, cfg.task)
    clean, _, _ = stage("transform", execute, train, test, cfg, plan)
    stage("export", csv, clean)
    if len(train) <= 20000 and train.size <= 200000:
        stage(
            "cv", evaluate, frame.loc[train.index], cfg, plan, Experiment(model="dummy")
        )
    if api:
        from local_api import measure

        stats["localApi"] = measure(raw, cfg.model_dump(), start + budget)
        if stats["localApi"]["trainingRows"] != len(train):
            raise RuntimeError("Worker training partition size differs.")
    stats["cpuSeconds"] = round(time.process_time() - cpu, 3)
    stats["rssMiB"] = round(proc.memory_info().rss / 2**20, 1)
    stats["processPeakMiB"] = (
        round(getattr(proc.memory_info(), "peak_wset", 0) / 2**20, 1) or None
    )
    print(json.dumps(stats), flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--rows", nargs="+", type=int, default=[1000, 10000])
    parser.add_argument("--columns", type=int, default=4)
    parser.add_argument(
        "--mode", choices=["numeric", "categorical", "mixed"], default="mixed"
    )
    parser.add_argument("--seconds", type=int, default=60)
    parser.add_argument(
        "--api", action="store_true", help="One size only, in a fresh isolated process"
    )
    args = parser.parse_args()
    if args.api and len(args.rows) != 1:
        parser.error("--api requires exactly one --rows value")
    if args.seconds < 1:
        parser.error("Budget must be positive")
    for n in args.rows:
        if (
            not 10 <= n <= 100000
            or not 2 <= args.columns <= 30
            or n * args.columns > 500000
        ):
            parser.error("Use 10-100000 rows, 2-30 columns and at most 500000 cells")
        # Also bound blocking library calls, including event-loop initialization.
        faulthandler.dump_traceback_later(args.seconds, exit=True)
        try:
            run(n, args.columns, args.mode, args.seconds, args.api)
        finally:
            faulthandler.cancel_dump_traceback_later()
