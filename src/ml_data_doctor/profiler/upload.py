"""Parse to nullable strings. Infer measurement types only after partitioning."""

import csv
from io import BytesIO, StringIO
from itertools import chain
from typing import Literal
from zipfile import ZipFile

import pandas as pd
from openpyxl import load_workbook
from pydantic import BaseModel, ConfigDict, Field

from ..config import (
    MAX_BYTES,
    MAX_CELLS,
    MAX_COLUMNS,
    MAX_EXPANDED,
    MAX_PARSED,
    MAX_ROWS,
)


class Options(BaseModel):
    model_config = ConfigDict(extra="forbid")
    delimiter: Literal["auto", ",", ";", "\t", "|"] = "auto"
    encoding: Literal["auto", "utf-8-sig", "utf-16", "cp1252"] = "auto"
    header: bool = True
    sheet: str | None = None
    missing: list[str] = Field(default_factory=list, max_length=20)
    columns: list[str] = Field(default_factory=list, max_length=MAX_COLUMNS)


def table(rows, opt: Options, excel=False) -> pd.DataFrame:
    first = next(rows, ())
    width = len(first)
    names = [str(x).strip() if x is not None else "" for x in first]
    if not opt.header:
        names = [f"field_{i + 1}" for i in range(width)]
        rows = chain([first], rows)
    if (
        not 1 <= width <= MAX_COLUMNS
        or len(set(names)) != width
        or any(not c or len(c) > 150 for c in names)
    ):
        raise ValueError(
            "Use unique, nonblank headers up to 150 characters or choose headerless input."
        )
    missing = {"", *opt.missing}
    data = []
    size = 0
    for i, row in enumerate(rows, 1):
        if i > MAX_ROWS or i * width > MAX_CELLS:
            raise ValueError("Row or cell budget exceeded. Select a smaller table.")
        if len(row) != width:
            raise ValueError(
                f"Record {i} has an unexpected width. Supply explicit empty fields."
            )
        values = []
        for x in row:
            if excel and getattr(x, "data_type", None) in ("f", "e"):
                raise ValueError(
                    "Replace formulas and spreadsheet errors with reviewed values."
                )
            v = x.value if excel else x
            text = "" if v is None else str(v)
            size += len(text) * 4 + 64
            if len(text) > 4096 or size > MAX_PARSED:
                raise ValueError("Cell length or parsed memory budget exceeded.")
            values.append(None if text in missing else text)
        data.append(values)
    if not data:
        raise ValueError("Expected at least one record.")
    df = pd.DataFrame(data, columns=names, dtype="string")
    if opt.columns:
        if len(set(opt.columns)) != len(opt.columns) or not set(opt.columns) <= set(
            names
        ):
            raise ValueError("Choose distinct existing columns.")
        df = df[opt.columns]
    return df


