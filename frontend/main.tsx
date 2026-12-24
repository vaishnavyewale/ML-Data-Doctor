import { useState, useEffect } from "react";
import { createRoot } from "react-dom/client";
import {
  call,
  type Profile,
  type Upload,
  type Step,
  type Version,
  type Preview,
} from "./client";
import { Metrics, Sample, Explore } from "./Profile";
import "./style.css";
import { Changes, available, Impact } from "./Preparation";
import { Help } from "./Help";
import { Overview } from "./Visuals";
const Relationships = lazy(() =>
  import("./Relationships").then((m) => ({ default: m.Relationships })),
);
import { Library, ImportOptions } from "./Library";
import { lazy, Suspense } from "react";
const Readiness = lazy(() =>
  import("./Lab").then((m) => ({ default: m.Readiness })),
);
const Explorer = lazy(() =>
  import("./Lab").then((m) => ({ default: m.Explorer })),
);
const Lab = lazy(() => import("./Lab").then((m) => ({ default: m.Lab })));

const actions: Record<string, string> = {
  mean: "Training average. Sensitive to extreme values.",
  minmax:
    "Map the training range to zero through one. New observations can exceed this range.",
  robust: "Center on the training median and scale by IQR.",
  log: "Log of one plus a nonnegative value. Changes feature units.",
  power: "Fit a Yeo-Johnson transformation. Review distribution changes.",
  frequency:
    "Replace categories with observed shares. Unseen labels map to zero.",
  rare: "Group labels below 1% into __OTHER__. May hide subgroups.",
  constant: "Fill missing entries with a chosen value.",
  ordinal: "Specify all levels separated by |. Unknown levels map to −1.",
  median: "Fill gaps with the training median. This may narrow the spread.",
  mode: "Fill with the most frequent training value. This can amplify the majority.",
  indicator:
    "Add a binary flag before filling missing values. It can capture collection bias.",
  normalize: "Trim whitespace and fold case. Distinct labels may merge.",
  numeric:
    "Convert numeric text to floating point. Leading zeros and precision can be lost.",
  clip: "Cap extremes at training IQR fences. Genuine extremes may matter.",
  scale:
    "Standardize using training mean and spread. Helpful for distance models, less interpretable.",
  onehot:
    "Expand up to 32 complete training labels. Unseen or missing test labels become all zeros.",
  drop: "Exclude the column. Check its predictive value first.",
  deduplicate:
    "Remove exact training duplicates first. Repeated observations may be valid.",
};
const demo =
  "age,city,visits,renewed\n22,Pune,3,yes\n35,Mumbai,7,no\n,Pune,4,yes\n28,pune,2,no\n28,pune,2,no\n42,Delhi,64,yes\n33,Delhi,5,yes\n31,Mumbai,2,no\n38,Pune,5,no\n25,Delhi,3,yes";
function Activity({
  token,
  run,
}: {
  token: string;
  run: import("./client").Runner;
}) {
  const [events, set] = useState("");
  return (
    <article>
      <h2>Activity History</h2>
      <button
        type="button"
        onClick={() =>
          run("Loading events", async () =>
            set(JSON.stringify(await call("events", token), null, 2)),
          )
        }
      >
        View recent events
      </button>
      {events && <pre>{events}</pre>}
    </article>
  );
}
function Navigation({
  tab,
  findings,
  count,
  visit,
}: {
  tab: number;
  findings: number;
  count: number;
  visit: (i: number) => void;
}) {
  const items = [
    "Overview",
    "Column Analysis",
    "Review Issues · " + findings,
    "Feature Preparation · " + count,
    "Compare & export",
    "ML Readiness",
    "Data Table",
    "Experiments",
    "Data Changes & Drift",
    "Data Validation Rules",
    "Background Tasks",
    "Help",
    "Feature Relationships",
    "Activity History",
    "Processing Plan",
  ];
  const groups: [string, number[]][] = [
    ["Overview", [0]],
    ["Explore Data", [6, 1, 12]],
    ["Data Preparation", [2, 3, 14]],
    ["Compare & export", [4]],
    ["ML Readiness", [5]],
    ["Advanced Tools", [7, 8, 9, 10, 13]],
    ["Help", [11]],
  ];
  const entry = (i: number) => (
    <button
      type="button"
      key={i}
      aria-pressed={i === tab}
      onClick={() => visit(i)}
    >
      {items[i]}
    </button>
  );
  return (
    <nav aria-label="Dataset workspace">
      {groups.map(([name, children]) =>
        children.length === 1 ? (
          entry(children[0])
        ) : (
          <details
            key={name}
            open={children.includes(tab) || window.innerWidth >= 800}
          >
            <summary>{name}</summary>
            <div className="navgroup">{children.map(entry)}</div>
          </details>
        ),
      )}
    </nav>
  );
}

