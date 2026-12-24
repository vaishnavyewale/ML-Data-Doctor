"""Public workflow regression using only generated employee records."""

import io

import pandas as pd
import pytest

from ml_data_doctor.exports import csv
from ml_data_doctor.preprocessing.engine import Plan, Settings
from ml_data_doctor.profiler.upload import read_upload
from ml_data_doctor.samples import employees
from ml_data_doctor.versions import Workspace


def test_employee_workflow():
    ws = Workspace(read_upload(employees(), ".csv"))
    report = ws.configure(Settings())
    assert (
        report["rows"],
        len(report["columns"]),
        report["missing"],
        report["duplicates"],
    ) == (100, 7, 6, 2)
    assert report["columns"][0]["role"] == "identifier"
    assert report["columns"][0]["unique"] == 98
    assert all(
        not i["action"] for i in report["issues"] if i["column"] == "employee_id"
    )
    actions = [
        dict(action=i["action"], column=i["column"])
        for i in report["issues"]
        if i["action"]
    ]
    assert {"action": "clip", "column": "salary"} in actions
    proposed = ws.candidate(Plan(steps=actions))
    change = proposed[2]["changes"][0]
    assert (
        change["before"] == 950000
        and change["after"] < 950000
        and change["percent"] < 0
    )
    assert not ws.applied
    ws.pending = ws.candidate(Plan(steps=[i for i in actions if i["action"] != "clip"]))
    ws.promote(ws.pending[0])
    cleaned = pd.read_csv(io.BytesIO(csv(ws.applied[3])), dtype={"employee_id": str})
    assert cleaned.employee_id.tolist() == [f"{i:05d}" for i in range(98)]
    assert cleaned.salary.max() == 950000 and not cleaned.isna().any().any()
    ws.restore(0)
    assert ws.parts[0].shape == (100, 7)
    ws.restore(1)
    assert ws.applied[3].shape[0] == 98


@pytest.mark.parametrize(
    "action",
    ["numeric", "median", "mode", "clip", "onehot", "drop", "scale", "normalize"],
)
def test_reject_key_changes(action):
    ws = Workspace(read_upload(employees(), ".csv"))
    ws.configure(Settings())
    with pytest.raises(ValueError, match=action + " on employee_id"):
        ws.candidate(Plan(steps=[dict(action=action, column="employee_id")]))


def test_exclusion_and_override():
    ws = Workspace(
        read_upload(b"account_number,price,zip_code\n12,1,01111\n13,2,02222", ".csv")
    )
    result = ws.configure(Settings(feature_overrides=("account_number",)))
    assert [c["role"] for c in result["columns"]] == [
        "feature",
        "feature",
        "identifier",
    ]


def test_excluded_and_padded_inputs():
    data = read_upload(
        b"key,measurement,category\n0001,1,A\n0002,2,B\n0003,3,C", ".csv"
    )
    ws = Workspace(data)
    report = ws.configure(Settings(unavailable=("category",)))
    assert report["columns"][0]["role"] == "identifier"
    assert report["columns"][1]["role"] == "feature"
    with pytest.raises(ValueError, match="protected role"):
        ws.candidate(Plan(steps=[dict(action="frequency", column="category")]))


def test_clipping_evidence_before_subsequent_scaling():
    ws = Workspace(read_upload(employees(), ".csv"))
    ws.configure(Settings())
    after = ws.candidate(
        Plan(steps=[dict(action=a, column="salary") for a in ["clip", "scale"]])
    )[2]
    assert after["clipped"] == {"salary": 1}
    assert 90000 < after["changes"][0]["after"] < 150000
    assert after["changes"][0]["before"] == 950000


def test_key_cannot_hide_partition_overlap():
    ws = Workspace(
        read_upload(
            b"employee_id,x,y\n01,1,0\n02,2,1\n03,3,0\n04,4,1\n05,1,0\n06,2,1", ".csv"
        )
    )
    report = ws.configure(
        Settings(task="classification", target="y", holdout=0.3, shuffle=False)
    )
    assert "split overlap" in report["readiness"]["blockers"]


def test_common_distribution_counts_and_affected_rows():
    ws = Workspace(read_upload(employees(), ".csv"))
    before = ws.configure(Settings())
    assert next(i for i in before["issues"] if i["kind"] == "outliers")["examples"] == [
        97
    ]
    after = ws.candidate(
        Plan(
            steps=[
                dict(action="deduplicate"),
                dict(action="median", column="age"),
                dict(action="clip", column="salary"),
            ]
        )
    )[2]
    charts = {r["column"]: r for r in after["distributions"]}
    assert "employee_id" not in charts
    assert sum(charts["age"]["before"]) == 94 and sum(charts["age"]["after"]) == 98
    assert sum(charts["team"]["before"]) == 100 and sum(charts["team"]["after"]) == 98
    assert charts["salary"]["before"][-1] == 1 and charts["salary"]["after"][-1] == 0
