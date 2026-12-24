"""CPU-only paired training folds. This module accepts no final test partition."""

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
from sklearn.linear_model import LinearRegression, LogisticRegression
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


class Experiment(BaseModel):
    model: Literal["linear", "tree", "forest", "dummy"] = "linear"
    folds: int = Field(default=3, ge=2, le=5)
    seconds: int = Field(default=min(30, MAX_SECONDS), ge=1, le=MAX_SECONDS)


def estimator(kind, cls, seed):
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
    if cfg.task == "classification" and y.value_counts().min() < n:
        raise ValueError("Fewer class examples than folds.")
    method = StratifiedKFold if cfg.task == "classification" else KFold
    return list(method(n, shuffle=True, random_state=cfg.seed).split(df, y))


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


def candidate(a, b, cfg, mode, plan):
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


def evaluate(
    raw: pd.DataFrame,
    cfg: Settings,
    plan: Plan,
    options: Experiment,
    check=lambda: None,
):
    if not cfg.target or len(raw) < 6 or len(raw) > 20000 or raw.size > 200000:
        raise ValueError(
            "Use a supervised training set with 6 to 20,000 rows and up to 200,000 cells."
        )
    cls = cfg.task == "classification"
    if cls and raw[cfg.target].nunique() > 30:
        raise ValueError("At most 30 classes.")
    start = perf_counter()
    splits = partitions(raw, cfg, options.folds)
    results: list[dict] = []
    with threadpool_limits(limits=1):
        for mode in ["minimal", "selected", "recommended"]:
            folds = []
            for i, (tr, va) in enumerate(splits):
                check()
                if perf_counter() - start > options.seconds:
                    raise ValueError("Experiment time budget exceeded.")
                a, b = infer(
                    raw.iloc[tr],
                    raw.iloc[va],
                    (*cfg.text, *identifiers(raw.iloc[tr], cfg)),
                )
                if cls and (
                    a[cfg.target].nunique() < 2
                    or not set(b[cfg.target]) <= set(a[cfg.target])
                ):
                    raise ValueError("Training fold lacks outcome classes.")
                if mode == "minimal":
                    usable = [c for c in a if c not in excluded_roles(a, cfg)]
                    if (
                        usable
                        and pd.util.hash_pandas_object(a[usable], index=False)
                        .isin(pd.util.hash_pandas_object(b[usable], index=False))
                        .any()
                    ):
                        raise ValueError(
                            "Review duplicated inputs across validation folds. Split related records by group."
                        )
                t = perf_counter()
                x, z, y, test = candidate(a, b, cfg, mode, plan)
                mid = perf_counter()
                model = estimator(options.model, cls, cfg.seed).fit(x, y)
                stop = perf_counter()
                values, extra = scores(test, model.predict(z), model, z, cls)
                folds.append(
                    dict(
                        fold=i + 1,
                        train=len(y),
                        validation=len(test),
                        features=x.shape[1],
                        preprocessSeconds=mid - t,
                        fitSeconds=stop - mid,
                        metrics=values,
                        **extra,
                    )
                )
            summary = {}
            for key in folds[0]["metrics"]:
                vals = [
                    f["metrics"][key] for f in folds if f["metrics"][key] is not None
                ]
                summary[key] = (
                    dict(mean=float(np.mean(vals)), sd=float(np.std(vals)), n=len(vals))
                    if vals
                    else None
                )
            results.append(dict(strategy=mode, folds=folds, summary=summary))
    for result in results:
        for key, item in result["summary"].items():
            base = results[0]["summary"][key]
            if item and base:
                item["delta"] = item["mean"] - base["mean"]
    return dict(
        results=results,
        model=options.model,
        seconds=perf_counter() - start,
        note="Paired training folds only. Mean fill and capped one-hot baseline. Selected steps precede baseline completion. Recommended comparator uses median and standardization. Exploratory comparisons cannot establish causation.",
    )
