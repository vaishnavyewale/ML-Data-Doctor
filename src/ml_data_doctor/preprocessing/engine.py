"""Ordered, auditable sklearn transformations. Keep row filters outside Pipeline."""

from typing import Literal

import numpy as np
import pandas as pd
from pydantic import BaseModel, ConfigDict, Field
from sklearn.base import BaseEstimator, TransformerMixin
from sklearn.model_selection import GroupShuffleSplit, train_test_split
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import (
    MinMaxScaler,
    OneHotEncoder,
    PowerTransformer,
    RobustScaler,
    StandardScaler,
)

from ..config import MAX_OUTPUT
from ..detectors.checks import fences
from ..profiler.upload import infer
from ..roles import identifiers


class Settings(BaseModel):
    model_config = ConfigDict(extra="forbid")
    task: Literal["explore", "classification", "regression"] = "explore"
    target: str | None = None
    holdout: float = Field(default=0, ge=0, le=0.5)
    group: str | None = None
    time: str | None = None
    unavailable: tuple[str, ...] = ()
    identifiers: tuple[str, ...] = ()
    feature_overrides: tuple[str, ...] = ()
    text: tuple[str, ...] = ()
    availability_confirmed: bool = False
    family: Literal["linear", "tree", "unknown"] = "unknown"
    objective: str = Field(default="", max_length=300)
    weights: dict[str, float] = Field(default_factory=dict)
    percentiles: tuple[float, ...] = (0.05, 0.95)
    method: Literal["iqr", "z", "mad", "isolation", "lof"] = "iqr"
    threshold: float = Field(default=3.5, gt=0, le=20)
    exclude_missing_target: bool = False
    deduplicate_before_split: bool = False
    shuffle: bool = True
    stratify: bool = True
    seed: int = Field(default=42, ge=0, le=2147483647)


class Operation(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True)
    action: Literal[
        "deduplicate",
        "numeric",
        "normalize",
        "median",
        "mode",
        "clip",
        "scale",
        "onehot",
        "drop",
        "indicator",
        "mean",
        "minmax",
        "robust",
        "frequency",
        "log",
        "power",
        "rare",
        "constant",
        "ordinal",
    ]
    column: str | None = None
    value: str | None = Field(default=None, max_length=500)


class Plan(BaseModel):
    model_config = ConfigDict(extra="forbid")
    steps: list[Operation] = Field(max_length=100)


