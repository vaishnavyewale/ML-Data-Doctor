"""Ordered, auditable sklearn transformations. Keep row filters outside Pipeline."""

from typing import Literal

import pandas as pd
from pydantic import BaseModel, ConfigDict, Field
from sklearn.base import BaseEstimator, TransformerMixin
from sklearn.model_selection import train_test_split
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler

from ..config import MAX_OUTPUT
from ..detectors.checks import fences


class Settings(BaseModel):
    model_config = ConfigDict(extra="forbid")
    task: Literal["explore", "classification", "regression"] = "explore"
    target: str | None = None
    holdout: float = Field(default=0, ge=0, le=0.5)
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
    ]
    column: str | None = None


class Plan(BaseModel):
    model_config = ConfigDict(extra="forbid")
    steps: list[Operation] = Field(max_length=100)


def split(df: pd.DataFrame, cfg: Settings) -> tuple:
    if cfg.task == "explore":
        if cfg.target is not None:
            raise ValueError("Exploration has no target.")
    elif cfg.target not in df or len(df.columns) < 2 or not cfg.holdout:
        raise ValueError("Select a target, one or more features and a holdout.")
    if not cfg.holdout:
        return df, None
    try:
        return tuple(
            train_test_split(
                df,
                test_size=cfg.holdout,
                random_state=cfg.seed,
                stratify=df[cfg.target]
                if cfg.task == "classification" and df[cfg.target].notna().all()
                else None,
            )
        )
    except ValueError as e:
        raise ValueError(
            "Split failed. Check row count, class sizes and holdout fraction."
        ) from e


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
        if a in ("clip", "scale", "median") and not numeric:
            raise ValueError("This step requires numeric data.")
        if a in ("normalize", "numeric", "onehot") and numeric:
            raise ValueError("This step requires text.")
        if a not in ("drop", "indicator") and not s.notna().any():
            raise ValueError("Cannot learn from an empty column.")
        self.parameter_ = None
        if a == "median":
            self.parameter_ = s.median()
        if a == "mode":
            self.parameter_ = s.mode().iloc[0]
        if a == "clip":
            self.parameter_ = fences(s)
        if a == "scale":
            self.parameter_ = StandardScaler().fit(X[[c]])
        if a == "onehot":
            if s.nunique() > 32 or s.isna().any():
                raise ValueError(
                    "One-hot requires complete training data and at most 32 labels."
                )
            self.parameter_ = OneHotEncoder(
                handle_unknown="ignore", sparse_output=False
            ).fit(X[[c]])
        return self

    def transform(self, X):
        a, c = self.op.action, self.op.column
        out = X.copy()
        s = out[c]
        p = self.parameter_
        if a == "drop":
            return out.drop(columns=c)
        if a == "median":
            out[c] = s.astype(float).fillna(p)
        if a == "mode":
            out[c] = s.fillna(p)
        if a == "clip":
            out[c] = s.astype(float).clip(*p)
        if a == "scale":
            out[c] = p.transform(X[[c]]).ravel()
        if a == "normalize":
            out[c] = s.str.strip().str.casefold()
        if a == "numeric":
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
            if set(names) & set(X.columns):
                raise ValueError("Generated name conflict.")
            values = pd.DataFrame(
                p.transform(X[[c]].fillna(str(p.categories_[0][0]))),
                index=X.index,
                columns=names,
            )
            values.loc[s.isna()] = 0
            out = pd.concat([out.drop(columns=c), values], axis=1)
        if out.size > MAX_OUTPUT or len(out.columns) > 150:
            raise ValueError("Output exceeds feature budget.")
        return out


def execute(
    train: pd.DataFrame, test: pd.DataFrame | None, cfg: Settings, plan: Plan
) -> tuple:
    """Fit exclusively on train. Preserve the outcome and held-out row order."""
    steps = plan.steps
    if len(set(steps)) != len(steps):
        raise ValueError("Repeated operation.")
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
    target = [cfg.target] if cfg.target else []
    model = Pipeline(
        [(str(i), FeatureStep(op)) for i, op in enumerate(steps)]
        or [("identity", "passthrough")]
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
