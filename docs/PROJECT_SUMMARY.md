# ML Data Doctor project summary

## What changed

The original checkout contained the specification, setup and an untracked local loader. That loader is now versioned. A browser workflow turns CSV or XLSX into an inspected dataset, a reviewed sequence of decisions and downloadable artifacts. The original frame remains separate from candidates. Users can ignore findings, compare changes, apply a ticket and export a fitted pipeline or configuration.

## Decisions and problems solved

| Challenge | Design and consequence |
|---|---|
| Silent transformations | Empty initial plan, explanations, explicit steps and separate preview and apply |
| Misleading evaluation | Confirmed outcome, fixed split, training-only learning, outcome protection and feature overlap checks |
| Ambiguous quality | Evidence counts, costs and a published two-factor diagnostic score |
| Loss of categorical information | Explicit empty fields, preservation of literal NA and zero-prefixed IDs, invalid conversions rejected |
| Reproducibility | Seeded split, full version plans, fitted artifacts and CLI refitting |
| Private local data | Temporary parsing, random session tokens, bounded memory inputs and explicit expiry |
| Windows compatibility | Application Control blocked a compiled module in sklearn 1.10.0. Version 1.7.2 passed without changing system security settings |
| Frontend complexity | One static React dashboard served by the same Python process. No external assets or separate UI service required at runtime |

## Verification

Windows, Python 3.13.17 and Node 24.21.0. The test data was synthetic.

- 23 Pytest cases passed covering ingestion, malformed inputs, Excel, profiling, degenerate columns, extreme values, training-only parameters, API state, isolation, expiry, downloads, replay and mocked assistant payloads.
- TypeScript checking and Vite production build passed. Two Playwright Chromium scenarios passed against Uvicorn. Desktop exercised the sample through downloaded CSV contents. Mobile used an uploaded invalid file followed by valid regression data. Desktop and mobile screenshots were inspected. No physical phone, Safari or Firefox testing.
- An initial expectation of 29.5 in a browser assertion was incorrect. Deduplication leaves eight observed ages with middle values 31 and 33. The exported 32 was right. The corrected test checks both count and imputed value.
- A one-run synthetic benchmark measured 0.045 s for 1,000 rows, 0.049 s for 10,000 and 0.162 s for 50,000. Three columns, 20% holdout, scaling and one-hot encoding. Includes split and both assessments, excludes import, parsing, HTTP and export. See benchmark.py. These are local observations, not latency promises or evidence that recommendations improve model accuracy.
- Docker and a live Ollama model were unavailable. Only the adapter contract was tested. No public deployment, penetration test, concurrency benchmark or recommendation-quality study was performed.

## Limitations and next steps

Use this as a local student project. It does not provide persistent database accounts, shared projects, cloud hosting or production tenant isolation. Sessions disappear on restart. The in-memory lock limits concurrency. Format support covers flat tables with one header. Use independent evaluation for time or group dependencies. Test-set overlap warnings are heuristics. Additional work should start with explicit schemas, labeled recommendation evaluation, per-fold training and broader accessibility testing. Add a database only when persistent authenticated workflows are required.

See [the source guide](CODE_EXPLANATION.md), [API contract](API_DOCUMENTATION.md) and [original spec](../PROJECT_SPEC.md).