def split(df: pd.DataFrame, cfg: Settings) -> tuple:
    if cfg.task == "explore":
        if cfg.target is not None:
            raise ValueError("Exploration has no target.")
    elif cfg.target not in df or len(df.columns) < 2 or not cfg.holdout:
        raise ValueError("Select a target, one or more features and a holdout.")
    if cfg.group and cfg.time:
        raise ValueError("Use one split strategy per run.")
    roles = {
        c
        for c in (cfg.group, cfg.time, *cfg.identifiers, *cfg.unavailable, *cfg.text)
        if c
    }
    if roles - set(df) or cfg.target in roles:
        raise ValueError("Choose existing roles separate from the outcome.")
    if cfg.target:
        missing = df[cfg.target].isna()
        if missing.any() and not cfg.exclude_missing_target:
            raise ValueError(
                f"{int(missing.sum())} missing target values in {cfg.target}. Review and exclude unlabelled rows or choose another target."
            )
        df = df.loc[~missing]
        if cfg.deduplicate_before_split:
            df = df.drop_duplicates()
        if len(df) < 3:
            raise ValueError(
                "Too few labelled rows to split. Choose another target or use exploration."
            )
    if cfg.task == "classification" and df[cfg.target].nunique() < 2:
        raise ValueError("Classification requires two or more classes.")
    overrides = set(cfg.feature_overrides)
    if overrides - set(df) or overrides.intersection(
        (*cfg.identifiers, *cfg.unavailable, cfg.group, cfg.time)
    ):
        raise ValueError(
            "Choose existing features with no conflicting identifier or exclusion roles."
        )

    def typed(training, held):
        keys = identifiers(training, cfg)
        if cfg.target in keys:
            raise ValueError("Review identifier role before using this outcome.")
        return infer(
            training, held, (*cfg.text, *keys, *([cfg.group] if cfg.group else []))
        )

    if not cfg.holdout:
        return typed(df, None)
    try:
        if cfg.group:
            if df[cfg.group].isna().any():
                raise ValueError()
            a, b = next(
                GroupShuffleSplit(
                    n_splits=1, test_size=cfg.holdout, random_state=cfg.seed
                ).split(df, groups=df[cfg.group])
            )
            train, test = df.iloc[a], df.iloc[b]
        elif cfg.time:
            dates = pd.to_datetime(df[cfg.time], utc=True, errors="coerce")
            if dates.isna().any():
                raise ValueError()
            cutoff = dates.sort_values().iloc[-int(np.ceil(len(df) * cfg.holdout))]
            train, test = df.loc[dates < cutoff].sort_index(), df.loc[dates >= cutoff]
            train = train.loc[dates.loc[train.index].sort_values().index]
            if train.empty:
                raise ValueError()
        else:
            train, test = train_test_split(
                df,
                test_size=cfg.holdout,
                random_state=cfg.seed,
                shuffle=cfg.shuffle,
                stratify=df[cfg.target]
                if cfg.task == "classification" and cfg.stratify and cfg.shuffle
                else None,
            )
    except (ValueError, IndexError) as exc:
        raise ValueError(
            "Split failed. Check row count, dates, groups, class sizes and holdout fraction."
        ) from exc
    train, test = typed(train, test)
    if cfg.task == "regression" and not pd.api.types.is_numeric_dtype(
        train[cfg.target]
    ):
        raise ValueError("Use a finite numeric regression outcome.")
    if cfg.task == "classification" and (
        train[cfg.target].nunique() < 2
        or not set(test[cfg.target]) <= set(train[cfg.target])
    ):
        raise ValueError("Insufficient class support in training.")
    if cfg.task == "regression" and train[cfg.target].nunique() < 2:
        raise ValueError(
            "Regression needs varying training outcomes. Choose another target or split."
        )
    return train, test


class Schema(TransformerMixin, BaseEstimator):
    """Reject missing, unexpected, reordered or incompatible inference features."""

    def fit(self, X, y=None):
        self.columns_ = list(X)
        self.numeric_ = [pd.api.types.is_numeric_dtype(X[c]) for c in X]
        return self

    def transform(self, X):
        if list(X) != self.columns_ or self.numeric_ != [
            pd.api.types.is_numeric_dtype(X[c]) for c in X
        ]:
            raise ValueError("Feature names, order or types differ from training.")
        return X


