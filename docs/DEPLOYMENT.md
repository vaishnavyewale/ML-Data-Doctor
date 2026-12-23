# Local deployments

Follow [Windows setup](../README.md). Local mode has one API process, per-process workspaces, SQLite and one local task thread. Compose builds the React distribution and runs one non-root Python API, migration task and a separate Linux RQ worker sharing volume storage. PostgreSQL and Redis have named volumes. Generate private hex secrets once with scripts/setup.ps1. Keep .env private. Run `docker compose up --build` or `docker compose --profile monitoring up --build`. Check `docker compose ps` and /ready, then run scripts/stack_smoke.py on disposable infrastructure with registration enabled. This leaves a synthetic test account. Stop with `docker compose down`, preserving volumes.

Before any shared environment, disable registration after provisioning, enable DOCTOR_HTTPS=1 behind TLS, set trusted hosts, restrict diagnostics, enforce reverse proxy limits and verify recovery. A separate private S3-compatible service needs an existing bucket, endpoint, region and narrowly scoped credentials. Both API and worker must reach it. Default storage is local. No public deployment is configured.

```mermaid
flowchart LR
  PushOrPR --> PythonChecks --> Coverage --> Browser
  PushOrPR --> ComposeBuild --> Migrate --> Smoke
  Browser --> DependencyAudit
```

## Disposable integration check on Windows

Use a separate PowerShell window in the repository root. Use a new project name, free loopback ports and a private test-only environment. Keep the secrets for as long as you intend to reopen those volumes. Do not reuse production settings. If Docker Desktop has just been installed, open a new terminal so docker.exe is on PATH. This example assumes the CLI is available, the local storage defaults are active, and no external database or bucket is configured.

```powershell
$env:COMPOSE_PROJECT_NAME = 'doctorverify' + [guid]::NewGuid().ToString('N')
$env:DOCTOR_IMAGE = 'ml-data-doctor:' + $env:COMPOSE_PROJECT_NAME
$env:DOCTOR_PORT = '18164'
$env:DASHBOARD_PORT = '13164'
$env:COMPOSE_PROFILES = 'monitoring'
$env:DOCTOR_REGISTRATION = '1'
$env:DB_PASSWORD = [guid]::NewGuid().ToString('N') + [guid]::NewGuid().ToString('N')
$env:DASHBOARD_PASSWORD = [guid]::NewGuid().ToString('N') + [guid]::NewGuid().ToString('N')
$python = Join-Path $HOME '.venvs/ml-data-doctor/Scripts/python.exe'
docker compose config --quiet
docker compose up --build --wait --wait-timeout 240
docker compose exec -T app python -m alembic check
docker compose exec -T app python -m pip check
docker compose exec -T queue redis-cli ping
& $python -B scripts/stack_smoke.py --restart
docker compose ps -a
docker compose down
```

Stop on any nonzero exit and inspect the affected service before proceeding. Use the same shell for shutdown. Never add a volume removal flag. If secrets are generated only in the current shell, closing it loses them. Use an operator-managed private environment file for reusable stacks.

The optional --restart test requires COMPOSE_PROJECT_NAME matching doctorverify followed by lowercase letters or digits and verifies the app port before stopping services. It checks that an absent worker produces 503, then submits a profile while the worker is offline. It stops the API, queue and database, starts the stack again and waits for the pending job to finish. The test reopens the approved version through the saved login, checks preprocessing in a second job and verifies exact CSV row alignment and PDF boundaries. It deletes only its generated dataset. Each run leaves one synthetic account. Omit --restart for a check without service interruption.

## Runtime evidence

Docker Desktop on Windows, Linux Engine 29.10.2 and Compose 5.8.1. The multi-stage image built successfully. The API and worker ran as UID 1000. PostgreSQL 17.12 accepted SQL and applied 3752431279f8 with no drift reported by Alembic. Redis responded to PING with append-only persistence enabled. The smoke test recovered the queued job and approved version after a graceful restart. The three-row case returned values 1, 3 and 5 after median imputation. Grafana provisioned six panels. Its Prometheus proxy returned a healthy doctor target and worker gauge following recovery.

This verifies the shared filesystem adapter, one RQ worker and graceful restart on one host. External S3, abrupt failure during a job, backup restoration, multiple hosts and remote CI require separate evidence.
