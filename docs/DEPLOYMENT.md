# Local deployments

Follow [Windows setup](../README.md). Local mode has one API process, per-process workspaces, SQLite and one local task thread. Compose builds the React distribution and runs one non-root Python API, migration task and a separate Linux RQ worker sharing volume storage. PostgreSQL and Redis have named volumes. Generate private hex secrets once with scripts/setup.ps1. Keep .env private. Run `docker compose up --build` or `docker compose --profile monitoring up --build`. Check `docker compose ps` and /ready, then run scripts/stack_smoke.py on disposable infrastructure with registration enabled. This leaves a synthetic test account. Stop with `docker compose down`, preserving volumes.

Before any shared environment, disable registration after provisioning, enable DOCTOR_HTTPS=1 behind TLS, set trusted hosts, restrict diagnostics, enforce reverse proxy limits and verify recovery. A separate private S3-compatible service needs an existing bucket, endpoint, region and narrowly scoped credentials. Both API and worker must reach it. Default storage is local. No public deployment is configured.

```mermaid
flowchart LR
  PushOrPR --> PythonChecks --> Coverage --> Browser
  PushOrPR --> ComposeBuild --> Migrate --> Smoke
  Browser --> DependencyAudit
```
