# Progress
- Completed inspection and fetch. Existing ingestion.py is untracked. Python 3.13 and Node 24 present. No tests yet.
- Current task is analysis and preprocessing.
- Next comes API, UI, validation, documentation and publication.
- Decision: local single-process operation avoids external dataset transfer. No paid services.
- Known gap: no functional workflow at baseline.

## Backend milestone
- Loader, analysis, opt-in pipeline, API, exports and optional local explanation adapter implemented.
- Windows Application Control blocked scikit-learn 1.10.0. Pinned 1.7.2 with no security changes. Corrected expected null column for row-level operation.
- 15 pytest checks passed and pip check succeeded. Live local LLM untested.
- Current work is the browser dashboard. Remaining work includes integration, docs and GitHub verification.

## UI milestone
- React, TypeScript and Tailwind build passed. Inspected Chromium screenshots at desktop and mobile widths.
- Both browser workflows passed after correcting expected median to 32 following deduplication.
- Current work is preserving identifiers, replay and extra regression tests. Docker CLI is unavailable. Documentation and publication remain.

## Validation milestone
- 23 Python tests and 2 Chromium tests passed. TypeScript/Vite build and pip check passed.
- Added replay into new directories, resource limits, local container recipe and synthetic benchmark. Measured 0.045 / 0.049 / 0.162 s for 1k / 10k / 50k rows in one in-memory run before final loader changes.
- No Docker or Ollama executable found. The local model adapter is mock-tested only.
- Current work is documentation, final checks and GitHub publication.

## Release checklist
- Completed all seven guides, README and changelog. Checked 36 relative documentation links with no missing destinations.
- Final Ruff check, 23 pytest cases, TypeScript and Vite production build, and 2 Playwright browser scenarios passed.
- Local application ready. Current milestone is GitHub verification followed by interactive teaching. Compare git rev-parse HEAD with git ls-remote origin refs/heads/main to check publication.
- Remaining optional work includes live Ollama and container verification, labeled quality evaluation, persistent storage and group-aware splitting. No public deployment requested.
