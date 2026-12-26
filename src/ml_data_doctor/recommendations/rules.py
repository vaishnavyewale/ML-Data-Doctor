"""Evidence, suggested response and cost shown together."""

RULES = {
    "missing": (
        "Inspect why values are absent. Median resists skew, mode preserves existing labels.",
        "Filling reduces variation and can hide informative absence.",
    ),
    "empty": (
        "Review source collection or drop this feature. Nothing can be estimated.",
        "Future batches may contain values.",
    ),
    "constant": (
        "Consider dropping a feature without variation.",
        "It may vary in future data.",
    ),
    "duplicates": (
        "Verify repeated observations before removing exact copies.",
        "Repeated events may be legitimate. Removing rows changes their weight.",
    ),
    "outliers": (
        "Review observations outside the 1.5 IQR fences. Clip only if justified.",
        "Valid extremes may carry useful signal.",
    ),
    "numeric text": (
        "Check separators and units before numeric conversion.",
        "Conversion can lose leading zeros. Invalid tokens block conversion.",
    ),
    "high cardinality": (
        "Check for identifiers before encoding. Consider excluding identifiers.",
        "Dropping can lose group information. Wide encodings can overfit.",
    ),
    "inconsistent labels": (
        "Review case and surrounding whitespace. Normalize equivalent labels.",
        "Case may distinguish different entities.",
    ),
    "imbalance": (
        "Majority exceeds 80%. Compare per-class recall and macro F1.",
        "Reweighting can reduce precision. No automatic resampling.",
    ),
    "target copy": (
        "Values match the target. Check availability at inference and consider dropping.",
        "Equality on small samples may be coincidental.",
    ),
    "split overlap": (
        "Identical records cross the split. Rebuild groups upstream before evaluation.",
        "Scores may be optimistic.",
    ),
    "target missing": (
        "Resolve missing outcomes at source before supervised training.",
        "Guessing labels can bias evaluation.",
    ),
    "single class": (
        "Training needs more outcome classes.",
        "A single class cannot demonstrate discrimination.",
    ),
    "invalid regression": (
        "Choose a numeric outcome for regression.",
        "Text labels may require classification instead.",
    ),
}


def finding(
    kind: str, count: int, column: str | None = None, action: str | None = None
) -> dict:
    reason, cost = RULES[kind]
    if kind == "missing" and action == "mode":
        reason = "Review missing categories. Filling with the most common label preserves the existing vocabulary."
        cost = (
            "This can overrepresent a common category and hide why a value was missing."
        )
    elif kind == "missing" and action == "median":
        reason = "Check why numbers are missing. The median is less sensitive to extreme values."
    return dict(
        kind=kind,
        count=int(count),
        column=column,
        action=action,
        reason=reason,
        cost=cost,
    )
