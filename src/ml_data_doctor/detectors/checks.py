import pandas as pd

from ..recommendations.rules import finding


def fences(s: pd.Series) -> tuple[float, float]:
    q1, q3 = s.quantile([0.25, 0.75])
    margin = 1.5 * (q3 - q1)
    return q1 - margin, q3 + margin


def detect(df: pd.DataFrame, target: str | None, task: str) -> list[dict]:
    """Flag evidence, never mutate a column."""
    issues = []
    duplicates = df.duplicated().sum()
    if duplicates:
        issues.append(finding("duplicates", duplicates, None, "deduplicate"))
    for name, s in df.items():
        valid = s.dropna()
        k = valid.nunique()
        numeric = pd.api.types.is_numeric_dtype(s)

        def flag(kind, count, action=None):
            issues.append(
                finding(kind, count, name, None if name == target else action)
            )

        if name == target:
            if s.isna().any():
                flag("target missing", s.isna().sum())
            if task == "classification" and k:
                top = valid.value_counts().iloc[0]
                if k == 1:
                    flag("single class", top)
                elif top / len(valid) > 0.8:
                    flag("imbalance", top)
            if task == "regression" and not numeric:
                flag("invalid regression", len(valid))
        elif target and s.eq(df[target]).fillna(False).all():
            flag("target copy", len(s), "drop")
        if not k:
            flag("empty", len(s), "drop")
            continue
        if k == 1:
            flag("constant", len(valid), "drop")
        if s.isna().any():
            flag("missing", s.isna().sum(), "median" if numeric else "mode")
        if numeric:
            low, high = fences(valid)
            count = ((valid < low) | (valid > high)).sum()
            if count:
                flag(
                    "outliers",
                    count,
                    "clip" if k > 2 and high > low and len(valid) >= 5 else None,
                )
        else:
            labels = valid.astype("string")
            merged = k - labels.str.strip().str.casefold().nunique()
            if merged:
                flag("inconsistent labels", merged, "normalize")
            if k >= 20 and k / len(valid) > 0.5:
                flag("high cardinality", k, "drop")
            numbers = pd.to_numeric(labels, errors="coerce").notna().sum()
            if numbers >= len(valid) * 0.8:
                flag(
                    "numeric text",
                    numbers,
                    "numeric" if numbers == len(valid) else None,
                )
    return issues


def affected(df, issue, cfg):
    """Return stable source indices for findings with row-level evidence."""
    from ..profiler.advanced import anomaly_mask

    kind = issue["kind"]
    name = issue["column"]
    detail = {}
    if kind == "duplicates":
        duplicate = df.duplicated(keep=False)
        grouped = df.loc[duplicate].groupby(list(df), dropna=False, sort=False).ngroup()
        ordered = grouped.sort_values(kind="stable")
        return ordered.index, dict(group=ordered + 1, kept=~ordered.duplicated())
    if name not in df:
        return None, {}
    s = df[name]
    valid = s.dropna()
    if kind in {"missing", "empty", "target missing"}:
        mask = s.isna()
    elif kind in {"constant", "single class", "target copy", "invalid regression"}:
        mask = s.notna()
    elif kind == "identifier":
        mask = s.duplicated(keep=False) & s.notna()
    elif kind == "outliers":
        low, high = fences(valid)
        mask = (s < low) | (s > high)
        detail = dict(low=low, high=high)
    elif kind.endswith(" anomaly"):
        mask = anomaly_mask(valid, cfg.method, cfg.threshold)
    elif kind == "whitespace":
        mask = valid != valid.str.strip()
    elif kind == "mixed values":
        mask = pd.to_numeric(valid, errors="coerce").isna()
    elif kind == "numeric text":
        mask = pd.to_numeric(valid, errors="coerce").notna()
    elif kind == "invalid dates":
        mask = pd.to_datetime(valid, utc=True, errors="coerce", format="mixed").isna()
    elif kind == "rare labels":
        mask = valid.map(valid.value_counts(normalize=True)) < 0.01
    elif kind == "inconsistent labels":
        normalized = valid.str.strip().str.casefold()
        mask = valid.groupby(normalized).transform("nunique") > 1
    elif kind == "imbalance":
        mask = valid == valid.value_counts().index[0]
    else:
        return None, {}
    if mask is None:
        return None, {}
    return mask.index[mask.fillna(False)], detail
