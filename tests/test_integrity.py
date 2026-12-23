import pandas as pd
import pytest

from ml_data_doctor.preprocessing.engine import Plan, Settings, execute, split
from ml_data_doctor.profiler.report import profile
from ml_data_doctor.profiler.upload import Options, read_upload


def test_raw_holdout():
    cfg = Settings(task="regression", target="y", holdout=0.2)
    medians = []
    for v in ("2", "900000"):
        d = read_upload(f"x,y\n1,1\n{v},2\n3,3\n4,4\n5,5".encode(), ".csv")
        a, b = split(d, cfg)
        _, _, pipe = execute(a, b, cfg, Plan(steps=[dict(action="median", column="x")]))
        assert b.index.tolist() == [1]
        medians.append(pipe.steps[1][1].parameter_)
    assert medians == [3.5, 3.5]
    for row in ["bad,2", "2,"]:
        with pytest.raises(ValueError):
            split(read_upload(f"x,y\n1,1\n{row}\n3,3\n4,4\n5,5".encode(), ".csv"), cfg)


def test_precision_and_schema():
    df = pd.DataFrame({"x": [1e-12, 2e-12], "z": [0, 1]})
    assert profile(df)["sample"][0][0] == 1e-12
    pipe = execute(df, None, Settings(), Plan(steps=[]))[2]
    for other in [df[["z", "x"]], df[["x"]], df.assign(extra=3), df.astype(str)]:
        with pytest.raises(ValueError):
            pipe.transform(other)
    with pytest.raises(ValueError):
        read_upload(b"x,y\n1", ".csv")
    assert (
        read_upload("?;z\n1;?".encode(), ".csv", Options(missing=["?"]))
        .isna()
        .sum()
        .sum()
        == 1
    )


def test_binary():
    df = pd.DataFrame({"a": [0, 0, 0, 0, 1]})
    assert all(i["action"] != "clip" for i in profile(df)["issues"])
    with pytest.raises(ValueError):
        execute(df, None, Settings(), Plan(steps=[dict(action="clip", column="a")]))


@pytest.mark.parametrize(
    "action", ["minmax", "robust", "power", "mean", "constant", "log"]
)
def test_numeric(action):
    df = pd.DataFrame({"x": [1.0, 2.0, 3.0, 4.0, 5.0]})
    out, _, _ = execute(
        df, None, Settings(), Plan(steps=[dict(action=action, column="x", value="2")])
    )
    assert out.x.notna().all() and df.x.iloc[0] == 1


@pytest.mark.parametrize("action", ["ordinal", "frequency", "rare"])
def test_text(action):
    x = pd.DataFrame({"c": ["a", "b"]})
    _, out, _ = execute(
        x,
        pd.DataFrame({"c": ["c"]}),
        Settings(),
        Plan(steps=[dict(action=action, column="c", value="a|b")]),
    )
    assert out.c.iloc[0] in (0, -1, "__OTHER__")
