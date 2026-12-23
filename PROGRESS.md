# Development checkpoint · 23 December 2026

## State and scope
Paused by owner during phase 15 browser integration and phase 18 dependency review. Branch main. Last implementation commit 609b5d3. Baseline and last fetched origin/main 910c5c2. No push or deployment in this session. Run git log -1 --oneline for the checkpoint commit. Keep all pending edits. The expanded application is not cleared for production.

## Completed work and file navigation
- 72e7586 established IMPLEMENTATION_PLAN.md, docs/INITIAL_AUDIT.md, docs/ARCHITECTURE_DECISIONS.md and requirements tracking.
- 6b5fbdc changed src/ml_data_doctor/profiler/{upload,report,advanced}.py, detectors/checks.py, validation/{compare,readiness}.py, preprocessing/engine.py, config.py and dependency files. Strict CSV, workbook and Parquet parsing, training-only inference, invalid outcome rejection, inference schema gate, precision preservation, guarded clipping, advanced statistics, anomaly checks, group/time partitions and extended transforms.
- d759d55 added evaluation.py, contracts.py, drift.py and tests/test_analysis.py. CPU training-fold comparisons for eight estimator types, drift effects and tests, editable JSON/YAML rules and CLI.
- ad9ebed added accounts.py, database.py, library.py, storage.py, versions.py, exports.py, operations.py, jobs.py, migrations/, alembic.ini and updated api.py and replay.py. Opt-in local accounts with SQL metadata and separate blobs, branch restoration, guarded revisions, portable export, local background tasks, monitoring endpoints. See tests/test_platform.py, test_integrity.py and conftest.py.
- 609b5d3 integrated frontend/{main,Profile,Library,Lab}.tsx, client.ts, style.css, package files, TypeScript and Playwright config, platform.spec.ts and summary.test.tsx. Added library, import settings, readiness, table paging, versions, experiments, drift, contracts, job controls and themes. Backend integration and typing edits in api, database, evaluation, operations, preprocessing/engine, profiler/report, replay, validation/readiness and versions.
- Exact inventory available with git diff --name-status 910c5c2 HEAD and git status --short. See docs/REQUIREMENTS_MATRIX.md for per-phase status.

## Test evidence
- Baseline 23 pytest, two Chromium scenarios. Then 35 integrity checks, 49 with analytics, 55 passed in 18.95 s with 89% statement coverage across ml_data_doctor at the backend milestone. This preceded final UI integration and typing edits.
- Temporary SQLite Alembic upgrade head and check passed. Local account isolation, stale writes, job states, drift, contracts and extracted bundle refit verified. Export subprocess reused existing environment.
- Vitest component test passed. Frontend production build and TS passed. Biome reported 27 style suggestions, zero errors. Three Chromium workflows passed in 34.9 s after responsive changes. Inspected desktop, tablet and mobile screenshots. Ruff passed and mypy reported no issues in 30 source files using --ignore-missing-imports --follow-imports=silent. No full rerun after the last typing edits.
- npm audit reported zero vulnerabilities. Python audit flagged PyArrow 20 and Pillow 13. No clean audit claimed.

## Issues and pending work
- Docker unavailable. Only SQLite, local files and in-process jobs exercised. PostgreSQL via pg8000, S3 adapter, Redis/RQ, Grafana, live Ollama and hosted behavior unverified. Windows blocked compiled psycopg and Arrow 27. Do not change security settings.
- UI workflow is broader but still needs accessibility and failure-state review. Check active vs draft readiness, stale results, schema coercion at inference, grouped and time leakage, cross-dataset retention and cancellation. Local timeouts are cooperative. No completed production resource or concurrency validation.
- Remaining phases include configuration for Compose, worker and dashboards, performance benchmarks, CI, scripts, dependency locking, updated guides and learning chapters, release review, scorecard, report, handoff and publication. Current README and original spec describe earlier behavior. Local mode uses .doctor/ for saved data. Never commit it.

## Exact next steps
1. Check git status -sb and git log -6 --oneline. Resolve the dependency status below before additional development. Run .\.venv\Scripts\python.exe -m pip check and .\.venv\Scripts\python.exe -m pip_audit --local. Reassess Pillow without suppressing warnings.
2. Run .\.venv\Scripts\python.exe -m pytest -q --cov=ml_data_doctor --cov-report=term-missing with local loopback enabled. Run Ruff and mypy as above. In frontend run npm.cmd run lint, npm.cmd run unit, npm.cmd run build and npm.cmd test. Review any failures before continuing.
3. Review version consistency, job/ownership lifecycle, validation and export edge cases. Then resume remaining operations, CI and documentation phases using the requirements matrix. Do not publish until verified and requested to resume.

## Dependency checkpoint
PyArrow 23.0.1 installed, pinned in requirements.txt and passed import and a two-row Parquet smoke test. psutil 7.2.2 installed locally for later measurements only. Pillow remained 13.0.0. Full audit and full test rerun after the upgrade still pending.


DEP-02 | Verified locally. Resumed 4aca0db with 55 backend tests passing (89% statements), 3 browser and 1 component tests passing, build, Ruff and mypy successful. Replaced ReportLab with pypdf in exports.py. tests/test_reports.py passed separately. pip check, pip-audit and npm audit clean on installed environments. Universal lock installation pending CI.


ENV-03 / PDF-12 / ML-07 | Verified on Windows. Original .venv preserved. External ~/.venvs/ml-data-doctor uses requirements-dev.lock, ignored VS Code interpreter setting and Playwright external test paths. 60 tests passed with 89% statement coverage, 1 component and 3 browser passes, production build passed. Synthetic API reports rendered independently (1 quality, 2 readiness, 4 drift, 13 evaluation pages). Corrected stream typing, mypy passed. Four tests reject derived features from excluded roles. Next verify service diagnostics and Compose.


OPS-19 / CI-23 | In progress. Compose, worker, Grafana provisioning, smoke script and verify.yml added. YAML and dashboard JSON parsed, metrics gating tested. 61 backend tests passed (89%), Ruff, pip check and pip-audit passed. Docker CLI unavailable here. Service runtime, Linux migration and remote CI remain unverified.
