from io import BytesIO
from zipfile import ZipFile

import joblib
import pandas as pd
import pytest
from fastapi.testclient import TestClient

from ml_data_doctor.api import app
from ml_data_doctor.preprocessing.engine import Plan, Settings, execute
from ml_data_doctor.profiler.ingestion import DatasetIngestionError, load_dataset
from ml_data_doctor.profiler.upload import read_upload


def test_loader(tmp_path):
    with pytest.raises(TypeError):
        load_dataset(5)
    for p in [tmp_path, tmp_path / "unknown.csv"]:
        with pytest.raises(DatasetIngestionError):
            load_dataset(p)
    p = tmp_path / "invalid.txt"
    p.write_text("test")
    with pytest.raises(DatasetIngestionError):
        load_dataset(p)


def test_mixed():
    frame = read_upload(b"city,n\nA,1\n,\nB,2\n", ".csv")
    assert frame.city.isna().sum() == 1
    result, _, _ = execute(
        frame,
        None,
        Settings(),
        Plan(
            steps=[
                {"action": a, "column": "city"} for a in ["indicator", "mode", "onehot"]
            ]
        ),
    )
    assert result["city__missing"].tolist() == [0, 1, 0]
    assert result["city__0"].tolist() == [1, 1, 0]


def test_numeric_clip():
    frame = pd.DataFrame({"x": ["1", "2", "3", "4", "500"]})
    result, _, _ = execute(
        frame,
        None,
        Settings(),
        Plan(steps=[{"action": a, "column": "x"} for a in ["numeric", "clip"]]),
    )
    assert result.x.tolist() == [1, 2, 3, 4, 7]


def test_split_export():
    with TestClient(app, headers={"X-Doctor": "1"}) as client:
        data = b"x,y\n1,0\n2,0\n3,0\n4,1\n5,1\n6,1"

        def create():
            return client.post("/api/upload?extension=.csv", content=data).json()[
                "token"
            ]

        first, second = create(), create()
        client.headers["Authorization"] = "Bearer " + first
        cfg = {"target": "y", "task": "classification", "holdout": 0.33}
        assert client.post("/api/analyze", json=cfg).json()["heldOut"] == 2

        def scale(c):
            return client.post(
                "/api/preview", json={"steps": [{"action": "scale", "column": c}]}
            )

        assert scale("y").status_code == 422
        preview = scale("x").json()
        client.post("/api/apply", headers={"X-Preview": preview["ticket"]})
        test = pd.read_csv(BytesIO(client.get("/api/export/test").content))
        assert len(test) == 2 and set(test.y) == {0, 1}
        bundle = client.get("/api/export/bundle")
        with ZipFile(BytesIO(bundle.content)) as z:
            pipe = joblib.load(BytesIO(z.read("pipeline.joblib")))
            assert len(pipe.transform(pd.DataFrame({"x": [7]}))) == 1
        client.headers["Authorization"] = "Bearer " + second
        assert client.get("/api/export/report").status_code == 409
