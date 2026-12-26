"""Reference-binned effect sizes and Bonferroni-adjusted evidence."""

import numpy as np
import pandas as pd
from scipy.spatial.distance import jensenshannon
from scipy.stats import chi2_contingency, ks_2samp, wasserstein_distance


def compare(reference, current, threshold=0.2, *, ignored=()):
    if not 0 < threshold <= 1:
        raise ValueError("Threshold must be in (0,1].")
    rows = []
    for c in reference.columns.intersection(current.columns):
        if c in ignored:
            continue
        a, b = reference[c], current[c]
        x, y = a.dropna(), b.dropna()
        row = dict(
            name=c,
            missingDelta=float(b.isna().mean() - a.isna().mean()),
            unique=[x.nunique(), y.nunique()],
            types=[str(a.dtype), str(b.dtype)],
            p=None,
            status="insufficient",
        )
        rows.append(row)
        if not len(x) or not len(y):
            continue
        if pd.api.types.is_numeric_dtype(a) != pd.api.types.is_numeric_dtype(b):
            row["status"] = "schema change"
            continue
        if pd.api.types.is_numeric_dtype(a):
            edges = np.unique(np.quantile(x, np.linspace(0, 1, 11)))
            bins = np.r_[-np.inf, edges, np.nextafter(float(x.max()), np.inf), np.inf]
            counts = np.array([np.histogram(v, bins=bins)[0] for v in (x, y)])
            # Preserve full boundaries. The extra edge after max isolates ties there.
            row["boundaries"] = edges.tolist()
            row.update(
                wasserstein=float(wasserstein_distance(x, y)),
                ranges=[[float(v.min()), float(v.max())] for v in (x, y)],
                means=[float(v.mean()) for v in (x, y)],
            )
            if min(len(x), len(y)) >= 20:
                ks = ks_2samp(x, y, method="asymp")
                row.update(ks=float(ks.statistic), p=float(ks.pvalue))
        else:
            keys = x.value_counts().head(20).index
            counts = np.array(
                [
                    [
                        *(v.value_counts().reindex(keys, fill_value=0).tolist()),
                        int((~v.isin(keys)).sum()),
                    ]
                    for v in (x, y)
                ]
            )
            counts = counts[:, counts.sum(axis=0) > 0]
            row["newCategories"] = len(set(y) - set(x))
            if counts.shape[1] > 1:
                chi = chi2_contingency(counts, correction=False)
                if chi.expected_freq.min() >= 5:
                    row["p"] = float(chi.pvalue)
        p, q = (counts + 0.5) / (counts.sum(axis=1)[:, None] + 0.5 * counts.shape[1])
        row.update(
            psi=float(((q - p) * np.log(q / p)).sum()),
            js=float(jensenshannon(p, q, base=2) ** 2),
            reference=p.tolist(),
            current=q.tolist(),
        )
        if min(len(x), len(y)) >= 20:
            row["status"] = (
                "review"
                if max(row["psi"], abs(row["missingDelta"])) >= threshold
                else "stable"
            )
    tests = sum(r["p"] is not None for r in rows)
    for row in rows:
        if row["p"] is not None:
            row["adjustedP"] = min(1.0, row["p"] * tests)
    return dict(
        added=list(current.columns.difference(reference.columns)),
        removed=list(reference.columns.difference(current.columns)),
        features=rows,
        excludedIdentifiers=sorted(set(ignored) & (set(reference) | set(current))),
        review=sum(r["status"] != "stable" for r in rows),
        threshold=threshold,
        note="Investigate collection and population changes. Feature shifts do not prove concept drift or performance loss.",
    )
