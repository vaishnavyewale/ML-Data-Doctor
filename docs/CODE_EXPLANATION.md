# Code walkthrough

Read this alongside [the architecture](ARCHITECTURE.md). All backend paths below start at [src/ml_data_doctor](../src/ml_data_doctor). Run `.\.venv\Scripts\python.exe -m pytest -q` at the repository root after experiments.

## 1. Reading data

[profiler/ingestion.py](../src/ml_data_doctor/profiler/ingestion.py) is the original local-file entry point. pathlib.Path makes filesystem checks independent of separator style. Pandas builds a DataFrame, and openpyxl reads Excel. DatasetIngestionError groups common missing file, format, parsing and OS failures for callers. Invalid argument types raise TypeError. load_dataset accepts str or Path. The asterisk makes preserve_text keyword-only, so existing callers retain Pandas defaults.

```python
with TemporaryDirectory() as folder:
    path = Path(folder) / ("source" + extension)
    path.write_bytes(raw)
    frame = load_dataset(path, preserve_text=True)
```

[profiler/upload.py](../src/ml_data_doctor/profiler/upload.py) wraps that loader. Line 1 creates a scoped directory. Exiting it removes the file even if parsing fails. Line 2 combines a controlled name and allowlisted suffix. A browser path cannot select a server file. Line 3 writes bytes without a text encoding change. Line 4 explicitly opts into empty-string missing values and string parsing. This preserves the label NA. The in-memory frame survives directory cleanup.

Before writing, read_upload checks size and suffix. BytesIO exposes memory as a file. TextIOWrapper decodes UTF-8 including BOM. csv.reader respects quoted commas. inspect_rows consumes a header and iterates remaining rows to check header uniqueness, width, row and cell limits. Short rows can be padded by Pandas. ZipFile checks declared expansion, openpyxl inspects the first worksheet in read-only mode, and installed defusedxml supports XML parsing protections. Never treat these limits as a complete sandbox for hostile workbooks.

After parsing, read_upload verifies nonempty shape, stringifies headers and checks memory. For each column, valid excludes gaps. The regular expression protects leading-zero identifiers and long digit sequences. pd.to_numeric with errors="coerce" is a probe. Only when every observed value parses does the function assign numeric values. Mixed labels remain text. Example `001, 003` stays textual. Inference can still change formatting. A future explicit schema would be preferable for domain-specific inputs.

**Check:** Why does a column containing 001 and 002 need different treatment from two measured quantities?

## 2. Profiling and recommendations

[profiler/report.py](../src/ml_data_doctor/profiler/report.py) uses NumPy for histograms, Pandas for describe and memory accounting, and JSON to turn a ten-row sample into arrays with nulls. describe takes one Series s. x drops missing values. numeric chooses a histogram or top-ten frequencies. Constant numbers get a single bin. zip pairs lower edges, upper edges and counts. profile gathers column summaries, counts gaps and duplicates and calls detect. The score is a bounded diagnostic, explained in [ML concepts](ML_CONCEPTS.md).

[detectors/checks.py](../src/ml_data_doctor/detectors/checks.py) defines fences and detect. fences returns two quartile-based thresholds. detect starts with duplicates across all fields. Per column, valid contains observed rows and k counts distinct values. The inner flag function captures the current name and removes suggested actions for the target. Outcome-specific branches check gaps, dominant classes, single classes and nonnumeric regression labels. A feature equal to the target is flagged. Empty columns stop early. Numeric columns get an IQR check. Text columns compare normalized counts, cardinality and numeric conversion success.

[recommendations/rules.py](../src/ml_data_doctor/recommendations/rules.py) stores RULES as a mapping from issue kind to rationale and cost. finding joins these strings to the evidence count, column and optional operation, converting NumPy counts to native integers for HTTP serialization. Adding a rule requires adding its text, a detector condition and tests for both matching and normal data. A warning without an action requires investigation.

[validation/compare.py](../src/ml_data_doctor/validation/compare.py) defines assess. It profiles training rows, attaches the holdout size and checks column order. These lines test repeated feature vectors.

```python
keys = [c for c in train if c != cfg.target]
count = hashes(test[keys], index=False).isin(hashes(train[keys], index=False)).sum()
```

1. The comprehension excludes the outcome. Matching inputs with different outcomes still matter.
2. hashes aliases Pandas hash_pandas_object. index=False compares values even when source row numbers differ.
3. isin returns one boolean per test row. Summing counts matches. Hash collisions are possible. This is a warning and does not establish dependence or remove rows.

**Check:** Can two different customers have identical measured features? What other grouping key could you inspect?

## 3. Contracts and splitting

[preprocessing/engine.py](../src/ml_data_doctor/preprocessing/engine.py) uses Pydantic BaseModel, ConfigDict and Field for runtime validation. Literal lists accepted choices. Settings contains task, optional target, holdout fraction and seed. Operation stores a single action and column. Frozen operations are hashable, enabling duplicate detection. Plan bounds an ordered list. Type annotations aid readers and tools. Pydantic performs actual request validation.

