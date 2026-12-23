"""Resource budgets for one local worker."""

import os

MAX_BYTES = int(os.getenv("DOCTOR_MAX_BYTES", "5242880"))
TTL = int(os.getenv("DOCTOR_TTL", "1800"))
MAX_CELLS = 500000
MAX_COLUMNS = 100
MAX_ROWS = 50000
MAX_OUTPUT = 1500000
MAX_SESSIONS = 6
