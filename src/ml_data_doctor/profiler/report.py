import numpy as np
import pandas as pd

from ..detectors.checks import detect


def describe(s: pd.Series) -> dict:
    """Build a bounded distribution and summary for a single feature."""
    x = s.dropna()
    numeric = pd.api.types.is_numeric_dtype(s)
    stats = {}
    if numeric and len(x):
        stats = {k: float(v) for k, v in x.describe().items() if pd.notna(v)}
        if x.min() == x.max():
            counts, edges = np.array([len(x)]), np.array([x.min(), x.max()])
        else:
            counts, edges = np.histogram(x.astype(float), bins=min(10, x.nunique()))
        bins = [
            [f"{a:.16g} – {b:.16g}", int(c)]
            for a, b, c in zip(edges, edges[1:], counts)
        ]
    else:
        bins = [[str(a), int(b)] for a, b in x.value_counts().head(10).items()]
    return dict(
        name=s.name,
        dtype=str(s.dtype),
        numeric=numeric,
        unique=x.nunique(),
        missing=int(s.isna().sum()),
        stats=stats,
        bins=bins,
    )


def profile(df: pd.DataFrame, target: str | None = None, task: str = "explore") -> dict:
    cols = [describe(s) for _, s in df.items()]
    missing = sum(c["missing"] for c in cols)
    dup = int(df.duplicated().sum())
    return dict(
        rows=len(df),
        columns=cols,
        memory=int(df.memory_usage(deep=True).sum()),
        missing=missing,
        duplicates=dup,
        score=round(100 * (1 - missing / df.size) * (1 - dup / len(df)), 2),
        issues=detect(df, target, task),
        sampleIds=df.index[:10].tolist(),
        sample=df.head(10)
        .astype(object)
        .where(df.head(10).notna(), None)
        .values.tolist(),
    )
