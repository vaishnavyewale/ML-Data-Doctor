# Baseline at 910c5c2
On Windows 11 with Python 3.13.17 and Node 24.21 the refreshed main checkout was clean. All 23 pytest cases passed in 4.34s and two browser journeys passed in 11.2s. Earlier independent probes on this exact revision reproduced the following gaps.

* P0. File-wide type inference changed the training profile when only a test token changed. A missing regression label confined to the holdout escaped validation.
* P1. Zero-IQR clipping could flatten binary signals. Preview rounded 1e-12 to zero. Short CSV rows were padded. Pipeline input schema was incomplete. Metadata lived in one process with global locking. No CI, persistent ownership or container verification.
* P2. Static recommendations lacked suitability evaluation. History kept summaries. A large React component owned five tabs. Benchmarks omitted peak memory and I/O.
* P3. Spec progress and archive naming were stale.

Retain the existing FastAPI routes, React/Vite app, loader interface, sklearn steps, ticket approval, JSON replay, optional loopback assistant and test contracts. Existing limits, token expiry, temporary parsing and target protection are useful but insufficient for public hosting. No Docker or GitHub CLI found. No existing AGENTS file, database or tracked workflows.
