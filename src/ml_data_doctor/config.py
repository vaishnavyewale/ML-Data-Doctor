"""Validated per-process resource budgets."""

import os


def limit(key: str, default: int) -> int:
    value = int(os.getenv("DOCTOR_" + key, str(default)))
    if value < 1:
        raise ValueError(f"Invalid resource limit {key}")
    return value


MAX_BYTES = limit("MAX_BYTES", 5242880)
TTL = limit("TTL", 1800)
MAX_CELLS = limit("MAX_CELLS", 500000)
MAX_COLUMNS = limit("MAX_COLUMNS", 100)
MAX_ROWS = limit("MAX_ROWS", 50000)
MAX_OUTPUT = limit("MAX_OUTPUT", 1500000)
MAX_SESSIONS = limit("MAX_SESSIONS", 6)
MAX_EXPANDED = limit("MAX_EXPANDED", 20000000)
MAX_PARSED = limit("MAX_PARSED", 40000000)
MAX_SECONDS = limit("MAX_SECONDS", 90)