class FeatureStep(TransformerMixin, BaseEstimator):
    """Learn parameters on one training feature and return a fresh DataFrame."""

    def __init__(self, op: Operation):
        self.op = op

    def fit(self, X, y=None):
        a, c = self.op.action, self.op.column
        if c not in X:
            raise ValueError("Choose an existing feature, never the target.")
        s = X[c]
        numeric = pd.api.types.is_numeric_dtype(s)
        if (
            a in ("clip", "scale", "median", "mean", "power", "robust", "minmax", "log")
            and not numeric
        ):
            raise ValueError(
                f"Invalid {a} on {c}: choose numeric data or convert verified measurements first."
            )
        if (
            a in ("normalize", "numeric", "onehot", "rare", "ordinal", "frequency")
            and numeric
        ):
            raise ValueError(f"Invalid {a} on {c}: choose a text column.")
        if a not in ("drop", "indicator") and not s.notna().any():
            raise ValueError("Cannot learn from an empty column.")
        self.parameter_ = None
        if a == "median":
            self.parameter_ = s.median()
        if a == "mode":
            self.parameter_ = s.mode().iloc[0]
        if a == "clip":
            self.parameter_ = fences(s)
            if (
                s.count() < 5
                or s.nunique() < 3
                or self.parameter_[0] >= self.parameter_[1]
            ):
                raise ValueError(
                    "Unsafe clipping for binary, small or zero-IQR features."
                )
            proposed = s.astype(float).clip(*self.parameter_)
            delta = (proposed - s).abs()
            changed = delta[delta > 0]
            self.clip_count_ = len(changed)
            self.examples_ = []
            for index in changed.nlargest(10).index:
                old, new = float(s.loc[index]), float(proposed.loc[index])
                self.examples_.append(
                    dict(
                        column=c,
                        row=str(index),
                        before=old,
                        after=new,
                        percent=100 * (new - old) / abs(old) if old else None,
                    )
                )
        if a == "mean":
            self.parameter_ = s.mean()
        if a == "constant":
            if not self.op.value:
                raise ValueError("Specify a fill value.")
            self.parameter_ = float(self.op.value) if numeric else self.op.value
            if numeric and not np.isfinite(self.parameter_):
                raise ValueError("Use a finite fill.")
        if a in ("scale", "robust", "minmax", "power"):
            self.parameter_ = {
                "scale": StandardScaler,
                "robust": RobustScaler,
                "minmax": MinMaxScaler,
                "power": PowerTransformer,
            }[a]().fit(X[[c]])
        if a in ("rare", "frequency"):
            self.parameter_ = s.value_counts(normalize=True).to_dict()
            if a == "rare" and "__OTHER__" in self.parameter_:
                raise ValueError("Reserved rare label present.")
        if a == "ordinal":
            levels = (self.op.value or "").split("|")
            if (
                any(not level.strip() for level in levels)
                or len(set(levels)) != len(levels)
                or not set(s.dropna()) <= set(levels)
            ):
                raise ValueError("List every level once, separated by |.")
            self.parameter_ = dict(zip(levels, range(len(levels))))
        if a == "onehot":
            if s.nunique() > 32 or s.isna().any():
                raise ValueError(
                    "One-hot requires complete training data and at most 32 labels."
                )
            self.parameter_ = OneHotEncoder(
                handle_unknown="ignore", sparse_output=False
            ).fit(X[[c]])
        return self

    def fit_transform(self, X, y=None, **params):
        result = self.fit(X, y).transform(X)
        name = self.op.column
        # Schema changes affect every output row. Count value edits only on training.
        if self.op.action in {"drop", "onehot", "indicator", "numeric"}:
            self.affected_ = len(X)
        else:
            a, b = X[name], result[name]
            self.affected_ = int(
                (~(a.eq(b).fillna(False) | (a.isna() & b.isna()))).sum()
            )
        return result

    def transform(self, X):
        a, c = self.op.action, self.op.column
        out = X.copy(deep=False)
        s = out[c]
        p = self.parameter_
        if a == "drop":
            return out.drop(columns=c)
        if a == "median":
            out[c] = s.astype(float).fillna(p)
        if a in ("mode", "constant", "mean"):
            out[c] = s.fillna(p)
        if a == "log":
            if (s.dropna() < 0).any():
                raise ValueError("Log1p requires nonnegative values here.")
            out[c] = np.log1p(s)
        if a in ("frequency", "ordinal"):
            out[c] = (
                s.map(p)
                .fillna(0 if a == "frequency" else -1)
                .where(s.notna())
                .astype(float)
            )
        if a == "rare":
            out[c] = s.where(s.isna() | (s.map(p).fillna(0) >= 0.01), "__OTHER__")
        if a == "clip":
            out[c] = s.astype(float).clip(*p)
        if a in ("scale", "robust", "minmax", "power"):
            out[c] = p.transform(X[[c]]).ravel()
        if a == "normalize":
            out[c] = s.str.strip().str.casefold()
        if a == "numeric":
            tokens = s.dropna().astype("string").str.strip()
            mantissas = (
                tokens.str.split("[eE]", n=1).str[0].str.replace(".", "", regex=False)
            )
            if mantissas.str.lstrip("+-0").str.len().gt(15).any():
                raise ValueError("Use text to preserve long numeric values.")
            values = pd.to_numeric(s, errors="coerce")
            if (
                values.isna().sum() != s.isna().sum()
                or (values.dropna().abs() > 1e100).any()
            ):
                raise ValueError(
                    "Conversion would lose values or exceed numeric limits."
                )
            out[c] = values.astype(float)
        if a == "indicator":
            out.insert(len(out.columns), c + "__missing", s.isna().astype(int))
        if a == "onehot":
            names = [f"{c}__{i}" for i in range(len(p.categories_[0]))]
            if len(X) * (len(X.columns) - 1 + len(names)) > MAX_OUTPUT:
                raise ValueError("Expansion exceeds output budget.")
            if set(names) & set(X.columns):
                raise ValueError("Generated name conflict.")
            values = pd.DataFrame(
                p.transform(X[[c]].fillna(str(p.categories_[0][0]))),
                index=X.index,
                columns=names,
            )
            values.loc[s.isna()] = 0
            out = pd.concat([out.drop(columns=c), values], axis=1)
        if (
            c in out
            and pd.api.types.is_numeric_dtype(out[c])
            and not np.isfinite(out[c].dropna()).all()
        ):
            raise ValueError("Nonfinite output.")
        if out.size > MAX_OUTPUT or len(out.columns) > 150:
            raise ValueError("Output exceeds feature budget.")
        return out


