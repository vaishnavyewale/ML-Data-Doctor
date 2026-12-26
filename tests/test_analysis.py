import numpy as np
import pandas as pd
import pytest

from ml_data_doctor.contracts import load_contract, propose, validate
from ml_data_doctor.drift import compare
from ml_data_doctor.evaluation import Experiment, evaluate
from ml_data_doctor.preprocessing.engine import Plan, Settings, split
from ml_data_doctor.profiler.advanced import anomaly_count
from ml_data_doctor.profiler.upload import read_upload
from ml_data_doctor.validation.compare import assess


def dataset():
    return pd.DataFrame(
        dict(x=range(80), color=["A", "A", "B", "B"] * 20, y=[0, 1] * 40)
    )


@pytest.mark.parametrize("task", ["classification", "regression"])
@pytest.mark.parametrize("model", ["linear", "tree", "dummy", "forest"])
def test_experiment(task, model):
    df = dataset()
    cfg = Settings(task=task, target="y", holdout=0.2)
    train, _ = split(df, cfg)
    results = evaluate(
        train,
        cfg,
        Plan(steps=[dict(action="scale", column="x")]),
        Experiment(model=model, folds=2),
    )["results"]
    assert len(results) == 3
    assert all(sum(f["validation"] for f in r["folds"]) == 64 for r in results)
    assert all(
        r["summary"]["accuracy" if task == "classification" else "rmse"]["n"] == 2
        for r in results
    )


@pytest.mark.parametrize("role", ["time", "group"])
def test_partition(role):
    df = dataset().assign(day=pd.date_range("2025-01-01", periods=80).astype(str))
    cfg = Settings(task="regression", target="y", holdout=0.2, **{role: "day"})
    train, test = split(df, cfg)
    assert not set(train.day) & set(test.day)
    if role == "time":
        assert train.day.max() < test.day.min()
    assert (
        len(evaluate(train, cfg, Plan(steps=[]), Experiment(model="tree"))["results"])
        == 3
    )


def test_scores():
    d = dataset()
    cfg = Settings(task="classification", target="y", unavailable=("color",))
    r = assess(d, None, cfg)
    scores = r["readiness"]
    assert scores["status"].startswith("Blocked")
    assert scores["categories"] == dict(
        completeness=100,
        uniqueness=100,
        usability=50,
        sample=100,
        redundancy=100,
        leakage=75,
        target=100,
    )
    assert scores["deductions"]["usability"] == 50
    assert assess(d, None, Settings())["readiness"]["score"] is None
    assert r["columns"][0]["stats"]["variance"] == pytest.approx(np.var(d.x, ddof=1))
    with pytest.raises(ValueError):
        assess(d, None, Settings(weights={"bad": 0}))


def test_drift():
    a = dataset()
    same = compare(a, a)
    assert all(f["psi"] == 0 for f in same["features"])
    result = compare(a, a.assign(x=a.x + 100, color="C", special=True))
    assert result["added"] == ["special"]
    assert result["features"][0]["wasserstein"] == pytest.approx(100)
    assert result["features"][1]["newCategories"] == 1
    assert result["review"] == 2
    assert compare(a, a.iloc[:2])["features"][0]["status"] == "insufficient"


def test_contract():
    df = dataset()
    assert validate(df, propose(df))["valid"]
    contract = load_contract(
        "columns: {x: {kind: number, minimum: 3, maximum: 5, lessThan: y}, y: {kind: number, unique: true}, color: {kind: text, allowed: [A], format: letters}, day: {kind: date}}"
    )
    assert len(validate(df, contract)["violations"]) == 6
    assert (
        validate(df.assign(day="bad"), contract)["violations"][-1]["rule"]
        == "invalid date"
    )
    with pytest.raises(ValueError):
        load_contract("x: &x 1")


def test_formats():
    df = dataset()
    assert read_upload(df.to_parquet(index=False), ".parquet").shape == df.shape
    for method in ("z", "mad", "lof", "isolation"):
        assert anomaly_count(df.x, method, 3.5) is not None
        assert anomaly_count(df.y, method, 3.5) is None
    assert anomaly_count(pd.Series([0, 0, 0, 0, 1, 2]), "mad", 3.5) is None


def test_regression_paired_models_and_training_only(monkeypatch):
    from ml_data_doctor import evaluation
    from ml_data_doctor.versions import Workspace

    source = dataset().assign(y=lambda d: d.x**2 + 2)
    cfg = Settings(task="regression", target="y", holdout=0.2)
    ws = Workspace(source)
    ws.configure(cfg)
    training, held = ws.parts
    fits = []
    original = evaluation.execute

    def capture(a, b, settings, plan):
        fits.append((set(a.index), set(b.index)))
        return original(a, b, settings, plan)

    monkeypatch.setattr(evaluation, "execute", capture)
    opts = Experiment(models=["ridge", "tree"], folds=3)
    plan = Plan(
        steps=[dict(column="x", action="scale"), dict(column="color", action="onehot")]
    )
    result = evaluate(training, cfg, plan, opts)
    assert len(fits) == 3
    for a, b in fits:
        assert not a & b and not (a | b) & set(held.index)
    assert all("matrix" not in row["folds"][0] for row in result["results"])
    assert all(row["folds"][0]["features"] == 3 for row in result["results"])
    assert result["metric"] == "mae"
    with pytest.raises(ValueError, match="metric"):
        evaluate(training, cfg, plan, Experiment(metric="accuracy"))
    with pytest.raises(ValueError, match="classes|class examples"):
        evaluate(
            dataset().assign(y=[0] * 79 + [1]),
            Settings(task="classification", target="y", holdout=0.2),
            Plan(steps=[]),
            Experiment(),
        )


