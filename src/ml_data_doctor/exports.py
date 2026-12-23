"""Portable package source, reviewed recipes and private downloads."""

import json
import textwrap
from io import BytesIO
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile

import joblib
import yaml
from fastapi import HTTPException
from fastapi.responses import Response

from .contracts import propose
from .profiler.advanced import fingerprint

ROOT = Path(__file__).resolve().parents[2]


def spreadsheet(v):
    if isinstance(v, str) and (
        v.lstrip().startswith(("=", "+", "-", "@")) or v.startswith(("\t", "\r", "\n"))
    ):
        return "'" + v
    return v


def safe(frame):
    return frame.map(spreadsheet).rename(columns=spreadsheet)


def csv(frame):
    return safe(frame).to_csv(index=False).encode("utf-8-sig")


def pdf(title: str, content: dict) -> bytes:
    """Render paginated text with literal hex operands and no external resources."""
    from pypdf import PdfWriter
    from pypdf.generic import DecodedStreamObject, DictionaryObject, NameObject

    writer = PdfWriter()
    font = DictionaryObject(
        {
            NameObject("/Type"): NameObject("/Font"),
            NameObject("/Subtype"): NameObject("/Type1"),
            NameObject("/BaseFont"): NameObject("/Courier"),
        }
    )
    lines = []
    for key, value in content.items():
        lines.append(key.upper())
        for line in json.dumps(
            value, indent=2, ensure_ascii=True, allow_nan=False
        ).splitlines():
            lines.extend(textwrap.wrap(line, 96, replace_whitespace=True))
        lines.append("")

    def literal(text):
        return "<" + text.encode("ascii").hex() + "> Tj"

    for start in range(0, max(1, len(lines)), 52):
        page = writer.add_blank_page(width=612, height=792)
        page[NameObject("/Resources")] = DictionaryObject(
            {NameObject("/Font"): DictionaryObject({NameObject("/F1"): font})}
        )
        commands = [
            "BT /F1 16 Tf 38 744 Td",
            literal("ML Data Doctor / " + title.title() + " / " + str(start // 52 + 1)),
            "/F1 9 Tf 13 TL 0 -28 Td",
        ]
        commands.extend(literal(line) + " T*" for line in lines[start : start + 52])
        stream = DecodedStreamObject()
        stream.set_data(("\n".join(commands) + "\nET").encode("ascii"))
        page.replace_contents(stream)
    result = BytesIO()
    writer.write(result)
    return result.getvalue()


SCRIPT = '''"""Extract the entire bundle and install requirements.txt. Never load untrusted pickle files."""
from pathlib import Path
import json
from ml_data_doctor.preprocessing.engine import Settings, Plan, execute, split
from ml_data_doctor.profiler.advanced import fingerprint
from ml_data_doctor.profiler.upload import read_upload, Options
from ml_data_doctor.config import MAX_BYTES

def fit(path):
    # Refit only from the exact source used during approval.
    cfg = json.loads(Path(__file__).with_name("config.json").read_text(encoding="utf8"))
    path = Path(path)
    if path.stat().st_size > MAX_BYTES:
        raise ValueError("Source too large")
    frame = read_upload(path.read_bytes(), path.suffix.lower(), Options(**cfg["input"]))
    if fingerprint(frame) != cfg["fingerprint"]:
        raise ValueError("Source mismatch")
    settings = Settings(**cfg["settings"])
    return execute(*split(frame, settings), settings, Plan(steps=cfg["steps"]))

def transform(model, features):
    # Supply typed features in the training order without the outcome.
    return model.transform(features)
'''


def render(ws, kind):
    if not ws.applied:
        raise HTTPException(409, "Apply a preview first.")
    _, plan, after, train, test, model = ws.applied
    cfg = dict(
        format=2,
        input=ws.options,
        fingerprint=fingerprint(ws.source),
        settings=ws.cfg.model_dump(),
        steps=[
            dict(
                action=o.action,
                column=o.column,
                **({"value": o.value} if o.value else {}),
            )
            for o in plan.steps
        ],
    )
    report = dict(
        before=ws.before,
        after=after,
        formula="100 * complete cell fraction * distinct row fraction",
    )
    schema = dict(
        input=ws.parts[0].dtypes.astype(str).to_dict(),
        output=train.dtypes.astype(str).to_dict(),
        mapping={
            s.op.column: s.parameter_.categories_[0].tolist()
            for _, s in model.steps
            if hasattr(s, "op") and s.op.action == "onehot"
        },
    )
    contract = ws.contract or propose(train).model_dump()
    files = {
        "config": cfg,
        "report": report,
        "history": ws.history,
        "schema": schema,
        "contract": contract,
    }
    reports = {
        "quality": dict(
            rows=after["rows"],
            missing=after["missing"],
            score=after["score"],
            issues=after["issues"],
        ),
        "readiness": after["readiness"],
        "evaluation": ws.results.get("evaluation"),
        "drift": ws.results.get("drift"),
    }

    def item(k):
        if k in files:
            return (
                json.dumps(files[k], indent=2, allow_nan=False).encode(),
                "application/json",
                k + ".json",
            )
        if k in reports:
            if reports[k] is None:
                raise HTTPException(409, "Run this assessment first.")
            return pdf(k, reports[k]), "application/pdf", k + ".pdf"
        if k == "yaml":
            return (
                yaml.safe_dump(contract).encode(),
                "application/yaml",
                "data_contract.yaml",
            )
        if k == "python":
            return SCRIPT.encode(), "text/plain", "preprocessing_pipeline.py"
        if k == "parquet":
            return (
                train.to_parquet(index=False),
                "application/octet-stream",
                "clean.parquet",
            )
        if k == "excel":
            b = BytesIO()
            safe(train).to_excel(b, index=False, engine="openpyxl")
            return (
                b.getvalue(),
                "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                "clean.xlsx",
            )
        if k == "test" and test is None:
            raise HTTPException(409, "No holdout.")
        if k in ("test", "clean"):
            return csv(train if k == "clean" else test), "text/csv", k + ".csv"
        raise HTTPException(404, "Unknown download.")

    if kind == "bundle":
        stream = BytesIO()
        with ZipFile(stream, "w", ZIP_DEFLATED) as z:
            for key in [
                *files,
                "clean",
                "python",
                "yaml",
                *(["test"] if test is not None else []),
                *(k for k in reports if reports[k] is not None),
            ]:
                data, _, name = item(key)
                z.writestr(name, data)
            z.write(ROOT / "requirements.txt", "requirements.txt")
            for path in (ROOT / "src/ml_data_doctor").rglob("*.py"):
                if path.parent.name in (
                    "profiler",
                    "detectors",
                    "recommendations",
                    "preprocessing",
                ) or path.name in ("__init__.py", "config.py"):
                    z.write(path, path.relative_to(ROOT / "src"))
            z.writestr(
                "example.py",
                "from preprocessing_pipeline import fit, transform\nimport sys\ntrain, holdout, model = fit(sys.argv[1])\nprint(train.shape)\n",
            )
            buf = BytesIO()
            joblib.dump(model, buf)
            z.writestr("pipeline.joblib", buf.getvalue())
        data, mime, name = stream.getvalue(), "application/zip", "doctor.zip"
    else:
        data, mime, name = item(kind)
    return Response(
        data,
        media_type=mime,
        headers={"Content-Disposition": f'attachment; filename="{name}"'},
    )
