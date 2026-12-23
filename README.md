# ML Data Doctor

A local, explainable workspace for preparing tabular data for machine learning. A missing age might indicate a skipped survey question. A repeated purchase might be real. The application shows evidence, recommends options and waits for you to choose.

## Try it on Windows 11

Use Python 3.13, Node 24 and npm. In an existing checkout start at the environment step. Keep an existing working virtual environment.

```powershell
git clone https://github.com/vaishnavyewale/ML-Data-Doctor.git
cd ML-Data-Doctor
# Only if .venv is absent
py -3.13 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
npm.cmd --prefix frontend ci
npm.cmd --prefix frontend run build
.\.venv\Scripts\python.exe -m uvicorn ml_data_doctor.api:app --app-dir src --no-access-log
```

Open [the local application](http://127.0.0.1:8000). Stop with Ctrl+C. Build before starting because the API mounts the UI at startup. For live UI edits, also run `npm.cmd --prefix frontend run dev` and open the address printed by Vite. It forwards /api to port 8000. No PowerShell activation or system policy changes needed.

## A five-minute walkthrough

1. Choose **Explore a sample dataset**, then **Analyze dataset**. This sends ten synthetic rows through the same API as file uploads. For your own data, use UTF-8 comma-delimited CSV or the first sheet of an XLSX with unique headers.
2. Check **Overview** and inspect city in **Columns**. The initial example score is 87.75 because 39 of 40 cells are filled and 9 of 10 rows are distinct.
3. Open **Findings**. For this exercise, add median imputation and deduplication. Dismiss suggestions you do not want. In **Prepare**, verify that deduplication runs first. Consider other operations only if justified.
4. Preview. The sample now has nine rows and the missing age is 32. Review remaining issues before applying. Each version starts from the original split.
5. Apply and download **bundle.zip**. It contains processed training data, an optional holdout, JSON report, history, configuration and a fitted sklearn pipeline. Close the dataset when done.

For prediction choose classification or regression, confirm the outcome and reserve a holdout **before** analysis. Classification uses stratification for complete outcomes. Exploration fits all rows. Do not use its output for independent model evaluation.

## Architecture and capabilities

React + TypeScript + Tailwind + Vite → FastAPI → Pandas / NumPy / OpenPyXL → sklearn Pipeline → comparison and downloads. A local optional model explains aggregate findings. The statistical checks are deterministic heuristics. This application trains no predictor.

- Profile dimensions, schema, memory, summaries, missingness, top categories and histograms.
- Review duplicates, constant or empty columns, label inconsistencies, numeric text, rare outcomes, high cardinality, extreme observations, exact target copies and split overlap.
- Opt into median or mode fills, missing flags, numeric conversion, case normalization, clipping, scaling, one-hot encoding, dropping features or exact training duplicates.
- Inspect before/after samples and review the full applied plan history. Export a profile without edits by previewing and applying an empty plan.

## Reproduce a run

From the repository root, after extracting your own bundle and reviewing config.json, use a new output folder.

```powershell
$env:PYTHONPATH = "src"
.\.venv\Scripts\python.exe -m ml_data_doctor.replay data/raw/example.csv reports/config.json reports/run1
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

```powershell
.\.venv\Scripts\python.exe -m pytest -q
$env:PYTHONPATH = "src"
.\.venv\Scripts\python.exe benchmark.py
cd frontend
npm.cmd run build
npx.cmd playwright install chromium
npm.cmd test
```

Playwright starts a temporary server on 8123. Optional development linting uses `pip install ruff==0.17.8` and `ruff check src tests benchmark.py` in the project environment.

## Operating limits and privacy

- Local single worker. Six active workspaces. Default idle timeout 30 minutes. Refresh loses browser access. Files are parsed via temporary paths and data lives in process memory. Downloads persist on your computer. Keep them outside Git. Use non-sensitive, trusted inputs. There are no accounts or production isolation guarantees.
- Defaults are 5 MiB, 50,000 rows, 100 columns and 500,000 input cells. Up to 150 transformed features and 1.5 million transformed feature cells. Workbook archive expansion is limited to 20 MB. Excel formatting and formulas are not preserved. Use values, not formulas. Empty fields are missing. Literal NA and NULL are text. Numeric inference can change notation and precision. Check parsed identifiers.
- CSV exports retain supplied text. Import untrusted fields as text with formula evaluation disabled. Reports and model artifacts can reveal sensitive information.
- Set `$env:DOCTOR_TTL="1800"` or `$env:DOCTOR_MAX_BYTES="5242880"` before startup. See [.env.example](.env.example) for variable names. No automatic .env loading. To enable optional explanations, set DOCTOR_MODEL to an already installed model name on a trusted local-only Ollama server at 127.0.0.1 port 11434. Only questions and aggregate counts are sent. Do not include private values in questions.
- Local container recipe, unverified here: `docker build -t ml-data-doctor .` then `docker run --rm -p 127.0.0.1:8000:8000 ml-data-doctor`. No public deployment.

Future work includes grouped and temporal splits, explicit schema overrides, a labeled recommendation benchmark, authenticated persistence if needed, and broader browser testing.

## Guides

[Architecture](docs/ARCHITECTURE.md) · [API](docs/API_DOCUMENTATION.md) · [Code walkthrough](docs/CODE_EXPLANATION.md) · [ML concepts](docs/ML_CONCEPTS.md) · [Project summary](docs/PROJECT_SUMMARY.md) · [Interview preparation](docs/INTERVIEW_PREPARATION.md) · [Learning roadmap](docs/LEARNING_ROADMAP.md) · [Changes](CHANGELOG.md)

[PROJECT_SPEC.md](PROJECT_SPEC.md) captures the original vision and initial checklist. [PROGRESS.md](PROGRESS.md) records implementation status.
