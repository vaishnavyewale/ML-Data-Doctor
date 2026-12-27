# ML Data Doctor

Profile tabular data, investigate quality issues and compare machine learning models in one local workspace. Inspect each proposed change before saving a version. Keep the original upload and a record of the steps used to train each model.

[Local installation](#run-the-full-application-on-windows) · [Walkthrough](#a-five-minute-walkthrough) · [Architecture](#architecture-and-capabilities) · [Documentation](#guides)

## Live Demo

**[Open the interactive ML Data Doctor demo](https://ml-data-doctor.vercel.app/)** · [Preview locally](#static-sample-demonstration)

Explore three synthetic datasets without signing in or installing anything. Switch between distributions, review cleaning decisions and inspect model scores. The browser displays results precomputed by the same Python engine as the full application.

| Synthetic sample | Try this |
| --- | --- |
| Employee records | Zoom in on the salary distribution. See why the cleaning recipe preserves the extreme value, then compare experience predictions. |
| E-commerce orders | Compare department labels before and after cleaning. Investigate why two classifiers tie on the sales channel. |
| Student performance | Inspect missing attendance, then compare prediction errors against a training-mean baseline. |

Each sample includes original and cleaned CSVs plus quality, readiness and evaluation PDFs. The demo offers fixed examples. Use the full application for personal files, custom recipes, training and final test evaluation.

![Employee dashboard with a quality score, six missing cells and two extra duplicate rows](docs/screenshots/demo-sample.png)

<details>
<summary>See the model comparison and interactive fold scores in dark mode</summary>

![Decision tree and linear regression compared with a reference predictor on the same training folds](docs/screenshots/demo-comparison.png)

</details>

## Features

- **Explore** missing values, duplicates, extreme observations and relationships between features.
- **Prepare** data with protected identifiers, editable steps, previews and reversible versions.
- **Evaluate** classification and regression pipelines with fold-specific fitting, a reference baseline and a separate reserved test.
- **Review and share** validation rules, distribution changes, reports and reproducible preprocessing exports.

## Run the full application on Windows

Use a checkout containing this candidate and Docker Desktop running Linux containers with Compose v2 or newer. The first build needs network access for the pinned packages and base images. Docker builds the frontend and serves it through FastAPI. Host Python and Node are optional for this path.

From the project root in PowerShell run the following command. Keep the project directory and private .env together across restarts.

~~~powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts/start.ps1 -Monitoring
~~~

Open [ML Data Doctor](http://127.0.0.1:8000) and choose **Sign in or create a local account**. Create the first account using a password of 12 to 128 characters. The app requires login in Compose. The generated .env enables registration and sets **30 days of retention from creation**. To retain saved data indefinitely set DOCTOR_RETENTION_DAYS=0 before importing, then rerun the command. Set DOCTOR_REGISTRATION=0 after creating the required accounts and rerun it. Existing .env files are preserved. Check their settings before startup.

Omit -Monitoring if you do not need [Grafana](http://127.0.0.1:3000/d/doctor-overview/ml-data-doctor). The dashboard uses admin and the private DASHBOARD_PASSWORD from .env. Only the application and optional dashboard publish loopback ports. See [deployment](docs/DEPLOYMENT.md) for alternate ports and troubleshooting.

~~~powershell
# Check readiness and stop gracefully, preserving named volumes
Invoke-RestMethod http://127.0.0.1:8000/ready
docker compose --profile monitoring stop
# Restart with the existing image
powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts/start.ps1 -Monitoring -NoBuild
~~~

Back up the matching SQL and original files together before upgrading. Never remove the named volumes to fix a startup error. [Recovery instructions](docs/RECOVERY.md) cover both storage adapters.

## Develop without Docker on Windows 11

Use Python 3.13 and Node 24. Keep the Windows environment outside OneDrive. For a fresh checkout only, create the environment if the target directory is absent and install the locked dependencies. Skip installation for an already provisioned checkout. Keep the old .venv intact.

```powershell
# From the root of this checkout
$doctorEnv = Join-Path $HOME '.venvs/ml-data-doctor'
if (!(Test-Path -LiteralPath $doctorEnv)) {
    py -3.13 -m venv $doctorEnv
    & "$doctorEnv/Scripts/python.exe" -m pip install -r requirements-dev.lock
}
npm.cmd --prefix frontend ci
```

For everyday startup from the project root use the existing interpreter.

```powershell
$python = Join-Path $HOME '.venvs/ml-data-doctor/Scripts/python.exe'
npm.cmd --prefix frontend run build
& $python -m uvicorn ml_data_doctor.api:app --app-dir src --no-access-log
```

Open [the local application](http://127.0.0.1:8000). Stop with Ctrl+C. Build before starting because the API mounts the UI at startup. For live UI edits, also run `npm.cmd --prefix frontend run dev` and open the address printed by Vite. It forwards /api to port 8000. No PowerShell activation or system policy changes needed.

## A five-minute walkthrough

1. Choose **Explore a sample dataset**, then **Analyze dataset**. This sends ten synthetic rows through the same API as file uploads. For your own data, use UTF-8 comma-delimited CSV or the first sheet of an XLSX with unique headers. Flat scalar Parquet input is also supported.
2. Check **Overview** and inspect city in **Explore Data / Column Analysis**. The initial completeness times uniqueness score is 87.75 because 39 of 40 cells are filled and 9 of 10 rows are distinct.
3. Open **Data Preparation / Review Issues**. For this exercise, add median imputation and deduplication. Dismiss suggestions you do not want. In **Processing Plan**, verify that deduplication runs first. Consider other operations only if justified.
4. Preview. The sample now has nine rows and the missing age is 32. Review remaining issues before applying. Each version starts from the original split.
5. Confirm the lossy step only after reviewing removed rows. Apply and download the bundle in **Compare & Export**. It contains processed training data, an optional holdout, JSON report, history, configuration and a fitted sklearn pipeline. Close the dataset when done.

### From exploration to model comparison

The **Data Quality Score** is 100 × fraction of present cells × fraction of distinct rows. A repeated observation may be legitimate. A score of 100 can still hide an invalid value or a predictor that reveals the outcome. You can train with gaps in predictors when the pipeline handles them.

1. **Choose what to predict.** In **ML Readiness** open **Edit setup**. Choose regression for numbers or classification for labels. Pick the target and reserve test rows. Use groups for related records or a time column to predict later events. Check predictors are available at prediction time. Approve missing-label exclusions and confirmed duplicate removal separately. The app starts from the original upload, even if a saved exploration plan filled that target. Re-uploaded data may already contain global transformations the app cannot detect.
2. **Prepare your data.** Expand any blocked or pending check. Reuse compatible steps, customize the plan or start fresh. **Review & Apply Recommended Steps** opens a preview. Save the version only after checking the proposed changes. An empty plan is valid. With the saved-plan strategy, remaining numerical gaps use the training mean and text gaps use the most frequent value. The model pipeline one-hot encodes categories. These automatic steps are learned again inside each training fold.
3. **Train and compare.** In **Experiments**, choose algorithms and compare them on the same folds. Advanced evaluation lets you change the metric and fold count. **Compare preprocessing strategies** also tests minimal preparation and median filling with standardization. Review the reference predictor, fold variation and feature counts. The baseline predicts a training mean or most frequent class without looking at features.

A clear recommendation can preselect a predictive model. You can change it. The baseline requires explicit selection. Use **Evaluate on reserved test** only after model selection. Repeated inspection weakens independence, including across related splits.

**Versions & Experiments** shows each version’s own setup and saved comparisons. Restore a version before preparing a different plan. Saving the same recipe and unchanged result on the active version does not create another version. Use **Activity & Tasks** for completed background work.

### Inspect unusual values

In **Column Analysis**, expand **Advanced statistics** for the full distribution. When extremes compress the chart, **Zoom to typical values** displays observations from Q1 minus 1.5 interquartile ranges through Q3 plus 1.5 ranges. Whiskers span the displayed minimum and maximum. The outside count and histogram percentages use all observed values. Zoom changes only the charts. Use **Full range** to restore the full view.

## Architecture and capabilities

```mermaid
flowchart LR
  UI[React workspace] --> API[FastAPI]
  API --> Engine[Profile, recommend, fit and validate]
  API --> SQL[(SQLite or PostgreSQL)]
  API --> Raw[(Local objects or S3)]
  API --> Redis --> RQ[Worker]
  RQ --> SQL
  RQ --> Raw
  RQ --> Engine
  Prometheus --> API
  Grafana --> Prometheus
  Samples[Synthetic CSVs] --> Generator[Offline demo build]
  Engine --> Generator
  Generator --> Static[Static site and reports]
  Static --> Visitor[Demo browser]
```

The Python package lives in `src/ml_data_doctor`. Start with `api.py` for routes, `library.py` for reconstruction and `preprocessing/engine.py` for training and replay. The React workspace and browser tests live in `frontend`. See `tests` for synthetic cases, `migrations` for SQL revisions, `ops` for monitoring and `scripts` for operational checks.

React + TypeScript + Tailwind + Vite → FastAPI → Pandas / NumPy / OpenPyXL → sklearn Pipeline → comparison and downloads. A local optional model explains aggregate findings. The checks include deterministic heuristics and optional anomaly estimators. Supervised experiments compare models and optional preprocessing strategies on paired training folds. Optional group and time boundaries support dependent observations. Use the readiness, contract and drift views to review risks before exporting.

- Profile dimensions, schema, memory, summaries, missingness, top categories and histograms.
- Review duplicates, constant or empty columns, label inconsistencies, numeric text, rare outcomes, high cardinality, extreme observations, exact target copies and split overlap.
- Opt into median or mode fills, missing flags, numeric conversion, case normalization, clipping, scaling, one-hot encoding, dropping features or exact training duplicates.
- Inspect before/after samples and review the full applied plan history. Export a profile without edits by previewing and applying an empty plan.

## Reproduce a run

From the repository root, after extracting your own bundle and reviewing config.json, use a new output folder.

```powershell
$env:PYTHONPATH = "src"
& $python -m ml_data_doctor.replay data/raw/example.csv reports/config.json reports/run1
```

Use the same source file, row order and dependency versions. Replay **refits**. For inference, load only a pipeline you created and trust. Joblib files can execute code. Use the same Python environment with src on PYTHONPATH.

```python
import joblib
from pathlib import Path
from ml_data_doctor.profiler.upload import read_upload

path = Path("data/raw/new.csv")
features = read_upload(path.read_bytes(), ".csv")
pipeline = joblib.load("reports/pipeline.joblib")
prepared = pipeline.transform(features)  # matching feature names, order and types, no outcome
```

## Checks

With the external interpreter selected as above, use these commands. Playwright requires Chromium already installed and starts a temporary server on port 8123.

```powershell
& $python -m pytest -q --cov=ml_data_doctor --cov-fail-under=85
& $python -m ruff check src tests scripts benchmarks
& $python -m mypy --ignore-missing-imports --follow-imports=silent src/ml_data_doctor
& $python -B benchmarks/measure.py --rows 1000 --api --seconds 120
npm.cmd --prefix frontend run lint
npm.cmd --prefix frontend run unit
npm.cmd --prefix frontend run build
npm.cmd --prefix frontend test
```

The [performance report](docs/PERFORMANCE.md) includes measured CPU timings through 100,000 synthetic rows. Local TestClient timings exclude network transit.

## Operating limits and privacy

- Local mode uses one API process, six active workspaces and a 30-minute default idle timeout. Guest state is temporary. Registered accounts can persist metadata in SQLite and original uploads in local storage. Protect .doctor, private downloads and backups. Use synthetic data until infrastructure and retention have been verified.
- Defaults are 5 MiB, 50,000 rows, 100 columns and 500,000 input cells. Up to 150 transformed features and 1.5 million transformed feature cells. Workbook archive expansion is limited to 20 MB. Excel formatting and formulas are not preserved. Use values, not formulas. Empty fields are missing. Literal NA and NULL are text. Numeric inference can change notation and precision. Check parsed identifiers.
- CSV and Excel exports prefix formula-like text with an apostrophe. Import untrusted fields as text with formula evaluation disabled. Reports and model artifacts can reveal sensitive information.
- Set `$env:DOCTOR_TTL="1800"` or `$env:DOCTOR_MAX_BYTES="5242880"` before startup. See [.env.example](.env.example) for variable names. Uvicorn alone does not read .env. Compose does. To enable optional explanations, set DOCTOR_MODEL to an already installed model name on a trusted local-only Ollama server at 127.0.0.1 port 11434. Only questions and aggregate counts are sent. Do not include private values in questions.
- See the [Compose guide](docs/DEPLOYMENT.md) for the separate PostgreSQL and RQ configuration. The isolated local stack passed migration, queue persistence, worker processing, monitoring and export checks. See the [restart test](docs/DEPLOYMENT.md#disposable-integration-check-on-windows).

See the [recovery guide](docs/RECOVERY.md) and [release checklist](docs/REQUIREMENTS_MATRIX.md) before deploying. A labeled recommendation benchmark and broader browser testing remain open.

## Static sample demonstration

From a provisioned [development checkout](#develop-without-docker-on-windows-11) with Playwright Chromium, run the following in PowerShell. The build uses a fresh folder and does not start Docker or the local API.

~~~powershell
$out = Join-Path $env:TEMP ("doctor-vercel-" + [guid]::NewGuid())
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\build-demo.ps1 -Output $out -Verify
if ($LASTEXITCODE) { throw "Demo verification failed" }
& "$HOME/.venvs/ml-data-doctor/Scripts/python.exe" -m http.server 18762 --bind 127.0.0.1 --directory "$out\public"
~~~

Open [the local demo](http://127.0.0.1:18762) and stop with Ctrl+C. The static site lives in `public/` inside the generated folder. Its sibling `vercel.json` carries the static hosting configuration. See [demo generation, testing and hosting boundaries](docs/STATIC_DEMO.md). The build performs no deployment.

## Manual review checklist

- Upload synthetic employee records. Compare numeric 25 and 25.0 with a padded text key. Check missing cells, retained duplicates and the extreme salary before approving changes.
- Toggle the typical range. Check that statistics stay fixed. Review modified and removed records and confirm that applying the same plan twice leaves history unchanged.
- Switch to regression without re-uploading. Check that missing original labels require approval. Confirm the split, automatic steps and unresolved warnings. Compare models, check the preselection and inspect a final result only after selection.
- Try classification. Check macro scores, the confusion matrix and the warning before any repeated evaluation.
- Restore a prior version. Reopen the library and check previous experiments, task results, drift, rules and downloads.
- Inspect the keyboard focus order, cancellation, narrow layouts, dark theme, printed reports and all three static samples. Review known limitations in the [requirements matrix](docs/REQUIREMENTS_MATRIX.md).

## Guides

[Architecture](docs/ARCHITECTURE.md) · [API](docs/API_DOCUMENTATION.md) · [Code walkthrough](docs/CODE_EXPLANATION.md) · [ML concepts](docs/ML_CONCEPTS.md) · [Project summary](docs/PROJECT_SUMMARY.md) · [Interview preparation](docs/INTERVIEW_PREPARATION.md) · [Learning roadmap](docs/LEARNING_ROADMAP.md) · [Changes](CHANGELOG.md)

[PROJECT_SPEC.md](PROJECT_SPEC.md) captures the original vision and initial checklist. [PROGRESS.md](PROGRESS.md) records implementation status.
