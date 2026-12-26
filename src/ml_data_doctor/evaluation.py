"""Paired training-only comparisons and a separate, explicit test evaluation."""

from hashlib import sha256
from time import perf_counter
from typing import Literal

import numpy as np
import pandas as pd
from pydantic import BaseModel, Field
from sklearn import metrics
from sklearn.compose import ColumnTransformer
from sklearn.dummy import DummyClassifier, DummyRegressor
from sklearn.ensemble import RandomForestClassifier, RandomForestRegressor
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LinearRegression, LogisticRegression, Ridge
from sklearn.model_selection import GroupKFold, KFold, StratifiedKFold, TimeSeriesSplit
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler
from sklearn.tree import DecisionTreeClassifier, DecisionTreeRegressor
from threadpoolctl import threadpool_limits

from .config import MAX_SECONDS
from .preprocessing.engine import Plan, Settings, execute
from .profiler.upload import infer
from .roles import excluded as excluded_roles
from .roles import identifiers

Algorithm = Literal["linear", "tree", "forest", "ridge", "dummy"]
Strategy = Literal["minimal", "selected", "recommended"]


class Experiment(BaseModel, extra="forbid"):
    model: Algorithm = "linear"
    models: list[Algorithm] = Field(default_factory=list, max_length=4)
    metric: (
        Literal[
            "mae", "rmse", "r2", "accuracy", "balanced", "precision", "recall", "f1"
        ]
        | None
    ) = None
    strategy: Strategy = "selected"
    compare: bool = False
    folds: int = Field(default=3, ge=2, le=5)
    seconds: int = Field(default=min(30, MAX_SECONDS), ge=1, le=MAX_SECONDS)


def estimator(kind, cls, seed):
    if kind == "ridge":
        if cls:
            raise ValueError(
                "Ridge regression requires a numeric regression objective."
            )
        return Ridge(solver="lsqr")
    if kind == "dummy":
        return DummyClassifier(strategy="prior") if cls else DummyRegressor()
    if kind == "linear":
        return (
            LogisticRegression(max_iter=500, random_state=seed)
            if cls
            else LinearRegression()
        )
    if kind == "forest":
        return (RandomForestClassifier if cls else RandomForestRegressor)(
            n_estimators=30, max_depth=8, n_jobs=1, random_state=seed
        )
    return (DecisionTreeClassifier if cls else DecisionTreeRegressor)(
        random_state=seed, max_depth=6
    )


def comparison_limits(raw, cfg):
    """Check training-only capacity before offering cross-validation."""
    if not cfg.target or not 6 <= len(raw) <= 20000 or raw.size > 200000:
        return (
            0,
            "Use a supervised training set with 6 to 20,000 rows and up to 200,000 cells.",
        )
    cls = cfg.task == "classification"
    if cls and raw[cfg.target].nunique() > 30:
        return (
            0,
            "At most 30 classes. Check the target or choose regression for continuous values.",
        )
    if cfg.time:
        limit = pd.to_datetime(raw[cfg.time], utc=True).nunique() - 1
        reason = (
            "Use at least three distinct training dates for chronological validation."
        )
    elif cfg.group:
        limit = raw[cfg.group].nunique()
        reason = "Include at least two training groups for validation."
    elif cls:
        counts = raw[cfg.target].value_counts()
        limit = int(counts.min()) if len(counts) >= 2 else 0
        reason = "Include at least two classes and two training examples per class."
    else:
        limit = 5
        reason = None
    return max(0, min(5, limit)), reason if limit < 2 else None


def partitions(df, cfg, n):
    y = df[cfg.target]
    if cfg.time:
        dates = pd.to_datetime(df[cfg.time], utc=True)
        unique = dates.drop_duplicates().sort_values()
        return [
            (
                np.where(dates.isin(unique.iloc[a]))[0],
                np.where(dates.isin(unique.iloc[b]))[0],
            )
            for a, b in TimeSeriesSplit(n_splits=n).split(unique)
        ]
    if cfg.group:
        return list(GroupKFold(n_splits=n).split(df, y, df[cfg.group]))
    method = (
        StratifiedKFold
        if cfg.task == "classification" and cfg.stratify and cfg.shuffle
        else KFold
    )
    return list(
        method(
            n, shuffle=cfg.shuffle, random_state=cfg.seed if cfg.shuffle else None
        ).split(df, y)
    )


