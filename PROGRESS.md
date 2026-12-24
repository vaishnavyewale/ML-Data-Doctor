# Development checkpoint

## Local review candidate after ff0c787

No publication or push. Keep the existing exploration stack stopped. Preserve the original unstaged Lab, main and Playwright changes, owner pause notes and untracked documents. No host package changes.

- Reused reviewff0c787 for the interrupted drill. 0a4030a adds source receipts, scoped post-commit deletion, task starts and safe retry. 323e150, 64e9fb3 and ea2dd7d add original-based objective changes, grouped evidence, plan editing, comparisons, task details and static sample fixes.
- 5e2db2a passed a clean archive installation and setup, migration check, loopback bindings, UID 1000, Grafana health, log pattern check, queued restart, CSV/PDF and the independent two-worker drill. The final batch varies four plans on one immutable split. The earlier seed-changing test correctly failed. Independent Moto restore is separate from durable provider verification.
- scripts/test.ps1 passed 93 backend tests at 88.46%, one component test, production build and five Chromium journeys. Ruff, formatting, mypy, pip check and demo type checks passed. ff7c19a consolidates remaining identifier evidence found during screenshot review.
- The clean ff7c19a image ml-data-doctor:reviewff7c19a passed the install, migration, safety, queue and export smoke checks. Five Chromium journeys passed against its extracted UI. Restart with -NoBuild preserved settings. All readiness checks and the six-panel dashboard passed. No generated passwords appeared in the inspected API or worker logs. Test stacks stopped. No existing volumes touched.
- Static build passed three sample journeys and nine downloads. Local screenshots under %TEMP%/doctor-tests-e8aba72a-4bc3-4a67-a053-a5aa796cd499 and %TEMP%/doctor-static-2m7JFD. Demo output under %TEMP%/doctor-public-f17336c5-c560-484f-911a-c59fe38a3699 is disposable. No public deployment.
- Next step is owner product review on the committed candidate with synthetic data. See README and docs/REQUIREMENTS_MATRIX.md for setup and remaining gates. Resolve local benchmark, browser/accessibility and review gaps, then recheck dependencies and CI on the intended revision when authorized. Provider durability and multi-host behavior remain unverified. Earlier pause notes below are historical.

## 2026-12-24 release review from 57704bc

Local candidate only. Recovery drill and runbook in scripts/recovery_drill.py and docs/RECOVERY.md. PostgreSQL restore, byte comparison, replay, Alembic check, three dependency outages, RQ kill after claim, duplicate submission, expiry, manual retry and object removal passed. The 15-second drill caught an invalid 30-second experiment default. Failed payload validation now terminates the job. Moto is memory-backed and was paused to simulate an outage. Redis recovery included a worker restart.

The external Python 3.13 environment passed pip check, Ruff lint and format (48 files), mypy (32 source files), and scripts/test.ps1 stages with loopback access and process-only execution policy. 72 backend tests passed at 88.83%, frontend lint completed with diagnostics, one component test, production build and three Chromium journeys passed including a downloaded PDF after reopening. PowerShell output filters returned nonzero on stderr diagnostics despite success summaries. Native exit codes were not separately captured. Sandbox pytest stalled and was stopped. Tests included pre-existing frontend edits that remain uncommitted.

Next review the outstanding matrix rows, particularly cross-store deletion consistency, a durable provider restore, concurrent operation and a clean checkout of the intended UI changes. No dependency changes, release tag or push. Retain the external interpreter and original ignored environment.

## Historical baseline at 57704bc

Roadmap step 6, local infrastructure integration complete. Branch main, resumed from 1a9d6a2. Use git log -1 --oneline for the latest checkpoint. The development pause is lifted. The older notes below are historical. Use the external Python interpreter at $HOME/.venvs/ml-data-doctor/Scripts/python.exe. Preserve the original .venv. Dependency and environment changes require explicit approval.

- Completed local work includes reproducible stage timings, independent detector measurement and isolated FastAPI and thread queue timings. See benchmarks/, scripts/benchmark.ps1, tests/test_benchmark.py and docs/PERFORMANCE.md. Training conversions are reused and identifier-like holdout values fail explicitly in profiler/upload.py, covered by tests/test_inference.py.
- Full regression run on the working tree including pending UI changes passed 66 backend tests (88.88% statements), 1 frontend component test and 3 Chromium workflows. Production build, mypy, Ruff lint and formatting passed. Frontend lint exited successfully with 28 informational diagnostics.
- PDF stability checked with test_reports and test_platform::test_roundtrip. Both passed. They cover pagination, report headers, chart drawing commands, ZIP refitting and replay.
- Windows execution policy blocked the .ps1 wrapper. Run the direct Python commands in README.md. Restricted event-loop initialization stalled two benchmark attempts. Both were stopped. Approved local execution succeeded. The benchmark now has a per-size watchdog.
- Compose config, build, Alembic migration and schema check, container pip check, registered account, approval and version replay passed. A queued job survived a graceful Redis and PostgreSQL restart. RQ completed profile and preprocessing jobs. CSV and PDF checks passed. Grafana returned six panels and a live Prometheus target. See docs/DEPLOYMENT.md and scripts/stack_smoke.py. Two restart runs passed. Final cleanup left two synthetic accounts, zero datasets, zero jobs and zero source blobs. Verification containers were shut down with five named volumes preserved. The verification workflow includes the restart test. Next verify backup restoration and interrupted job recovery. External object storage and remote CI remain unverified. No push or public deployment.

## Historical checkpoint at 4aca0db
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
