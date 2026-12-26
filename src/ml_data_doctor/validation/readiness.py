"""Traceable diagnostic scores. No predictive claims."""

import math

import pandas as pd


def leakage(train, test, cfg):
    risks = []

    def add(c, status, reason):
        risks.append(dict(column=c, status=status, reason=reason))

    if not cfg.target:
        return [
            dict(
                column=None,
                status="unknown",
                reason="Select an outcome to assess leakage.",
            )
        ]
    y = train[cfg.target]
    for c in train:
        if c == cfg.target:
            continue
        x = train[c]
        if c in cfg.unavailable and test is not None:
            continue
        if c in cfg.unavailable:
            add(c, "confirmed", "Declared unavailable at prediction time.")
        elif x.eq(y).fillna(False).all():
            add(c, "suspected", "Exact outcome match. Confirm provenance.")
        elif (
            1 < x.nunique() <= min(30, len(train) // 3)
            and train.groupby(c, dropna=False)[cfg.target].nunique().max() == 1
        ):
            add(
                c,
                "suspected",
                "Every observed level maps to one outcome. Review target derivation.",
            )
        elif (
            pd.api.types.is_numeric_dtype(x)
            and pd.api.types.is_numeric_dtype(y)
            and x.nunique() > 1
            and y.nunique() > 1
            and abs(x.corr(y)) > 0.99
        ):
            add(
                c,
                "potential",
                "Very strong linear association. Check measurement time.",
            )
        elif any(v in c.lower() for v in ["outcome", "after_", "future_", "post_"]):
            add(c, "potential", "Name suggests post-event measurement.")
    if (
        test is not None
        and cfg.group in train
        and set(train[cfg.group]) & set(test[cfg.group])
    ):
        add(cfg.group, "confirmed", "Shared split groups.")
    if (
        test is not None
        and cfg.time in train
        and pd.to_datetime(train[cfg.time], utc=True).max()
        >= pd.to_datetime(test[cfg.time], utc=True).min()
    ):
        add(cfg.time, "confirmed", "Time boundaries overlap.")
    if not cfg.availability_confirmed:
        add(
            None,
            "unknown",
            "Confirm prediction-time availability and upstream selection, encoding and resampling.",
        )
    return risks


def assess_readiness(report, train, test, cfg):
    risks = leakage(train, test, cfg)
    blockers = [r["reason"] for r in risks if r["status"] == "confirmed"]
    issues = report["issues"]
    tails = {i["column"] for i in issues if i["kind"] == "outliers"}
    keys = {c["name"] for c in report["columns"] if c["role"] == "identifier"}
    for i, item in enumerate(issues):
        kind = item["kind"]
        if kind in {
            "target missing",
            "single class",
            "invalid regression",
            "target copy",
            "split overlap",
        }:
            blockers.append(kind)
        n = item["count"]
        total = report["heldOut"] if kind == "split overlap" else len(train)
        rows = (
            None
            if kind
            in (
                "high cardinality",
                "inconsistent labels",
                "high correlation",
                "skew",
                "constant",
                "near constant",
                "duplicate column",
                "identifier",
                "scale review",
            )
            else n
        )
        column = item["column"]
        if column in keys and kind in {"identifier", "missing", "high cardinality"}:
            group = "key"
        elif column in tails and kind in {"skew", "outliers"}:
            group = "tails"
        elif kind in {"whitespace", "inconsistent labels"}:
            group = "normalize"
        else:
            group = item["action"] or kind
        item.update(
            group=group,
            id=f"I{i + 1}",
            severity="blocking" if kind in blockers else "review",
            columns=[item["column"]] if item["column"] else [],
            affectedRows=rows,
            percent=100 * rows / total if rows is not None and total else None,
            method=kind,
            evidence=f"{n} observed · {kind}",
            approval=True,
            confidence="heuristic",
            precondition="Verify semantics and ordering before preview.",
            alternatives=["Keep unchanged", "Review source"],
            impact="Recompute training profile and compare before approval."
            if item["action"]
            else "Manual investigation",
        )
    features = [c for c in report["columns"] if c["role"] == "feature"]
    bad = [c for c in features if c["unique"] < 2]
    encoded = [c["name"] for c in features if not c["numeric"] and c["unique"] >= 2]
    # Retain the conservative unpartitioned diagnostic for incomplete supervised drafts.
    if cfg.target and test is None:
        features = [c for c in report["columns"] if c["name"] != cfg.target]
        bad = [c for c in features if c["unique"] < 2 or not c["numeric"]]
    labels = train[cfg.target].value_counts() if cfg.target else None
    if cfg.target and (
        not any(c.get("role") == "feature" for c in features) or len(labels) < 2
    ):
        blockers.append("No varying target or usable feature set")
    categories = dict(
        completeness=100 - report["missingPercent"],
        uniqueness=100 * report["uniqueRows"] / len(train),
        usability=100 * (1 - len(bad) / len(features)) if features else None,
        sample=min(100, 100 * len(train) / max(30, 5 * len(features))),
        redundancy=max(
            0,
            100
            - 10
            * sum(
                i["kind"] in ("duplicate column", "high correlation") for i in issues
            ),
        ),
        leakage=None
        if not cfg.target
        or (test is not None and any(r["status"] == "unknown" for r in risks))
        else max(0, 100 - 25 * sum(r["status"] != "unknown" for r in risks)),
        target=None
        if labels is None
        else (
            0
            if len(labels) < 2
            else 100
            if cfg.task == "regression"
            else min(100, 100 * labels.min() / 5)
        ),
    )
    if set(cfg.weights) - set(categories) or any(
        not math.isfinite(v) or not 0 < v <= 100 for v in cfg.weights.values()
    ):
        raise ValueError("Use positive category weights up to 100.")
    weights = {
        k: cfg.weights.get(k, 1.0) for k, v in categories.items() if v is not None
    }
    score = sum(weights[k] * categories[k] for k in weights) / sum(weights.values())
    status = (
        "Blocked by critical issues"
        if blockers
        else "Setup required"
        if not cfg.target
        else "Review recommended"
        if bad or report["duplicates"] or risks or score < 90 or cfg.feature_overrides
        else "Ready to train"
    )
    # Checklist statuses describe the actual default experiment pipeline.
    gaps = [c["name"] for c in features if c["missing"]]
    checks = []

    def check(title, state, detail):
        checks.append(dict(title=title, state=state, detail=detail))

    if cfg.target:
        check(
            "Prediction target",
            "Blocked" if "target missing" in blockers else "Passed",
            f"{cfg.target} · {len(train):,} training and {report['heldOut']:,} reserved rows",
        )
        check(
            "Duplicate records",
            "Blocked"
            if "split overlap" in blockers
            else "Review"
            if report["duplicates"]
            else "Passed",
            "Matching inputs cross the split. Review grouping or confirmed duplicate removal."
            if "split overlap" in blockers
            else "Verify whether repeated events are legitimate before removing them."
            if report["duplicates"]
            else "No extra exact training rows.",
        )
        check(
            "Missing feature values",
            "Automatic" if gaps else "Passed",
            "Training-fold fill for " + ", ".join(gaps)
            if gaps
            else "Predictors have no missing values.",
        )
        check(
            "Categorical encoding",
            "Automatic" if encoded else "Passed",
            "Training-fold one-hot encoding for " + ", ".join(encoded)
            if encoded
            else "No varying categories need encoding.",
        )
        check(
            "Identifier protection",
            "Review" if cfg.feature_overrides else "Passed",
            "Verify role overrides for " + ", ".join(cfg.feature_overrides)
            if cfg.feature_overrides
            else "Excluded from training · " + ", ".join(sorted(keys))
            if keys
            else "No protected keys detected. Check inferred roles.",
        )
        check(
            "Leakage review",
            "Pending"
            if any(r["status"] == "unknown" for r in risks)
            else "Review"
            if risks
            else "Passed",
            "Confirm prediction-time availability and investigate warnings."
            if risks
            else "Availability confirmed by the user. Other sources of leakage may still exist.",
        )
        if bad:
            check(
                "Feature variation",
                "Review",
                "Inspect empty or constant columns · "
                + ", ".join(c["name"] for c in bad),
            )
    return dict(
        checks=checks,
        status=status,
        score=round(score, 2) if cfg.target else None,
        heuristic=True,
        unusable=[c["name"] for c in bad],
        needsEncoding=encoded,
        usableCount=len(features) - len(bad),
        featureCount=len(features),
        categories=categories,
        weights=weights,
        deductions={k: 100 - v for k, v in categories.items() if v is not None},
        blockers=list(dict.fromkeys(blockers)),
        risks=risks,
        classes=labels.head(30).to_dict() if cfg.task == "classification" else None,
        strategy="chronological"
        if cfg.time
        else "group"
        if cfg.group
        else "ordered"
        if cfg.holdout and not cfg.shuffle
        else "stratified"
        if cfg.task == "classification" and cfg.stratify
        else "random"
        if cfg.holdout
        else "exploration",
    )
