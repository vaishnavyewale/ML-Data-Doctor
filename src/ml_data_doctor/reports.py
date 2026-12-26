"""Self-contained PDF pages with vector graphics and escaped detail records."""

import math
from datetime import datetime, timezone
from io import BytesIO

from pypdf import PdfWriter
from pypdf.generic import ContentStream, DictionaryObject, NameObject


def model_label(result, data):
    name = result.get("model", data.get("model"))
    cls = "accuracy" in result["summary"]
    return {
        "linear": "Logistic Regression" if cls else "Linear Regression",
        "tree": "Decision Tree",
        "forest": "Random Forest",
        "dummy": "Reference Baseline",
        "ridge": "Ridge Regression",
    }.get(name, "Model")


def summary(title, data):
    """Choose comparable values only. Return chart title, domain and observations."""
    if title == "quality":
        return "Data Quality Score / 100", 100, {"Quality score": data.get("score")}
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
                    (model_label(row, data) + " / " + row["strategy"]): (
                        row["summary"].get(metric) or {}
                    ).get("mean")
                    for row in results
                },
            )
    return "Summary", None, {}


OPERATIONS = {
    "median": "Fill with training median",
    "mean": "Fill with training average",
    "mode": "Fill with most frequent value",
    "constant": "Fill with a constant",
    "onehot": "One-hot encoding",
    "ordinal": "Ordinal encoding",
    "indicator": "Add missing indicator",
    "clip": "Clip at IQR fences",
    "scale": "Standard scaling",
    "minmax": "Min-max scaling",
    "robust": "Robust scaling",
    "log": "Log of one plus value",
    "power": "Power transformation",
    "frequency": "Frequency encoding",
    "rare": "Group rare values",
    "normalize": "Normalize text labels",
    "numeric": "Convert to number",
    "drop": "Remove column",
    "deduplicate": "Remove duplicate rows",
}


def number(value):
    if value is None or not math.isfinite(value):
        return "Unavailable"
    if abs(value) < 1e-12:
        return "0"
    return f"{value:,.6g}"


