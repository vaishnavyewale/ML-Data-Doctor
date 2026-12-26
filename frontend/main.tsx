import { useState, useEffect } from "react";
import { createRoot } from "react-dom/client";
import {
  call,
  type Config,
  type Profile,
  type Upload,
  type Step,
  type Version,
  type Preview,
} from "./client";
import { Metrics, Sample, Explore } from "./Profile";
import "./style.css";
import {
  Changes,
  available,
  Impact,
  canMove,
  skippedReason,
} from "./Preparation";
import { Comparison } from "./Comparison";
import { Review, groupIssues, RemainingFindings } from "./Review";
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

import { actions, actionNames, groups, demo } from "./operations";
import { approve, Multi, Eligibility } from "./Setup";
import { Guide } from "./Guide";
import { Experiments, History, algorithmName } from "./Experiments";
function Activity({
  token,
  run,
}: {
  token: string;
  run: import("./client").Runner;
}) {
  type Event = {
    kind: string;
    sequence: number;
    created: number;
    payload: {
      version?: number;
      model?: string;
      objective?: string;
      best?: string;
      steps?: Step[];
      valid?: boolean;
      review?: number;
    };
  };
  const [events, set] = useState<Event[]>();
  const titles: Record<string, string> = {
    version: "Version created",
    evaluation: "Model comparison completed",
    final: "Reserved test evaluated",
    drift: "Distribution comparison completed",
    contract: "Rules approved",
    validation: "Rules checked",
    head: "Version restored",
    retired: "Version retired",
  };
  return (
    <article>
      <h2>Activity History</h2>
      <button
        type="button"
        onClick={() =>
          run("Loading events", async () =>
            set(await call<Event[]>("events", token)),
          )
        }
      >
        View recent events
      </button>
      {events?.length === 0 && <p>No saved events yet.</p>}
      {events?.map((e) => (
        <details key={e.sequence}>
          <summary>
            {new Date(e.created * 1000).toLocaleString()} ·{" "}
            {titles[e.kind] ?? e.kind}{" "}
            {e.payload.version != null ? " · v" + e.payload.version : ""}
          </summary>
          {e.payload.steps?.map((s) => (
            <p key={s.action + s.column}>
              {actionNames[s.action]} · {s.column}
            </p>
          ))}
          {e.payload.best && (
            <p>
              Best observed mean ·{" "}
              {algorithmName(e.payload.best, e.payload.objective)}
            </p>
          )}
          {e.kind === "final" && e.payload.model && (
            <p>{algorithmName(e.payload.model, e.payload.objective)}</p>
          )}
          {e.payload.valid != null && (
            <p>{e.payload.valid ? "Passed" : "Violations detected"}</p>
          )}
          {e.payload.review != null && (
            <p>{e.payload.review} features require review</p>
          )}
          <details>
            <summary>Advanced technical details</summary>
            <pre>{JSON.stringify(e.payload, null, 2)}</pre>
          </details>
        </details>
      ))}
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
    "Activity & Tasks",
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
    ["Advanced Tools", [7, 8, 9, 10]],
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
  const [action, pick] = useState(""),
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
    [editing, setEditing] = useState<number | null>(null),
    [dark, theme] = useState(localStorage.getItem("theme") === "dark");
  const [method, detect] = useState("iqr"),
    [family, model] = useState("unknown"),
    [role, strategy] = useState(""),
    [roleColumn, assign] = useState(""),
    [ids, mark] = useState<string[]>([]),
    [future, exclude] = useState<string[]>([]),
    [preserve, keep] = useState<string[]>([]);
  const [confirmed, confirmAvailability] = useState(false);
  const [override, overrideKeys] = useState<string[]>([]),
    [seed, setSeed] = useState(42),
    [shuffle, setShuffle] = useState(true),
    [stratify, setStratify] = useState(true);
  const [excludeLabels, excludeMissing] = useState(false),
    [dedupe, deduplicate] = useState(false),
    [custom, customize] = useState(false),
    [changing, changingSetup] = useState(false),
    [reuse, reusePlan] = useState(false),
    [notice, notify] = useState(""),
    [skipped, skip] = useState<string[]>([]);
  const [runRevision, refreshRuns] = useState(0);
  const dirty =
    !!preview?.ticket ||
    JSON.stringify(steps) !==
      JSON.stringify(history.find((v) => v.version === head)?.steps ?? []);
  async function editSetup() {
    if (
      !(await approve(
        "Update analysis? A new split will use the original data. Saved versions and experiments stay available. You can reuse compatible steps or start fresh. Any unsaved draft will be replaced when you analyze.",
        "Edit setup",
      ))
    )
      return;
    changingSetup(true);
    reusePlan(!!steps.length);
    go(0);
    choose("explore");
    protect("");
    excludeMissing(false);
    deduplicate(false);
    confirmAvailability(false);
    strategy("");
    assign("");
  }
  function setConfig(cfg: Config) {
    context(cfg);
    choose(cfg.task);
    protect(cfg.target ?? "");
    split(cfg.holdout || 0.2);
    customize(!!cfg.holdout && ![0.1, 0.2, 0.25, 0.3].includes(cfg.holdout));
    setSeed(cfg.seed ?? 42);
    setShuffle(cfg.shuffle ?? true);
    setStratify(cfg.stratify ?? true);
    strategy(cfg.time ? "time" : cfg.group ? "group" : "");
    assign(cfg.time ?? cfg.group ?? "");
    mark(cfg.identifiers ?? []);
    exclude(cfg.unavailable ?? []);
    keep(cfg.text ?? []);
    overrideKeys(cfg.feature_overrides ?? []);
    confirmAvailability(!!cfg.availability_confirmed);
    detect(cfg.method ?? "iqr");
    model(cfg.family ?? "unknown");
    excludeMissing(!!cfg.exclude_missing_target);
    deduplicate(!!cfg.deduplicate_before_split);
  }
  function setup() {
    return {
      task,
      seed,
      shuffle,
      stratify,
      feature_overrides: override,
      exclude_missing_target: !!target && excludeLabels,
      deduplicate_before_split: !!target && dedupe,
      target: target || null,
      availability_confirmed: confirmed,
      holdout: target ? holdout : 0,
      method,
      family,
      ...(role && target ? { [role]: roleColumn } : {}),
      identifiers: ids,
      unavailable: future,
      text: preserve,
    };
  }
  function open(v: Upload) {
    save(v);
    name(v.name);
    activate(v.head);
    record(v.history);
    if (v.settings && v.before) {
      setConfig(v.settings);
      report(v.before);
      select(v.before.columns.find((c) => c.role === "feature")?.name ?? "");
      plan(v.history.find((x) => x.version === v.head)?.steps || []);
      if (v.after) show({ ticket: "", after: v.after });
    }
  }
  function restore(n: number) {
    run("Restoring", async () => {
      if (
        dirty &&
        !(await approve(
          "Restore this version and replace the unsaved draft? Saved versions remain available.",
          "Restore version",
        ))
      )
        return;
      const r = await call<{
        before: Profile;
        settings: Config;
        after: Profile;
        steps: Step[];
      }>("restore/" + n, token, {});
      setConfig(r.settings);
      report(r.before);
      reject([]);
      skip([]);
      select(r.before.columns.find((c) => c.role === "feature")?.name ?? "");
      pick("");
      save((prev) =>
        prev
          ? {
              ...prev,
              head: n,
              settings: r.settings,
              before: r.before,
              after: n ? r.after : undefined,
            }
          : prev,
      );
      activate(n);
      plan(r.steps);
      show(n ? { after: r.after, ticket: "" } : undefined);
      notify("Version restored.");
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
    notify("");
    fail("");
    try {
      await fn();
      const messages: Record<string, string> = {
        "Checking rules": "Validation complete.",
        "Comparing folds": "Cross-validation complete.",
        Queuing: "Task queued.",
        Retiring: "Version retired.",
        "Evaluating test": "Final test complete.",
      };
      if (messages[label]) notify(messages[label]);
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
      name(f.name);
    });
  }
  function edit(next: Step[]) {
    if (p) {
      const problem = next.find(
        (s, i) => !available(p, next.slice(0, i), s.column ?? "", s.action),
      );
      if (problem) {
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
    setEditing(null);
    parameterize("");
    show(undefined);
    fail("");
  }
  function saveTreatment(step: Step) {
    if (editing === null) {
      add(step);
      return;
    }
    edit(steps.map((prior, i) => (i === editing ? step : prior)));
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

  function previewPlan(next: Step[]) {
    run("Fitting steps", async () => {
      const proposal = await call<Preview>("preview", token, { steps: next });
      plan(next);
      show(proposal.alreadyApplied ? { ...proposal, ticket: "" } : proposal);
      go(4);
    });
  }
  const after = preview?.after;
  const features = source?.columns.filter((x) => x !== target) ?? [];
  const earlier = editing === null ? steps : steps.slice(0, editing);
  const allowed = Object.keys(actions).filter(
    (a) =>
      p &&
      available(p, earlier, feature, a) &&
      (editing === null || a !== "deduplicate"),
  );
  const operation = allowed.includes(action) ? action : "";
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
                  if (
                    dirty &&
                    !(await approve(
                      "Sign out and discard unsaved changes?",
                      "Sign out",
                    ))
                  )
                    return;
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
                  if (
                    dirty &&
                    !(await approve(
                      "Close and discard unsaved changes?",
                      "Close dataset",
                    ))
                  )
                    return;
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
        {notice && (
          <p role="status" className="plan-status">
            {notice}
          </p>
        )}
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
          ) : !p || changing ? (
            <article className="max-w-2xl mx-auto mt-12 space-y-4">
              <small>
                {task === "explore"
                  ? "SET UP ANALYSIS"
                  : "1 · Choose what to predict"}
              </small>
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
                  <p>
                    Review missing values and duplicates before prediction. You
                    can also proceed directly to setup. Past cleaning outside
                    this application cannot be verified.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      choose("explore");
                      protect("");
                    }}
                  >
                    Review &amp; Clean Data
                  </button>{" "}
                  <button
                    type="button"
                    onClick={() => document.getElementById("target")?.focus()}
                  >
                    Continue to ML Setup
                  </button>
                  <label>
                    Target
                    <select
                      id="target"
                      value={target}
                      onChange={(e) => {
                        const c = e.target.value;
                        protect(c);
                        excludeMissing(false);
                        deduplicate(false);
                        exclude(future.filter((n) => n !== c));
                        keep(preserve.filter((n) => n !== c));
                      }}
                    >
                      <option value="">Choose outcome</option>
                      {source.columns.map((c) => (
                        <option key={c}>{c}</option>
                      ))}
                    </select>
                  </label>
                  {target && (
                    <Eligibility
                      key={target}
                      token={token}
                      target={target}
                      exclude={excludeLabels}
                      dedupe={dedupe}
                      change={excludeMissing}
                      remove={deduplicate}
                      back={() => {
                        choose("explore");
                        protect("");
                      }}
                    />
                  )}
                  <label>
                    Train/Test Split
                    <select
                      value={custom ? "custom" : holdout}
                      onChange={(e) => {
                        customize(e.target.value === "custom");
                        if (e.target.value !== "custom")
                          split(Number(e.target.value));
                      }}
                    >
                      {[0.2, 0.3, 0.1, 0.25].map((n) => (
                        <option key={n} value={n}>
                          {100 - n * 100}% training / {n * 100}% test
                        </option>
                      ))}
                      <option value="custom">Custom</option>
                    </select>
                  </label>
                  {custom && (
                    <label>
                      Custom test percentage
                      <input
                        type="number"
                        min="1"
                        max="50"
                        value={holdout * 100}
                        onChange={(e) => split(+e.target.value / 100)}
                      />
                    </label>
                  )}
                  <details>
                    <summary>Split details · seed {seed}</summary>
                    <p>
                      The seed reproduces random assignments. Random splits mix
                      independent rows. Stratification preserves class
                      proportions. For repeated people or time series choose a
                      group or chronological key under Model context below.
                    </p>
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
                  </details>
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
                    Use only predictors available when a prediction would be
                    made. Exclude future information. Training rows determine
                    fitted parameters. Cross-validation splits training again.
                    The test partition stays reserved for independent
                    assessment.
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
                      <Multi
                        title="Unavailable at prediction"
                        names={features}
                        values={future}
                        change={exclude}
                      />
                    </>
                  )}
                  <Multi
                    title="Identifiers"
                    names={features}
                    values={ids}
                    change={mark}
                  />
                  <Multi
                    title="Override inferred identifiers"
                    names={source.columns}
                    values={override}
                    change={overrideKeys}
                  />
                  <small>
                    Only override a false detection. Training on keys can leak
                    identity and discard padding.
                  </small>
                  <Multi
                    title="Keep as text"
                    names={features}
                    values={preserve}
                    change={keep}
                  />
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
              {changing && (
                <div>
                  {!!steps.length && (
                    <label className="choice">
                      <input
                        type="checkbox"
                        checked={reuse}
                        onChange={(e) => reusePlan(e.target.checked)}
                      />
                      Reuse compatible steps and refit on training rows. Clear
                      to start fresh.
                    </label>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setConfig(settings as Config);
                      changingSetup(false);
                    }}
                  >
                    Cancel setup changes
                  </button>
                </div>
              )}
              <button
                type="button"
                className="primary"
                disabled={
                  task !== "explore" &&
                  (!target ||
                    holdout <= 0 ||
                    holdout > 0.5 ||
                    (!!role && !roleColumn))
                }
                onClick={() =>
                  run("Profiling", async () => {
                    if (
                      override.length > 0 &&
                      !(await approve(
                        "Allow these columns as features? Verify they are measurements, not record keys.",
                      ))
                    )
                      return;
                    const analysis = await call<Profile>(
                      changing ? "change-analysis" : "analyze",
                      token,
                      setup(),
                    );
                    const kept: Step[] = [],
                      omissions: string[] = [];
                    if (changing && reuse)
                      for (const step of steps) {
                        if (
                          available(
                            analysis,
                            kept,
                            step.column ?? "",
                            step.action,
                          )
                        )
                          kept.push(step);
                        else omissions.push(skippedReason(analysis, step));
                      }
                    skip(omissions);
                    plan(kept);
                    show(undefined);
                    activate(0);
                    reject([]);
                    pick("");
                    setEditing(null);
                    parameterize("");
                    changingSetup(false);
                    go(0);
                    save({
                      ...source,
                      head: 0,
                      before: analysis,
                      after: undefined,
                      settings: setup(),
                    });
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
              {target && tab !== 7 && (
                <p>
                  {p.rows} training · {p.heldOut} test · {p.unlabelled || 0}{" "}
                  unlabelled and {p.duplicatesExcluded || 0} duplicates
                  excluded. {p.readiness.strategy} split.
                </p>
              )}
              {!!skipped.length && (
                <details open>
                  <summary>Steps skipped during reuse</summary>
                  <ul>
                    {skipped.map((message) => (
                      <li key={message}>{message}</li>
                    ))}
                  </ul>
                </details>
              )}
              <Navigation
                tab={tab}
                findings={Array.from(groupIssues(p).values()).reduce(
                  (n, g) => n + g.size,
                  0,
                )}
                count={steps.length}
                visit={(i) => {
                  setEditing(null);
                  parameterize("");
                  go(i);
                  fail("");
                }}
              />
              {[0, 2, 3, 14, 5, 7, 10].includes(tab) && (
                <details open>
                  <summary>
                    {target
                      ? "1 · Choose what to predict"
                      : p.rows.toLocaleString() + " rows · Exploration mode"}
                  </summary>
                  <p>
                    {target
                      ? "Changing your objective or split starts from the original records."
                      : "Choose classification or regression to train models. Exploration uses all rows."}
                  </p>
                  <button type="button" onClick={editSetup}>
                    Edit setup
                  </button>
                </details>
              )}
              {(tab === 5 || (tab === 7 && !!target && (!head || dirty))) && (
                <Guide
                  original={p}
                  profile={head && source.after ? source.after : p}
                  head={head}
                  dirty={dirty}
                  steps={steps}
                  rejected={rejected}
                  token={token}
                  visit={go}
                  setup={editSetup}
                  preview={(next) => previewPlan(next)}
                />
              )}
              {tab === 12 && <Relationships p={p} token={token} run={run} />}
              {[10, 13].includes(tab) && (
                <div className="flex gap-2">
                  <button
                    type="button"
                    aria-pressed={tab === 10}
                    onClick={() => go(10)}
                  >
                    Running Tasks
                  </button>
                  <button
                    type="button"
                    disabled={!user}
                    aria-pressed={tab === 13}
                    onClick={() => go(13)}
                  >
                    Activity History
                  </button>
                </div>
              )}
              {tab === 13 && <Activity token={token} run={run} />}
              {tab === 7 && (
                <Experiments
                  changed={() => refreshRuns((v) => v + 1)}
                  key={head}
                  token={token}
                  run={run}
                  history={history}
                  head={head}
                  dirty={dirty}
                  visit={go}
                  config={settings as Config}
                  p={p}
                />
              )}
              {(tab === 7 || tab === 4) && !!history.length && (
                <History
                  key={String(head) + "-" + runRevision}
                  sourceRows={source.rows}
                  setup={editSetup}
                  restore={restore}
                  visit={go}
                  token={token}
                  head={head}
                  run={run}
                  history={history}
                />
              )}
              {tab === 5 && <Readiness p={head ? (source.after ?? p) : p} />}
              {tab === 6 && <Explorer token={token} run={run} />}
              {tab >= 8 && tab <= 10 && (
                <Lab
                  key={tab}
                  file={file}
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
                  {target && (
                    <button
                      type="button"
                      className="primary"
                      onClick={() => go(5)}
                    >
                      2 · Prepare for ML
                    </button>
                  )}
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
                    Check the evidence before changing values. Unusual records
                    can be valid.
                  </p>
                  {!p.issues.length && (
                    <article>
                      No rules triggered. Check domain assumptions before
                      training.
                    </article>
                  )}
                  <Review
                    token={token}
                    profile={p}
                    steps={steps}
                    dismissed={rejected}
                    dismiss={reject}
                    add={add}
                    customize={(column, method) => {
                      select(column);
                      pick(method);
                      parameterize("");
                      go(3);
                    }}
                  />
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
                      {editing !== null && (
                        <p>
                          Editing step {editing + 1}. Save to replace it or{" "}
                          <button
                            type="button"
                            onClick={() => {
                              setEditing(null);
                              parameterize("");
                            }}
                          >
                            Cancel editing
                          </button>
                        </p>
                      )}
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
                          <option value="">Choose an operation</option>
                          {Object.entries(groups).map(
                            ([group, keys]) =>
                              keys.some((k) => allowed.includes(k)) && (
                                <optgroup key={group} label={group}>
                                  {keys
                                    .filter((k) => allowed.includes(k))
                                    .map((k) => (
                                      <option key={k} value={k}>
                                        {actionNames[k]}
                                      </option>
                                    ))}
                                </optgroup>
                              ),
                          )}
                        </select>
                      </label>
                      {!allowed.length && (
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
                        disabled={
                          !operation ||
                          (["ordinal", "constant"].includes(operation) &&
                            !parameter.trim())
                        }
                        type="button"
                        onClick={() =>
                          saveTreatment({
                            action: operation,
                            ...(["constant", "ordinal"].includes(operation)
                              ? { value: parameter }
                              : {}),
                            column:
                              operation === "deduplicate" ? null : feature,
                          })
                        }
                      >
                        {editing === null ? "+ Add step" : "Save step"}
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
                      {steps.length} processing{" "}
                      {steps.length === 1 ? "step" : "steps"} · Deduplication
                      runs first. Move independent steps with the arrows.
                    </p>
                    {!steps.length && (
                      <p>
                        No steps selected. Preview unchanged data to export just
                        the profile and source.
                      </p>
                    )}
                    {steps.map((s, i) => (
                      <div className="plan-row" key={JSON.stringify(s)}>
                        <span title={actions[s.action]}>
                          <b>
                            {i + 1}. {actionNames[s.action]}
                          </b>
                          <br />
                          {s.column ?? "Entire dataset"} {s.value}
                        </span>
                        <div className="step-controls">
                          {!s.column && <span />}
                          {s.column && (
                            <button
                              type="button"
                              onClick={() => {
                                select(s.column ?? "");
                                pick(s.action);
                                parameterize(s.value ?? "");
                                setEditing(i);
                                go(3);
                              }}
                            >
                              Edit
                            </button>
                          )}
                          {[-1, 1].map((delta) => (
                            <button
                              key={delta}
                              type="button"
                              aria-label={
                                "Move step " +
                                (i + 1) +
                                (delta < 0 ? " up" : " down")
                              }
                              disabled={!canMove(p, steps, i, delta)}
                              onClick={() => {
                                const next = [...steps];
                                [next[i], next[i + delta]] = [
                                  next[i + delta],
                                  next[i],
                                ];
                                edit(next);
                              }}
                            >
                              {delta < 0 ? "↑" : "↓"}
                            </button>
                          ))}
                          <button
                            type="button"
                            onClick={() =>
                              edit(steps.filter((_, j) => i !== j))
                            }
                          >
                            Remove
                          </button>
                        </div>
                      </div>
                    ))}
                    <button
                      type="button"
                      className="primary"
                      disabled={editing !== null}
                      onClick={() => previewPlan(steps)}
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
                        {preview.alreadyApplied
                          ? "Changes already applied"
                          : preview.ticket
                            ? "Proposed result"
                            : "Applied result"}
                      </h2>
                      <p>
                        Steps in order ·{" "}
                        {steps
                          .map(
                            (s) =>
                              actionNames[s.action] + " " + (s.column ?? ""),
                          )
                          .join(" → ") || "No changes"}
                      </p>
                      <p>
                        {after.affected} affected rows · {after.removed} removed
                        · Data Quality Score {after.score}/100
                      </p>
                      {target && !preview.ticket && (
                        <button
                          type="button"
                          className="primary"
                          onClick={() => go(7)}
                        >
                          3 · Train and compare
                        </button>
                      )}
                      {needsReview && !!preview.ticket && (
                        <p className="warning">
                          Review changes before applying. Row removal,
                          conversion and grouping can lose information. Remove
                          unwanted steps in Processing Plan. The original stays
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
                      <Comparison before={p} after={after} />
                      <Changes after={after} />
                      <Metrics p={after} base={p} />
                      <div className="grid lg:grid-cols-2 gap-4">
                        <Sample p={p} title="Before" />
                        <Sample p={after} title="After" />
                      </div>
                      <RemainingFindings profile={after} />
                      {preview.ticket && (
                        <button
                          type="button"
                          className="primary"
                          onClick={() =>
                            run("Applying", async () => {
                              if (
                                needsReview &&
                                !(await approve(
                                  "Apply these potentially lossy changes to a new version? Cancel to revise your plan.",
                                ))
                              )
                                return;
                              const versions = await call<Version[]>(
                                "apply",
                                token,
                                {},
                                preview.ticket,
                              );
                              save({
                                ...source,
                                head: versions[versions.length - 1].version,
                                history: versions,
                                after: preview.after,
                              });
                              record(versions);
                              plan(versions[versions.length - 1].steps);
                              activate(versions[versions.length - 1].version);
                              show({ ...preview, ticket: "" });
                              notify("Version saved.");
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
                                onClick={async () => {
                                  if (
                                    await approve(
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
                            .map(
                              (x) =>
                                actionNames[x.action] + " " + (x.column ?? ""),
                            )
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
