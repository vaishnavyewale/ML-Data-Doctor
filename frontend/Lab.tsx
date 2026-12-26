import { number, ModelTable, modes, algorithmName } from "./Experiments";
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
    <div className="grid gap-4">
      <article>
        <details>
          <summary>Advanced readiness score · heuristic</summary>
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
              Weighted mean over known categories. Critical findings override
              it. Usability counts varying predictors after excluding protected
              roles. Categorical inputs can be encoded. Unknown leakage is
              omitted from the weighted average. Sample reaches 100 at the
              larger of 30 rows and five per input feature. This heuristic
              cannot establish statistical power. Redundancy loses ten points
              per detected duplicate column or high Pearson correlation
              (absolute value at least 0.95, sampled within the first 16
              columns).
            </p>
            {Object.entries(r.deductions).map(([k, v]) => (
              <p key={k}>
                {k} · {number(v)} points deducted · weight {r.weights[k]}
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
        </details>
      </article>
      <article>
        <h2>Leakage review</h2>
        {r.categories.leakage === null && (
          <p className="warning">
            Unknown · Check upstream processing and whether each feature is
            available at prediction time. A high overall score cannot establish
            safety.
          </p>
        )}
        {!!r.needsEncoding?.length && (
          <p>Automatic fold encoding · {r.needsEncoding.join(", ")}</p>
        )}
        {!!r.unusable?.length && (
          <p>Check constant or empty predictors · {r.unusable.join(", ")}</p>
        )}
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
      <article>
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
    [sortBy, sort] = useState(""),
    [desc, reverse] = useState(false),
    [condition, conditionSet] = useState("contains"),
    [upper, bound] = useState(""),
    [size, resize] = useState(25);
  function load(
    i: number,
    c = column,
    d = desc,
    limit = size,
    clear = false,
    order = sortBy,
  ) {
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
            sort: clear ? "" : order,
            descending: String(d),
          }),
        token,
      );
      set(next);
      move(i);
      choose(c || next.columns[0]);
      sort(clear ? "" : order);
      reverse(d);
    });
  }
  const initial = useEffectEvent(() => load(0));
  useEffect(() => initial(), []);
  return (
    <article>
      <h2>
        Active version ·{" "}
        {data
          ? data.rows + (data.rows === 1 ? " matching row" : " matching rows")
          : "Loading rows"}
      </h2>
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
                    onClick={() =>
                      load(
                        0,
                        column,
                        c === (sortBy || column) ? !desc : false,
                        size,
                        false,
                        c,
                      )
                    }
                  >
                    {c} {(sortBy || column) === c ? (desc ? "↓" : "↑") : ""}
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
  settings?: { task: string };
  note: string;
  results: {
    model: string;
    strategy: string;
    summary: Record<string, { mean: number; sd: number; delta: number } | null>;
    folds: { features: number; validation: number; matrix?: number[][] }[];
  }[];
};
export function driftShare(v?: number) {
  return v == null ? "Unavailable" : (v * 100).toFixed(2) + "%";
}
function driftBin(edges: number[] | undefined, i: number) {
  if (!edges) return "Bin " + (i + 1);
  const format = (v: number) =>
    v.toLocaleString("en", { maximumSignificantDigits: 7 });
  if (i === 0) return "Below " + format(edges[0]);
  if (i === edges.length) return "Equal to " + format(edges[i - 1]);
  if (i > edges.length) return "Above " + format(edges[edges.length - 1]);
  const a = edges[i - 1],
    b = edges[i];
  return format(a) === format(b)
    ? a + " to < " + b
    : format(a) + " to < " + format(b);
}
const taskNames: Record<string, string> = {
  profile: "Analyze dataset",
  preprocess: "Prepare dataset",
  evaluation: "Evaluate models",
  drift: "Check data changes",
};
type Drift = {
  referenceName: string;
  currentName: string;
  referenceVersion: number;
  currentVersion: number;
  referenceRows: number;
  currentRows: number;
  stable: number;
  threshold: number;
  encoded: string[];
  target?: string;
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
    boundaries?: number[];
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
      " model and preparation combinations compared by cross-validation. Test data untouched."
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
  passed: number;
  failed: number;
  violations: {
    column: string;
    rule: string;
    count: number;
    rowLevel: boolean;
    indices: number[];
  }[];
};
type Props = {
  file: string;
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
  file,
  run,
  token,
  head,
  id,
  user,
  history,
  settings,
  mode,
}: Props) {
  const [text, edit] = useState(""),
    [validation, show] = useState<ContractResult>(),
    [drift, report] = useState<Drift>(),
    [reference, select] = useState(""),
    [items, list] = useState<LibraryItem[]>([]),
    [savedVersions, versions] = useState<{ version: number; rows: number }[]>(
      [],
    ),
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
  const [algorithm, chooseModel] = useState("linear"),
    [folds, fold] = useState(3);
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
    const timer = setInterval(() => void poll(), 4000);
    return () => clearInterval(timer);
  }, [mode, jobs]);
  const datasets = (
    <label>
      Saved dataset
      <select
        value={reference}
        onChange={(e) => {
          const key = e.target.value;
          select(key);
          report(undefined);
          show(undefined);
          versions([]);
          if (mode === 8 && key)
            run("Loading reference versions", async () =>
              versions(await call("library/" + key + "/versions")),
            );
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
          Reference version
          <select
            value={version}
            onChange={(e) => {
              choose(+e.target.value);
              report(undefined);
            }}
          >
            <option value="0">Original partition</option>
            {(reference ? savedVersions : history).map((v) => (
              <option key={v.version} value={v.version}>
                Version {v.version} · {v.rows} rows
              </option>
            ))}
          </select>
        </label>
        <label>
          Review threshold
          <input
            type="number"
            min={0.01}
            max={1}
            step={0.01}
            value={threshold}
            onChange={(e) => {
              limit(+e.target.value);
              report(undefined);
            }}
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
            <p>
              {drift.referenceName} v{drift.referenceVersion} ·{" "}
              {drift.referenceRows} rows → {drift.currentName} v
              {drift.currentVersion} · {drift.currentRows} rows. {drift.stable}{" "}
              stable features. Review when PSI or the absolute change in missing
              fraction reaches {drift.threshold}. Fewer than 20 observed values
              per side cannot establish stability.
            </p>
            {!!drift.encoded.length && (
              <p>
                Expected structure change · one-hot encoding replaced{" "}
                {drift.encoded.join(", ")}. A new schema alone does not imply
                population drift.
              </p>
            )}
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
                  {f.name}
                  {drift.target === f.name ? " (prediction target)" : ""} ·{" "}
                  {f.status} · PSI {f.psi?.toFixed(3) ?? "—"}
                </summary>
                <p>
                  JS {f.js?.toFixed(3) ?? "—"} · Missing change{" "}
                  {(100 * f.missingDelta).toFixed(1)} pp
                </p>
                {f.reference && (
                  <ResponsiveContainer width="100%" height={190}>
                    <BarChart
                      data={f.reference.map((v, i) => ({
                        i: i + 1,
                        Reference: v,
                        Current: f.current?.[i],
                      }))}
                    >
                      <XAxis
                        stroke="var(--axis)"
                        tick={{ fill: "var(--axis)" }}
                        dataKey="i"
                        height={44}
                        minTickGap={20}
                        label={{
                          value: "Reference bin",
                          position: "insideBottom",
                          offset: 0,
                          fill: "var(--axis)",
                        }}
                      />
                      <YAxis
                        tickFormatter={driftShare}
                        stroke="var(--axis)"
                        tick={{ fill: "var(--axis)" }}
                      />
                      <Tooltip
                        labelFormatter={(v) =>
                          driftBin(f.boundaries, Number(v) - 1)
                        }
                        formatter={(v) => driftShare(Number(v))}
                      />
                      <Bar
                        name="Reference"
                        dataKey="Reference"
                        fill="#157968"
                      />
                      <Bar dataKey="Current" fill="#df8d34" />
                    </BarChart>
                  </ResponsiveContainer>
                )}
                {!!f.reference && (
                  <div className="overflow-auto">
                    <table>
                      <caption>Smoothed proportions by reference bin</caption>
                      <thead>
                        <tr>
                          <th>Bin</th>
                          <th>Reference</th>
                          <th>Current</th>
                        </tr>
                      </thead>
                      <tbody>
                        {f.reference.map((v, i) => (
                          <tr key={String(i) + v}>
                            <th>
                              {i + 1} · {driftBin(f.boundaries, i)}
                            </th>
                            <td>{driftShare(v)}</td>
                            <td>{driftShare(f.current?.[i])}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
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
          Review Issues finds possible errors. Here you decide what must be
          true. Suggestions reflect observed data and need your approval. Test
          them here or against another saved dataset.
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
          <summary>Advanced settings · JSON or YAML</summary>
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
        {(validation ? [false, true] : [false]).map((approve) => (
          <button
            type="button"
            className={approve ? "" : "primary"}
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
            {approve ? "Save approved rules" : "Validate dataset"}
          </button>
        ))}
        {validation && (
          <>
            <h3>{validation.valid ? "Contract passed" : "Rule violations"}</h3>
            <p role="status">
              {validation.passed} {validation.passed === 1 ? "rule" : "rules"}{" "}
              passed. {validation.failed} failed.
            </p>
            {validation.violations.map((x, i) => (
              <div key={x.column + x.rule}>
                <p>
                  <b>{x.column ?? "Dataset"}</b> · {x.rule} · {x.count}{" "}
                  {x.rowLevel ? "affected records" : "violations"}. Check the
                  source or revise this expectation.
                </p>
                {x.rowLevel && (
                  <Failure
                    key={x.column + ":" + x.rule}
                    token={token}
                    text={text}
                    reference={reference}
                    index={i}
                    total={x.count}
                  />
                )}
              </div>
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
      <h2>Running Tasks</h2>
      <p>
        {file} · Includes recently finished tasks. Progress is shown by status.
      </p>
      {pollError && <p role="alert">{pollError}</p>}
      {!user ? (
        <p>Sign in before uploading to use the persistent queue.</p>
      ) : (
        <>
          <label>
            Background task
            <select value={kind} onChange={(e) => job(e.target.value)}>
              {["profile", "preprocess", "evaluation", "drift"].map((x) => (
                <option key={x} value={x}>
                  {taskNames[x]}
                </option>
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
            {head ? "Uses saved version " + head : "Original training data"} ·
            For several models at once, start in Experiments.
          </p>
          {kind === "evaluation" && (
            <>
              <label>
                Algorithm
                <select
                  value={algorithm}
                  onChange={(e) => chooseModel(e.target.value)}
                >
                  <option value="linear">
                    {"task" in settings && settings.task === "classification"
                      ? "Logistic Regression"
                      : "Linear Regression"}
                  </option>
                  <option value="tree">Decision Tree</option>
                  <option value="forest">Random Forest</option>
                </select>
              </label>
              <label>
                Training folds
                <select value={folds} onChange={(e) => fold(+e.target.value)}>
                  {[2, 3, 4, 5].map((n) => (
                    <option key={n}>{n}</option>
                  ))}
                </select>
              </label>
            </>
          )}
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
                  experiment: { models: [algorithm], folds },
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
                  {taskNames[j.kind]} /{" "}
                  {j.version ? "v" + j.version : "original partition"} /{" "}
                  {j.state}
                </b>
                <p>
                  Queued {formatTime(j.created)}
                  {j.started && " / started " + formatTime(j.started)}
                  {j.started &&
                    j.state === "running" &&
                    " / " +
                      Math.max(0, Math.round(Date.now() / 1000 - j.started)) +
                      " s elapsed"}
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
              {j.kind === "evaluation" &&
                j.state === "completed" &&
                j.version === head && (
                  <button
                    type="button"
                    onClick={() =>
                      run("Linking comparison", async () => {
                        await call("collect/" + j.id, token, {});
                        display({
                          name: "Saved in Versions & Experiments",
                          state: "completed",
                          result: null,
                        });
                      })
                    }
                  >
                    Save comparison to history
                  </button>
                )}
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
                          taskNames[j.kind] +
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
              {details.result?.results && (
                <ModelTable
                  rows={(details.result as Experiment).results}
                  cls={
                    (details.result as Experiment).settings?.task ===
                      "classification" ||
                    !!(details.result as Experiment).results[0]?.summary
                      .accuracy
                  }
                />
              )}
              {details.result?.results &&
                (details.result as Experiment).results.map((x) => (
                  <section key={x.model + ":" + x.strategy}>
                    <h4>
                      {algorithmName(
                        x.model,
                        (details.result as Experiment).settings?.task,
                      )}{" "}
                      · {modes[x.strategy]}
                    </h4>
                    <details>
                      <summary>Advanced fold diagnostics</summary>
                      <pre>{JSON.stringify(x.folds, null, 2)}</pre>
                    </details>
                  </section>
                ))}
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

function Failure({
  token,
  text,
  reference,
  index,
  total,
}: {
  token: string;
  text: string;
  reference: string;
  index: number;
  total: number;
}) {
  const [data, set] = useState<{
      indices: number[];
      columns: string[];
      sample: (number | string | null)[][];
    }>(),
    [page, move] = useState(0),
    [error, fail] = useState("");
  async function load(n: number) {
    try {
      fail("");
      set(
        await call("contract?evidence=" + index + "&page=" + n, token, {
          text,
          reference: reference || null,
        }),
      );
      move(n);
    } catch {
      fail("Run validation again to refresh affected rows.");
    }
  }
  return (
    <details
      onToggle={(e) => {
        if (e.currentTarget.open && !data) void load(0);
      }}
    >
      <summary>View affected rows</summary>
      {error && <p role="alert">{error}</p>}
      {data && (
        <>
          <div className="overflow-auto">
            <table>
              <thead>
                <tr>
                  <th>Source index</th>
                  {data.columns.map((c) => (
                    <th key={c}>{c}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {data.sample.map((row, i) => (
                  <tr key={data.indices[i]}>
                    <th>{data.indices[i]}</th>
                    {row.map((v, j) => (
                      <td key={data.columns[j]}>{v ?? "Missing"}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <button
            type="button"
            disabled={!page}
            onClick={() => void load(page - 1)}
          >
            Previous
          </button>
          <button
            type="button"
            disabled={(page + 1) * 20 >= total}
            onClick={() => void load(page + 1)}
          >
            Next
          </button>
        </>
      )}
    </details>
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
  function update(key: string, value: unknown, name = current) {
    change(
      JSON.stringify(
        {
          ...doc,
          columns: {
            ...doc.columns,
            [name]: {
              ...doc.columns[name],
              ...(key === "kind"
                ? {
                    minimum: null,
                    maximum: null,
                    start: null,
                    end: null,
                    format: null,
                  }
                : {}),
              [key]: value,
            },
          },
        },
        null,
        2,
      ),
    );
  }
  return (
    <>
      <div className="overflow-auto max-h-72">
        <table>
          <caption>Suggested or saved expectations</caption>
          <thead>
            <tr>
              <th>Column</th>
              <th>Rule</th>
              <th>Enabled</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            {columns.map((name) => {
              const r = doc.columns[name];
              if (!r || typeof r !== "object") return null;
              return (
                <tr key={name}>
                  <th>{name}</th>
                  <td>
                    {String(r.kind)} ·{" "}
                    {r.nullable === false
                      ? "no missing values"
                      : "missing values allowed"}
                    {r.unique ? " · unique" : ""}
                  </td>
                  <td>
                    <input
                      type="checkbox"
                      aria-label={"Enable " + name}
                      checked={r.enabled !== false}
                      onChange={(e) =>
                        update("enabled", e.target.checked, name)
                      }
                    />
                  </td>
                  <td>
                    <button
                      type="button"
                      onClick={() => pick(name)}
                      aria-pressed={current === name}
                    >
                      Edit
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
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
            {k === "required"
              ? "Column must exist"
              : k === "nullable"
                ? "Allow missing values"
                : "Prevent duplicate values"}
          </label>
        ))}
        {[
          ...(rule.kind === "number"
            ? ["minimum", "maximum"]
            : rule.kind === "date"
              ? ["start", "end"]
              : []),
          ...(rule.nullable === false ? [] : ["missing"]),
          "lessThan",
        ].map((k) => (
          <label key={k}>
            {
              {
                missing: "Maximum missing values (%)",
                start: "Earliest date",
                end: "Latest date",
                minimum: "Minimum",
                maximum: "Maximum",
                lessThan: "Must be less than column",
              }[k]
            }
            <input
              type={
                k === "start" || k === "end"
                  ? "date"
                  : k === "lessThan"
                    ? "text"
                    : "number"
              }
              min={k === "missing" ? 0 : undefined}
              max={k === "missing" ? 100 : undefined}
              step="any"
              value={
                k === "missing" && rule[k] != null
                  ? number(Number(rule[k]) * 100)
                  : String(rule[k] ?? "")
              }
              onChange={(e) =>
                update(
                  k,
                  e.target.value === ""
                    ? undefined
                    : e.target.type === "number"
                      ? Number(e.target.value) / (k === "missing" ? 100 : 1)
                      : e.target.value,
                )
              }
            />
          </label>
        ))}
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
        {rule.kind === "text" && (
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
        )}
      </div>
    </>
  );
}