split first checks the objective and protects supervised runs from zero holdout or absent target. No split returns (df, None). Otherwise sklearn train_test_split shuffles with a fixed seed. Classification uses stratify when labels are complete. Too few examples for stratification produce an actionable error. Random splits are inappropriate for future forecasting or dependent group observations.

## 4. How learning is isolated

FeatureStep inherits TransformerMixin for fit_transform and BaseEstimator for estimator conventions. __init__ stores only op. fit inspects X and validates feature type and availability. parameter_ is learned state. The trailing underscore is a scikit-learn convention. It holds a scalar, fence pair, StandardScaler, OneHotEncoder or None. fit returns self. The optional y is unused.

```python
if a == "scale":
    self.parameter_ = StandardScaler().fit(X[[c]])
```

The first line dispatches a validated action. The second builds one scaler and fits a two-dimensional single-column frame. Single brackets would select a one-dimensional Series. Later transform calls use the saved object, including on test data.

transform copies X before editing. s is the selected Series, p the previously fitted parameter and out the candidate output. drop returns a reduced frame. median converts to floating point to allow fractional fills. mode keeps common values. clip uses fitted bounds. scale flattens a one-column result with ravel. normalize strips whitespace and case-folds. numeric rejects newly missing or excessive values. indicator inserts an integer feature. onehot constructs indexed names, prevents collisions, uses an already learned vocabulary and restores row indices. Missing inference labels are temporarily filled for transformation and explicitly set to zero afterwards. Unknown labels also become zero. Use parameter_.categories_[0] to map indices to labels.

execute is the orchestration layer. It rejects repeated operations. A leading deduplicate filters only training rows before fitting. Remaining operations must refer to original features and cannot target the outcome. The function creates a Pipeline of numbered steps, or an identity passthrough for an empty plan.

```python
features = model.fit_transform(train.drop(columns=target))
result = attach(features, train)
other = (
    attach(model.transform(test.drop(columns=target)), test)
    if test is not None
    else None
)
```

1. target is an empty list or a one-element list, so drop works for both tasks. Training alone determines every learned value.
2. Local helper attach rejects empty outputs, target-name collisions and index changes. It rejoins the untouched outcome by index.
3. The parentheses group a conditional expression across lines.
4. transform reuses training parameters. Calling fit_transform here would contaminate evaluation and change the feature scale.
5. Only run this branch when a holdout exists.
6. Otherwise the caller receives None. The final returned tuple also includes the fitted pipeline.

Example: train [1, 3, missing], test [missing, 1000]. Median is 2 and both missing values become 2. The extreme test observation cannot move the median. A separate per-column ColumnTransformer would work for independent branches but requires extra coordination for ordered dependent edits.

**Check:** Why would deleting rows inside a transformer break alignment with y?

## 5. Server and session lifecycle

[config.py](../src/ml_data_doctor/config.py) reads upload and idle budgets from os.environ at import time and defines row, cell, width and session limits. Restart after changing the environment.

[api.py](../src/ml_data_doctor/api.py) imports FastAPI routing, dependency injection, responses and static serving. dataclass groups Workspace state. field(default_factory=...) gives each workspace independent mutable history and timestamps. source is the original DataFrame. cfg and parts store the frozen objective and partition. before holds its profile. pending and applied are tuples of ticket, plan, after profile, processed training frame, optional holdout and pipeline. sessions maps random bearer tokens to these records. RLock allows nested guarded calls.

- expire compares monotonic time with touched. sweep sleeps between cleanup passes and moves synchronous cleanup off the event loop. lifespan starts sweep, yields while requests run and cancels cleanup on shutdown.
- guard checks the custom header and declared length and adds response protections. invalid produces a generic validation error, failure returns a bounded ValueError message, and unexpected logs an exception class and gives a generic response. No application logging of data rows is needed.
- workspace is a Depends provider. It validates the Authorization header, prunes expired entries, updates activity and returns the current object. info advertises limits and model availability.
- upload consumes request.stream in bounded chunks, parses in a worker thread and creates a random secrets token. close removes the authorized workspace. analyze freezes settings, calls split and assess and returns before.
- preview clears an older draft, executes the proposed plan and stores the candidate alongside a new ticket. This computes a disposable result before approval. apply verifies the X-Preview ticket, promotes pending to applied, clears pending and appends a version summary. A second click cannot apply the same ticket twice.
- ask passes the original analysis to the optional adapter. export selects the latest applied tuple, builds JSON files, and uses its nested csv helper to encode UTF-8 with BOM. ZipFile writes the bundle to BytesIO, joblib serializes the pipeline and Response attaches a download filename. No export path is supplied by the client.
- dist resolves the frontend build relative to this module. The final static mount runs only when the directory exists.

