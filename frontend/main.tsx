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

const actions: Record<string, string> = {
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
  const [action, pick] = useState("median"),
    [feature, select] = useState(""),
    [preview, show] = useState<Preview>(),
    [history, record] = useState<Version[]>([]);
  const [question, ask] = useState(""),
    [answer, reply] = useState("");
  const token = source?.token || "";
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
    run("Checking file", async () => {
      const ext = f.name.slice(f.name.lastIndexOf(".")).toLowerCase();
      if (
        ![".csv", ".xlsx"].includes(ext) ||
        !f.size ||
        f.size > (info?.maxBytes ?? 0)
      )
        throw Error("Choose a nonempty CSV or XLSX within the size limit.");
      save(await call<Upload>("upload?extension=" + ext, "", f));
      name(f.name);
    });
  }
  function edit(next: Step[]) {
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
  const features = source?.columns.filter((x) => x !== target) ?? [];
  const after = preview?.after;
  return (
    <>
      <header>
        <div className="wrap flex items-center gap-3">
          <div className="logo">✚</div>
          <b className="text-lg">ML Data Doctor</b>
          <span className="ml-auto text-sm">
            {info ? "● Local workspace" : "Connecting…"}
          </span>
          {source && (
            <button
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
            <div className="landing">
              <div>
                <small>DATA PREPARATION / 01</small>
                <h1>
                  Know your data.
                  <br />
                  <span>Choose what changes.</span>
                </h1>
                <p>
                  Inspect patterns, review quality warnings and build a reusable
                  preprocessing pipeline. Every change starts with a preview.
                </p>
                <button onClick={() => upload(new File([demo], "Example.csv"))}>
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
                    CSV or XLSX ·{" "}
                    {info && +(info.maxBytes / 1048576).toFixed(2)} MiB max
                  </p>
                  <label className="primary">
                    Choose file
                    <input
                      className="sr-only"
                      type="file"
                      accept=".csv,.xlsx"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) upload(f);
                        e.target.value = "";
                      }}
                    />
                  </label>
                </div>
                <p>
                  UTF-8 CSV or first Excel sheet. Use a unique header row. Blank
                  cells count as missing. Sessions expire after{" "}
                  {info && info.ttl / 60} idle minutes.
                </p>
              </article>
            </div>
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
                  <p>
                    Only training rows inform summaries and fitted steps. Random
                    split with seed 42. Use separate group or time splits
                    upstream for dependent records.
                  </p>
                </>
              ) : (
                <p>
                  All rows inform the profile and fitted steps. Choose a
                  prediction objective for a separate test set.
                </p>
              )}
              <button
                className="primary"
                disabled={task !== "explore" && !target}
                onClick={() =>
                  run("Profiling", async () => {
                    report(
                      await call<Profile>("analyze", token, {
                        task,
                        target: target || null,
                        holdout: target ? holdout : 0,
                      }),
                    );
                    select(features[0] || "");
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
              <nav>
                {[
                  "Overview",
                  "Columns",
                  "Findings · " + p.issues.length,
                  "Prepare · " + steps.length,
                  "Compare & export",
                ].map((x, i) => (
                  <button
                    key={i}
                    aria-pressed={i === tab}
                    onClick={() => {
                      go(i);
                      fail("");
                    }}
                  >
                    {x}
                  </button>
                ))}
              </nav>
              {tab === 0 && (
                <>
                  <Metrics p={p} />
                  <Sample
                    p={p}
                    title={
                      target ? "Original training sample" : "Original sample"
                    }
                  />
                  <button className="primary" onClick={() => go(2)}>
                    Review findings →
                  </button>
                </>
              )}
              {tab === 1 && <Explore p={p} />}
              {tab === 2 && (
                <>
                  <div className="flex flex-wrap justify-between gap-2">
                    <h2>Review suggestions</h2>
                    <button className="primary" onClick={() => go(3)}>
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
                      <article key={j}>
                        <small>
                          {i.column || "Dataset"} · {i.count}
                        </small>
                        <h3>{i.kind}</h3>
                        {rejected.includes(j) ? (
                          <button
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
                                  disabled={active}
                                  onClick={() =>
                                    add({ action: i.action!, column: i.column })
                                  }
                                >
                                  {active ? "In plan" : "Add " + i.action}
                                </button>
                              )}
                              <button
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
              {tab === 3 && (
                <div className="grid md:grid-cols-2 gap-5">
                  <article className="space-y-4">
                    <h2>Add a transformation</h2>
                    <label>
                      Operation
                      <select
                        value={action}
                        onChange={(e) => pick(e.target.value)}
                      >
                        {Object.keys(actions).map((a) => (
                          <option key={a}>{a}</option>
                        ))}
                      </select>
                    </label>
                    {action !== "deduplicate" && (
                      <label>
                        Feature
                        <select
                          value={feature}
                          onChange={(e) => select(e.target.value)}
                        >
                          {features.map((x) => (
                            <option key={x}>{x}</option>
                          ))}
                        </select>
                      </label>
                    )}
                    <p>{actions[action]}</p>
                    <button
                      onClick={() =>
                        add({
                          action,
                          column: action === "deduplicate" ? null : feature,
                        })
                      }
                    >
                      + Add step
                    </button>
                  </article>
                  <article>
                    <h2>Ordered plan</h2>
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
                        key={i}
                      >
                        {i + 1}. {s.action} · {s.column ?? "rows"}
                        <button
                          onClick={() => edit(steps.filter((_, j) => i !== j))}
                        >
                          Remove
                        </button>
                      </div>
                    ))}
                    <button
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
                      <Metrics p={after} base={p} />
                      <div className="grid lg:grid-cols-2 gap-4">
                        <Sample p={p} title="Before" />
                        <Sample p={after} title="After" />
                      </div>
                      <article>
                        <h2>Remaining findings · {after.issues.length}</h2>
                        {after.issues.map((i, j) => (
                          <p key={j}>
                            <b>
                              {i.column} {i.kind} ({i.count})
                            </b>{" "}
                            · {i.reason} {i.cost}
                          </p>
                        ))}
                      </article>
                      {preview.ticket && (
                        <button
                          className="primary"
                          onClick={() =>
                            run("Applying", async () => {
                              record(
                                await call<Version[]>(
                                  "apply",
                                  token,
                                  {},
                                  preview.ticket,
                                ),
                              );
                              show({ ...preview, ticket: "" });
                            })
                          }
                        >
                          Apply changes
                        </button>
                      )}
                    </>
                  ) : (
                    <button onClick={() => go(3)}>
                      Build a plan to preview changes →
                    </button>
                  )}
                  {!!history.length && (
                    <article>
                      <h2>Download applied version {history.length}</h2>
                      <p>
                        Exports contain private data. Import CSV as text in
                        spreadsheets to prevent formula execution. Only load
                        trusted pipeline files.
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {[
                          "clean",
                          ...(p.heldOut ? ["test"] : []),
                          "report",
                          "history",
                          "config",
                          "bundle",
                        ].map((k) => (
                          <button
                            key={k}
                            onClick={() =>
                              run("Downloading", async () => {
                                await call("export/" + k, token);
                              })
                            }
                          >
                            {k}
                            {k === "bundle"
                              ? ".zip"
                              : ["clean", "test"].includes(k)
                                ? ".csv"
                                : ".json"}
                          </button>
                        ))}
                      </div>
                      <h3 className="mt-6">Transformation history</h3>
                      {history.map((v) => (
                        <p key={v.version}>
                          v{v.version} · {v.rows} rows · {v.score}/100 ·{" "}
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
createRoot(document.getElementById("root")!).render(<App />);
