"""Check untrusted file structure before passing a temporary path to the loader."""

import csv
from io import BytesIO, TextIOWrapper
from pathlib import Path
from tempfile import TemporaryDirectory
from zipfile import ZipFile

import pandas as pd
from openpyxl import load_workbook

from ..config import MAX_BYTES, MAX_CELLS, MAX_COLUMNS, MAX_ROWS
from .ingestion import load_dataset


def inspect_rows(rows) -> None:
    header = next(rows, ())
    n = len(header)
    names = [str(h).strip() for h in header if h is not None]
    if not 1 <= n <= MAX_COLUMNS or len(set(names)) != n or not all(names):
        raise ValueError("Use 1–100 distinct, nonblank column names.")
    for i, row in enumerate(rows, 1):
        if i > MAX_ROWS or i * n > MAX_CELLS or len(row) > n:
            raise ValueError("Too many cells, rows or extra fields.")
        if any(isinstance(x, str) and len(x) > 4096 for x in row):
            raise ValueError("Cell exceeds 4096 characters.")


def read_upload(raw: bytes, extension: str) -> pd.DataFrame:
    if not raw or len(raw) > MAX_BYTES or extension not in (".csv", ".xlsx"):
        raise ValueError("Choose a nonempty CSV or XLSX within the upload limit.")
    try:
        stream = BytesIO(raw)
        if extension == ".csv":
            if b"\0" in raw:
                raise ValueError("Use UTF-8 CSV.")
            inspect_rows(
                csv.reader(TextIOWrapper(stream, encoding="utf-8-sig"), strict=True)
            )
        else:
            with ZipFile(stream) as archive:
                if (
                    len(archive.infolist()) > 500
                    or sum(x.file_size for x in archive.infolist()) > 20000000
                ):
                    raise ValueError("Workbook exceeds expansion limit.")
            book = load_workbook(
                stream, read_only=True, data_only=True, keep_links=False
            )
            try:
                sheet = book.worksheets[0]
                if (sheet.max_column or 0) > MAX_COLUMNS or (
                    sheet.max_row or 0
                ) > MAX_ROWS + 1:
                    raise ValueError("Worksheet exceeds limits.")
                sheet.reset_dimensions()
                inspect_rows(sheet.values)
            finally:
                book.close()
        with TemporaryDirectory() as folder:
            path = Path(folder) / ("source" + extension)
            path.write_bytes(raw)
            frame = load_dataset(path, preserve_text=True)
    except Exception as exc:
        raise ValueError(
            "Check headers, row widths, limits and file format. Use UTF-8 CSV or a readable XLSX first sheet."
        ) from exc
    if frame.empty or frame.size > MAX_CELLS:
        raise ValueError("Expected at least one data row within limits.")
    frame.columns = frame.columns.map(str)
    if not frame.columns.is_unique or any(len(c) > 150 for c in frame):
        raise ValueError("Use distinct headers up to 150 characters.")
    for name, s in frame.items():
        # Preserve identifier-like strings and avoid rounding long integers.
        valid = s.dropna()
        if valid.empty or valid.str.match(r"^[+-]?(0\d|\d{16,}$)").any():
            continue
        parsed = pd.to_numeric(s, errors="coerce")
        if parsed.notna().sum() == len(valid):
            frame[name] = parsed.astype(
                "float64" if s.isna().any() or parsed.dtype.kind == "f" else "int64"
            )
            s = frame[name]
            if (s.dropna().abs() > 1e100).any():
                raise ValueError("Numeric magnitude exceeds limit.")
        else:
            frame[name] = s.astype("string")
    if frame.memory_usage(deep=True).sum() > 40000000:
        raise ValueError("Dataset exceeds memory budget.")
    return frame