function App() {
  const [info, setInfo] = useState<{
    maxBytes: number;
    ttl: number;
    assistant: boolean;
  }>();
  const [originalFile, remember] = useState<File>();
  const [source, save] = useState<Upload>(),
    [file, name] = useState(""),
    [busy, wait] = useState(""),
    [error, fail] = useState("");
  const [task, choose] = useState("explore"),
    [target, protect] = useState(""),
    [holdout, split] = useState(0.2);
  const [p, report] = useState<Profile>(),
    [tab, go] = useState(0),
    [steps, plan] = useState<Step[]>([]),
    [rejected, reject] = useState<number[]>([]);
  const [action, pick] = useState("median"),
    [feature, select] = useState(""),
    [preview, show] = useState<Preview>(),
    [history, record] = useState<Version[]>([]);
  const [question, ask] = useState(""),
    [answer, reply] = useState("");
  const token = source?.token || "";
  const [user, identify] = useState(""),
    [head, activate] = useState(0),
    [options, configure] = useState<object>({}),
    [settings, context] = useState<object>({}),
    [parameter, parameterize] = useState(""),
    [dark, theme] = useState(localStorage.getItem("theme") === "dark");
  const [method, detect] = useState("iqr"),
    [family, model] = useState("unknown"),
    [role, strategy] = useState(""),
    [roleColumn, assign] = useState(""),
    [ids, mark] = useState(""),
    [future, exclude] = useState(""),
    [preserve, keep] = useState("");
  const [confirmed, confirmAvailability] = useState(false);
  const [override, overrideKeys] = useState(""),
    [seed, setSeed] = useState(42),
    [shuffle, setShuffle] = useState(true),
    [stratify, setStratify] = useState(true);
  function setup() {
    return {
      task,
      seed,
      shuffle,
      stratify,
      feature_overrides: override
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
      target: target || null,
      availability_confirmed: confirmed,
      holdout: target ? holdout : 0,
      method,
      family,
      ...(role && target ? { [role]: roleColumn } : {}),
      identifiers: ids
        .split(",")
        .map((x) => x.trim())
        .filter(Boolean),
      unavailable: future
        .split(",")
        .map((x) => x.trim())
        .filter(Boolean),
      text: preserve
        .split(",")
        .map((x) => x.trim())
        .filter(Boolean),
    };
  }
  function open(v: Upload) {
    save(v);
    name(v.name);
    activate(v.head);
    record(v.history);
    if (v.settings && v.before) {
      context(v.settings);
      choose(v.settings.task);
      protect(v.settings.target || "");
      report(v.before);
      select(v.before.columns.find((c) => c.role === "feature")?.name ?? "");
      plan(v.history.find((x) => x.version === v.head)?.steps || []);
      if (v.after) show({ ticket: "", after: v.after });
    }
  }
  function restore(n: number) {
    run("Restoring", async () => {
      const r = await call<{ after: Profile; steps: Step[] }>(
        "restore/" + n,
        token,
        {},
      );
      activate(n);
      plan(r.steps);
      show(n ? { after: r.after, ticket: "" } : undefined);
    });
  }
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? "dark" : "light";
    localStorage.setItem("theme", dark ? "dark" : "light");
  }, [dark]);
  useEffect(() => {
    call<{ name: string; preferences?: { dark: boolean } }>("me")
      .then((v) => {
        identify(v.name || "");
        if (v.preferences?.dark !== undefined) theme(v.preferences.dark);
      })
      .catch(() => fail("Cannot check account."));
  }, []);

  useEffect(() => {
    call<NonNullable<typeof info>>("info")
      .then(setInfo)
      .catch(() =>
        fail("Cannot reach FastAPI. Check the local server and refresh."),
      );
  }, []);
  async function run(label: string, fn: () => Promise<void>) {
    wait(label);
    fail("");
    try {
      await fn();
    } catch (e) {
      fail(e instanceof Error ? e.message : "Request failed");
    } finally {
      wait("");
    }
  }
  function upload(f: File) {
    return run("Checking file", async () => {
      const ext = f.name.slice(f.name.lastIndexOf(".")).toLowerCase();
      if (
        ![".csv", ".xlsx", ".parquet"].includes(ext) ||
        !f.size ||
        f.size > (info?.maxBytes ?? 0)
      )
        throw Error(
          "Choose a nonempty CSV, XLSX or Parquet within the size limit.",
        );
      save(
        await call<Upload>(
          "upload?extension=" +
            ext +
            "&name=" +
            encodeURIComponent(f.name.slice(0, 100)),
          "",
          f,
          "",
          undefined,
          f.name === "Example.csv" ? {} : options,
        ),
      );
      remember(f);
      name(f.name);
    });
  }
  function edit(next: Step[]) {
    if (p) {
      const problem = next.find(
        (s, i) => !available(p, next.slice(0, i), s.column ?? "", s.action),
      );
      if (problem && next.length >= steps.length) {
        fail(
          "Check " +
            problem.action +
            " on " +
            (problem.column ?? "rows") +
            ". Review role, type and earlier steps.",
        );
        return;
      }
    }
    plan(next);
    show(undefined);
    fail("");
  }
  function add(step: Step) {
    if (
      steps.some((s) => s.column === step.column && s.action === step.action)
    ) {
      fail("Already in your plan.");
      return;
    }
    edit(step.action === "deduplicate" ? [step, ...steps] : [...steps, step]);
  }

  const after = preview?.after;
  const features = source?.columns.filter((x) => x !== target) ?? [];
  const allowed = Object.keys(actions).filter(
    (a) => p && available(p, steps, feature, a),
  );
  const operation = allowed.includes(action) ? action : (allowed[0] ?? "");
  const needsReview = steps.some((s) =>
    ["clip", "numeric", "drop", "rare", "normalize", "deduplicate"].includes(
      s.action,
    ),
  );
  return (
    <>
      <header>
        <div className="wrap flex items-center gap-3">
          <div className="logo">✚</div>
          <b className="text-lg">ML Data Doctor</b>
          <span className="ml-auto text-sm">
            {info ? "● Local workspace" : "Connecting…"}
          </span>
          <button
            type="button"
            onClick={() => {
              theme(!dark);
              if (user)
                run("Saving theme", async () => {
                  await call("preferences?dark=" + !dark, token, {});
                });
            }}
          >
            {dark ? "Light" : "Dark"}
          </button>
          {user && (
            <button
              type="button"
              onClick={() =>
                run("Signing out", async () => {
                  if (token) await call("session", token);
                  await call("logout", "", {});
                  location.reload();
                })
              }
            >
              Sign out · {user}
            </button>
          )}
          {source && (
            <button
              type="button"
              disabled={!!busy}
              onClick={() =>
                run("Closing", async () => {
                  try {
                    await call("session", token);
                  } finally {
                    location.reload();
                  }
                })
              }
            >
              Close dataset
            </button>
          )}
        </div>
      </header>
      <main className="wrap">
        {error && <div role="alert">{error}</div>}
        {busy && <div role="status">{busy}…</div>}
        <fieldset disabled={!!busy || !info} className="min-w-0 space-y-5">
          {!source ? (
            <>
              <Library run={run} user={user} open={open} />
              <div className="landing">
                <div>
                  <small>DATA PREPARATION / SYNTHETIC SAMPLE AVAILABLE</small>
                  <h1>
                    Know your data.
                    <br />
                    <span>Choose what changes.</span>
                  </h1>
                  <p>
                    Inspect patterns, review quality warnings and build a
                    reusable preprocessing pipeline. Every change starts with a
                    preview.
                  </p>
                  <button
                    type="button"
                    onClick={() => upload(new File([demo], "Example.csv"))}
                  >
                    Explore a sample dataset →
                  </button>
                </div>
                <article
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    if (!busy && info && e.dataTransfer.files[0])
                      upload(e.dataTransfer.files[0]);
                  }}
                >
                  <div className="drop">
                    <svg
                      aria-hidden="true"
                      width="58"
                      height="58"
                      viewBox="0 0 48 48"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                    >
                      <rect x="5" y="5" width="38" height="38" rx="8" />
                      <path d="M5 16h38M17 16v27M24 30l6-6 6 6m-6-6v13" />
                    </svg>
                    <h2>Drop your dataset here</h2>
                    <p>
                      CSV, XLSX or Parquet ·{" "}
                      {info && +(info.maxBytes / 1048576).toFixed(2)} MiB max
                    </p>
                    <label className="primary">
                      Choose file
                      <input
                        className="sr-only"
                        type="file"
                        accept=".csv,.xlsx,.parquet"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) upload(f);
                          e.target.value = "";
                        }}
                      />
                    </label>
                  </div>
                  <p>
                    UTF-8 CSV or first Excel sheet. Use a unique header row.
                    Blank cells count as missing. Sessions expire after{" "}
                    {info && info.ttl / 60} idle minutes.
                  </p>
                  <ImportOptions update={configure} />
                </article>
              </div>
            </>
          ) : !p ? (
            <article className="max-w-2xl mx-auto mt-12 space-y-4">
              <small>SET UP ANALYSIS</small>
              <h2>{file}</h2>
              <p>
                {source.rows} rows · {source.columns.length} columns
              </p>
              <label>
                Objective
                <select
                  value={task}
                  onChange={(e) => {
                    choose(e.target.value);
                    protect("");
                  }}
                >
                  <option value="explore">Explore all rows</option>
                  <option value="classification">
                    Classification · predict a class
                  </option>
                  <option value="regression">
                    Regression · predict a number
                  </option>
                </select>
              </label>
              {task !== "explore" ? (
                <>
                  <label>
                    Target
                    <select
                      value={target}
                      onChange={(e) => protect(e.target.value)}
                    >
                      <option value="">Choose outcome</option>
                      {source.columns.map((c) => (
                        <option key={c}>{c}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Holdout
                    <select
                      value={holdout}
                      onChange={(e) => split(+e.target.value)}
                    >
                      {[0.1, 0.2, 0.25, 0.3].map((x) => (
                        <option key={x} value={x}>
                          {x * 100}%
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Custom test fraction
                    <input
                      type="number"
                      min="0.01"
                      max="0.5"
                      step="0.01"
                      value={holdout}
                      onChange={(e) => split(+e.target.value)}
                    />
                  </label>
                  <label>
                    Random seed
                    <input
                      type="number"
                      min="0"
                      max="2147483647"
                      value={seed}
                      onChange={(e) => setSeed(+e.target.value)}
                    />
                  </label>
                  {!role && (
                    <label>
                      <input
                        type="checkbox"
                        checked={shuffle}
                        onChange={(e) => setShuffle(e.target.checked)}
                      />{" "}
                      Shuffle before splitting
                    </label>
                  )}
                  {!role && shuffle && task === "classification" && (
                    <label>
                      <input
                        type="checkbox"
                        checked={stratify}
                        onChange={(e) => setStratify(e.target.checked)}
                      />{" "}
                      Preserve class proportions
                    </label>
                  )}
                  <label>
                    Feature provenance
                    <select
                      value={confirmed ? "yes" : "unknown"}
                      onChange={(e) =>
                        confirmAvailability(e.target.value === "yes")
                      }
                    >
                      <option value="unknown">Availability unconfirmed</option>
                      <option value="yes">
                        I checked prediction-time availability and upstream
                        processing
                      </option>
                    </select>
                  </label>
                  <p>
                    Training rows determine fitted parameters. Cross-validation
                    splits training again. The test partition stays reserved for
                    independent assessment.
                  </p>
                </>
              ) : (
                <p>
                  All rows inform the profile and fitted steps. Choose a
                  prediction objective for a separate test set.
                </p>
              )}
              <details>
                <summary>Model context and detection</summary>
                <div className="grid sm:grid-cols-2 gap-3 mt-3">
                  {task !== "explore" && (
                    <>
                      <label>
                        Partition
                        <select
                          value={role}
                          onChange={(e) => {
                            strategy(e.target.value);
                            assign("");
                          }}
                        >
                          <option value="">Random / stratified</option>
                          <option value="group">Group</option>
                          <option value="time">Chronological</option>
                        </select>
                      </label>
                      {role && (
                        <label>
                          Partition key
                          <select
                            value={roleColumn}
                            onChange={(e) => assign(e.target.value)}
                          >
                            <option value="">Choose a feature</option>
                            {features.map((c) => (
                              <option key={c}>{c}</option>
                            ))}
                          </select>
                        </label>
                      )}
                      <label>
                        Model family
                        <select
                          value={family}
                          onChange={(e) => model(e.target.value)}
                        >
                          {["unknown", "linear", "tree"].map((x) => (
                            <option key={x}>{x}</option>
                          ))}
                        </select>
                      </label>
                      <label>
                        Unavailable at prediction · comma list
                        <input
                          value={future}
                          onChange={(e) => exclude(e.target.value)}
                        />
                      </label>
                    </>
                  )}
                  <label>
                    Identifiers · comma list
                    <input value={ids} onChange={(e) => mark(e.target.value)} />
                  </label>
                  <label>
                    Override inferred identifiers (comma-separated names)
                    <input
                      value={override}
                      onChange={(e) => overrideKeys(e.target.value)}
                    />
                    <small>
                      Only override a false detection. Training on keys can leak
                      identity. Numeric conversion can discard padding.
                    </small>
                  </label>
                  <label>
                    Keep as text · comma list
                    <input
                      value={preserve}
                      onChange={(e) => keep(e.target.value)}
                    />
                  </label>
                  <label>
                    Outlier review
                    <select
                      value={method}
                      onChange={(e) => detect(e.target.value)}
                    >
                      {["iqr", "z", "mad", "isolation", "lof"].map((x) => (
                        <option key={x}>{x}</option>
                      ))}
                    </select>
                  </label>
                </div>
              </details>
              <button
                type="button"
                className="primary"
                disabled={
                  task !== "explore" && (!target || (!!role && !roleColumn))
                }
                onClick={() =>
                  run("Profiling", async () => {
                    if (
                      override.trim() &&
                      !window.confirm(
                        "Allow these columns as features? Verify they are measurements, not record keys.",
                      )
                    )
                      return;
                    const analysis = await call<Profile>(
                      "analyze",
                      token,
                      setup(),
                    );
                    report(analysis);
                    context(setup());
                    select(
                      analysis.columns.find((c) => c.role === "feature")
                        ?.name ?? "",
                    );
                  })
                }
              >
                Analyze dataset →
              </button>
            </article>
          ) : (
            <>
              <div className="mt-8">
                <small>
                  {task.toUpperCase()}{" "}
                  {target &&
                    " / " +
                      target +
                      " · " +
                      p.heldOut +
                      (p.heldOut === 1 ? " row held out" : " rows held out")}
                </small>
                <h1>{file}</h1>
              </div>
              <Navigation
                tab={tab}
                findings={p.issues.length}
                count={steps.length}
                visit={(i) => {
                  go(i);
                  fail("");
                }}
              />
              {[2, 3, 14, 5, 7, 10].includes(tab) && (
                <details open={!target && [7, 10].includes(tab)}>
                  <summary>
                    ML objective · {task} {target} · {p.rows} training /{" "}
                    {p.heldOut} held out
                  </summary>
                  <p>
                    {target
                      ? "Split method: " +
                        p.readiness.strategy +
                        ". Only the training partition enters cross-validation."
                      : "To run experiments, choose classification or regression, a target and a test fraction before analysis. Apply a preview to create a version."}{" "}
                    Split changes require a fresh analysis of the original
                    records.
                  </p>
                  {originalFile ? (
                    <button
                      type="button"
                      onClick={() => {
                        if (
                          !window.confirm(
                            "Start a fresh analysis from the original file? Saved versions stay in the library. Unsaved work and guest versions in this workspace will close.",
                          )
                        )
                          return;
                        run("Closing analysis", async () => {
                          await call("session", token);
                          report(undefined);
                          save(undefined);
                          activate(0);
                          show(undefined);
                          record([]);
                          plan([]);
                          reject([]);
                          go(0);
                          await upload(originalFile);
                        });
                      }}
                    >
                      Configure a new objective
                    </button>
                  ) : (
                    <p>
                      Close this dataset and upload the original file to choose
                      another objective.
                    </p>
                  )}
                </details>
              )}
              {tab === 12 && <Relationships p={p} token={token} run={run} />}
              {tab === 13 && <Activity token={token} run={run} />}
              {tab === 5 && (
                <Readiness
                  p={head && preview && !preview.ticket ? preview.after : p}
                />
              )}
              {tab === 6 && <Explorer token={token} run={run} />}
              {tab >= 7 && tab <= 10 && (
                <Lab
                  key={tab}
                  token={token}
                  user={user}
                  id={source.id}
                  head={head}
                  settings={settings}
                  history={history}
                  run={run}
                  mode={tab}
                />
              )}
              {tab === 11 && (
                <article>
                  <h2>Workspace guide</h2>
                  <Help />
                  <p>
                    Review the profile and readiness. Add steps in Review Issues
                    or Feature Preparation. Preview changes before approving a
                    version. Every recipe starts with original data. The active
                    version supplies Data Table, Data Validation Rules, Data
                    Changes & Drift and Experiments.
                  </p>
                  <p>
                    Exploration fits all rows. Choose a supervised objective
                    before using results for model comparisons. Treat all scores
                    as diagnostics.
                  </p>
                  <p>
                    Downloads are private. Use Parquet for typed data and the
                    full ZIP for Python replay. CSV and Excel escape
                    formula-like text with an apostrophe.
                  </p>
                </article>
              )}
              {tab === 0 && (
                <>
                  <Metrics p={p} />
                  <Overview p={p} />
                  <Sample
                    p={p}
                    title={
                      target ? "Original training sample" : "Original sample"
                    }
                  />
                  <button
                    type="button"
                    className="primary"
                    onClick={() => go(2)}
                  >
                    Review findings →
                  </button>
                </>
              )}
              {tab === 1 && <Explore p={p} />}
              {tab === 2 && (
                <>
                  <div className="flex flex-wrap justify-between gap-2">
                    <h2>Review suggestions</h2>
                    <button
                      type="button"
                      className="primary"
                      onClick={() => go(3)}
                    >
                      View plan ({steps.length}) →
                    </button>
                  </div>
                  <p>
                    Statistical rules can flag valid observations. Only added
                    steps enter your plan.
                  </p>
                  {!p.issues.length && (
                    <article>
                      No rules triggered. Check domain assumptions before
                      training.
                    </article>
                  )}
                  {p.issues.map((i, j) => {
                    const active = steps.some(
                      (s) => s.action === i.action && s.column === i.column,
                    );
                    return (
                      <article key={i.id}>
                        <small>
                          {i.column || "Dataset"} · {i.count}
                        </small>
                        <h3>
                          {i.kind} · {i.risk}
                        </h3>
                        <small>
                          {i.severity} ·{" "}
                          {i.percent === null
                            ? "Aggregate evidence"
                            : i.percent.toFixed(2) + "% of rows"}
                        </small>
                        {rejected.includes(j) ? (
                          <button
                            type="button"
                            onClick={() =>
                              reject(rejected.filter((x) => x !== j))
                            }
                          >
                            Restore suggestion
                          </button>
                        ) : (
                          <>
                            <p>
                              {i.reason} {i.cost}
                            </p>
                            <div className="flex gap-2">
                              {i.action && (
                                <button
                                  type="button"
                                  disabled={
                                    active ||
                                    !available(
                                      p,
                                      steps,
                                      i.column ?? "",
                                      i.action ?? "",
                                    )
                                  }
                                  onClick={() =>
                                    i.action &&
                                    add({ action: i.action, column: i.column })
                                  }
                                >
                                  {active ? "In plan" : "Add " + i.action}
                                </button>
                              )}
                              <button
                                type="button"
                                disabled={active}
                                onClick={() => reject([...rejected, j])}
                              >
                                Dismiss
                              </button>
                            </div>
                          </>
                        )}
                      </article>
                    );
                  })}
                  {info?.assistant && (
                    <article>
                      <h2>Ask the local model</h2>
                      <p>
                        Shares finding counts and your question with local
                        Ollama. Verify its advice.
                      </p>
                      <input
                        aria-label="Question"
                        value={question}
                        onChange={(e) => ask(e.target.value)}
                        maxLength={600}
                      />
                      <button
                        type="button"
                        disabled={!question}
                        onClick={() =>
                          run("Asking", async () =>
                            reply(
                              (
                                await call<{ answer: string }>("ask", token, {
                                  question,
                                })
                              ).answer,
                            ),
                          )
                        }
                      >
                        Ask
                      </button>
                      <p>{answer}</p>
                    </article>
                  )}
                </>
              )}
              {(tab === 3 || tab === 14) && (
                <div className="grid md:grid-cols-2 gap-5">
                  {tab === 3 && (
                    <article className="space-y-4">
                      <h2>Feature Preparation</h2>
                      <label>
                        Feature
                        <select
                          value={feature}
                          onChange={(e) => {
                            select(e.target.value);
                            parameterize("");
                            pick("");
                          }}
                        >
                          {p.columns.map((c) => (
                            <option
                              key={c.name}
                              value={c.name}
                              disabled={c.role !== "feature"}
                            >
                              {c.name} · {c.role}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label>
                        Operation
                        <select
                          value={operation}
                          onChange={(e) => {
                            pick(e.target.value);
                            parameterize("");
                          }}
                        >
                          {allowed.map((a) => (
                            <option key={a} value={a}>
                              {a}
                            </option>
                          ))}
                        </select>
                      </label>
                      {!operation && (
                        <p>
                          No compatible operation. Select another feature or
                          review existing steps.
                        </p>
                      )}
                      <p>{actions[operation]}</p>
                      {operation === "onehot" && (
                        <p className="warning">
                          One column per training label, up to 32. Review the
                          output width.
                        </p>
                      )}
                      {["ordinal", "constant"].includes(operation) && (
                        <label>
                          Parameter
                          <input
                            value={parameter}
                            onChange={(e) => parameterize(e.target.value)}
                          />
                        </label>
                      )}
                      <button
                        disabled={!operation}
                        type="button"
                        onClick={() =>
                          add({
                            action: operation,
                            ...(["constant", "ordinal"].includes(operation)
                              ? { value: parameter }
                              : {}),
                            column:
                              operation === "deduplicate" ? null : feature,
                          })
                        }
                      >
                        + Add step
                      </button>
                    </article>
                  )}
                  <article className={tab === 14 ? "md:col-span-2" : ""}>
                    {tab === 14 && (
                      <button type="button" onClick={() => go(3)}>
                        Add a custom step
                      </button>
                    )}
                    <h2 id="processing-plan">Processing Plan</h2>
                    <p>
                      {steps.length} treatments · {rejected.length} findings
                      dismissed
                    </p>
                    <p>
                      Each version starts from the original split. Remove and
                      add steps to change order. Deduplication runs first.
                    </p>
                    {!steps.length && (
                      <p>
                        No steps selected. Preview unchanged data to export just
                        the profile and source.
                      </p>
                    )}
                    {steps.map((s, i) => (
                      <div
                        className="flex items-center justify-between mb-3 gap-2"
                        key={JSON.stringify(s)}
                      >
                        <span title={actions[s.action]}>
                          {i + 1}. {s.action} · {s.column ?? "rows"} {s.value}
                        </span>
                        {i > 0 &&
                          s.action !== "deduplicate" &&
                          steps[i - 1].action !== "deduplicate" && (
                            <button
                              type="button"
                              aria-label={"Move step " + (i + 1) + " up"}
                              onClick={() => {
                                const next = [...steps];
                                [next[i - 1], next[i]] = [s, next[i - 1]];
                                edit(next);
                              }}
                            >
                              ↑
                            </button>
                          )}
                        <button
                          type="button"
                          onClick={() => edit(steps.filter((_, j) => i !== j))}
                        >
                          Remove
                        </button>
                      </div>
                    ))}
                    <button
                      type="button"
                      className="primary"
                      onClick={() =>
                        run("Fitting steps", async () => {
                          show(
                            await call<Preview>("preview", token, { steps }),
                          );
                          go(4);
                        })
                      }
                    >
                      Preview changes →
                    </button>
                  </article>
                </div>
              )}
              {tab === 4 && (
                <>
                  {after && preview ? (
                    <>
                      <h2>
                        {preview.ticket ? "Proposed result" : "Applied result"}
                      </h2>
                      <p>
                        Steps in order ·{" "}
                        {steps
                          .map((s) => s.action + " " + (s.column ?? ""))
                          .join(" → ") || "No changes"}
                      </p>
                      <p>
                        {after.affected} affected rows · {after.removed} removed
                        · {after.readiness.status}
                      </p>
                      {needsReview && (
                        <p className="warning">
                          Review changes before applying. Row removal,
                          conversion and grouping can lose information. Remove
                          unwanted steps in Prepare. The original stays
                          available.
                        </p>
                      )}
                      <Impact
                        after={after}
                        remove={
                          preview.ticket
                            ? () => {
                                edit(steps.filter((s) => s.action !== "clip"));
                                go(3);
                              }
                            : undefined
                        }
                      />
                      <Changes after={after} />
                      <Metrics p={after} base={p} />
                      <div className="grid lg:grid-cols-2 gap-4">
                        <Sample p={p} title="Before" />
                        <Sample p={after} title="After" />
                      </div>
                      <article>
                        <h2>Remaining findings · {after.issues.length}</h2>
                        {after.issues.map((i) => (
                          <p key={i.id}>
                            <b>
                              {i.column} {i.kind} ({i.count})
                            </b>{" "}
                            · {i.reason} {i.cost}
                          </p>
                        ))}
                      </article>
                      {preview.ticket && (
                        <button
                          type="button"
                          className="primary"
                          onClick={() =>
                            run("Applying", async () => {
                              if (
                                steps.some((s) =>
                                  [
                                    "clip",
                                    "drop",
                                    "numeric",
                                    "normalize",
                                    "rare",
                                  ].includes(s.action),
                                ) &&
                                !window.confirm(
                                  "Apply these potentially lossy changes to a new version? Cancel to revise your plan.",
                                )
                              )
                                return;
                              const versions = await call<Version[]>(
                                "apply",
                                token,
                                {},
                                preview.ticket,
                              );
                              record(versions);
                              activate(versions[versions.length - 1].version);
                              show({ ...preview, ticket: "" });
                            })
                          }
                        >
                          Apply changes
                        </button>
                      )}
                    </>
                  ) : (
                    <button type="button" onClick={() => go(3)}>
                      Build a plan to preview changes →
                    </button>
                  )}
                  {!!history.length && (
                    <article>
                      <h2>
                        {head
                          ? "Download applied version " + head
                          : "Original active"}
                      </h2>
                      <div className="flex flex-wrap gap-2">
                        {head > 0 && (
                          <button
                            type="button"
                            onClick={() =>
                              restore(
                                history.find((x) => x.version === head)
                                  ?.parent ?? 0,
                              )
                            }
                          >
                            Undo
                          </button>
                        )}
                        {history
                          .filter((x) => x.parent === head)
                          .map((x) => (
                            <button
                              type="button"
                              key={x.version}
                              onClick={() => restore(x.version)}
                            >
                              Redo v{x.version}
                            </button>
                          ))}
                      </div>
                      <p>
                        Exports contain private data. Import CSV as text in
                        spreadsheets to prevent formula execution. Only load
                        trusted pipeline files.
                      </p>
                      {head > 0 && (
                        <div className="grid sm:grid-cols-2 gap-4">
                          {Object.entries({
                            "Cleaned datasets": [
                              "clean.csv",
                              "excel.xlsx",
                              "parquet.parquet",
                              ...(p.heldOut ? ["test.csv"] : []),
                            ],
                            Reports: [
                              "quality.pdf",
                              "readiness.pdf",
                              "report.json",
                            ],
                            Reproducibility: [
                              "config.json",
                              "history.json",
                              "schema.json",
                            ],
                            "Validation rules": ["contract.json", "yaml.yaml"],
                            "Developer exports": ["python.py"],
                            "Complete bundle": ["bundle.zip"],
                          }).map(([heading, names]) => (
                            <section key={heading}>
                              <h3>{heading}</h3>
                              {names.map((filename) => (
                                <button
                                  key={filename}
                                  type="button"
                                  onClick={() =>
                                    run("Downloading", async () => {
                                      await call(
                                        "export/" + filename.split(".")[0],
                                        token,
                                      );
                                    })
                                  }
                                >
                                  {filename}
                                </button>
                              ))}
                            </section>
                          ))}
                        </div>
                      )}
                      <h3 className="mt-6">Transformation history</h3>
                      <p>
                        Undo selects the parent. Restore replays a saved recipe
                        from the original. Retire removes an inactive leaf from
                        navigation and cannot be undone here.
                      </p>
                      {history.map((v) => (
                        <p key={v.version}>
                          {head !== v.version && (
                            <button
                              type="button"
                              onClick={() => restore(v.version)}
                            >
                              Restore v{v.version}
                            </button>
                          )}{" "}
                          {head !== v.version &&
                            !history.some((h) => h.parent === v.version) && (
                              <button
                                type="button"
                                onClick={() => {
                                  if (
                                    confirm(
                                      "Remove this saved version from navigation? It cannot be restored from the workspace afterward.",
                                    )
                                  )
                                    run("Retiring", async () =>
                                      record(
                                        await call<Version[]>(
                                          "versions/" + v.version,
                                          token,
                                          undefined,
                                          "",
                                          "DELETE",
                                        ),
                                      ),
                                    );
                                }}
                              >
                                Retire
                              </button>
                            )}{" "}
                          <time>
                            {new Date(v.created * 1000).toLocaleString()}
                          </time>{" "}
                          · v{v.version} · {v.rows} rows · {v.score}/100 ·{" "}
                          {v.steps
                            .map((x) => x.action + " " + (x.column ?? ""))
                            .join(", ") || "Unchanged"}
                        </p>
                      ))}
                    </article>
                  )}
                </>
              )}
            </>
          )}
        </fieldset>
      </main>
    </>
  );
}
const container = document.getElementById("root");
if (container)
  createRoot(container).render(
    <Suspense fallback={<p role="status">Loading workspace…</p>}>
      <App />
    </Suspense>,
  );
