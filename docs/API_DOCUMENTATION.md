# Local HTTP contract

Base URL `http://127.0.0.1:8000`. Send X-Doctor with value 1 for POST and DELETE. POST also needs Content-Length, supplied by browsers. Use JSON except for upload. Workspace endpoints require an Authorization header with Bearer followed by the workspace token. Keep tokens out of URLs and logs. In Compose, log in before uploading. Account routes use a separate HttpOnly, SameSite Strict cookie. An owned workspace requires the matching login as well.

| Method and route | Request | Response |
|---|---|---|
| GET /api/info | none | `{"maxBytes":5242880,"ttl":1800,"assistant":false}` under defaults |
| POST /api/register and /api/login | name and password in JSON | registration must be enabled, login establishes account cookie |
| POST /api/logout | empty JSON | ends login |
| GET /api/library | optional q filter | owned datasets |
| POST /api/library/{id}/open | empty JSON | new workspace token, settings, history, head and profiles |
| DELETE /api/library/{id} | account cookie | 200 when removed, 202 with cleanupPending when object cleanup is deferred |
| POST /api/fresh-analysis | existing workspace, empty JSON | new workspace from the original with no split or applied version |
| POST /api/upload?extension=.csv | raw file bytes, application/octet-stream. Also accepts .xlsx and .parquet. Optional plain name query and URL-encoded JSON X-Import header | `{"token":"…","columns":["age","city"],"rows":3}` |
| POST /api/analyze | `{"task":"explore","target":null,"holdout":0,"seed":42}` | Profile object below |
| POST /api/preview | `{"steps":[{"action":"median","column":"age"}]}` | `{"ticket":"…","after":Profile,"alreadyApplied":false}` |
| POST /api/apply | X-Preview header with latest unused ticket, body {} | array of Version objects |
| POST /api/restore/{version} | empty JSON, 0 selects the original | version, after and full plan steps |
| DELETE /api/versions/{version} | inactive leaf only | retained version history |
| GET /api/rows and /api/relationship | table or chart query | filtered records or sampled relationship data |
| GET /api/eligibility | column, zero-based page | labelled count, exact repeats and up to 20 missing-target rows. A proposed different target hides reserved rows |
| POST /api/change-analysis | Settings | draft profile from the original upload in this workspace, prior saved versions retained |
| GET /api/issues/{code}/rows | issue ID in path and page in query | bounded training evidence with source indices |
| GET /api/library/{id}/versions | account cookie | owned version choices for drift |
| POST /api/evaluate | experiment options, optional background=true | paired cross-validation or job ID for signed-in RQ execution |
| POST /api/collect/{id} | empty JSON | completed comparison for the active saved version, idempotent on repeat |
| GET /api/experiments | `page` starting at 0, optional `summary=true` | `tested` and evaluated version numbers in `evaluated`. Full responses add up to ten `runs` and `more` |
| POST /api/final | run, model, strategy and optional acknowledge | separate reserved test result. Prior inspection requires explicit acknowledgement |
| POST /api/drift | comparison settings | distribution and schema changes |
| GET or POST /api/contract | read current rules or test a draft with optional approval | rules or validation result |
| GET /api/events | signed-in workspace | latest 50 activity events |
| POST /api/jobs/{dataset} | owned dataset, kind, settings and applicable plan or experiment | new or matching active job ID |
| GET /api/jobs/{dataset} | account cookie | latest 30 jobs with state, kind, version and created, started and updated times |
| GET or DELETE /api/job/{id} | account cookie | inspect state and result or request cancellation |
| POST /api/job/{id}/retry | empty JSON, failed owned task only | submitted job ID |
| POST /api/ask | `{"question":"Why check duplicates?"}`, 1–600 characters | `{"answer":"…"}`, local model only |
| GET /api/export/{kind} | kind from table below | attachment with Content-Disposition |
| DELETE /api/session | none | `{"closed":true}` |
| GET /openapi.json | none | FastAPI-generated OpenAPI description. Raw stream and custom client headers are documented here. |
| GET / and /assets/* | browser navigation after build | HTML and hashed JS/CSS assets |

Settings defaults match the analyze example. Supervised example `{"task":"classification","target":"renewed","holdout":0.2,"seed":42}`. Regression also needs an outcome and nonzero fraction. Range 0–0.5. Seed is an integer from 0 through 2147483647. For split changes use change-analysis with the same token. The separate fresh-analysis route is retained for explicit copies. Set exclude_missing_target and deduplicate_before_split only after review. Review group, time, shuffle, stratify, identifiers, unavailable and feature_overrides before fitting. Unknown settings and operation fields are rejected.

For example, submit `{"models":["linear","tree"],"metric":"mae","folds":3,"strategy":"selected","compare":false}` for regression. Choose two to five folds within the original training profile’s `readiness.maxFolds`. This is an upper bound. Each fold still needs usable predictors, adequate classes and valid split boundaries. Model keys include linear (logistic for classification), tree, forest and regression-only ridge. A dummy prediction baseline is included. Optional compare adds minimal and recommended preparations. Use the returned run ID with `{"run":"…","model":"tree","strategy":"selected"}` on /api/final only after selection. Changing the algorithm or folds does not change the test split.

For /api/rows pass column, condition, q, optional upper for between, sort, descending, size (1–100) and zero-based page. Numeric equality compares values. Contains and starts match literal text. Invalid numeric input returns 422. For /api/contract, evidence selects a violation and page selects the source rows.

## Objects

- Supervised `readiness.checks` describe blockers, review items and automatic handling. The optional `typical` summary on numerical columns contains zoomed statistics, bins and the outside count. It leaves the full profile unchanged.
- Preview examples use zero-based source indices. Up to 20 modified rows and 20 removals are shown, with at most five changed cells per row and 120 characters per value. A single known operation can be attributed to a cell. Added and removed columns are reported separately. If `alreadyApplied` is true, skip applying. A valid repeat ticket is consumed without appending another version.
- Profile contains rows (training or exploration), heldOut, memory in bytes, missing cells, duplicates beyond first, score, columns, sample and issues. Sample is an array of at most ten row arrays in column order with null gaps.
- Column includes name, dtype, numeric boolean, unique nonmissing count, missing count, stats dictionary and bins of [label, count]. Stats may be empty. Numeric stats omit undefined standard deviations.
- Issue includes kind, evidence count, nullable column, nullable action, reason and cost. Counts vary by rule, for example excess rows, extreme values or distinct labels.
- Version contains version starting at 1, rows, score and steps. Also includes parent, created (Unix seconds), settings, affected count and fingerprint. Applying twice with the same ticket fails.
- Steps are ordered, at most 100, with no identical pairs. Use deduplicate first with column null. Other actions require an original feature name. Options include normalize (labels), numeric, median, mean, constant, mode, clip, scale, minmax, robust, indicator, onehot, frequency, rare, ordinal, log, power and drop. Only constant and ordinal accept a value. Review the preview and obtain user approval for lossy changes before submitting its one-use ticket. Empty steps are valid. An incompatible order such as drop then scale fails.

| Kind | Body |
|---|---|
| clean | clean.csv, UTF-8 BOM, transformed training rows or all exploration rows |
| test | test.csv, transformed holdout in split order |
| config | config.json with settings and steps for refitting |
| history | history.json with all applied Versions |
| report | report.json with before and after Profiles and formula |
| parquet and excel | processed training data |
| schema and contract | JSON schema or validation rules |
| yaml and python | YAML rules or pipeline script |
| quality, readiness, evaluation and drift | PDF reports. Run the corresponding assessment first |
| bundle | doctor.zip with all applicable files and fitted pipeline.joblib |

## Executable example for local guest mode

```python
import httpx
with httpx.Client(base_url="http://127.0.0.1:8000/api/", headers={"X-Doctor":"1"}) as c:
    upload = c.post("upload?extension=.csv", content=b"age,city\n20,A\n,B\n40,B").raise_for_status()
    c.headers["Authorization"] = "Bearer " + upload.json()["token"]
    try:
        before = c.post("analyze", json={}).raise_for_status().json()
        plan = {"steps":[{"action":"median","column":"age"}]}
        draft = c.post("preview", json=plan).raise_for_status().json()
        print(before["missing"], draft["after"]["missing"])  # 1 0
        c.post("apply", headers={"X-Preview":draft["ticket"]}, json={}).raise_for_status()
        print(c.get("export/clean").raise_for_status().text)
    finally:
        c.delete("session")
```

## Failures

JSON errors use `{"detail":"Preview again before applying."}` or another message. 401 indicates an invalid or expired workspace, 403 a missing client header, 409 a missing prerequisite or stale ticket, 413 a missing or excessive length (64 KiB for non-file POSTs), 422 invalid fields, format, data or selections, 429 six active sessions, 500 unexpected server failure and 503 an unavailable dependency or disabled assistant. Unknown paths can return 404 and unsupported methods 405. Reopen from the library or re-upload after expiry. Correct an invalid step and preview again.
