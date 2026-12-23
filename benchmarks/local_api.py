"""Isolated local HTTP and background timings, without a network listener."""

import os
import secrets
import time
from tempfile import TemporaryDirectory


def measure(raw: bytes, settings: dict, deadline: float) -> dict:
    """Run only from the standalone benchmark, before importing the application."""
    import sys

    if "ml_data_doctor.database" in sys.modules:
        raise RuntimeError("Use a fresh benchmark process for API isolation.")
    with TemporaryDirectory(prefix="doctor-benchmark-") as home:
        for key in tuple(os.environ):
            if key.startswith("DOCTOR_") and key != "DOCTOR_MAX_ROWS":
                os.environ.pop(key)
        os.environ.update(DOCTOR_HOME=home, DOCTOR_REGISTRATION="1")

        from fastapi.testclient import TestClient
        from prometheus_client import REGISTRY

        from ml_data_doctor.api import app
        from ml_data_doctor.jobs import pool

        with TestClient(app, headers={"X-Doctor": "1"}) as client:
            try:
                user = dict(name=secrets.token_hex(10), password=secrets.token_hex(16))
                for route in ("register", "login"):
                    client.post("/api/" + route, json=user).raise_for_status()
                start = time.perf_counter()
                key = (
                    client.post(
                        "/api/upload?extension=.csv&name=synthetic", content=raw
                    )
                    .raise_for_status()
                    .json()["id"]
                )
                uploaded = time.perf_counter()
                job = (
                    client.post(
                        "/api/jobs/" + key,
                        json={"kind": "profile", "settings": settings},
                    )
                    .raise_for_status()
                    .json()["id"]
                )
                submitted = time.perf_counter()
                while time.perf_counter() < deadline:
                    state = client.get("/api/job/" + job).raise_for_status().json()
                    if state["state"] == "completed":
                        end = time.perf_counter()
                        if REGISTRY.get_sample_value("doctor_queue_seconds_count") != 1:
                            raise RuntimeError(
                                "Expected exactly one queue observation."
                            )
                        wait = REGISTRY.get_sample_value("doctor_queue_seconds_sum")
                        return {
                            "upload": round(uploaded - start, 4),
                            "submit": round(submitted - uploaded, 4),
                            "queue": round(wait, 4),
                            "jobObserved": round(end - uploaded, 4),
                            "trainingRows": state["result"]["rows"],
                        }
                    if state["state"] != "running" and state["state"] != "queued":
                        raise RuntimeError("Profile job did not complete.")
                    time.sleep(0.05)
                raise TimeoutError("Local job exceeded benchmark budget.")
            finally:
                pool.shutdown(wait=True, cancel_futures=True)
