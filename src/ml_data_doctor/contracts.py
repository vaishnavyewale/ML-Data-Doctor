"""Declarative, bounded validation rules for Python, HTTP and CI."""

import argparse
import json
from pathlib import Path
from typing import Literal

import pandas as pd
import yaml
from pydantic import BaseModel, ConfigDict, Field

from .config import MAX_BYTES
from .profiler.upload import infer, read_upload


class Rule(BaseModel):
    model_config = ConfigDict(extra="forbid")
    kind: Literal["number", "text", "date"]
    required: bool = True
    nullable: bool = True
    minimum: float | None = None
    maximum: float | None = None
    start: str | None = None
    end: str | None = None
    allowed: list[str] | None = None
    unique: bool = False
    missing: float = Field(default=1.0, ge=0, le=1)
    format: Literal["digits", "letters", "email"] | None = None
    lessThan: str | None = None


class Contract(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False)
    columns: dict[str, Rule] = Field(min_length=1, max_length=150)
    minRows: int = Field(default=1, ge=1)
    maxRows: int | None = None
    strict: bool = False


def propose(df):
    return Contract(
        columns={
            c: Rule(
                kind="number" if pd.api.types.is_numeric_dtype(s) else "text",
                nullable=bool(s.isna().any()),
            )
            for c, s in df.items()
        }
    )


def validate(df, contract):
    errors = []

    def add(c, rule, n):
        if n:
            errors.append(dict(column=c, rule=rule, count=int(n)))

    add(
        None,
        "row bounds",
        len(df) < contract.minRows
        or (contract.maxRows is not None and len(df) > contract.maxRows),
    )
    if contract.strict:
        add(None, "extra columns", len(set(df) - set(contract.columns)))
    for c, r in contract.columns.items():
        if c not in df:
            add(c, "required", r.required)
            continue
        s = df[c]
        x = s.dropna()
        add(
            c,
            "missing",
            s.isna().sum() if not r.nullable or s.isna().mean() > r.missing else 0,
        )
        if r.unique:
            add(c, "unique", x.duplicated().sum())
        if r.allowed is not None:
            add(c, "allowed", (~x.astype(str).isin(r.allowed)).sum())
        if r.format:
            add(
                c,
                "format",
                (
                    ~x.astype(str).str.fullmatch(
                        {
                            "digits": r"\d+",
                            "letters": "[A-Za-z]+",
                            "email": r"[^@\s]+@[^@\s]+\.[^@\s]+",
                        }[r.format]
                    )
                ).sum(),
            )
        if r.kind == "number":
            v = pd.to_numeric(x, errors="coerce")
            add(
                c,
                "numeric",
                v.isna().sum() + v.isin([float("inf"), float("-inf")]).sum(),
            )
            if r.minimum is not None:
                add(c, "minimum", (v < r.minimum).sum())
            if r.maximum is not None:
                add(c, "maximum", (v > r.maximum).sum())
        if r.kind == "text":
            add(c, "text", len(x) if pd.api.types.is_numeric_dtype(s) else 0)
        if r.kind == "date":
            dates = pd.to_datetime(x, errors="coerce", utc=True, format="mixed")
            add(c, "invalid date", dates.isna().sum())
            if r.start:
                add(c, "start", (dates < pd.to_datetime(r.start, utc=True)).sum())
            if r.end:
                add(c, "end", (dates > pd.to_datetime(r.end, utc=True)).sum())
        if r.lessThan:
            if r.lessThan not in df:
                add(c, "related column missing", 1)
            else:
                a, b = [
                    pd.to_numeric(df[name], errors="coerce") for name in (c, r.lessThan)
                ]
                add(c, "lessThan", (a.isna() | b.isna() | (a >= b)).sum())
    return dict(valid=not errors, violations=errors)


def load_contract(text):
    if len(text) > 65536 or any(
        isinstance(t, (yaml.tokens.AliasToken, yaml.tokens.AnchorToken))
        for t in yaml.scan(text)
    ):
        raise ValueError("Use plain contracts up to 64 KiB without aliases.")
    return Contract.model_validate(yaml.safe_load(text))


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("source", type=Path)
    parser.add_argument("contract", type=Path)
    args = parser.parse_args()
    try:
        if (
            args.source.stat().st_size > MAX_BYTES
            or args.contract.stat().st_size > 65536
        ):
            raise ValueError()
        contract = load_contract(args.contract.read_text(encoding="utf8"))
        frame = infer(
            read_upload(args.source.read_bytes(), args.source.suffix.lower()), None
        )[0]
        result = validate(frame, contract)
        print(json.dumps(result))
        return int(not result["valid"])
    except (OSError, ValueError, yaml.YAMLError):
        return 2


if __name__ == "__main__":
    raise SystemExit(main())