def narrative(title, d):
    """Heading and body blocks omit samples, class values and raw event payloads."""
    if title == "quality":
        if "rows" not in d:
            for key, values in d.items():
                if isinstance(values, list):
                    for value in values:
                        if isinstance(value, str):
                            yield key.title(), value
                elif isinstance(values, str):
                    yield key.title(), values
            return
        before = d.get("before")
        if before:
            yield (
                "Before and after",
                (
                    f"Rows {before['rows']:,} to {d['rows']:,}. Missing cells {before['missing']:,} to {d['missing']:,}. "
                    "Counts can fall when rows or columns are removed."
                ),
            )
            yield (
                "",
                [
                    ("Measure", "Original", "Current"),
                    ("Rows", f"{before['rows']:,}", f"{d['rows']:,}"),
                    ("Columns", str(len(before["columns"])), str(len(d["columns"]))),
                    ("Missing cells", f"{before['missing']:,}", f"{d['missing']:,}"),
                    (
                        "Extra duplicate rows",
                        f"{before['duplicates']:,}",
                        f"{d['duplicates']:,}",
                    ),
                    (
                        "Data Quality Score / 100",
                        number(before["score"]),
                        number(d["score"]),
                    ),
                ],
            )
        else:
            yield (
                "Source history",
                "Original statistics unavailable. Only this table was assessed.",
            )
            yield (
                "",
                f"Rows {d['rows']:,}  /  Columns {len(d['columns'])}  /  Missing cells {d['missing']:,}  /  Extra duplicate rows {d['duplicates']:,}",
            )
        if d.get("steps"):
            impacts = d.get("impacts", [])
            yield (
                "Applied recipe",
                "Schema changes count all rows. A row can be affected by several steps.",
            )
            yield (
                "",
                [
                    ("Column", "Operation", "Affected rows"),
                    *[
                        (
                            s.get("column") or "Entire dataset",
                            OPERATIONS[s["action"]],
                            f"{impacts[i]:,}" if i < len(impacts) else "Unavailable",
                        )
                        for i, s in enumerate(d["steps"])
                    ],
                ],
            )
            if any(
                s["action"]
                in {"clip", "drop", "deduplicate", "rare", "numeric", "normalize"}
                for s in d["steps"]
            ):
                yield (
                    "",
                    "Check potentially lossy steps against the original before using these results.",
                )
        else:
            yield "Applied recipe", "No transformation steps recorded."
        keys = {c["name"]: c for c in d["columns"] if c.get("role") == "identifier"}
        grouped: dict[tuple, list] = {}
        for n, i in enumerate(d["issues"]):
            # Current profiles carry the same evidence group used in Review Issues.
            grouped.setdefault((i["column"], i.get("group", n)), []).append(i)
        count = len(grouped)
        yield (
            "Remaining findings",
            f"{count} grouped {'finding' if count == 1 else 'findings'}. Review the evidence before changing records.",
        )
        for (column, group), items in grouped.items():
            i = next((x for x in items if x["kind"] == "identifier"), None) or next(
                (x for x in items if x.get("action")), items[0]
            )
            n = i["count"]
            prefix = (column or "Table") + " / "
            if i["kind"] == "identifier" and column in keys:
                c = keys[column]
                yield (
                    "",
                    prefix
                    + f"Protected identifier. Distinct {c['unique']:,}, missing {c['missing']:,}, repeated beyond the first {c['repeated']:,}. Check the expected format.",
                )
            elif any(x["kind"] == "outliers" for x in items):
                n = next(x["count"] for x in items if x["kind"] == "outliers")
                skew = (
                    " The distribution is also skewed."
                    if any(x["kind"] == "skew" for x in items)
                    else ""
                )
                yield (
                    "",
                    prefix
                    + f"{n:,} unusual {'value' if n == 1 else 'values'} outside the 1.5 IQR fences.{skew} Verify the original before changing legitimate extremes.",
                )
            elif i["kind"] == "constant":
                yield (
                    "",
                    prefix
                    + "Constant column. Check whether future data can vary before excluding it.",
                )
            elif i["kind"] == "skew":
                yield (
                    "",
                    prefix
                    + f"Skewness describes the distribution of {n:,} observations. Inspect the tails. This is not a count of errors.",
                )
            else:
                rows = i.get("affectedRows")
                evidence = (
                    (f"{rows:,} affected " + ("row" if rows == 1 else "rows"))
                    if rows is not None
                    else "column review"
                )
                yield (
                    "",
                    prefix
                    + f"{i['kind']} / {i.get('severity', 'review')} / {evidence}. {i['reason']}",
                )
        yield (
            "What the score measures",
            "100 x fraction of cells present x fraction of distinct rows. Even 100 can coexist with errors, outliers, key problems, leakage, small samples or unsuitable transformations. Check the source and intended use.",
        )
    elif title == "readiness":
        yield (
            d["status"],
            f"{d.get('objective', 'explore')} / target {d.get('targetColumn') or 'unselected'} / {d['strategy']}. {d.get('rows', 0)} assessed rows and {d.get('testing', 0)} reserved for testing.",
        )
        if d.get("checks"):
            yield (
                "Training checks",
                "Automatic filling and encoding are learned separately in each training fold.",
            )
            for check in d["checks"]:
                yield "", f"{check['title']} / {check['state']}. {check['detail']}"
        yield (
            "Heuristic readiness",
            f"Score {number(d['score'])}. The weighted average excludes unknown categories. This does not estimate predictive accuracy or guarantee sufficient examples.",
        )
        for k, v in d["categories"].items():
            yield (
                "",
                (
                    k.title()
                    + " is unassessed. Review upstream availability or set an objective."
                )
                if v is None
                else f"{k.title()}  /  {number(v)} of 100  /  {number(100 - v)} points deducted  /  weight {number(d['weights'][k])}",
            )
        yield (
            "Leakage and preparation",
            "Verify that features were available at prediction time. Unknown provenance requires human review.",
        )
        for item in d["risks"]:
            yield (
                "",
                f"{item.get('column') or 'Dataset'} / {item['status']} / {item['reason']}",
            )
        for blocker in d["blockers"]:
            yield "Blocking issue", blocker
        for key, label in [
            ("needsEncoding", "Automatic encoding available"),
            ("unusable", "Review empty or constant predictors"),
        ]:
            if d.get(key):
                yield label, ", ".join(d[key])
    elif title == "drift":
        yield (
            "Distribution comparison",
            f"{d.get('referenceName', 'Reference')} v{d.get('referenceVersion', 0)} ({d.get('referenceRows', 0)} rows) to {d.get('currentName', 'current')} v{d.get('currentVersion', 0)} ({d.get('currentRows', 0)} rows).",
        )
        yield (
            "Review criteria",
            f"PSI compares the shares in reference bins. Review PSI or absolute missing-fraction changes at {number(d['threshold'])} or higher. This is a configured trigger. Small samples may be inconclusive. {d['note']}",
        )
        for key, label in [
            ("added", "Added columns"),
            ("removed", "Removed columns"),
            ("encoded", "Expected one-hot replacements"),
            ("excludedIdentifiers", "Excluded identifiers"),
        ]:
            if d.get(key):
                yield label, ", ".join(d[key])
        yield (
            "Feature evidence",
            "Check source collection, preprocessing and schema changes before interpreting differences.",
        )
        for f in d["features"]:
            yield (
                "",
                f"{f['name']} {'(target)' if d.get('target') == f['name'] else ''} / {f['status']} / PSI {number(f.get('psi'))} / missing change {number(100 * f['missingDelta'])} percentage points.",
            )
    else:
        yield (
            "Training comparison",
            d.get("reason", d.get("note", "Cross-validation only.")),
        )
        for r in d.get("results", []):
            yield (
                model_label(r, d) + " / " + r["strategy"],
                "   ".join(
                    f"{k.replace('_', ' ').upper()} {number(v['mean'])} (SD {number(v['sd'])})"
                    for k, v in r["summary"].items()
                    if v
                ),
            )


