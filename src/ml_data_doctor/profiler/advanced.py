"""Bounded training-only statistics and relationships."""

import re
from hashlib import sha256
from itertools import combinations

import numpy as np
import pandas as pd
from scipy.stats.contingency import association
from sklearn.ensemble import IsolationForest
from sklearn.metrics import mutual_info_score
from sklearn.neighbors import LocalOutlierFactor


def fingerprint(df):
    h = sha256(repr([(c, str(t)) for c, t in df.dtypes.items()]).encode())
    h.update(pd.util.hash_pandas_object(df, index=False).values.tobytes())
    return h.hexdigest()


def relationships(df):
    sample = df.sample(min(2000, len(df)), random_state=42)
    cols = list(df)[:16]
    results = []
    for a, b in combinations(cols, 2):
        pair = sample[[a, b]].dropna()
        if len(pair) < 5 or min(pair.nunique()) < 2:
            continue
        x, y = pair[a], pair[b]
        stats = {}
        if all(pd.api.types.is_numeric_dtype(s) for s in (x, y)):
            stats = {
                "pearson": float(x.corr(y)),
                "spearman": float(x.corr(y, method="spearman")),
            }
        if max(pair.nunique()) <= 20:
            table = pd.crosstab(x, y).to_numpy()
            stats.update(
                cramer=float(association(table)),
                mi=float(mutual_info_score(None, None, contingency=table)),
            )
        if stats:
            results.append(
                dict(
                    columns=[a, b],
                    n=len(pair),
                    **{k: v for k, v in stats.items() if np.isfinite(v)},
                )
            )
    return dict(
        pairs=results,
        sampleRows=len(sample),
        columns=cols,
        sampled=len(sample) < len(df),
    )


def anomaly_count(s, method, threshold):
    if len(s) < 5 or s.nunique() < 3:
        return None
    if method == "z":
        score = (s - s.mean()) / s.std(ddof=0)
    elif method == "mad":
        dev = s - s.median()
        if dev.abs().median() == 0:
            return None
        score = 0.67448975 * dev / dev.abs().median()
    elif method in ("isolation", "lof") and 25 <= len(s) <= 2000:
        model = (
            IsolationForest(n_estimators=40, random_state=42, n_jobs=1)
            if method == "isolation"
            else LocalOutlierFactor(n_neighbors=20, n_jobs=1)
        )
        return int((model.fit_predict(s.to_numpy().reshape(-1, 1)) == -1).sum())
    else:
        return None
    return int((score.abs() > threshold).sum())


