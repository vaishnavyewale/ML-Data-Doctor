"""Self-contained PDF pages with vector graphics and escaped detail records."""

import json
from io import BytesIO

from pypdf import PdfWriter
from pypdf.generic import ContentStream, DictionaryObject, NameObject


def summary(title, data):
    """Choose comparable values only. Return chart title, domain and observations."""
    if title == "quality":
        return "Data quality / 100", 100, {"Quality score": data.get("score")}
    if title == "readiness":
        return "Heuristic readiness / 100", 100, data.get("categories", {})
    if title == "drift":
        return (
            "Population stability index / relative to maximum",
            None,
            {row["name"]: row.get("psi") for row in data.get("features", [])},
        )
    results = data.get("results", [])
    for metric in ("accuracy", "mae", "MAE", "rmse", "RMSE"):
        if results and metric in results[0]["summary"]:
            return (
                "Fold mean " + metric,
                None,
                {
                    row["strategy"]: (row["summary"].get(metric) or {}).get("mean")
                    for row in results
                },
            )
    return "Summary", None, {}


def pdf(title: str, content: dict) -> bytes:
    """Keep all values in paged detail, including those outside the chart."""
    writer = PdfWriter()
    font = DictionaryObject(
        {
            NameObject("/Type"): NameObject("/Font"),
            NameObject("/Subtype"): NameObject("/Type1"),
            NameObject("/BaseFont"): NameObject("/Courier"),
        }
    )
    heading, domain, values = summary(title, content)
    rows = [(k, v) for k, v in values.items() if v is not None]
    scale = domain or max((v for _, v in rows), default=1) or 1
    pages: list[list[str]] = []

    def label(x, y, value, size=9):
        raw = str(value).encode("ascii", "backslashreplace").hex()
        pages[-1].append(f"0.08 0.17 0.26 rg BT /F1 {size} Tf {x} {y} Td <{raw}> Tj ET")

    def page():
        pages.append(["0.02 0.49 0.46 rg 36 722 540 3 re f"])
        label(36, 744, "ML Data Doctor / " + title.title(), 16)
        label(488, 744, f"Page {len(pages)}")
        return 697

    y = page()
    if rows:
        label(36, y, heading, 12)
        y -= 21
        label(36, y, "Measure (first 10)")
        label(241, y, "Value")
        label(356, y, f"0 to {scale:.5g}")
        for name, v in rows[:10]:
            y -= 18
            label(36, y, ascii(name)[1:-1][:35])
            label(241, y, f"{v:.6g}")
            width = 210 * min(1, max(0, v / scale))
            pages[-1].append(
                f"0.9 0.94 0.95 rg 356 {y} 210 8 re f 0.02 0.49 0.46 rg 356 {y} {width:.3f} 8 re f"
            )
        y -= 28
    for key, value in content.items():
        lines = json.dumps(
            value, indent=2, ensure_ascii=True, allow_nan=False
        ).splitlines()
        if y < 70:
            y = page()
        label(36, y, key.upper(), 11)
        y -= 16
        for line in lines:
            for i in range(0, len(line), 98):
                if y < 40:
                    y = page()
                    label(36, y, key.upper() + " (continued)", 11)
                    y -= 16
                label(36, y, line[i : i + 98])
                y -= 12
        y -= 8
    for commands in pages:
        sheet = writer.add_blank_page(width=612, height=792)
        sheet[NameObject("/Resources")] = DictionaryObject(
            {NameObject("/Font"): DictionaryObject({NameObject("/F1"): font})}
        )
        stream = ContentStream(None, writer)
        stream.set_data("\n".join(commands).encode("ascii"))
        sheet.replace_contents(stream)
    result = BytesIO()
    writer.write(result)
    return result.getvalue()
