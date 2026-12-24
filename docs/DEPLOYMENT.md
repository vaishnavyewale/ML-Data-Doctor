# Local deployments

Follow [Windows setup](../README.md). Local mode has one API process, per-process workspaces, SQLite and one local task thread. Compose builds the React distribution and runs one non-root Python API, migration task and a separate Linux RQ worker sharing volume storage. PostgreSQL and Redis have named volumes. Use the same project name, private .env and storage when reopening volumes.

## Start, stop and recover

Follow the [quick start](../README.md) for Docker Desktop in Linux container mode. The starter creates .env only when absent, builds the image and waits for migrations, worker and API readiness. To customize settings before the first startup, run scripts/setup.ps1 separately once. The equivalent Compose commands after configuration are below.

~~~powershell
docker compose --profile monitoring up -d --build --wait --wait-timeout 240
docker compose --profile monitoring ps -a
Invoke-RestMethod http://127.0.0.1:8000/ready
docker compose --profile monitoring stop
docker compose --profile monitoring up -d --no-build --wait --wait-timeout 240
~~~

- Use http://127.0.0.1:8000 to create the initial account. Disable registration after enrollment. The default 30-day policy expires saved datasets by creation date. Set DOCTOR_RETENTION_DAYS=0 to disable expiry and recreate the services before importing long-lived data.
- Check Grafana at http://127.0.0.1:3000 with the admin password from .env. Allow time for provisioning. Inspect the ML Data Doctor dashboard for request failures and worker availability. Confirm a real job completes after worker interruption.
- For port conflicts set DOCTOR_PORT and DASHBOARD_PORT to free ports. The starter reports the bindings. PostgreSQL, Redis and Prometheus use internal networking only. Shell variables override .env. Check for unintended AWS settings before launching.
- If startup fails, inspect docker compose ps -a and docker compose logs --tail 40 migrate app worker privately. A completed migration exits successfully. Check storage permissions, database readiness, credentials and available memory before retrying. Changing .env alone cannot rotate an initialized database password. Back up before upgrading. See [recovery](RECOVERY.md).

Before any shared environment, disable registration after provisioning, explicitly pass DOCTOR_HTTPS=1 to the API behind TLS using a separate deployment configuration, set trusted hosts, restrict diagnostics, enforce reverse proxy limits and verify recovery. A separate private S3-compatible service needs an existing bucket, endpoint, region and narrowly scoped credentials. Both API and worker must reach it. Default storage is local. No public deployment is configured.

```mermaid
flowchart LR
  PushOrPR --> PythonChecks --> Coverage --> Browser
  PushOrPR --> ComposeBuild --> Migrate --> Smoke
  Browser --> DependencyAudit
```

## Local security boundary

The default stack is for a trusted local machine. The API and workers run as a non-root account with no-new-privileges, a 2 GiB memory limit and a two-CPU cap per container. The database, queue and Prometheus have no published host ports. Protect host access, the Docker socket, volumes and .env. Local HTTP does not encrypt traffic. Internal Redis assumes trusted clients on the Compose network. Use a dedicated shell without unrelated cloud credentials.

Account sessions use HttpOnly and SameSite Strict. The application verifies library ownership and workspace tokens. A required client header guards state changes. Content limits, plain upload names, generated object keys, workbook and parsed-cell budgets, and restricted scalar inputs constrain ingestion. Formula-like CSV and Excel text is escaped. Review imports as text and keep downloaded pipelines private. Never load serialized Python artifacts from an untrusted source. RQ uses JSON and validates requests loaded from SQL.

The API logs route names, request identifiers, status and timing. Application tests check that selected sensitive fields stay out of logs. Container and third-party diagnostics can contain infrastructure details, so inspect and redact before sharing. Browser checks cover focused keyboard navigation, chart contrast and selected responsive layouts. Neither these checks nor successful dependency resolution is a security or accessibility certification.

## Side-by-side review on Windows

Use a separate directory containing a clean candidate checkout without an existing .env. Pick a new project name and unused ports. Run in the same PowerShell session so Compose keeps using those settings. The first start generates private configuration in this checkout. Record the project name and keep the file private. These volumes are separate from other installations.

~~~powershell
$env:COMPOSE_PROJECT_NAME = "doctorcandidate01"
$env:DOCTOR_IMAGE = "ml-data-doctor:candidate01"
$env:DOCTOR_PORT = "18761"
$env:DASHBOARD_PORT = "13761"
powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts/start.ps1 -Monitoring
Invoke-RestMethod http://127.0.0.1:18761/ready
docker compose --profile monitoring stop
powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts/start.ps1 -Monitoring -NoBuild
~~~

Open http://127.0.0.1:18761 and create a local account. The optional dashboard at http://127.0.0.1:13761 uses admin and the private DASHBOARD_PASSWORD at first initialization. An existing Grafana volume can retain a previously changed password. Avoid printing configuration or sharing secrets.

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

The optional --restart test requires COMPOSE_PROJECT_NAME matching doctorverify followed by lowercase letters or digits and verifies the app port before stopping services. It checks that an absent worker produces 503, then submits a profile while the worker is offline. It stops the API, queue and database, starts the stack again and waits for the pending job to finish. The test reopens the approved version through the saved login, checks preprocessing in a second job and verifies exact CSV row alignment and PDF boundaries. It then verifies a second synthetic dataset through paired worker evaluation, repeated result collection and a separate reserved test. It deletes only its generated datasets. Each run leaves one synthetic account. Omit --restart for a check without service interruption.

## Earlier runtime evidence

Docker Desktop on Windows, Linux Engine 29.10.2 and Compose 5.8.1. The multi-stage image built successfully. The API and worker ran as UID 1000. PostgreSQL 17.12 accepted SQL and applied 3752431279f8 with no drift reported by Alembic. Redis responded to PING with append-only persistence enabled. The smoke test recovered the queued job and approved version after a graceful restart. The three-row case returned values 1, 3 and 5 after median imputation. Grafana provisioned six panels. Its Prometheus proxy returned a healthy doctor target and worker gauge following recovery.

## Manual review build

The 914121d clean Git archive passed Docker build and startup with a new project identity and empty storage. The API was healthy on 127.0.0.1:18761 and Grafana on 127.0.0.1:13761. PostgreSQL, Redis and Prometheus had no host port bindings. The API reported UID 1000. Alembic found no pending schema changes. The installed Python packages passed pip check. The restart test recovered a queued job, replayed an approved version and verified CSV/PDF output. RQ ran three paired folds on 64 training records, collected the result twice with one history entry and evaluated 16 reserved records separately. Seven browser workflows passed against the extracted image UI using the isolated local FastAPI test server. These checks used synthetic data. They do not exercise a public service.

## Previous local verification

A clean Git archive built the frontend and Python image and created private settings with the PowerShell starter. The existing-settings path preserved its file hash. Alembic reported no schema changes at 8c93e1154f02. Health checks, private service bindings, API UID 1000, dashboard health, worker results and CSV/PDF downloads passed. The shared-volume restart test preserved queued work and saved versions. A separate [recovery drill](RECOVERY.md) covers two workers and independent emulated S3 recovery. Multi-host operation, remote CI for this candidate and provider durability remain unverified.