def scores(y, p, model, x, cls):
    if not cls:
        mse = metrics.mean_squared_error(y, p)
        return dict(
            mae=metrics.mean_absolute_error(y, p),
            mse=mse,
            rmse=float(np.sqrt(mse)),
            r2=metrics.r2_score(y, p) if y.nunique() > 1 else None,
        ), {}
    labels = model.classes_
    report = metrics.classification_report(
        y, p, labels=labels, output_dict=True, zero_division=0
    )
    macro = report["macro avg"]
    data = dict(
        accuracy=metrics.accuracy_score(y, p),
        balanced=metrics.balanced_accuracy_score(y, p),
        precision=macro["precision"],
        recall=macro["recall"],
        f1=macro["f1-score"],
        roc_auc=None,
        average_precision=None,
    )
    if len(labels) == 2 and y.nunique() == 2:
        prob = model.predict_proba(x)[:, 1]
        binary = y == labels[1]
        data.update(
            roc_auc=metrics.roc_auc_score(binary, prob),
            average_precision=metrics.average_precision_score(binary, prob),
        )
    return data, dict(
        classes=labels.tolist(),
        matrix=metrics.confusion_matrix(y, p, labels=labels).tolist(),
        perClass=report,
    )


def candidate(a, b, cfg, mode, plan, audit=None):
    excluded = excluded_roles(a, cfg)
    if mode == "selected":
        if any(
            op.column and op.column in excluded and op.action != "drop"
            for op in plan.steps
        ):
            raise ValueError(
                "Cannot derive features from excluded columns during evaluation."
            )
        a, b, _ = execute(a, b, cfg, plan)
    x, z = [d.drop(columns=[c for c in excluded if c in d]) for d in (a, b)]
    if not len(x.columns):
        raise ValueError("No features remain for evaluation.")
    nums = list(x.select_dtypes("number"))
    cats = [c for c in x if c not in nums]
    if audit is not None:
        audit.update(
            numeric=nums,
            encoded=cats,
            excluded=[c for c in a if c in excluded],
            filled=[c for c in x if x[c].isna().any()],
            steps=plan.model_dump()["steps"] if mode == "selected" else [],
        )
    numeric = make_pipeline(
        SimpleImputer(
            strategy="median" if mode == "recommended" else "mean",
            keep_empty_features=True,
        ),
        StandardScaler() if mode == "recommended" else "passthrough",
    )
    text = make_pipeline(
        SimpleImputer(
            missing_values=pd.NA, strategy="most_frequent", keep_empty_features=True
        ),
        OneHotEncoder(handle_unknown="ignore", max_categories=32),
    )
    transform = ColumnTransformer(
        [("numbers", numeric, nums), ("labels", text, cats)], sparse_threshold=1.0
    )
    return (
        transform.fit_transform(x),
        transform.transform(z),
        a[cfg.target],
        b[cfg.target],
    )


def summary(folds):
    result = {}
    for key in folds[0]["metrics"]:
        values = [f["metrics"][key] for f in folds if f["metrics"][key] is not None]
        result[key] = (
            dict(mean=float(np.mean(values)), sd=float(np.std(values)), n=len(values))
            if values
            else None
        )
    return result


def check_partitions(a, b, cfg):
    if cfg.task == "classification" and (
        a[cfg.target].nunique() < 2 or not set(b[cfg.target]) <= set(a[cfg.target])
    ):
        raise ValueError(
            "Training fold lacks outcome classes. Use fewer folds or collect more labelled examples."
        )
    usable = [c for c in a if c not in excluded_roles(a, cfg)]
    if usable:
        # Align numeric dtypes so an integer and its decimal equivalent hash alike.
        combined = pd.concat([a[usable], b[usable]])
        hashes = pd.util.hash_pandas_object(combined, index=False)
        if hashes.iloc[: len(a)].isin(hashes.iloc[len(a) :]).any():
            raise ValueError(
                "Review duplicated inputs across validation folds. Split related records by group."
            )


