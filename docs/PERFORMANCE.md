# Stage measurements

Windows 11, Intel Core 5 210H, Python 3.13.17, CPU. Run `.\scripts\benchmark.ps1 --rows 1000 10000 100000`. Each seeded frame has four columns including a binary outcome. Mixed mode has two integer inputs and one label input. The 80% training slice uses a scale step (frequency for categorical). CSV generation is outside elapsed stages. CPU includes generation. RSS peak is a process high-water mark shared across successive sizes. Values below are seconds except memory in MiB.

|Rows / mode|Read|Split + infer|Profile + detection|Transform|CSV|Dummy 3-fold comparison|CPU|Peak|
|---|---:|---:|---:|---:|---:|---:|---:|---:|
|1000 mixed|.0188|.0778|.2453|.0396|.0140|1.8732|2.281|189.4|
|10000 mixed|.0747|.1512|.3016|.0337|.0735|2.2577|2.922|196.3|
|100000 mixed|.7045|1.0605|1.1632|.0525|.7525|outside model budget|3.953|237.0|
|1000 numeric, initial|.0246|.0957|.3022|.0569|.0195|2.7271|2.375|188.5|
|1000 categorical, initial|.0182|.0691|.4519|.0376|.0147|1.8300|2.250|189.2|

Initial mixed split times were .0884, .2022 and 2.0241. The revised inference reuses training conversions and checks holdout identifiers. Other stages also varied under concurrent load. These single observations do not establish a causal speedup. Repeat in isolated processes before setting service objectives. The script checks free memory and elapsed time between stages. Its 500k cell cap excludes million-row experiments. The script raises the row ceiling only for benchmarking. Concurrent loads and remote services remain unmeasured.

## Reproduction without PowerShell scripts

Run these commands from the repository root using the existing external environment. The local execution policy blocked the .ps1 wrapper during verification. No policy change is needed.

```powershell
$python = Join-Path $HOME '.venvs/ml-data-doctor/Scripts/python.exe'
& $python -B benchmarks/measure.py --rows 1000 --api --seconds 120
& $python -B benchmarks/measure.py --rows 10000 100000
& $python -B benchmarks/measure.py --rows 1000 --mode numeric
& $python -B benchmarks/measure.py --rows 1000 --mode categorical
```

The standalone process ignores inherited DOCTOR_* configuration so it cannot select the user's database or bucket. Default seed is 42. Use --columns 2 through 30 and --rows 10 through 100000, subject to the cell limit. Each size gets a 60-second default watchdog after imports. A timeout can leave an isolated temporary directory. Keep at least 512 MiB available. These checks limit benchmark scope but do not impose a hard operating-system memory quota.

## Detector and local API follow-up

|Mixed rows|Split (s)|Assessment including detection (s)|Core detection rerun (s)|Peak MiB|
|---:|---:|---:|---:|---:|
|1,000 with API|0.0699|0.2216|0.0239|292.6|
|10,000|0.1481|0.2878|0.0517|195.4|
|100,000|1.0529|1.1187|0.3749|236.8|

The core detector rerun calls detectors.checks.detect independently. It excludes advanced checks and readiness. Do not add that timing to the full assessment. The first run includes account creation and a second profile in process memory. The other sizes share one interpreter.

For one 1,000-row input the in-process FastAPI TestClient measured **53.3 ms** for upload and **67.8 ms** for submission. The worker histogram observed **45.8 ms** from job creation to start. The completed result with 800 training rows was observed **665.8 ms** after submission began, including 50 ms polling intervals. Intervals overlap. Login and server startup are outside endpoint timings. The benchmark checks exactly one queue observation, uses a temporary SQLite database and local thread and requires a working event loop. The restricted Windows sandbox blocked event-loop initialization. Measurements came from the approved run outside that sandbox. No network transit, Redis, S3 or PostgreSQL latency is included.

The follow-up 100,000-row run also measured 0.7156 s read, 0.0414 s transform and 0.8764 s CSV export. Profile and inference warrant repeated profiling before switching engines. For deployment capacity planning, repeat with representative widths, concurrency and service infrastructure. The 100,000-row override is benchmark-only. The application defaults to 50,000 rows.
