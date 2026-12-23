# Architecture

## Boundaries

```mermaid
flowchart LR
    U[React dashboard] -->|HTTP bytes and JSON| A[FastAPI]
    A --> W[Token scoped memory]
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

FastAPI dependency injection resolves the workspace before each authorized operation. Upload reading is asynchronous and parsing goes to a worker thread. Synchronous endpoints run in FastAPI's thread pool. A process-wide reentrant lock serializes critical workspace changes, including fitting and export. This is simple for one local user but limits throughput. A background task prunes stale entries every 30 seconds. Access also checks expiry. Closing removes the registry reference. Restart clears all sessions.

The original specification mentions PostgreSQL and cloud storage. This local release intentionally avoids persistent storage of private datasets. Durability comes from explicit exports. Multi-worker deployment would require authenticated ownership, a shared store, retention controls, resource quotas and a concurrency strategy. Do not run the current process on a public interface.

Pandas maintains column names and row indices. NumPy builds distributions. Scikit-learn Pipeline chains named, ordered DataFrame transformers. ColumnTransformer normally applies disjoint transformations in parallel. Sequential steps here can operate on the same column, for example creating a missing flag before filling and scaling. A row filter stays outside the pipeline to preserve alignment with outcomes. No user expression or model output is executed.

## Integrity invariants

- The file name never becomes a server path. Input bytes go to a generated temporary folder and are removed on context exit.
- An objective and split are immutable per workspace. Structural type inference happens during file decoding across all rows. Profiling statistics and fitted preprocessing use training rows. Overlap detection intentionally compares feature hashes across both partitions.
- An updated preview supersedes the previous ticket. Applying promotes the exact candidate shown. Editing a draft in React clears its visible ticket. Saved versions do not accumulate transformations. History records full plans. Only the latest applied result can be exported directly.
- Quality flags can remain after application. Users must check inference-time availability, group effects and task suitability independently. Optional model output is plain text.

## Repository map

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
