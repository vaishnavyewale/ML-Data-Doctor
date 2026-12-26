import numpy as np
import pandas as pd

from ..detectors.checks import detect


def describe(s: pd.Series, *, allow_zoom: bool = True) -> dict:
    """Build a bounded distribution and summary for a single feature."""
    x = s.dropna()
    numeric = pd.api.types.is_numeric_dtype(s)
    stats = {}
    typical = None
    if numeric and len(x):
        stats = {k: float(v) for k, v in x.describe().items() if pd.notna(v)}
        if allow_zoom and len(x) >= 5:
            q1, q3 = stats["25%"], stats["75%"]
            margin = 1.5 * (q3 - q1)
            if margin > 0 and (
                stats["min"] < q1 - margin or stats["max"] > q3 + margin
            ):
                inside = x[x.between(q1 - margin, q3 + margin)]
                if 1 < inside.nunique() and len(inside) < len(x):
                    view = describe(inside, allow_zoom=False)
                    typical = dict(
                        stats=view["stats"],
                        bins=view["bins"],
                        outside=len(x) - len(inside),
                    )
        if x.nunique() <= 10:
            bins = [
                [f"{value:.16g}", int(n)]
                for value, n in x.value_counts().sort_index().items()
            ]
        elif (x % 1 == 0).all() and x.abs().max() < 10**15:
            low, high = int(x.min()), int(x.max())
            width = (high - low + 10) // 10
            bins = [
                [
                    str(a) if width == 1 else f"{a} – {min(a + width - 1, high)}",
                    int(x.between(a, a + width - 1).sum()),
                ]
                for a in range(low, high + 1, width)
            ]
        else:
            counts, edges = np.histogram(x.astype(float), bins=10)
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
        typical=typical,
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
