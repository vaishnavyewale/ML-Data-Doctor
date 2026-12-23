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
    [desc, reverse] = useState(false);
  function load(i: number, c = column, d = desc) {
    run("Fetching rows", async () => {
      const next = await call<RowPage>(
        "rows?" +
          new URLSearchParams({
            page: String(i),
            q,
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
          Contains
          <input value={q} onChange={(e) => search(e.target.value)} />
        </label>
        <button type="button" onClick={() => load(0)}>
          Filter rows
        </button>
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
        disabled={(data?.rows ?? 0) <= (page + 1) * 25}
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
type Job = { id: string; state: string; kind: string };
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
    [details, display] = useState("");
  const download = (k: string) =>
    run("Preparing report", async () => {
      await call("export/" + k, token);
    });
  const refresh = async () => update(await call<Job[]>("jobs/" + id));
  const start = useEffectEvent(() => {
    run("Loading tools", async () => {
      if (user) list(await call<LibraryItem[]>("library"));
      if (mode === 9)
        edit(JSON.stringify(await call("contract", token), null, 2));
      if (user && mode === 10) await refresh();
    });
  });
  useEffect(() => start(), []);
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
            disabled={!head}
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
        <h2>Distribution drift</h2>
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
                      <XAxis dataKey="i" />
                      <YAxis />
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
        <h2>Data contract</h2>
        <p>
          Review proposed constraints before approval. Edit JSON or plain YAML.
          Use a saved dataset to validate another table.
        </p>
        {datasets}
        <textarea
          aria-label="Contract"
          rows={14}
          value={text}
          onChange={(e) => {
            edit(e.target.value);
            show(undefined);
          }}
        />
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
      <h2>Processing jobs</h2>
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
          <p>
            Uses the active saved recipe. Background evaluation uses the linear
            family with three folds.
          </p>
          <button
            type="button"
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
          {jobs.map((j) => (
            <div className="entry" key={j.id}>
              {j.kind} · {j.state}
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
                      display(
                        JSON.stringify(await call("job/" + j.id), null, 2),
                      ),
                    )
                  }
                >
                  Inspect
                </button>
              )}
            </div>
          ))}
          <button
            type="button"
            onClick={() =>
              run("Loading events", async () =>
                display(JSON.stringify(await call("events", token), null, 2)),
              )
            }
          >
            View recent events
          </button>
          {details && <pre>{details}</pre>}
        </>
      )}
    </article>
  );
}