def parse(raw, ext, opt):
    stream = BytesIO(raw)
    if ext == ".csv":
        enc = (
            opt.encoding
            if opt.encoding != "auto"
            else ("utf-16" if raw[:2] in (b"\xff\xfe", b"\xfe\xff") else "utf-8-sig")
        )
        text = raw.decode(enc)
        if "\0" in text:
            raise ValueError("Choose a supported text encoding.")
        delimiter = opt.delimiter
        if delimiter == "auto":
            try:
                delimiter = (
                    csv.Sniffer().sniff(text[:8192], delimiters=",;\t|").delimiter
                )
            except csv.Error:
                delimiter = next(
                    (d for d in ",;\t|" if d in text.partition("\n")[0]), ","
                )
        return table(
            csv.reader(StringIO(text, newline=""), delimiter=delimiter, strict=True),
            opt,
        )
    if ext == ".xlsx":
        with ZipFile(stream) as archive:
            if (
                len(archive.infolist()) > 500
                or sum(x.file_size for x in archive.infolist()) > MAX_EXPANDED
                or any(x.lower().endswith("vbaproject.bin") for x in archive.namelist())
            ):
                raise ValueError("Use a smaller macro-free workbook.")
        book = load_workbook(stream, read_only=True, data_only=False, keep_links=False)
        try:
            sheet = book[opt.sheet] if opt.sheet else book.worksheets[0]
            if (sheet.max_column or 0) > MAX_COLUMNS or (
                sheet.max_row or 0
            ) > MAX_ROWS + 1:
                raise ValueError("Worksheet exceeds limits.")
            first = next(sheet.iter_rows(), ())
            if any(c.data_type in ("f", "e") for c in first):
                raise ValueError("Use plain header values.")
            if not opt.header:
                return table(sheet.iter_rows(), opt, True)
            return table(
                chain([[c.value for c in first]], sheet.iter_rows(min_row=2)), opt, True
            )
        finally:
            book.close()
    if ext == ".parquet":
        import pyarrow.parquet as pq

        f = pq.ParquetFile(
            stream,
            thrift_string_size_limit=MAX_BYTES,
            thrift_container_size_limit=100000,
        )
        m = f.metadata
        if (
            m.num_columns > MAX_COLUMNS
            or m.num_rows > MAX_ROWS
            or m.num_rows * m.num_columns > MAX_CELLS
            or sum(m.row_group(i).total_byte_size for i in range(m.num_row_groups))
            > MAX_EXPANDED
        ):
            raise ValueError("Parquet exceeds budget.")
        if any(
            field.type.num_fields or "binary" in str(field.type)
            for field in f.schema_arrow
        ):
            raise ValueError("Use flat scalar Parquet columns.")

        def rows():
            yield f.schema_arrow.names
            for batch in f.iter_batches(batch_size=512, use_threads=False):
                yield from zip(*(col.to_pylist() for col in batch.columns))

        return table(rows(), opt.model_copy(update={"header": True}))
    raise ValueError("Choose CSV, XLSX or Parquet.")


def read_upload(
    raw: bytes, extension: str, options: Options | None = None
) -> pd.DataFrame:
    if not raw or len(raw) > MAX_BYTES:
        raise ValueError("Choose a nonempty file within the upload limit.")
    try:
        return parse(raw, extension, options or Options())
    except UnicodeError as exc:
        raise ValueError("Select the file's correct encoding.") from exc
    except ValueError:
        raise
    except Exception as exc:
        raise ValueError("Check the format, sheet name and record structure.") from exc


def protected(values: pd.Series) -> bool:
    """Keep padded codes and mantissas beyond 15 significant digits as text."""
    text = values.str.strip()
    digits = text.str.split("[eE]", n=1).str[0].str.replace(".", "", regex=False)
    return bool(
        text.str.match(r"^[+-]?0\d").any()
        or digits.str.lstrip("+-0").str.len().gt(15).any()
    )


def infer(train: pd.DataFrame, test: pd.DataFrame | None, keep=()) -> tuple:
    """Infer on train only. Fail closed when a holdout violates a numeric schema."""
    a = train.copy()
    b = None if test is None else test.copy()
    for c, s in a.items():
        if c in keep:
            continue
        observed = s.dropna().astype("string")
        if observed.empty or protected(observed):
            continue
        parsed = pd.to_numeric(s, errors="coerce")
        if parsed.notna().sum() != len(observed):
            continue
        for part in (a, b):
            if part is None:
                continue
            if part is not a and protected(part[c].dropna().astype("string")):
                raise ValueError(
                    "Holdout contains possible identifiers. Keep this column as text."
                )
            nums = parsed if part is a else pd.to_numeric(part[c], errors="coerce")
            if (
                nums.isna().sum() != part[c].isna().sum()
                or (nums.dropna().abs() > 1e100).any()
            ):
                raise ValueError(
                    "A partition violates the training numeric schema. Review values or keep the column as text."
                )
            part[c] = nums.astype(
                "float64" if nums.isna().any() or nums.dtype.kind == "f" else "int64"
            )
    return a, b
