# Architecture

## Boundaries

```mermaid
flowchart LR
    U[React dashboard] -->|HTTP bytes and JSON| A[FastAPI]
    A --> W[Token scoped memory]
    A --> DB[(Ownership, recipes, receipts and job states)]
    A --> Objects[(Local or S3 originals)]
    A --> Queue[Redis] --> Worker[RQ workers]
    Worker --> DB
    Worker --> Objects
    A --> L[Validated temporary file]
    L --> P[Pandas frame]
    P --> S[Fixed partition]
    S --> T[Training]
    S --> H[Holdout]
    T --> D[Profiler and deterministic checks]
    D --> U
    T -->|Fit and transform| M[Approved candidate pipeline]
    H -->|Transform only| M
    M --> V[Validation and preview]
    V --> U
    U -->|Confirm ticket| W
    W --> X[Downloads]
    D -. Aggregate counts on request .-> O[Optional local Ollama]
```

```mermaid
sequenceDiagram
    participant B as Browser
    participant A as API
    participant W as Workspace
    B->>A: POST upload
    A->>W: Store original
    A-->>B: Random token and headers
    B->>A: POST analyze with settings
    A->>W: Freeze split and profile
    B->>A: POST preview with ordered steps
    A->>W: Replace pending candidate
    A-->>B: Ticket and after profile
    B->>A: POST apply with ticket
    A->>W: Promote candidate and append history
    B->>A: GET export/bundle
    A-->>B: ZIP bytes
    B->>A: DELETE session
```

## Why this shape

The UI is a private, stateful dashboard. React renders the active screen, TypeScript describes payloads and Tailwind supplies layout utilities. Vite produces static assets. A second Next.js server would duplicate routing for this single page. FastAPI serves both the built assets and the API so the browser stays on one origin. Development uses Vite's proxy. UI state and bearer tokens stay in memory. There is no browser storage of uploaded content.

FastAPI dependency injection resolves the workspace before each authorized operation. Upload reading is asynchronous and parsing goes to a worker thread. Synchronous endpoints run in FastAPI's thread pool. Workspace operations use a per-workspace mutex. A process-local registry maps bearer tokens to active workspaces. Guest work ends on expiry, close or restart. Signed-in users have a separate HttpOnly account cookie and can reopen owned datasets. Run one API process. Increasing RQ worker count does not distribute the registry.

Development uses SQLite and a local executor by default. Compose runs migrations against PostgreSQL and queues job IDs in Redis using JSON serialization. Workers claim SQL jobs and validate their stored request before reconstructing owned data. Each dataset combines immutable source bytes, a checksum for new uploads and SQL events. Restore selects a prior head and verifies the output fingerprint. A different objective starts with a fresh copy of the original.

The browser shares one ordered plan across review, feature preparation and preview. Grouped findings retain individual evidence. Before and after distributions use common boundaries or category labels. scripts/demo_data.py uses the Python engine to generate synthetic reports and downloads for frontend/demo.

Pandas maintains column names and row indices. NumPy builds distributions. Scikit-learn Pipeline chains named, ordered DataFrame transformers. ColumnTransformer normally applies disjoint transformations in parallel. Sequential steps here can operate on the same column, for example creating a missing flag before filling and scaling. A row filter stays outside the pipeline to preserve alignment with outcomes. No user expression or model output is executed.

## Integrity invariants

- The file name never becomes a server path. Account uploads persist under generated keys. Guest parsing does not add a library entry.
- An objective and split are immutable per workspace. File decoding validates the table structure. Numeric schema inference, profiling statistics and fitted preprocessing use training rows. Incompatible holdout values fail validation. Overlap detection intentionally compares feature hashes across both partitions.
- An updated preview supersedes the previous ticket. Applying promotes the exact candidate shown. Editing a draft in React clears its visible ticket. Saved versions do not accumulate transformations. History records full plans. Only the latest applied result can be exported directly.
- Quality flags can remain after application. Users must check inference-time availability, group effects and task suitability independently. Optional model output is plain text.

## Selected repository paths

```text
src/ml_data_doctor/
  api.py  assistant.py  config.py  replay.py
  profiler/ingestion.py  upload.py  report.py
  detectors/checks.py  recommendations/rules.py
  preprocessing/engine.py  validation/compare.py
frontend/
  index.html  main.tsx  Profile.tsx  client.ts  style.css
  vite.config.ts  tsconfig.json  package.json  package-lock.json
  playwright.config.ts  workflow.spec.ts
tests/
  test_api.py  test_engine.py  test_regression.py  test_safety.py
data/raw/  data/processed/  reports/  notebooks/
docs/  benchmark.py  Dockerfile  .dockerignore  .env.example
requirements.txt  pytest.ini  ruff.toml  .gitignore
README.md  PROJECT_SPEC.md  IMPLEMENTATION_PLAN.md  PROGRESS.md  CHANGELOG.md
```

Python package directories include __init__.py markers. Empty reports and notebooks folders are local conveniences. Fresh clones may lack them.