def augment(df, report, cfg):
    if len(cfg.percentiles) > 10 or any(not 0 <= v <= 1 for v in cfg.percentiles):
        raise ValueError("Choose up to ten quantiles in [0,1].")
    report.update(
        fingerprint=fingerprint(df),
        uniqueRows=len(df) - report["duplicates"],
        missingPercent=100 * report["missing"] / df.size,
        types=df.dtypes.astype(str).value_counts().to_dict(),
        relationships=relationships(df),
    )
    seen = {}

    def flag(kind, name, n, reason, cost, action=None):
        report["issues"].append(
            dict(
                kind=kind,
                column=name,
                count=int(n),
                reason=reason,
                cost=cost,
                action=action if name != cfg.target else None,
            )
        )

    for col in report["columns"]:
        c = col["name"]
        s = df[c]
        x = s.dropna()
        k = len(x)
        if not k:
            continue
        freq = x.value_counts()
        col["ratio"] = len(freq) / k
        col["mode"] = (
            str(freq.index[0])
            if freq.iloc[0] > freq.iloc[-1] or len(freq) == 1
            else None
        )
        key = pd.util.hash_pandas_object(s, index=False).sum()
        if key in seen and s.equals(df[seen[key]]):
            flag(
                "duplicate column",
                c,
                len(s),
                "Check duplicated measurements.",
                "Removing one may hide provenance.",
            )
        seen[key] = c
        if len(freq) > 1 and freq.iloc[0] / k >= 0.98:
            flag(
                "near constant",
                c,
                freq.iloc[0],
                "At least 98% of observations agree.",
                "Rare events may still matter.",
            )
        if re.search(r"email|phone|address|passport|aadhaar|ssn", c, re.I):
            flag(
                "potential sensitive data",
                c,
                k,
                "Review permissions and minimize exports.",
                "Column names alone are inconclusive.",
            )
        if c in cfg.identifiers or (
            len(freq) == k and k >= 5 and re.search(r"id$|uuid|code$", c, re.I)
        ):
            flag(
                "identifier",
                c,
                k,
                "Review availability and remove row keys before fitting.",
                "Group keys may be needed for splitting.",
                "drop",
            )
        if col["numeric"]:
            vals = {
                "variance": x.var(),
                "range": float(x.max()) - float(x.min()),
                "IQR": x.quantile(0.75) - x.quantile(0.25),
                "zero %": 100 * (x == 0).mean(),
                "negative %": 100 * (x < 0).mean(),
            }
            if len(freq) > 1:
                vals.update(skew=x.skew(), kurtosis=x.kurt())
            vals.update({f"p{100 * q:g}": x.quantile(q) for q in cfg.percentiles})
            col["stats"].update(
                {key: float(v) for key, v in vals.items() if np.isfinite(v)}
            )
            if abs(vals.get("skew", 0)) > 2:
                flag(
                    "skew",
                    c,
                    k,
                    "Inspect tails before any power transform.",
                    "Changes units and interpretation.",
                )
            if cfg.method != "iqr" and c != cfg.target:
                n = anomaly_count(x, cfg.method, cfg.threshold)
                col["anomalies"] = n
                if n:
                    flag(
                        cfg.method + " anomaly",
                        c,
                        n,
                        "Review unusual observations.",
                        "An anomaly is not proof of an error.",
                    )
            if (
                cfg.family == "linear"
                and len(freq) > 2
                and c != cfg.target
                and c not in cfg.identifiers
            ):
                flag(
                    "scale review",
                    c,
                    k,
                    "Standardization can help penalized linear models.",
                    "Scaling changes units and can magnify noise.",
                    "scale",
                )
        else:
            col["least"] = [str(v) for v in freq.tail(3).index]
            rare = int(freq[freq / k < 0.01].sum())
            if rare:
                flag(
                    "rare labels",
                    c,
                    rare,
                    "Consider pooling levels below 1%.",
                    "May mask minority groups.",
                    "rare",
                )
            spaces = (x != x.str.strip()).sum()
            if spaces:
                flag(
                    "whitespace",
                    c,
                    spaces,
                    "Review surrounding whitespace.",
                    "Spacing may be intentional.",
                    "normalize",
                )
            parsed = pd.to_numeric(x, errors="coerce")
            if 0 < parsed.count() < k:
                flag(
                    "mixed values",
                    c,
                    k - parsed.count(),
                    "Some tokens fail numeric parsing.",
                    "Mixed formats may be valid.",
                )
            if re.search("date|timestamp|_at$", c, re.I) or c == cfg.time:
                dates = pd.to_datetime(x, utc=True, errors="coerce", format="mixed")
                valid = dates.dropna().sort_values()
                gaps = valid.diff().dropna()
                offsets = x.str.extract(r"(Z|[+-]\d\d:?\d\d)$", expand=False).fillna(
                    "unspecified"
                )
                col["dates"] = dict(
                    first=str(valid.min()) if len(valid) else None,
                    last=str(valid.max()) if len(valid) else None,
                    invalid=int(dates.isna().sum()),
                    duplicates=int(valid.duplicated().sum()),
                    gaps=int((gaps > 2 * gaps.median()).sum()),
                    offsetForms=offsets.nunique(),
                )
                if dates.isna().any():
                    flag(
                        "invalid dates",
                        c,
                        dates.isna().sum(),
                        "Review date format.",
                        "Name-based date inference can be wrong.",
                    )
    for pair in report["relationships"]["pairs"]:
        if abs(pair.get("pearson", 0)) >= 0.95:
            flag(
                "high correlation",
                pair["columns"][0],
                pair["n"],
                "Inspect redundancy with " + pair["columns"][1] + ".",
                "Correlation alone cannot establish leakage.",
            )
