"""Deterministic synthetic CSV inputs shared by regression tests and the public demo."""

import pandas as pd


def employees():
    rows = [
        [
            f"{i:05d}",
            20 + i % 36,
            "Sales" if i % 2 else "Support",
            950000 if i == 97 else 50000 + 500 * i,
            i % 9,
            "Pune",
            "yes" if i % 3 else "no",
        ]
        for i in range(98)
    ]
    for i in range(6):
        rows[i][1] = None
    return (
        pd.DataFrame(
            rows + rows[6:8],
            columns=["employee_id", "age", "team", "salary", "years", "city", "active"],
        )
        .to_csv(index=False)
        .encode()
    )


def commerce():
    rows = [
        [
            f"ORD-{i:04}",
            ["Home", "Books", "Sports", "books "][i % 4],
            1 + i % 5,
            None if i % 13 == 0 else round(9.99 + i * 0.85, 2),
            ["Web", "Store"][i % 2],
        ]
        for i in range(80)
    ]
    return (
        pd.DataFrame(
            rows,
            columns=["order_id", "department", "quantity", "unit_price", "channel"],
        )
        .to_csv(index=False)
        .encode()
    )


def students():
    rows = [
        [
            f"S-{i:04}",
            i % 16,
            None if i % 11 == 0 else 70 + i % 31,
            "Group " + str(i % 3 + 1),
            42 + (i * 7) % 56,
        ]
        for i in range(90)
    ]
    return (
        pd.DataFrame(
            rows,
            columns=["student_id", "study_hours", "attendance", "class_group", "score"],
        )
        .to_csv(index=False)
        .encode()
    )