def execute(
    train: pd.DataFrame, test: pd.DataFrame | None, cfg: Settings, plan: Plan
) -> tuple:
    """Fit exclusively on train. Preserve the outcome and held-out row order."""
    keys = identifiers(train, cfg)
    steps = plan.steps
    for op in steps:
        prefix = f"Invalid {op.action} on {op.column or 'rows'}: "
        if cfg.target and op.column == cfg.target:
            raise ValueError(
                prefix
                + "the prediction target has a protected role. Remove this feature step."
            )
        if op.column is not None and op.column in keys | set(cfg.unavailable) | {
            cfg.group,
            cfg.time,
            cfg.target,
        }:
            raise ValueError(
                prefix
                + "protected role. Keep unchanged or review roles before analysis."
            )
        if op.action != "deduplicate" and op.column not in train:
            raise ValueError(prefix + "select an existing feature.")

    seen = set()
    for step in steps:
        key = (step.action, step.column)
        if key in seen:
            raise ValueError(
                f"Invalid {step.action} on {step.column or 'rows'}: remove the repeated operation."
            )
        seen.add(key)
    if steps and steps[0].action == "deduplicate" and steps[0].column is None:
        train = train.drop_duplicates()
        steps = steps[1:]
    if any(
        op.action == "deduplicate" or op.column not in train or op.column == cfg.target
        for op in steps
    ):
        raise ValueError(
            "Deduplicate first without a column. Other steps require original feature names."
        )
    for i, op in enumerate(steps):
        others = [s.action for s in steps[:i] if s.column == op.column]
        if op.action in {"minmax", "scale", "robust"} and set(others) & {
            "minmax",
            "scale",
            "robust",
        }:
            raise ValueError(f"Invalid {op.action} on {op.column}: choose one scaler.")
        if (op.action == "drop" and others) or "drop" in others or "onehot" in others:
            raise ValueError(
                f"Invalid {op.action} on {op.column}: remove competing steps before dropping or expanding a feature."
            )
        if op.action in ("median", "mean", "mode", "constant", "indicator") and set(
            others
        ) & {"median", "mode", "mean", "constant"}:
            raise ValueError(
                f"Invalid {op.action} on {op.column}: add missing flags before one fill operation."
            )
    target = [cfg.target] if cfg.target else []
    model = Pipeline(
        [("schema", Schema())]
        + [(str(i), FeatureStep(op)) for i, op in enumerate(steps)]
    )
    features = model.fit_transform(train.drop(columns=target))

    def attach(x, frame):
        if x.empty or set(target) & set(x.columns) or not x.index.equals(frame.index):
            raise ValueError(
                "Keep features, original row alignment and distinct target."
            )
        return pd.concat([x, frame[target]], axis=1) if target else x

    result = attach(features, train)
    other = (
        attach(model.transform(test.drop(columns=target)), test)
        if test is not None
        else None
    )
    return result, other, model
