# Release checkpoint by request section
Status covers each whole phase. Listed test evidence applies only to exercised paths. Paths for Python files are relative to src/ml_data_doctor. See PROGRESS.md for run boundaries and docs/INITIAL_AUDIT.md for baseline.

|ID|Requirement|Status|Implementation and docs|Verification|Remaining limitations|
|---|---|---|---|---|---|
|00–01|Preserve work and audit|Verified|INITIAL_AUDIT.md, IMPLEMENTATION_PLAN.md|Clean 910c5c2 baseline, 23 pytest and 2 Playwright passed|Local scope|
|02|Modular architecture|In progress|ARCHITECTURE_DECISIONS.md, api.py, library.py, database.py|Local HTTP journeys passed|Route separation pending|
|03|Ingestion, storage, search|In progress|profiler/upload.py, storage.py, accounts.py|test_integrity, test_analysis, test_platform|Production object provider and resource stress checks|
|04–05|Profiles and detection|In progress|profiler/advanced.py, detectors/checks.py|test_analysis, test_engine|Semantic types, richer evidence and detector coverage|
|06–07|Readiness and leakage|In progress|validation/, preprocessing/engine.py|test_analysis, test_integrity|Upstream provenance, more scoring and temporal tests|
|08–09|Recommendations and transformations|In progress|recommendations/, preprocessing/engine.py|test_integrity, workflow.spec.ts|Conflict handling, recommendation benchmark, additional techniques|
|10|Version recipes and branches|In progress|versions.py, library.py|test_platform, platform.spec.ts|Retirement, concurrent and failure review|
|11|Model comparisons|In progress|evaluation.py|Eight model cases, group and time tests|Hard limits and richer candidate selection|
|12|Reproducible downloads|In progress|exports.py, reports.py, replay.py|test_reports pagination and test_platform ZIP refit and four PDF exports passed|Large exports and cross-platform reproduction|
|13|Drift|In progress|drift.py|Synthetic changes and browser drift|Scheduled checks and saved summaries|
|14|Contracts|In progress|contracts.py|test_analysis, test_platform CLI and API|Contract history UX and additional validation|
|15|Dashboard|In progress|frontend/main.tsx, Lab.tsx, Library.tsx|3 Chromium journeys including PDF download and 1 component test|Accessibility, visual refinements, other browsers|
|16|Users, SQL, migration|In progress|accounts.py, database.py, migrations/|SQLite migration, ownership and conflict tests|Retention review and provider testing|
|17|Jobs|In progress|jobs.py|Local lifecycle and distributed interruption in 22b|Manual retry verified in 22b. Hard cancellation and queued exports remain open|
|18|Defensive controls|In progress|api.py, storage.py, accounts.py|test_safety, test_platform, dependency audit|Review production isolation after local audits|
|19|Operations|In progress|operations.py|Local metrics, outage readiness and recovery in 22b|Worker histogram aggregation and independent object backup|
|20|Performance and scalability|In progress|docs/PERFORMANCE.md|Local measurements below|Network, concurrency and real services remain open|
|20a|Bounded local benchmarks|Verified|benchmarks/measure.py, benchmarks/local_api.py, scripts/benchmark.ps1, PERFORMANCE.md|tests/test_benchmark.py passed. Mixed 1k/10k/100k, categorical and numeric 1k, local API and queue|No network load or service timings. Million-row inputs exceed the configured budget|
|21|Tests|In progress|tests/, frontend/*.spec.ts, summary.test.tsx|72 pytest, 88.83% statement coverage including benchmark tests|Multi-worker concurrency and load checks|
|22|Compose and scripts|In progress|Dockerfile, compose.yaml, scripts/|Build and restart test passed, see 22a|Process-local PowerShell execution required under Restricted policy|
|22a|Single-host infrastructure integration|Verified|compose.yaml, Dockerfile, scripts/stack_smoke.py, DEPLOYMENT.md|PostgreSQL migration and persisted version, queued Redis job, RQ profiling and preprocessing, HTTP 503 and recovery, CSV, PDF, Grafana and Prometheus|One worker, local volume, graceful restart only|
|22b|Recovery and S3 adapter|Verified|scripts/recovery_drill.py, scripts/drill.yaml, RECOVERY.md|PostgreSQL dump and restore, original byte comparison, recipe replay, Moto upload and deletion, outages, killed RQ worker, duplicate suppression and explicit retry|Single worker, surviving memory bucket, Redis recovery includes worker restart|
|23|CI and gated deployment|In progress|.github/workflows/verify.yml|Local checks, YAML parsing|Application and Services passed at supplied baseline. New commits and deployment gate unverified|
|24–26|Repository and learning documentation|In progress|Existing README and docs, this matrix|README, recovery guide and candidate notes updated. Learning chapters pending|Synchronize expanded scope and chapters|
|27|GitHub|In progress|main, local commits|Fetch matched baseline|Publication pending release review|
|28–29|Independent release review and scorecard|Not started|Pending|None|Complete after integration|
|30|Recovery log|Implemented|PROGRESS.md, this file|Local checkpoint|Update at each milestone|
|31|Final delivery|In progress|PROGRESS.md|Local candidate review|Final release pending|


DEP-02 | Verified locally. Resumed 4aca0db with 55 backend tests passing (89% statements), 3 browser and 1 component tests passing, build, Ruff and mypy successful. Replaced ReportLab with pypdf in exports.py. tests/test_reports.py passed separately. pip check, pip-audit and npm audit clean on installed environments. Universal lock installation pending CI.


ENV-03 / PDF-12 / ML-07 | Verified on Windows. Original .venv preserved. External ~/.venvs/ml-data-doctor uses requirements-dev.lock, ignored VS Code interpreter setting and Playwright external test paths. 60 tests passed with 89% statement coverage, 1 component and 3 browser passes, production build passed. Synthetic API reports rendered independently (1 quality, 2 readiness, 4 drift, 13 evaluation pages). Corrected stream typing, mypy passed. Four tests reject derived features from excluded roles. Next verify service diagnostics and Compose.


OPS-19 / CI-23 | In progress. Compose, worker, Grafana provisioning, smoke script and verify.yml added. YAML and dashboard JSON parsed, metrics gating tested. 61 backend tests passed (89%), Ruff, pip check and pip-audit passed. Docker CLI unavailable here. Service runtime, Linux migration and remote CI remain unverified.

## Candidate scorecard

Of 28 tracked rows, 4 are verified within their listed scope, 1 is implemented, 22 are in progress and 1 awaits independent review. These rows combine phases and nested checks, so the verified row count does not measure feature completion. The optional local explanation model is outside the tested path. The supplied green CI baseline applies to 57704bc only.
