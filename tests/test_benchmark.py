"""Exercise the benchmark through the same entry point used by developers."""

import json
import os
import subprocess
import sys
from pathlib import Path

SCRIPT = Path(__file__).resolve().parents[1] / "benchmarks" / "measure.py"


def test_local_api_benchmark_isolated(tmp_path):
    sentinel = tmp_path / "existing-home"
    result = subprocess.run(
        [
            sys.executable,
            "-B",
            str(SCRIPT),
            "--rows",
            "100",
            "--api",
            "--seconds",
            "120",
        ],
        env={
            **os.environ,
            "DOCTOR_HOME": str(sentinel),
            "DOCTOR_DATABASE": "invalid://",
            "DOCTOR_REDIS": "invalid://",
        },
        check=True,
        capture_output=True,
        text=True,
        timeout=150,
        cwd=tmp_path,
    )
    assert not sentinel.exists()
    data = json.loads(result.stdout)
    assert data["rows"] == 100 and data["localApi"]["trainingRows"] == 80
    for field in (
        "load",
        "coreDetection",
        "profile_detection",
        "transform",
        "export",
        "cv",
    ):
        assert data[field] >= 0
    for field in ("queue", "submit", "upload", "jobObserved"):
        assert data["localApi"][field] >= 0


def test_benchmark_rejects_excess_cells():
    result = subprocess.run(
        [sys.executable, "-B", str(SCRIPT), "--rows", "100000", "--columns", "6"],
        capture_output=True,
        text=True,
        timeout=90,
    )
    assert result.returncode == 2
    assert "500000 cells" in result.stderr