def test_multiclass_and_insufficient_groups():
    d = dataset().assign(y=[i % 3 for i in range(80)])
    cfg = Settings(task="classification", target="y", holdout=0.2)
    train, _ = split(d, cfg)
    result = evaluate(
        train, cfg, Plan(steps=[]), Experiment(models=["linear", "tree"], compare=True)
    )
    assert len(result["results"]) == 9
    for cell in result["results"]:
        assert cell["summary"]["f1"]["n"] == 3
        assert cell["summary"]["roc_auc"] is None
        assert all(len(f["matrix"]) == 3 for f in cell["folds"])
    with pytest.raises(ValueError, match="groups"):
        evaluate(
            train,
            cfg.model_copy(update={"group": "color"}),
            Plan(steps=[]),
            Experiment(),
        )


def test_paged_masks_and_rule_bounds():
    from ml_data_doctor.detectors.checks import affected

    d = pd.DataFrame(
        dict(
            x=["1", "oops", "2", "x"],
            day=["bad", "2025-01-01", "2026-01-01", "2026-12-01"],
        )
    )
    assert affected(d, dict(kind="mixed values", column="x"), Settings())[
        0
    ].tolist() == [1, 3]
    assert affected(d, dict(kind="invalid dates", column="day"), Settings())[
        0
    ].tolist() == [0]
    with pytest.raises(ValueError):
        load_contract(
            'columns: {day: {kind: date, start: "2025-01-01", end: "2024-02-02"}}'
        )
    with pytest.raises(ValueError):
        load_contract("columns: {x: {kind: number, lessThan: x}}")


def test_readiness_handles_compatible_categories_and_reviews_missing_provenance():
    d = dataset()
    d["other"] = d.x**2
    d.loc[0:9, "x"] = float("nan")
    cfg = Settings(task="classification", target="y", holdout=0.2)
    train, test = split(d, cfg)
    result = assess(train, test, cfg)["readiness"]
    checks = {c["title"]: c["state"] for c in result["checks"]}
    assert checks["Categorical encoding"] == "Automatic"
    assert checks["Missing feature values"] == "Automatic"
    assert (
        checks["Leakage review"] == "Pending"
        and result["categories"]["leakage"] is None
    )
    assert not result["blockers"] and result["status"] == "Review recommended"
    assert assess(d, None, Settings())["readiness"]["status"] == "Setup required"
    train.loc[train.index[0], "color"] = pd.NA
    missing = next(
        i
        for i in assess(train, test, cfg)["issues"]
        if i["kind"] == "missing" and i["column"] == "color"
    )
    assert "median" not in missing["reason"].lower()


def test_drift_proportions_have_reference_edges_without_rounding():
    values = pd.DataFrame({"amount": range(40), "fixed": [2] * 40})
    a, b = compare(values, values.assign(amount=values.amount + 2))["features"]
    assert len(a["boundaries"]) + 2 == len(a["reference"]) and a[
        "boundaries"
    ] == sorted(a["boundaries"])
    assert b["boundaries"] == [2.0] and len(b["reference"]) == 3
    assert sum(a["reference"]) == pytest.approx(1.0)


def test_comparison_limits_match_training_support():
    from ml_data_doctor.evaluation import comparison_limits
    from ml_data_doctor.versions import Workspace

    cfg = Settings(task="classification", target="y", holdout=0.2)
    rows = dataset().iloc[:8].copy()
    rows["y"] = [0] * 6 + [1] * 2
    assert comparison_limits(rows, cfg) == (2, None)
    with pytest.raises(ValueError, match="at most 2 folds"):
        evaluate(rows, cfg, Plan(steps=[]), Experiment(folds=3))
    rows.loc[6, "y"] = 0
    assert "per class" in comparison_limits(rows, cfg)[1]
    assert comparison_limits(rows.iloc[:5], cfg)[0] == 0
    assert comparison_limits(rows, cfg.model_copy(update={"group": "color"})) == (
        2,
        None,
    )
    tiny = Workspace(dataset().iloc[:6])
    readiness = tiny.configure(Settings(task="regression", target="x", holdout=0.2))[
        "readiness"
    ]
    assert readiness["maxFolds"] == 0
    assert any("6 to 20,000" in b for b in readiness["blockers"])
