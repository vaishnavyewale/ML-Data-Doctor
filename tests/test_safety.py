import json

import pytest
from fastapi.testclient import TestClient

from ml_data_doctor import api, assistant
from ml_data_doctor.profiler.upload import read_upload
from ml_data_doctor.replay import replay


def test_literals_and_replay(tmp_path):
    path = tmp_path / "raw.csv"
    path.write_bytes(b"id,x,kind\n001,1,NA\n003,,NULL\n004,5,NaN")
    df = read_upload(path.read_bytes(), ".csv")
    assert df.id.tolist() == ["001", "003", "004"]
    assert df.kind.tolist() == ["NA", "NULL", "NaN"]
    config = tmp_path / "config.json"
    config.write_text(
        json.dumps({"settings": {}, "steps": [{"action": "median", "column": "x"}]})
    )
    out = tmp_path / "new"
    replay(path, config, out)
    assert "003,3.0,NULL" in (out / "clean.csv").read_text(encoding="utf-8-sig")
    with pytest.raises(FileExistsError):
        replay(path, config, out)


def test_expiry_and_limits(monkeypatch):
    with TestClient(api.app) as client:
        url = "/api/upload?extension=.csv"
        assert client.post(url, content=b"a\n1").status_code == 403
        client.headers["X-Doctor"] = "1"
        token = client.post(url, content=b"a\n1").json()["token"]
        api.sessions[token].touched -= api.TTL + 1
        client.headers["Authorization"] = "Bearer " + token
        assert client.post("/api/analyze", json={}).status_code == 401
        monkeypatch.setattr(api, "MAX_BYTES", 2)
        assert client.post(url, content=b"aaa").status_code == 413


def test_explanation_contract(monkeypatch):
    monkeypatch.setattr(assistant, "MODEL", "local")

    def fake(url, **kwargs):
        assert "private" not in str(kwargs)
        return assistant.httpx.Response(
            200,
            json={"response": "Review gaps"},
            request=assistant.httpx.Request("POST", url),
        )

    monkeypatch.setattr(assistant.httpx, "post", fake)
    report = {
        "rows": 2,
        "sample": ["private"],
        "issues": [{"kind": "missing", "count": 1, "column": "private"}],
    }
    assert (
        assistant.explain(report, assistant.Question(question="Why?")) == "Review gaps"
    )


def test_constant_and_overlap():
    with TestClient(api.app, headers={"X-Doctor": "1"}) as client:
        token = client.post(
            "/api/upload?extension=.csv", content=b"a,y\n1,0\n1,1\n1,0\n1,1"
        ).json()["token"]
        client.headers["Authorization"] = "Bearer " + token
        r = client.post(
            "/api/analyze",
            json={"target": "y", "task": "classification", "holdout": 0.5},
        )
        assert {"constant", "split overlap"} <= {i["kind"] for i in r.json()["issues"]}
        assert client.post("/api/preview", json={"steps": []}).status_code == 200