def wrap(value, width):
    # Conservative Helvetica advances. Break even an uninterrupted long header.
    text = " ".join(str(value).split())
    for char in set(text):
        if ord(char) > 255:
            text = text.replace(char, f"U+{ord(char):04X}")
    while text:
        used = 0.0
        for i, ch in enumerate(text):
            used += (
                1.03
                if ch in "MWmw@%&" or ord(ch) > 127
                else 0.81
                if ch.isupper()
                else 0.32
                if ch in " .,:;!ijl|()"
                else 0.62
            )
            if used > width:
                cut = text.rfind(" ", 0, i)
                if cut < i // 2:
                    cut = i
                yield text[:cut]
                text = text[cut:].lstrip()
                break
        else:
            yield text
            break


def pdf(title: str, content: dict) -> bytes:
    writer = PdfWriter()
    fonts = DictionaryObject()
    for key, face in [("/F1", "Helvetica"), ("/F2", "Helvetica-Bold")]:
        fonts[NameObject(key)] = DictionaryObject(
            {
                NameObject("/Type"): NameObject("/Font"),
                NameObject("/Subtype"): NameObject("/Type1"),
                NameObject("/BaseFont"): NameObject("/" + face),
                NameObject("/Encoding"): NameObject("/WinAnsiEncoding"),
            }
        )
    pages: list[list[str]] = []

    def label(x, y, value, size=11, bold=False):
        raw = str(value).encode("cp1252", "replace").hex()
        color = "0.02 0.34 0.31" if bold else "0.08 0.17 0.23"
        pages[-1].append(
            f"{color} rg BT /F{2 if bold else 1} {size} Tf {x} {y} Td <{raw}> Tj ET"
        )

    date = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC")

    def page():
        pages.append(
            [
                "0.02 0.43 0.39 rg 36 722 540 3 re f",
                "0.80 0.88 0.88 rg 36 41 540 1 re f",
            ]
        )
        label(36, 744, "ML Data Doctor", 17, True)
        label(310, 744, title.title() + " report", 14, True)
        label(36, 24, date, 9)
        label(510, 24, f"Page {len(pages)}", 10, True)
        return 698

    y = page()
    for line in wrap(
        str(content.get("dataset", "Dataset"))
        + " / "
        + (
            "Version " + str(content["version"])
            if "version" in content
            else "Current analysis"
        ),
        44,
    ):
        if y < 95:
            y = page()
        label(36, y, line, 12, True)
        y -= 17
    heading, domain, values = summary(title, content)
    if title == "quality" and "rows" in content and content.get("before"):
        values = {
            "Original quality": content["before"]["score"],
            "Quality score": content["score"],
        }
    rows = [(k, v) for k, v in values.items() if v is not None][:10]
    scale = domain or max((v for _, v in rows), default=1) or 1
    if rows:
        label(36, y - 8, heading, 12, True)
        y -= 29
        for name, v in rows:
            for line in wrap(name, 20):
                label(36, y, line, 10)
                y -= 14
            label(265, y + 14, number(v), 10, True)
            width = 210 * min(1, max(0, v / scale))
            pages[-1].append(
                f"0.9 0.94 0.95 rg 356 {y + 14} 210 8 re f 0.02 0.49 0.46 rg 356 {y + 14} {width:.3f} 8 re f"
            )
            y -= 5
            if y < 85 and name != rows[-1][0]:
                y = page()

    def table(matrix, y, title):
        widths = (202, 218, 120)

        def cells(row):
            return [
                list(wrap(value, (w - 18) / 10)) or [""]
                for value, w in zip(row, widths)
            ]

        def draw(row, y, head=False):
            h = 12 * max(map(len, row)) + 6
            fill = "0.87 0.95 0.94" if head else "0.96 0.98 0.98"
            pages[-1].append(f"{fill} rg 36 {y - h + 1} 540 {h - 1} re f")
            x = 44
            for lines, w in zip(row, widths):
                for j, line in enumerate(lines):
                    label(x, y - 12 - 12 * j, line, 10, head)
                x += w
            return y - h

        header = cells(matrix[0])
        if y < 105:
            y = page()
            label(36, y, title + " (continued)", 12, True)
            y -= 10
        y = draw(header, y, True)
        for row in matrix[1:]:
            lines = cells(row)
            if y < 56 + max(map(len, lines)) * 12:
                y = page()
                label(36, y, title + " (continued)", 12, True)
                y = draw(header, y - 10, True)
            y = draw(lines, y)
        return y - 14

    section = ""
    for header, body in narrative(title, content):
        if isinstance(body, list):
            y = table(body, y, section)
            continue
        lines = list(wrap(body, 50))
        if header:
            section = header
        reserve = 45 if header in {"Before and after", "Applied recipe"} else 0
        if y < 52 + (21 if header else 0) + min(len(lines), 6) * 14 + reserve:
            y = page()
            header = header or section + " (continued)"
        if header:
            label(36, y - 4, header, 12, True)
            y -= 21
        for line in lines:
            if y < 54:
                y = page()
                label(36, y, section + " (continued)", 12, True)
                y -= 20
            label(36, y, line, 10.5)
            y -= 14
        y -= 4
    for commands in pages:
        sheet = writer.add_blank_page(width=612, height=792)
        sheet[NameObject("/Resources")] = DictionaryObject({NameObject("/Font"): fonts})
        stream = ContentStream(None, writer)
        stream.set_data("\n".join(commands).encode("ascii"))
        sheet.replace_contents(stream)
    result = BytesIO()
    writer.write(result)
    return result.getvalue()
