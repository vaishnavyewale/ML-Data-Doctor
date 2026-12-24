"""Infer key roles from training evidence only. Never use uniqueness alone."""

import re

import pandas as pd

KEY = re.compile(
    r"(?:^|_)(?:id|uuid|identifier|postcode|zip|zipcode|postal_code|pin_code|roll_no|roll_number|account_number|account_no)$"
)
COMPACT = re.compile(
    r"(?:employee|customer|user|student|account|order|member|product|patient|client|transaction)id$"
)


def identifiers(train, cfg):
    protected = set(cfg.identifiers)
    for c in train:
        if c in cfg.feature_overrides:
            continue
        name = re.sub("[^a-z0-9]+", "_", c.lower()).strip("_")
        if KEY.search(name) or COMPACT.fullmatch(name):
            protected.add(c)
            continue
        if pd.api.types.is_numeric_dtype(train[c]):
            continue
        values = train[c].dropna().astype("string").str.strip()
        if values.str.fullmatch(r"[+-]?0[0-9]+").any() or (
            len(values) >= 5
            and values.nunique() >= len(values) * 0.7
            and values.str.fullmatch(r"[A-Za-z]{1,8}[-_]?[0-9]{3,}").mean() >= 0.9
        ):
            protected.add(c)
    return protected


def excluded(train, cfg):
    return (
        identifiers(train, cfg)
        | set(cfg.unavailable)
        | {cfg.group, cfg.time, cfg.target}
    )
