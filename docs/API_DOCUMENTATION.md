# Local HTTP contract

Base URL `http://127.0.0.1:8000`. Send `X-Doctor: 1` and Content-Length on every POST. Browsers calculate the length. Use JSON except for upload. All /api routes except info and upload require `Authorization: Bearer <token>`. No cookies. Do not put tokens in URLs. Successful responses are HTTP 200.

| Method and route | Request | Response |
|---|---|---|
| GET /api/info | none | `{"maxBytes":5242880,"ttl":1800,"assistant":false}` under defaults |
| POST /api/upload?extension=.csv | raw file bytes, application/octet-stream. Also accepts .xlsx | `{"token":"…","columns":["age","city"],"rows":3}` |
| POST /api/analyze | `{"task":"explore","target":null,"holdout":0,"seed":42}` | Profile object below |
| POST /api/preview | `{"steps":[{"action":"median","column":"age"}]}` | `{"ticket":"…","after":Profile}` |
| POST /api/apply | X-Preview header with latest unused ticket, body {} | array of Version objects |
| POST /api/ask | `{"question":"Why check duplicates?"}`, 1–600 characters | `{"answer":"…"}`, local model only |
| GET /api/export/{kind} | kind from table below | attachment with Content-Disposition |
| DELETE /api/session | none | `{"closed":true}` |
| GET /openapi.json | none | FastAPI-generated OpenAPI description. Raw stream and custom client headers are documented here. |
| GET / and /assets/* | browser navigation after build | HTML and hashed JS/CSS assets |

Settings defaults match the analyze example. Supervised example `{"task":"classification","target":"renewed","holdout":0.2,"seed":42}`. Regression also needs an outcome and nonzero fraction. Range 0–0.5. Seed is an integer from 0 through 2147483647. Split changes require a fresh upload. Unknown settings and operation fields are rejected.

## Objects

- Profile contains rows (training or exploration), heldOut, memory in bytes, missing cells, duplicates beyond first, score, columns, sample and issues. Sample is an array of at most ten row arrays in column order with null gaps.
- Column includes name, dtype, numeric boolean, unique nonmissing count, missing count, stats dictionary and bins of [label, count]. Stats may be empty. Numeric stats omit undefined standard deviations.
- Issue includes kind, evidence count, nullable column, nullable action, reason and cost. Counts vary by rule, for example excess rows, extreme values or distinct labels.
- Version contains version starting at 1, rows, score and steps. No timestamps. Applying twice with the same ticket fails.
- Steps are ordered, at most 100, with no identical pairs. Use deduplicate first with column null. Other actions require an original feature name. Options are normalize, numeric, median, mode, clip, scale, indicator, onehot and drop. Empty steps are valid. An incompatible order such as drop then scale fails.

| Kind | Body |
|---|---|
| clean | clean.csv, UTF-8 BOM, transformed training rows or all exploration rows |
| test | test.csv, transformed holdout in split order |
| config | config.json with settings and steps for refitting |
| history | history.json with all applied Versions |
| report | report.json with before and after Profiles and formula |
| bundle | doctor.zip with all applicable files and fitted pipeline.joblib |

## Executable example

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

JSON errors use `{"detail":"Preview again before applying."}` or another message. 401 indicates an invalid or expired workspace, 403 a missing client header, 409 a missing prerequisite or stale ticket, 413 a missing or excessive length (64 KiB for non-file POSTs), 422 invalid fields, format, data or selections, 429 six active sessions, 500 unexpected server failure and 503 a disabled or unavailable assistant. Unknown paths can return 404 and unsupported methods 405. Re-upload after expiry. Correct an invalid step and preview again.
