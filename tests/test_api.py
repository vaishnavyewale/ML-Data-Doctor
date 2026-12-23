import json
from io import BytesIO
from zipfile import ZipFile

from fastapi.testclient import TestClient

from ml_data_doctor.api import app


def test_workflow():
    with TestClient(app, headers={"X-Doctor": "1"}) as c:
        assert c.post("/api/upload?extension=.csv", content=b"").status_code == 422
        upload = c.post(
            "/api/upload?extension=.csv",
            content=b"x,city,y\n1,A,1\n1,A,1\n, B,0\n4,b,0\n",
        )
        assert upload.status_code == 200
        assert c.post("/api/analyze", json={}).status_code == 401
        c.headers["Authorization"] = "Bearer " + upload.json()["token"]
        before = c.post("/api/analyze", json={}).json()
        assert before["duplicates"] == 1
        assert (
            c.post("/api/preview", json={"steps": [{"action": "magic"}]}).status_code
            == 422
        )
        plan = {
            "steps": [
                {"action": "deduplicate", "column": None},
                {"action": "median", "column": "x"},
                {"action": "normalize", "column": "city"},
            ]
        }
        preview = c.post("/api/preview", json=plan).json()
        assert preview["after"]["missing"] == 0
        assert c.get("/api/export/clean").status_code == 409
        headers = {"X-Preview": preview["ticket"]}
        assert c.post("/api/apply", headers=headers).json()[0]["rows"] == 3
        assert c.post("/api/apply", headers=headers).status_code == 409
        assert c.post("/api/analyze", json={}).json() == before
        with ZipFile(BytesIO(c.get("/api/export/bundle").content)) as archive:
            assert b"2.5,b,0" in archive.read("clean.csv")
            assert json.loads(archive.read("config.json"))["steps"] == plan["steps"]
        assert c.delete("/api/session").status_code == 200
        assert c.get("/api/export/history").status_code == 401
