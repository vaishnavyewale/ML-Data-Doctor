from io import BytesIO

from pypdf import PdfReader

from ml_data_doctor.exports import pdf


def test_paginated_pdf():
    data = pdf("quality", {"findings": ["(test) 123"] * 125, "last": "end"})
    doc = PdfReader(BytesIO(data), strict=True)
    assert len(doc.pages) >= 3
    assert "(test) 123" in doc.pages[0].extract_text()
    assert "end" in doc.pages[-1].extract_text()
