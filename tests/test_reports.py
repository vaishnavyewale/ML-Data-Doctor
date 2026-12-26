from io import BytesIO

from pypdf import PdfReader

from ml_data_doctor.exports import pdf


def test_paginated_pdf():
    data = pdf("quality", {"findings": ["(test) 123"] * 125, "last": "end"})
    doc = PdfReader(BytesIO(data), strict=True)
    assert len(doc.pages) >= 3
    assert "(test) 123" in doc.pages[0].extract_text()
    assert "end" in doc.pages[-1].extract_text()


def test_readable_quality_and_private_values():
    from ml_data_doctor.preprocessing.engine import Plan, Settings
    from ml_data_doctor.profiler.upload import read_upload
    from ml_data_doctor.samples import employees
    from ml_data_doctor.versions import Workspace

    ws = Workspace(read_upload(employees(), ".csv"))
    before = ws.configure(Settings())
    plan = Plan(steps=[dict(action="deduplicate"), dict(action="median", column="age")])
    after = ws.candidate(plan)[2]
    data = dict(
        after,
        before=before,
        steps=plan.model_dump()["steps"],
        dataset="Records / " + ("W" * 80) + " (audit)",
        version=1,
    )
    data["sample"] = [["private-example"]]
    data["issues"] = [
        dict(kind="missing", column="M" * 90, count=2, reason="Review (a) or (b).")
        for i in range(60)
    ]
    doc = PdfReader(BytesIO(pdf("quality", data)), strict=True)
    text = " ".join(page.extract_text() for page in doc.pages)
    assert len(doc.pages) > 2
    assert (
        "Rows 100 to 98" in text
        and "Missing cells 6 to 0" in text
        and "Remove duplicate rows" in text
    )
    assert "private-example" not in text and '"kind"' not in text and "null" not in text
    assert "What the score measures" in text
    assert "Original statistics unavailable" in " ".join(
        p.extract_text() for p in PdfReader(BytesIO(pdf("quality", after))).pages
    )


def test_compact_quality_and_shared_evidence():
    from ml_data_doctor.preprocessing.engine import Plan, Settings
    from ml_data_doctor.profiler.upload import read_upload
    from ml_data_doctor.samples import employees
    from ml_data_doctor.versions import Workspace

    ws = Workspace(read_upload(employees(), ".csv"))
    before = ws.configure(Settings())
    plan = Plan(steps=[dict(action="deduplicate"), dict(action="median", column="age")])
    after = ws.candidate(plan)[2]
    report = dict(
        after,
        before=before,
        steps=plan.model_dump()["steps"],
        dataset="Employee review",
        version=1,
    )
    doc = PdfReader(BytesIO(pdf("quality", report)), strict=True)
    assert len(doc.pages) == 1
    text = doc.pages[0].extract_text()
    count = len({(i["column"], i["group"]) for i in after["issues"]})
    assert f"{count} grouped findings" in text and "Affected rows" in text
    assert "1 unusual value" in text and "98 affected rows" not in text
    assert "Entire dataset" in text and "Original" in text
