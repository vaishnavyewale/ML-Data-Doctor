# Release log
Branch main, baseline 910c5c2. Phase 1 complete. Fetch matched remote. 23 Python and 2 browser tests passed. Phase 2?3 in progress. See docs/INITIAL_AUDIT.md for defects and IMPLEMENTATION_PLAN.md for sequencing. Docker runtime verification blocked by absence of CLI. No deployment authorized.

## Core milestone after 72e7586
35 tests passed with training schema inference, strict CSV, precision, binary clipping guard, extended estimators, role-aware splits and readiness analysis. PyArrow 27 was blocked on Windows, version 20 loads. No system changes. Next verify experiments, contracts, version storage and UI.

## Storage and experiments after d759d55
55 Python tests passed, 89% statement coverage. Includes SQL ownership, CAS conflicts, local job outcomes, migration check, standalone source refit and spreadsheet-safe export. CPU folds, drift and contracts verified on synthetic examples. PostgreSQL driver changed to pg8000 after Windows blocked the binary alternative. Next browser integration, Compose/CI, docs and reruns. Redis, PostgreSQL, object service and Docker unverified.
