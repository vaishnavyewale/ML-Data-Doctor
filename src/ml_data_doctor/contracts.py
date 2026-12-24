"""Declarative, bounded validation rules for Python, HTTP and CI."""

import argparse
import json
from pathlib import Path
from typing import Literal

import pandas as pd
import yaml
from pydantic import BaseModel, ConfigDict, Field, model_validator

from .config import MAX_BYTES
from .profiler.upload import infer, read_upload


class Rule(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False)
    enabled: bool = True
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

    @model_validator(mode="after")
    def consistent(self):
        if self.maxRows is not None and self.maxRows < self.minRows:
            raise ValueError("Maximum rows must cover minimum rows.")
        if not any(rule.enabled for rule in self.columns.values()):
            raise ValueError("Enable at least one rule.")
        for c, r in self.columns.items():
            if not r.enabled:
                continue
            if (
                r.minimum is not None
                and r.maximum is not None
                and r.minimum > r.maximum
            ):
                raise ValueError("Minimum exceeds maximum.")
            if r.lessThan == c:
                raise ValueError("Choose a different comparison column.")
            if r.start or r.end:
                dates = pd.to_datetime(
                    [d for d in [r.start, r.end] if d],
                    utc=True,
                    errors="coerce",
                    format="mixed",
                )
                if dates.isna().any() or not dates.is_monotonic_increasing:
                    raise ValueError("Use valid dates in order.")
            if r.kind != "date" and (r.start or r.end):
                raise ValueError("Date bounds require a date column.")
            if r.kind != "number" and (r.minimum is not None or r.maximum is not None):
                raise ValueError("Numeric bounds require a number column.")
        return self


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


def validate(df, contract, page=0):
    errors = []
    checks = 0

    def add(c, rule, mask):
        nonlocal checks
        checks += 1
        rows = isinstance(mask, pd.Series)
        count = int(mask.sum()) if rows else int(mask)
        if count:
            indices = (
                mask.index[mask].tolist()[page * 20 : page * 20 + 20] if rows else []
            )
            errors.append(
                dict(column=c, rule=rule, count=count, indices=indices, rowLevel=rows)
            )

    add(
        None,
        "row bounds",
        len(df) < contract.minRows
        or (contract.maxRows is not None and len(df) > contract.maxRows),
    )
    if contract.strict:
        add(None, "extra columns", len(set(df) - set(contract.columns)))
    for c, r in contract.columns.items():
        if not r.enabled:
            continue
        if r.required:
            add(c, "required", c not in df)
        if c not in df:
            continue
        s = df[c]
        x = s.dropna()
        if not r.nullable or r.missing < 1:
            add(
                c,
                "missing",
                s.isna() if not r.nullable or s.isna().mean() > r.missing else 0,
            )
        if r.unique:
            add(c, "unique", x.duplicated())
        if r.allowed is not None:
            add(c, "allowed", ~x.astype(str).isin(r.allowed))
        if r.format:
            add(
                c,
                "format",
                ~x.astype(str).str.fullmatch(
                    {
                        "digits": r"\d+",
                        "letters": "[A-Za-z]+",
                        "email": r"[^@\s]+@[^@\s]+\.[^@\s]+",
                    }[r.format]
                ),
            )
        if r.kind == "number":
            v = pd.to_numeric(x, errors="coerce")
            add(c, "numeric", v.isna() | v.isin([float("inf"), float("-inf")]))
            if r.minimum is not None:
                add(c, "minimum", v < r.minimum)
            if r.maximum is not None:
                add(c, "maximum", v > r.maximum)
        if r.kind == "text":
            add(c, "text", x.notna() if pd.api.types.is_numeric_dtype(s) else 0)
        if r.kind == "date":
            dates = pd.to_datetime(x, errors="coerce", utc=True, format="mixed")
            add(c, "invalid date", dates.isna())
            if r.start:
                add(c, "start", dates < pd.to_datetime(r.start, utc=True))
            if r.end:
                add(c, "end", dates > pd.to_datetime(r.end, utc=True))
        if r.lessThan:
            if r.lessThan not in df:
                add(c, "related column missing", 1)
            else:
                a, b = [
                    pd.to_numeric(df[name], errors="coerce") for name in (c, r.lessThan)
                ]
                add(c, "lessThan", a.isna() | b.isna() | (a >= b))
    return dict(
        valid=not errors,
        violations=errors,
        passed=checks - len(errors),
        failed=len(errors),
        checked=checks,
    )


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
