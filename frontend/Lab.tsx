import { useState, useEffectEvent, useEffect } from "react";
import {
  Bar,
  BarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  call,
  type Profile,
  type Runner,
  type LibraryItem,
  type Version,
} from "./client";

export function Readiness({ p }: { p: Profile }) {
  const r = p.readiness;
  return (
    <div className="grid lg:grid-cols-2 gap-4">
      <article>
        <small>ML READINESS · HEURISTIC</small>
        <h2>{r.status}</h2>
        <p>
          {r.score === null
            ? "Select a supervised task for an overall score."
            : r.score + " / 100 · " + r.strategy + " split"}{" "}
          · Predictive quality remains unknown.
        </p>
        {Object.entries(r.categories).map(([k, v]) => (
          <div className="bar" key={k}>
            <span>{k}</span>
            {v === null ? (
              <span>Unknown</span>
            ) : (
              <>
                <meter min={0} max={100} value={v} />
                <b>{v.toFixed(1)}</b>
              </>
            )}
          </div>
        ))}
        <details>
          <summary>Weights and deductions</summary>
          <p>
            Weighted mean over known categories. Critical findings override it.
            Usability is the percentage of non-target columns that are numeric
            and varying, before feature exclusion. A categorical column can
            still be useful after encoding. Sample reaches 100 at the larger of
            30 rows and five per non-target column. This heuristic cannot
            establish statistical power. Redundancy loses ten points per
            detected duplicate column or high Pearson correlation (absolute
            value at least 0.95, sampled within the first 16 columns).
          </p>
          {Object.entries(r.deductions).map(([k, v]) => (
            <p key={k}>
              {k} · −{v.toFixed(1)} points · weight {r.weights[k]}
            </p>
          ))}
        </details>
        {r.classes && (
          <>
            <h3>Training classes</h3>
            {Object.entries(r.classes).map(([k, v]) => (
              <div className="bar" key={k}>
                <span>{k}</span>
                <meter max={p.rows} value={v} />
                {v}
              </div>
            ))}
          </>
        )}
      </article>
      <article>
        <h2>Leakage review</h2>
        {r.blockers.map((x) => (
          <p key={JSON.stringify(x)} className="warning">
            {x}
          </p>
        ))}
        {r.risks.map((x) => (
          <p key={JSON.stringify(x)}>
            <b>
              {x.status} · {x.column}
            </b>
            <br />
            {x.reason}
          </p>
        ))}
        <p>
          Validate feature availability at prediction time, including upstream
          joins. Statistical association alone cannot establish leakage.
        </p>
      </article>
      <article className="lg:col-span-2">
        <h2>Feature relationships</h2>
        <p>
          Up to 16 columns · {p.relationships.sampleRows} rows ·{" "}
          {p.relationships.sampled ? "sampled" : "full row set"}
        </p>
        <div className="overflow-auto max-h-80">
          <table>
            <thead>
              <tr>
                {[
                  "Pair",
                  "N",
                  "Pearson",
                  "Spearman",
                  "Cramér V",
                  "MI (nats)",
                ].map((x) => (
                  <th key={x}>{x}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {p.relationships.pairs.map((x) => (
                <tr key={JSON.stringify(x.columns)}>
                  <td>{x.columns.join(" / ")}</td>
                  <td>{x.n}</td>
                  {[x.pearson, x.spearman, x.cramer, x.mi].map((v, j) => (
                    <td
                      key={["pearson", "spearman", "cramer", "mi"][j]}
                      style={{
                        backgroundColor:
                          "rgba(26,157,142," +
                          Math.min(0.45, Math.abs(v || 0) * 0.45) +
                          ")",
                      }}
                    >
                      {v?.toFixed(3) ?? "—"}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!p.relationships.pairs.length && <p>Insufficient comparable pairs.</p>}
      </article>
    </div>
  );
}

type RowPage = {
  sampleIds: number[];
  columns: string[];
  sample: (string | number | null)[][];
  rows: number;
};
export function Explorer({ token, run }: { token: string; run: Runner }) {
  const [data, set] = useState<RowPage>(),
    [page, move] = useState(0),
    [q, search] = useState(""),
    [column, choose] = useState(""),
    [desc, reverse] = useState(false),
    [condition, conditionSet] = useState("contains"),
    [upper, bound] = useState(""),
    [size, resize] = useState(25);
  function load(i: number, c = column, d = desc, limit = size, clear = false) {
    run("Fetching rows", async () => {
      const next = await call<RowPage>(
        "rows?" +
          new URLSearchParams({
            page: String(i),
            q: clear ? "" : q,
            condition: clear ? "contains" : condition,
            upper,
            size: String(limit),
            column: c,
            descending: String(d),
          }),
        token,
      );
      set(next);
      move(i);
      choose(c || next.columns[0]);
      reverse(d);
    });
  }
  const initial = useEffectEvent(() => load(0));
  useEffect(() => initial(), []);
  return (
    <article>
      <h2>Active version · {data?.rows} matching rows</h2>
      <div className="grid sm:grid-cols-3 gap-3 items-end">
        <label>
          Filter column
          <select value={column} onChange={(e) => choose(e.target.value)}>
            {data?.columns.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
        <label>
          Condition
          <select
            value={condition}
            onChange={(e) => conditionSet(e.target.value)}
          >
            {Object.entries({
              contains: "Contains",
              equals: "Equals",
              starts: "Starts with",
              greater: "Greater than",
              less: "Less than",
              between: "Between",
              missing: "Is missing",
              present: "Is not missing",
            }).map(([key, label]) => (
              <option value={key} key={key}>
                {label}
              </option>
            ))}
          </select>
        </label>
        {condition === "between" && (
          <label>
            Upper bound
            <input value={upper} onChange={(e) => bound(e.target.value)} />
          </label>
        )}
        <label>
          Search value
          <input
            disabled={["missing", "present"].includes(condition)}
            placeholder="Value or lower bound"
            value={q}
            onChange={(e) => search(e.target.value)}
          />
        </label>
        <button type="button" onClick={() => load(0)}>
          Filter rows
        </button>
        <button
          type="button"
          onClick={() => {
            search("");
            bound("");
            conditionSet("contains");
            load(0, column, desc, size, true);
          }}
        >
          Clear filters
        </button>
        <label>
          Rows per page
          <select
            value={size}
            onChange={(e) => {
              resize(+e.target.value);
              load(0, column, desc, +e.target.value);
            }}
          >
            {[10, 25, 50, 100].map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        </label>
      </div>
      <div className="overflow-auto max-h-96 my-4">
        <table>
          <thead>
            <tr>
              {data?.columns.map((c) => (
                <th key={c}>
                  <button
                    type="button"
                    onClick={() => load(0, c, c === column ? !desc : false)}
                  >
                    {c} {column === c ? (desc ? "↓" : "↑") : ""}
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data?.sample.map((row, i) => (
              <tr key={data.sampleIds[i]}>
                {row.map((v, j) => (
                  <td key={data.columns[j]}>{v ?? <em>Missing</em>}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <button type="button" disabled={!page} onClick={() => load(page - 1)}>
        Previous
      </button>{" "}
      Page {page + 1}{" "}
      <button
        type="button"
        disabled={(data?.rows ?? 0) <= (page + 1) * size}
        onClick={() => load(page + 1)}
      >
        Next
      </button>
    </article>
  );
}

type Experiment = {
  note: string;
  results: {
    strategy: string;
    summary: Record<string, { mean: number; sd: number; delta: number } | null>;
    folds: { features: number; validation: number; matrix?: number[][] }[];
  }[];
};
type Drift = {
  added: string[];
  removed: string[];
  review: number;
  excludedIdentifiers?: string[];
  note: string;
  features: {
    name: string;
    status: string;
    psi?: number;
    js?: number;
    missingDelta: number;
    reference?: number[];
    current?: number[];
  }[];
};
type TaskResult = {
  detail?: string;
  rows?: number;
  missing?: number;
  affected?: number;
  review?: number;
  results?: unknown[];
};
function formatTime(seconds: number) {
  return new Date(seconds * 1000).toLocaleString();
}
function taskSummary(result: TaskResult | null) {
  if (!result) return "No result was recorded.";
  if (result.detail) return result.detail;
  if (result.rows !== undefined)
    return (
      result.rows +
      " training rows, " +
      result.missing +
      " missing cells" +
      (result.affected === undefined
        ? "."
        : ", " + result.affected + " rows affected in this preview.")
    );
  if (result.review !== undefined)
    return result.review + " features require drift review.";
  if (result.results)
    return (
      result.results.length +
      " preprocessing strategies compared by cross-validation. Holdout untouched."
    );
  return "Review the technical details for this task.";
}
type Job = {
  started: number | null;
  created: number;
  updated: number;
  version: number;
  id: string;
  state: string;
  kind: string;
};
type ContractResult = {
  valid: boolean;
  violations: { column: string; rule: string; count: number }[];
};
type Props = {
  run: Runner;
  token: string;
  head: number;
  id: string;
  user: string;
  history: Version[];
  settings: object;
  mode: number;
};
export function Lab({
  run,
  token,
  head,
  id,
  user,
  history,
  settings,
  mode,
}: Props) {
  const [model, pick] = useState("linear"),
    [folds, count] = useState(3),
    [result, set] = useState<Experiment>(),
    [text, edit] = useState(""),
    [validation, show] = useState<ContractResult>(),
    [drift, report] = useState<Drift>(),
    [reference, select] = useState(""),
    [items, list] = useState<LibraryItem[]>([]),
    [version, choose] = useState(0),
    [threshold, limit] = useState(0.2),
    [jobs, update] = useState<Job[]>([]),
    [kind, job] = useState("profile"),
    [details, display] = useState<{
      name: string;
      state: string;
      result: TaskResult | null;
    }>(),
    [pollError, pollFailed] = useState("");
  const supervised = "target" in settings && !!settings.target;
  const download = (k: string) =>
    run("Preparing report", async () => {
      await call("export/" + k, token);
    });
  const refresh = async () => {
    update(await call<Job[]>("jobs/" + id));
    pollFailed("");
  };
  const start = useEffectEvent(() => {
    run("Loading tools", async () => {
      if (user) list(await call<LibraryItem[]>("library"));
      if (mode === 9)
        edit(JSON.stringify(await call("contract", token), null, 2));
      if (user && mode === 10) await refresh();
    });
  });
  useEffect(() => start(), []);
  const poll = useEffectEvent(async () => {
    try {
      await refresh();
    } catch {
      pollFailed("Refresh failed. Check your connection and refresh manually.");
    }
  });
  useEffect(() => {
    if (
      mode !== 10 ||
      !jobs.some((j) => ["queued", "running"].includes(j.state))
    )
      return;
    const timer = setTimeout(() => void poll(), 4000);
    return () => clearTimeout(timer);
  }, [mode, jobs]);
  const datasets = (
    <label>
      Saved dataset
      <select
        value={reference}
        onChange={(e) => {
          select(e.target.value);
          choose(0);
        }}
      >
        <option value="">This dataset</option>
        {items
          .filter((i) => i.id !== id)
          .map((i) => (
            <option value={i.id} key={i.id}>
              {i.name}
            </option>
          ))}
      </select>
    </label>
  );
  if (mode === 7)
    return (
      <article>
        <h2>Baseline experiments</h2>
        <p>
          Apply a supervised version first. Compare the same folds using
          training rows only. No final holdout scores.
        </p>
        <div className="grid sm:grid-cols-3 items-end gap-3">
          <label>
            Model
            <select value={model} onChange={(e) => pick(e.target.value)}>
              <option value="linear">Linear / logistic</option>
              <option value="tree">Decision tree</option>
              <option value="forest">Random forest</option>
              <option value="dummy">Dummy</option>
            </select>
          </label>
          <label>
            Folds
            <select value={folds} onChange={(e) => count(+e.target.value)}>
              {[2, 3, 4, 5].map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
          <button
            type="button"
            disabled={!head || !supervised}
            className="primary"
            onClick={() =>
              run("Comparing folds", async () =>
                set(
                  await call<Experiment>("evaluate", token, { model, folds }),
                ),
              )
            }
          >
            Compare models
          </button>
        </div>
        {result && (
          <>
            <p>{result.note}</p>
            <div className="grid lg:grid-cols-3 gap-3">
              {result.results.map((x) => (
                <article key={x.strategy}>
                  <h3>{x.strategy}</h3>
                  {Object.entries(x.summary).map(([key, v]) => (
                    <p key={key}>
                      <b>{key}</b>{" "}
                      {v
                        ? v.mean.toFixed(3) +
                          " ± " +
                          v.sd.toFixed(3) +
                          " (Δ " +
                          v.delta.toFixed(3) +
                          ")"
                        : "Undefined"}
                    </p>
                  ))}
                  <details>
                    <summary>Metrics by fold and confusion matrices</summary>
                    <pre>{JSON.stringify(x.folds, null, 2)}</pre>
                  </details>
                </article>
              ))}
            </div>
            <button type="button" onClick={() => download("evaluation")}>
              Evaluation PDF
            </button>
          </>
        )}
      </article>
    );
  if (mode === 8)
    return (
      <article className="space-y-4">
        <h2>Data Changes &amp; Drift</h2>
        <p>
          PSI compares the shares of records in reference bins and current bins.
          Higher values prompt investigation. Low values cannot confirm safe
          transformations. Changes alone do not establish concept drift or model
          performance loss.
        </p>
        <p>
          Compare a reference against active version {head}. A saved dataset
          uses its original training or exploration partition unless a version
          is specified.
        </p>
        {datasets}
        <label>
          Reference version · 0 for original
          <input
            type="number"
            min={0}
            value={version}
            onChange={(e) => choose(+e.target.value)}
          />
        </label>
        <label>
          Review threshold
          <input
            type="number"
            min={0.01}
            max={1}
            step={0.01}
            value={threshold}
            onChange={(e) => limit(+e.target.value)}
          />
        </label>
        <button
          type="button"
          className="primary"
          onClick={() =>
            run("Comparing distributions", async () =>
              report(
                await call<Drift>(
                  "drift?" +
                    new URLSearchParams({
                      reference,
                      version: String(version),
                      threshold: String(threshold),
                    }),
                  token,
                  {},
                ),
              ),
            )
          }
        >
          Measure drift
        </button>
        {drift && (
          <>
            <p>
              {drift.review} features need attention · Added{" "}
              {drift.added.join(", ") || "none"} · Removed{" "}
              {drift.removed.join(", ") || "none"}
            </p>
            <p>{drift.note}</p>
            {!!drift.excludedIdentifiers?.length && (
              <p>
                Identifiers excluded from comparison:{" "}
                {drift.excludedIdentifiers.join(", ")}
              </p>
            )}
            {drift.features.map((f) => (
              <details key={f.name}>
                <summary>
                  {f.name} · {f.status} · PSI {f.psi?.toFixed(3) ?? "—"}
                </summary>
                <p>
                  JS {f.js?.toFixed(3) ?? "—"} · Missing change{" "}
                  {(100 * f.missingDelta).toFixed(1)} pp
                </p>
                {f.reference && (
                  <ResponsiveContainer width="100%" height={190}>
                    <BarChart
                      data={f.reference.map((v, i) => ({
                        i,
                        Reference: v,
                        Current: f.current?.[i],
                      }))}
                    >
                      <XAxis
                        stroke="var(--axis)"
                        tick={{ fill: "var(--axis)" }}
                        dataKey="i"
                      />
                      <YAxis
                        stroke="var(--axis)"
                        tick={{ fill: "var(--axis)" }}
                      />
                      <Tooltip />
                      <Bar dataKey="Reference" fill="#157968" />
                      <Bar dataKey="Current" fill="#df8d34" />
                    </BarChart>
                  </ResponsiveContainer>
                )}
                <pre>{JSON.stringify(f, null, 2)}</pre>
              </details>
            ))}
            {head > 0 && (
              <button type="button" onClick={() => download("drift")}>
                Drift PDF
              </button>
            )}
          </>
        )}
      </article>
    );
  if (mode === 9)
    return (
      <article className="space-y-3">
        <h2>Data Validation Rules</h2>
        <p>
          Review proposed constraints before approval. Edit JSON or plain YAML.
          Use a saved dataset to validate another table.
        </p>
        {datasets}
        <Rules
          text={text}
          change={(s) => {
            edit(s);
            show(undefined);
          }}
        />
        <details>
          <summary>Advanced JSON or YAML</summary>
          <textarea
            aria-label="Contract"
            rows={14}
            value={text}
            onChange={(e) => {
              edit(e.target.value);
              show(undefined);
            }}
          />
        </details>
        {[false, true].map((approve) => (
          <button
            type="button"
            key={String(approve)}
            onClick={() =>
              run("Checking rules", async () =>
                show(
                  await call<ContractResult>("contract", token, {
                    text,
                    approve,
                    reference: reference || null,
                  }),
                ),
              )
            }
          >
            {approve ? "Approve and validate" : "Validate draft"}
          </button>
        ))}
        {validation && (
          <>
            <h3>{validation.valid ? "Contract passed" : "Rule violations"}</h3>
            {validation.violations.map((x) => (
              <p key={JSON.stringify(x)}>
                {x.column} · {x.rule} · {x.count}
              </p>
            ))}
            <button
              type="button"
              onClick={() => {
                const link = document.createElement("a");
                link.href = URL.createObjectURL(
                  new Blob([JSON.stringify(validation, null, 2)], {
                    type: "application/json",
                  }),
                );
                link.download = "validation.json";
                link.click();
                setTimeout(() => URL.revokeObjectURL(link.href), 5000);
              }}
            >
              Download validation
            </button>
          </>
        )}
      </article>
    );
  return (
    <article className="space-y-4">
      <h2>Background Tasks</h2>
      {pollError && <p role="alert">{pollError}</p>}
      {!user ? (
        <p>Sign in before uploading to use the persistent queue.</p>
      ) : (
        <>
          <label>
            Background task
            <select value={kind} onChange={(e) => job(e.target.value)}>
              {["profile", "preprocess", "evaluation", "drift"].map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
          {kind === "drift" && datasets}
          {kind === "evaluation" && (!supervised || !head) && (
            <p className="warning">
              Choose a supervised ML objective above and apply a version before
              queueing evaluation.
            </p>
          )}
          <p>
            Uses the active saved recipe. Background evaluation uses the linear
            family with three folds.
          </p>
          <button
            type="button"
            disabled={kind === "evaluation" && (!supervised || !head)}
            onClick={() =>
              run("Queuing", async () => {
                await call("jobs/" + id, token, {
                  kind,
                  settings,
                  plan: {
                    steps: history.find((h) => h.version === head)?.steps || [],
                  },
                  reference: reference || id,
                  version: head,
                });
                await refresh();
              })
            }
          >
            Queue task
          </button>{" "}
          <button type="button" onClick={() => run("Refreshing", refresh)}>
            Refresh status
          </button>
          {!jobs.length && <p>No recent tasks for this dataset.</p>}
          {jobs.map((j) => (
            <div className="entry" key={j.id}>
              <div>
                <b>
                  {j.kind} / v{j.version} / {j.state}
                </b>
                <p>
                  Queued {formatTime(j.created)}
                  {j.started && " / started " + formatTime(j.started)}
                  {j.state !== "queued" && j.state !== "running" && (
                    <>
                      {" "}
                      / ended {formatTime(j.updated)}
                      {j.started &&
                        " / " +
                          (j.updated - j.started).toFixed(2) +
                          " s elapsed"}
                    </>
                  )}
                </p>
              </div>
              {j.state === "failed" && (
                <button
                  type="button"
                  onClick={() =>
                    run("Retrying", async () => {
                      await call("job/" + j.id + "/retry", token, {});
                      await refresh();
                    })
                  }
                >
                  Retry task
                </button>
              )}
              {["running", "queued"].includes(j.state) ? (
                <>
                  <progress />
                  <button
                    type="button"
                    onClick={() =>
                      run("Cancelling", async () => {
                        await call(
                          "job/" + j.id,
                          token,
                          undefined,
                          "",
                          "DELETE",
                        );
                        await refresh();
                      })
                    }
                  >
                    Cancel
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() =>
                    run("Opening", async () =>
                      display({
                        ...(await call<{
                          state: string;
                          result: TaskResult | null;
                        }>("job/" + j.id)),
                        name:
                          j.kind +
                          " / v" +
                          j.version +
                          " / " +
                          formatTime(j.created),
                      }),
                    )
                  }
                >
                  Inspect
                </button>
              )}
            </div>
          ))}
          {details && (
            <section aria-live="polite">
              <h3>
                {details.name} / {details.state}
              </h3>
              <p>{taskSummary(details.result)}</p>
              <details>
                <summary>Technical details</summary>
                <pre>{JSON.stringify(details.result, null, 2)}</pre>
              </details>
            </section>
          )}
        </>
      )}
    </article>
  );
}

function Rules({
  text,
  change,
}: {
  text: string;
  change: (s: string) => void;
}) {
  const [selected, pick] = useState("");
  let doc: { columns: Record<string, Record<string, unknown>> };
  try {
    doc = JSON.parse(text);
  } catch {
    return <p>Use advanced editing for YAML or incomplete JSON.</p>;
  }
  if (!doc?.columns || typeof doc.columns !== "object") return null;
  const columns = Object.keys(doc.columns);
  const current = columns.includes(selected) ? selected : columns[0];
  const rule = doc.columns[current];
  if (!rule || typeof rule !== "object") return null;
  function update(key: string, value: unknown) {
    change(
      JSON.stringify(
        {
          ...doc,
          columns: { ...doc.columns, [current]: { ...rule, [key]: value } },
        },
        null,
        2,
      ),
    );
  }
  return (
    <div className="grid sm:grid-cols-2 gap-3">
      <label>
        Column
        <select value={current} onChange={(e) => pick(e.target.value)}>
          {columns.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
      </label>
      <label>
        Type
        <select
          value={String(rule.kind)}
          onChange={(e) => update("kind", e.target.value)}
        >
          {["number", "text", "date"].map((v) => (
            <option key={v}>{v}</option>
          ))}
        </select>
      </label>
      {["required", "nullable", "unique"].map((k) => (
        <label key={k}>
          <input
            type="checkbox"
            checked={Boolean(rule[k] ?? k !== "unique")}
            onChange={(e) => update(k, e.target.checked)}
          />
          {k}
        </label>
      ))}
      {["minimum", "maximum", "missing", "start", "end", "lessThan"].map(
        (k) => (
          <label key={k}>
            {k === "missing" ? "Maximum missing fraction" : k}
            <input
              type={
                k === "start" || k === "end"
                  ? "date"
                  : k === "lessThan"
                    ? "text"
                    : "number"
              }
              value={String(rule[k] ?? "")}
              onChange={(e) =>
                update(
                  k,
                  e.target.value === ""
                    ? undefined
                    : e.target.type === "number"
                      ? Number(e.target.value)
                      : e.target.value,
                )
              }
            />
          </label>
        ),
      )}
      <label>
        Allowed values (one per line)
        <textarea
          value={Array.isArray(rule.allowed) ? rule.allowed.join("\n") : ""}
          onChange={(e) =>
            update(
              "allowed",
              e.target.value ? e.target.value.split("\n") : null,
            )
          }
        />
      </label>
      <label>
        Format
        <select
          value={String(rule.format ?? "")}
          onChange={(e) => update("format", e.target.value || null)}
        >
          {["", "digits", "letters", "email"].map((v) => (
            <option key={v} value={v}>
              {v || "Any"}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}
