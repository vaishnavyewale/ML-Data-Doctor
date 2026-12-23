from io import BytesIO

import pandas as pd
import pytest

from ml_data_doctor.preprocessing.engine import Plan, Settings, execute, split
from ml_data_doctor.profiler.upload import read_upload
from ml_data_doctor.validation.compare import assess


@pytest.mark.parametrize("data", [b"", b"x\n", b"a,a\n1,2", b"x\n1,2", b"\xff", b"\0"])
def test_invalid(data):
    with pytest.raises(ValueError):
        read_upload(data, ".csv")


def test_excel():
    buf = BytesIO()
    pd.DataFrame({"x": [1]}).to_excel(buf, index=False)
    assert read_upload(buf.getvalue(), ".xlsx").shape == (1, 1)
    with pytest.raises(ValueError):
        read_upload(b"bad", ".xlsx")


def test_issues():
    df = pd.DataFrame(
        dict(
            x=[1] * 29 + [1e9],
            blank=[None] * 30,
            label=[" A ", "a"] * 15,
            id=[f"k{i}" for i in range(30)],
            y=[0] * 29 + [1],
        )
    )
    r = assess(df, None, Settings(task="classification", target="y"))
    assert {
        "empty",
        "imbalance",
        "outliers",
        "high cardinality",
        "inconsistent labels",
    } <= {i["kind"] for i in r["issues"]}


def test_holdout():
    train = pd.DataFrame(dict(x=[1.0, 3.0, None], cat=["a", "b", "a"], y=[0, 1, 0]))
    test = pd.DataFrame(dict(x=[None, 1000], cat=["c", "a"], y=[1, 0]))
    plan = Plan(
        steps=[
            dict(action=a, column=c)
            for a, c in [("median", "x"), ("scale", "x"), ("onehot", "cat")]
        ]
    )
    a, b, pipe = execute(train, test, Settings(target="y"), plan)
    assert b.x.iloc[0] == 0 and b.x.iloc[1] > 100 and b.iloc[0, 1:3].sum() == 0
    assert train.x.isna().sum() == 1 and a.y.equals(train.y)
    assert pipe.transform(test.drop(columns="y")).shape == (2, 3)


@pytest.mark.parametrize("step", ["scale", "numeric", "drop", "deduplicate"])
def test_invalid_plan(step):
    df = pd.DataFrame(dict(a=["2", "oops"]))
    with pytest.raises(ValueError):
        execute(df, None, Settings(), Plan(steps=[dict(action=step, column="a")]))


def test_large():
    df = pd.DataFrame(dict(x=range(30000), y=[0, 1] * 15000))
    cfg = Settings(target="y", task="classification", holdout=0.2)
    assert assess(*split(df, cfg), cfg)["rows"] == 24000
