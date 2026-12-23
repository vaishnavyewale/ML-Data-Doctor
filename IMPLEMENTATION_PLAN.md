# Release roadmap
1. Freeze audit at 910c5c2. Preserve API, frontend and baseline tests.
2. Fix ingestion and split invariants, schema guard, precision, outcome checks and clipping. Gate with regressions.
3. Add training-only profiling, readiness, recommendations and comparable CPU experiments. Implement drift and contracts separately.
4. Connect version recipes, artifact export, storage, authorization and jobs through FastAPI. Exercise state and isolation boundaries.
5. Integrate the browser workflows. Test Chromium, type checking, production build and screenshots.
6. Add monitoring, benchmarks, Compose and CI. Document evidence and residual risks. Review tracked contents and publish verified commits without deployment.

## Roadmap step 6 — service verification and performance

The isolated Windows environment is in $HOME/.venvs/ml-data-doctor. Preserve the old .venv. Python locks and the pypdf replacement passed dependency checks. PDF regressions cover text, charts, pagination and synthetic API exports.

The local benchmark milestone now covers bounded ingestion, split, profiling, detection, transformation, export, training-fold evaluation and local HTTP and queue measurements. See [measured results](docs/PERFORMANCE.md). The disposable Compose stack passed PostgreSQL migration, Redis persistence, RQ restart, shared filesystem and live monitoring checks. Next verify recovery from backup and interrupted work before considering a staging release. Remote workflow verification is pending authorization to publish. No public deployment is authorized.
