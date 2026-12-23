# Release checkpoint by request section
Status covers each whole phase. Listed test evidence applies only to exercised paths. Paths for Python files are relative to src/ml_data_doctor. See PROGRESS.md for run boundaries and docs/INITIAL_AUDIT.md for baseline.

|ID|Requirement|Status|Implementation and docs|Verification|Remaining limitations|
|---|---|---|---|---|---|
|00–01|Preserve work and audit|Verified|INITIAL_AUDIT.md, IMPLEMENTATION_PLAN.md|Clean 910c5c2 baseline, 23 pytest and 2 Playwright passed|Local scope|
|02|Modular architecture|In progress|ARCHITECTURE_DECISIONS.md, api.py, library.py, database.py|Local HTTP journeys passed|Compose and route separation pending|
|03|Ingestion, storage, search|In progress|profiler/upload.py, storage.py, accounts.py|test_integrity, test_analysis, test_platform|Resource enforcement and remote adapter verification|
|04–05|Profiles and detection|In progress|profiler/advanced.py, detectors/checks.py|test_analysis, test_engine|Semantic types, richer evidence and detector coverage|
|06–07|Readiness and leakage|In progress|validation/, preprocessing/engine.py|test_analysis, test_integrity|Upstream provenance, more scoring and temporal tests|
|08–09|Recommendations and transformations|In progress|recommendations/, preprocessing/engine.py|test_integrity, workflow.spec.ts|Conflict handling, recommendation benchmark, additional techniques|
|10|Version recipes and branches|In progress|versions.py, library.py|test_platform, platform.spec.ts|Retirement, concurrent and failure review|
|11|Model comparisons|In progress|evaluation.py|Eight model cases, group and time tests|Hard limits and richer candidate selection|
|12|Reproducible downloads|In progress|exports.py, replay.py|test_platform refit from ZIP and PDFs|Fresh dependency install, report presentation, large exports|
|13|Drift|In progress|drift.py|Synthetic changes and browser drift|Scheduled checks and saved summaries|
|14|Contracts|In progress|contracts.py|test_analysis, test_platform CLI and API|Contract history UX and additional validation|
|15|Dashboard|In progress|frontend/main.tsx, Lab.tsx, Library.tsx|3 Chromium scenarios and component test|Accessibility, visual refinements, other browsers|
|16|Users, SQL, migration|In progress|accounts.py, database.py, migrations/|SQLite migration, ownership and conflict tests|PostgreSQL, S3 and retention review|
|17|Jobs|In progress|jobs.py|Local completion, failure and cancellation|Redis/RQ, retry, hard cancellation and exports|
|18|Defensive controls|In progress|api.py, storage.py, accounts.py|test_safety, test_platform, dependency audit|Resolve advisories and review production isolation|
|19|Operations|In progress|operations.py|Local health tests|Dashboards, worker metrics and recovery drills|
|20|Expanded benchmarks|Not started|Legacy benchmark.py|Baseline only|Stage costs, RSS, queue and before/after|
|21|Tests|In progress|tests/, frontend/*.spec.ts, summary.test.tsx|55 pytest, 89% statement coverage at backend milestone|Full final rerun, concurrent and infrastructure checks|
|22|Compose and scripts|Blocked|Legacy Dockerfile|Docker CLI unavailable|Configuration work feasible, runtime blocked|
|23|CI and gated deployment|Not started|No tracked workflow|None|Add workflows without automatic deployment|
|24–26|Repository and learning documentation|In progress|Existing README and docs, this matrix|Baseline guides only|Synchronize expanded scope and chapters|
|27|GitHub|In progress|main, local commits|Fetch matched baseline|Push paused at owner request|
|28–29|Independent release review and scorecard|Not started|Pending|None|Complete after integration|
|30|Recovery log|Implemented|PROGRESS.md, this file|Local checkpoint|Update at each milestone|
|31|Final delivery|Not started|Pending|None|Final report and tutor handoff|


DEP-02 | Verified locally. Resumed 4aca0db with 55 backend tests passing (89% statements), 3 browser and 1 component tests passing, build, Ruff and mypy successful. Replaced ReportLab with pypdf in exports.py. tests/test_reports.py passed separately. pip check, pip-audit and npm audit clean on installed environments. Universal lock installation pending CI.


ENV-03 / PDF-12 / ML-07 | Verified on Windows. Original .venv preserved. External ~/.venvs/ml-data-doctor uses requirements-dev.lock, ignored VS Code interpreter setting and Playwright external test paths. 60 tests passed with 89% statement coverage, 1 component and 3 browser passes, production build passed. Synthetic API reports rendered independently (1 quality, 2 readiness, 4 drift, 13 evaluation pages). Corrected stream typing, mypy passed. Four tests reject derived features from excluded roles. Next verify service diagnostics and Compose.


OPS-19 / CI-23 | In progress. Compose, worker, Grafana provisioning, smoke script and verify.yml added. YAML and dashboard JSON parsed, metrics gating tested. 61 backend tests passed (89%), Ruff, pip check and pip-audit passed. Docker CLI unavailable here. Service runtime, Linux migration and remote CI remain unverified.
