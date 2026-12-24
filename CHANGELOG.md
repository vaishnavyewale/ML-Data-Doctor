# Changelog

## 1.0 candidate (unreleased)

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