[assistant.py](../src/ml_data_doctor/assistant.py) reads MODEL at startup. Question bounds text length. explain constructs a prompt from up to 50 finding kinds and counts, row count and the user's question. HTTPX posts to a fixed loopback address with proxy environment disabled. Missing configuration and connection failures yield 503. There is no tool execution path. Users can still type sensitive values into questions, so keep questions generic.

[replay.py](../src/ml_data_doctor/replay.py) separates repeatable training from inference. argparse turns three paths into arguments under the __main__ guard. replay validates the original source, pops settings from JSON, validates remaining steps, splits and refits, then writes results under a newly created directory. Existing directories fail safely.

**Check:** What would happen if a stale ticket could promote a different preview?

## 6. Browser code

[frontend/index.html](../frontend/index.html) contains the root node and module script. [vite.config.ts](../frontend/vite.config.ts) activates Tailwind and proxies development requests. tsconfig.json enables strict checks and the JSX transform. package.json names scripts, and package-lock.json pins npm resolution. [style.css](../frontend/style.css) imports utilities and adds theme, focus, table overflow, responsive and chart styles.

[client.ts](../frontend/client.ts) defines Step, Issue, Profile, Version, Upload and Preview. These are compile-time descriptions of JSON. call<T> returns a Promise of the expected type. It selects DELETE for closing, POST when a body exists and GET otherwise. A File is sent as bytes. Other bodies use JSON.stringify. Headers carry the token and preview ticket. Non-success statuses throw an Error. Downloads use a Blob URL, a temporary link click and delayed URL revocation. The call avoids credentials in query strings.

[main.tsx](../frontend/main.tsx) imports React state and effect hooks plus createRoot. The demo is a small synthetic CSV string. actions maps operation names to explanations. App is the top-level component. React calls it again after state changes, then updates only changed DOM nodes.

```tsx
const [steps, plan] = useState<Step[]>([])
```

The square brackets unpack a pair. steps is the current array. plan is its setter. Step[] tells TypeScript which objects belong in the array. Empty brackets initialize it without selected changes. Calling plan triggers another render. A direct push can leave the view stale.

- useEffect with [] fetches info on mount. source holds the upload handle, task and target drive setup, p holds the initial profile and tab selects a screen. action and feature drive the editor. rejected tracks dismissals by finding index. preview stores the current candidate and history stores applied summaries.
- run sets busy, clears old errors, awaits a callback, surfaces exceptions and clears busy in finally. A disabled fieldset prevents ordinary double submission.
- upload checks extension and size before calling the API. The file input, drop handler and example all use this path. edit replaces the plan and invalidates the visible preview. add prevents duplicates and places deduplication first.
- The setup handler sends settings to analyze. Navigation maps labels to buttons. Findings handlers dismiss, restore or add an operation. Prepare removes entries with filter and sends the ordered list. Compare shows before and after, promotes the ticket and downloads only applied artifacts. The close handler deletes the session and reloads. The optional question handler sends one bounded question and displays plain text.
- createRoot binds App to the existing root element. JSX curly braces evaluate JavaScript. The && operator conditionally renders a section. map creates repeated components with keys. The spread operator copies arrays and objects. Optional chaining handles values absent before upload.

[Profile.tsx](../frontend/Profile.tsx) contains three reusable components. Metrics uses its local values helper to align five measurements with optional previous values. Sample maps column headers and row arrays into a scrollable table. Nullish coalescing displays Missing while preserving numeric zero. Explore stores filter and selected column index locally. The search filters buttons, selection updates the distribution and meter scales show counts. Display precision never changes exported data.

**Check:** Why should removing a step also remove the current preview?

## 7. Tests and tooling

- test_engine.py tests invalid input, Excel reading, heuristic flags, holdout isolation, invalid plans and a larger split. test_api.py exercises the full session and ZIP contract. test_regression.py adds loader errors, indicator and mode ordering, clipping, protected targets, two tokens and fitted artifact reuse. test_safety.py checks literal labels, replay, overwrite prevention, expiry, size limits, mocked local explanation payloads and constant-feature overlap.
- pytest.ini adds src to the import path. ruff.toml selects import and basic correctness checks. benchmark.py loops over synthetic sizes and times split, two assessments and a two-step fit using perf_counter. No file parsing or browser time is included.
- playwright.config.ts starts Uvicorn on a dedicated local port using the repository environment. workflow.spec.ts drives Chromium through desktop and mobile paths. The desktop test reads actual downloaded bytes. The mobile test verifies invalid input recovery, regression and page width.
- Dockerfile uses Node to build static assets and a non-root Python runtime. .dockerignore limits build inputs. .gitignore excludes local environments, uploads and generated results. The container is optional. No automated public deployment is configured.

Try deliberately moving the indicator after imputation in a synthetic test. Explain why the flag loses its information, then restore the intended order.
