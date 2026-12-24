# Changelog

## 1.0 candidate (unreleased)

- Group related findings, show affected source examples, edit a shared processing plan and compare distributions on common bins. Review clipping evidence before accepting a lossy change.
- Configure supervised objectives from a fresh copy of the original. Preserve prior versions and show task timings, summaries and retry actions separately from activity history.
- Verify new saved originals by checksum before replay and defer failed storage cleanup until after SQL commits. Back up SQL and originals together before upgrading to migration 8c93e1154f02. Legacy uploads do not gain retrospective checksums.
- Start the local stack with scripts/start.ps1. Verify independent emulated object restoration, concurrent RQ claims and worker interruption on disposable infrastructure.
- Build an isolated static demonstration from three precomputed synthetic datasets. Publication remains pending owner review.

- Protect padded identifiers and long decimal mantissas during training inference and reject incompatible holdouts. Review inferred types before replaying older recipes.
- Bound the default experiment duration by the worker limit. Expire interrupted jobs and allow explicit retry.
- Validate object endpoints and response sizes, close response streams and bound S3 retries.
- Add a disposable recovery drill and verify a quality PDF download after version replay. See [recovery](docs/RECOVERY.md) and [open requirements](docs/REQUIREMENTS_MATRIX.md).

## 2026-12-23 · Local application

- Preserved the original Python loader and extended uploads to check table structure and preserve identifier-like strings.
- Added deterministic profiling, quality diagnostics, objective confirmation, explanations and optional local model assistance.
- Added fixed holdouts, sequential sklearn transformations, preview tickets, version history, validation and export.
- Built the React dashboard, interactive column exploration, plan editor, comparison and download controls.
- Added replay, synthetic benchmarks, unit, integration and browser tests, Windows setup instructions, local container recipe and teaching guides.
- Known limits include single-process sessions, random splits and unverified live model and container execution. No public deployment.