def evaluate(
    raw: pd.DataFrame,
    cfg: Settings,
    plan: Plan,
    options: Experiment,
    check=lambda: None,
):
    """Use the same train and validation indices for every comparison cell."""
    limit, problem = comparison_limits(raw, cfg)
    if problem:
        raise ValueError(problem)
    if options.folds > limit:
        raise ValueError(
            f"Fewer class examples than folds or too few distinct groups or dates. Choose at most {limit} folds."
        )
    cls = cfg.task == "classification"
    metric = options.metric or ("f1" if cls else "mae")
    if cls != (metric in {"accuracy", "f1", "balanced", "precision", "recall"}):
        raise ValueError("Choose a comparison metric for this objective.")
    models = (
        list(dict.fromkeys([*options.models, "dummy"]))
        if options.models
        else [options.model]
    )
    modes = (
        ["minimal", "selected", "recommended"]
        if options.compare or not options.models
        else [options.strategy]
    )
    start = perf_counter()

    def budget():
        check()
        if perf_counter() - start > options.seconds:
            raise ValueError(
                "Experiment time budget exceeded. Compare fewer models or folds."
            )

    try:
        splits = partitions(raw, cfg, options.folds)
    except ValueError as exc:
        raise ValueError(
            "Fewer class examples than folds or too few distinct groups or dates. Reduce folds or review split settings."
        ) from exc
    cells: dict[tuple[Algorithm, str], list[dict]] = {
        (m, s): [] for m in models for s in modes
    }
    signatures = []
    with threadpool_limits(limits=1):
        for i, (tr, va) in enumerate(splits):
            budget()
            keys = identifiers(raw.iloc[tr], cfg)
            a, b = infer(
                raw.iloc[tr],
                raw.iloc[va],
                (*cfg.text, *keys, *([cfg.group] if cfg.group else [])),
            )
            check_partitions(a, b, cfg)
            signatures.append(
                sha256(repr((a.index.tolist(), b.index.tolist())).encode()).hexdigest()
            )
            for mode in modes:
                t = perf_counter()
                audit: dict = {}
                x, z, y, test = candidate(a, b, cfg, mode, plan, audit)
                mid = perf_counter()
                for name in models:
                    budget()
                    fit = perf_counter()
                    model = estimator(name, cls, cfg.seed).fit(x, y)
                    stop = perf_counter()
                    values, extra = scores(test, model.predict(z), model, z, cls)
                    if not all(v is None or np.isfinite(v) for v in values.values()):
                        raise ValueError(
                            "Nonfinite metric. Review numeric ranges and scaling."
                        )
                    cells[name, mode].append(
                        dict(
                            fold=i + 1,
                            train=len(y),
                            validation=len(test),
                            features=x.shape[1],
                            preprocessSeconds=mid - t,
                            fitSeconds=stop - fit,
                            metrics=values,
                            preparation=audit,
                            **extra,
                        )
                    )
        budget()
    results: list[dict] = []
    for (name, mode), folds in cells.items():
        result = dict(model=name, strategy=mode, folds=folds, summary=summary(folds))
        base = next((r for r in results if r["model"] == name), result)
        for key, item in result["summary"].items():
            other = base["summary"][key]
            if item and other:
                item["delta"] = item["mean"] - other["mean"]
        results.append(result)
    ranked = [
        r
        for r in results
        if r["strategy"] == options.strategy
        and r["summary"][metric]
        and r["summary"][metric]["n"] == options.folds
    ]
    ranked.sort(
        key=lambda r: r["summary"][metric]["mean"],
        reverse=metric not in ("mae", "rmse"),
    )
    winner = ranked[0]["model"] if ranked else None
    reason = "This metric was undefined on some folds. Choose another metric."
    recommendation = None
    if len(ranked) > 1:
        first, second = ranked[:2]
        gaps = np.array(
            [
                a["metrics"][metric] - b["metrics"][metric]
                for a, b in zip(first["folds"], second["folds"])
            ]
        )
        baseline = next((r for r in ranked if r["model"] == "dummy"), None)
        baseline_gaps = (
            np.array(
                [
                    a["metrics"][metric] - b["metrics"][metric]
                    for a, b in zip(first["folds"], baseline["folds"])
                ]
            )
            if baseline
            else None
        )
        if winner == "dummy":
            reason = "The simple predictive baseline was at least as good. Revisit features and sample size."
        elif baseline_gaps is not None and abs(float(baseline_gaps.mean())) <= max(
            1e-9, float(baseline_gaps.std())
        ):
            reason = "The improvement over the reference predictor is small or inconsistent across paired folds."
        elif abs(float(gaps.mean())) <= max(1e-9, float(gaps.std())):
            reason = "No clear winner. The mean gap is no larger than the variation in paired fold differences or is negligible."
        else:
            recommendation = winner
            reason = "Best average on the chosen metric. The gap exceeds one standard deviation of paired differences. This heuristic does not establish statistical significance."
    elif ranked:
        reason = "Only one model has complete scores. No comparative recommendation."
    return dict(
        results=results,
        model=models[0],
        options=options.model_dump(mode="json"),
        metric=metric,
        best=winner,
        recommended=recommendation,
        reason=reason,
        assignments=signatures,
        seconds=perf_counter() - start,
        note="Paired training folds only. The reserved test set did not enter comparison.",
    )


def final_score(train, test, cfg, plan, name, strategy):
    """Called only on explicit selection after cross-validation."""
    check_partitions(train, test, cfg)
    with threadpool_limits(limits=1):
        audit = {}
        x, z, y, truth = candidate(train, test, cfg, strategy, plan, audit)
        model = estimator(name, cfg.task == "classification", cfg.seed).fit(x, y)
        values, extra = scores(
            truth, model.predict(z), model, z, cfg.task == "classification"
        )
        if not all(v is None or np.isfinite(v) for v in values.values()):
            raise ValueError(
                "Nonfinite test metric. Review numeric ranges and scaling."
            )
        return dict(
            model=name,
            strategy=strategy,
            train=len(y),
            testing=len(truth),
            features=x.shape[1],
            metrics=values,
            preparation=audit,
            **extra,
        )
