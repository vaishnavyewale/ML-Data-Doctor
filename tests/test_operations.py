from fastapi.testclient import TestClient

from ml_data_doctor.api import app


def test_service_metrics(monkeypatch):
    with TestClient(app) as client:
        monkeypatch.setenv("DOCTOR_METRICS", "1")
        metrics = client.get("/metrics").raise_for_status().text
        assert "doctor_worker_available 1.0" in metrics
        assert 'doctor_stored_jobs{state="queued"}' in metrics
        monkeypatch.delenv("DOCTOR_METRICS")
        assert client.get("/metrics").status_code == 404
