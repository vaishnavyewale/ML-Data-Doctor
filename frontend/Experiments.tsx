import { useEffect, useState } from "react";
import {
  type Profile,
  type Runner,
  type Config,
  type Version,
  type Step,
  call,
} from "./client";
import { actionNames } from "./operations";
import { approve } from "./Setup";

type Scores = Record<string, number | null>;
type Audit = {
  encoded: string[];
  excluded: string[];
  filled: string[];
  steps: Step[];
  numeric: string[];
};
type Fold = {
  fold: number;
  train: number;
  validation: number;
  features: number;
  metrics: Scores;
  preparation?: Audit;
  classes?: string[];
  matrix?: number[][];
};
type Cell = {
  model: string;
  strategy: string;
  summary: Record<
    string,
    { mean: number; sd: number; n: number; delta: number } | null
  >;
  folds: Fold[];
};
type Run = {
  stage: string;
  created: number;
  version: number;
  run: string;
  jobId?: string;
  comparison?: string;
  assignments?: string[];
  settings?: Config;
  options?: { folds: number; strategy: string };
  training: number;
  testing: number;
  model: string;
  results: Cell[];
  recommended: string | null;
  best: string | null;
  metric: string;
  reason: string;
  inputs: string[];
  identifiers: string[];
  split: string;
  steps: Step[];
  strategy: string;
  metrics: Scores;
  repeated: boolean;
  train: number;
  features: number;
  matrix?: number[][];
  classes?: string[];
};
type Log = { runs: Run[]; tested: boolean };
type Base = { token: string; head: number; history: Version[]; run: Runner };
const labels: Record<string, string> = {
  accuracy: "Accuracy",
  balanced: "Balanced accuracy",
  precision: "Macro precision",
  recall: "Macro recall",
  f1: "Macro F1",
  mae: "MAE",
  rmse: "RMSE",
  r2: "R²",
  mse: "MSE",
  roc_auc: "ROC AUC",
  average_precision: "Average precision",
};
const modes: Record<string, string> = {
  selected: "Your saved plan",
  minimal: "Minimal preparation",
  recommended: "Median and standardization",
};
const names = (cls: boolean): Record<string, string> => ({
  linear: cls ? "Logistic Regression" : "Linear Regression",
  tree: cls ? "Decision Tree Classifier" : "Decision Tree Regressor",
  forest: cls ? "Random Forest Classifier" : "Random Forest Regressor",
  ridge: "Ridge Regression",
  dummy: cls ? "Baseline · majority class" : "Baseline · training mean",
});
export const number = (v: number | undefined | null) =>
  v == null
    ? "Unavailable"
    : new Intl.NumberFormat("en", { maximumFractionDigits: 4 }).format(
        Math.abs(v) < 0.00005 ? 0 : v,
      );
const describe = (steps: Step[] = []) =>
  steps
    .map((s) => actionNames[s.action] + (s.column ? " · " + s.column : ""))
    .join(", ") || "No selected transformations";
const metrics = (cls: boolean) =>
  cls
    ? ["accuracy", "precision", "recall", "f1", "balanced"]
    : ["mae", "rmse", "r2"];
function Matrix({
  item,
}: {
  item: { matrix?: number[][]; classes?: string[] };
}) {
  if (!item.matrix) return null;
  return (
    <div className="overflow-auto">
      <table>
        <caption>Confusion matrix · actual rows and predicted columns</caption>
        <thead>
          <tr>
            <th>Actual</th>
            {item.classes?.map((c) => (
              <th key={c}>{c}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {item.matrix.map((row, i) => (
            <tr key={item.classes?.[i]}>
              <th>{item.classes?.[i]}</th>
              {row.map((n, j) => (
                <td key={item.classes?.[j]}>{n}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
function Results({ data }: { data: Run }) {
  const cls =
    data.settings?.task === "classification" ||
    data.metrics?.accuracy != null ||
    !!data.matrix ||
    !!data.results?.[0]?.summary.accuracy;
  const models = names(cls),
    keys = metrics(cls);
  if (data.stage === "final")
    return (
      <section>
        <h3>Final test · {models[data.model]}</h3>
        <p>
          {modes[data.strategy]} · {data.train} training rows · {data.testing}{" "}
          test rows · {data.features} features
        </p>
        {data.repeated && (
          <p className="warning">
            Test data previously inspected. Treat these results as exploratory.
          </p>
        )}
        <p>
          {keys
            .map((k) => labels[k] + " " + number(data.metrics[k]))
            .join(" · ")}
        </p>
        <Matrix item={data} />
      </section>
    );
  const metric = data.metric || (cls ? "f1" : "mae"),
    mode = data.options?.strategy ?? "selected";
  const ranked = data.results.filter((c) => c.strategy === mode);
  const peak = Math.max(
    1e-10,
    ...ranked.map((r) => Math.abs(r.summary[metric]?.mean ?? 0)),
  );
  return (
    <div className="space-y-3">
      <h3>Cross-validation · version {data.version}</h3>
      {data.options && (
        <p>
          {data.settings?.target} · {data.training} training rows ·{" "}
          {data.testing} reserved for testing · {data.split} split · seed{" "}
          {data.settings?.seed} · {data.options.folds} folds
        </p>
      )}
      {data.best && (
        <p>
          <strong>
            {data.recommended ? "Recommended model" : "Best observed mean"} ·{" "}
            {models[data.best]}
          </strong>{" "}
          · {labels[metric]} · {modes[mode]}
        </p>
      )}
      <p>{data.reason}</p>
      <div className="overflow-auto">
        <table className="model-table">
          <caption>Mean across training folds</caption>
          <thead>
            <tr>
              <th>Model</th>
              <th>Preparation</th>
              {keys.map((k) => (
                <th key={k}>{labels[k]}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.results.map((r) => (
              <tr key={r.model + r.strategy}>
                <th>{models[r.model ?? data.model]}</th>
                <td>{modes[r.strategy]}</td>
                {keys.map((k) => (
                  <td key={k}>{number(r.summary[k]?.mean)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <figure>
        <figcaption>
          {labels[metric]} ·{" "}
          {["mae", "rmse"].includes(metric) ? "lower" : "higher"} is better ·{" "}
          {modes[mode]}
        </figcaption>
        {ranked.map((r) => {
          const v = r.summary[metric]?.mean;
          return (
            <div className="bar" key={r.model}>
              <span>{models[r.model ?? data.model]}</span>
              {v != null && (
                <meter min={metric === "r2" ? -peak : 0} max={peak} value={v} />
              )}
              <b>{number(v)}</b>
            </div>
          );
        })}
      </figure>
      <p>
        {cls
          ? "Accuracy counts correct predictions. Macro precision, recall and F1 weight classes equally. Balanced accuracy averages recall across observed classes."
          : "MAE is the average absolute error in target units. RMSE weighs large errors more. Lower is better for both. R² measures fit relative to a constant prediction, can be negative and is not accuracy."}
      </p>
      <p>
        Each fold trains on part of the training data and scores different rows.
        Compare with the simple predictive baseline to see whether the model
        adds value. Large variation indicates unstable results. Similar
        preparation scores can occur when automatic completion already fills
        gaps and encodes labels.
      </p>
      <details>
        <summary>Features and automatic preparation</summary>
        <p>Input columns · {data.inputs?.join(", ")}</p>
        <p>
          Target · {data.settings?.target} · Protected identifiers ·{" "}
          {data.identifiers?.join(", ") || "None recorded"}
        </p>
        <p>
          Unavailable ·{" "}
          {data.settings?.unavailable?.join(", ") || "None recorded"}
        </p>
        <p>Saved plan · {describe(data.steps)}</p>
        <p>
          Each fold learns its own fill values and categories. Remaining text
          uses the most frequent label and one-hot encoding capped at 32
          categories. Unseen categories become all zeros. The table below
          reports the actual feature count for each fold.
        </p>
      </details>
      {data.results.map((row) => (
        <details key={row.model + row.strategy}>
          <summary>
            {models[row.model ?? data.model]} · {modes[row.strategy]} · fold
            details
          </summary>
          <p>
            Standard deviation across folds ·{" "}
            {Object.entries(row.summary)
              .filter(([, v]) => v)
              .map(
                ([k, v]) =>
                  labels[k] + " " + number(v?.sd) + " (" + v?.n + " folds)",
              )
              .join(" · ")}
          </p>
          <div className="overflow-auto">
            <table>
              <thead>
                <tr>
                  <th>Fold</th>
                  <th>Train</th>
                  <th>Validation</th>
                  <th>Features</th>
                  {Object.keys(row.summary).map((k) => (
                    <th key={k}>{labels[k]}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {row.folds.map((f) => (
                  <tr key={f.fold}>
                    <th>{f.fold}</th>
                    <td>{f.train}</td>
                    <td>{f.validation}</td>
                    <td>{f.features}</td>
                    {Object.keys(row.summary).map((k) => (
                      <td key={k}>{number(f.metrics[k])}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {row.folds.map((f) => (
            <details key={f.fold}>
              <summary>
                Fold {f.fold} · processing
                {f.matrix ? " and confusion matrix" : ""}
              </summary>
              {f.preparation && (
                <>
                  <p>{describe(f.preparation.steps)}</p>
                  <p>
                    Automatic numeric fill ·{" "}
                    {row.strategy === "recommended"
                      ? "median with standard scaling"
                      : "mean"}
                    . Training gaps ·{" "}
                    {f.preparation.filled.join(", ") || "none"}. Automatic
                    one-hot · {f.preparation.encoded.join(", ") || "none"}.
                    Excluded · {f.preparation.excluded.join(", ")}
                  </p>
                </>
              )}
              <Matrix item={f} />
            </details>
          ))}
        </details>
      ))}
    </div>
  );
}

export function Experiments({
  token,
  head,
  history,
  run,
  p,
  config,
  visit,
  dirty,
  changed,
}: {
  changed: () => void;
  p: Profile;
  config: Config;
  visit: (i: number) => void;
  dirty: boolean;
} & Base) {
  const cls = config.task === "classification",
    models = names(cls);
  const [selected, pick] = useState(["linear", "tree"]),
    [folds, count] = useState(3),
    [metric, measure] = useState(cls ? "f1" : "mae"),
    [strategy, prepare] = useState("selected"),
    [compare, toggle] = useState(false);
  const [result, set] = useState<Run>(),
    [choice, choose] = useState(""),
    [final, finish] = useState<Run>(),
    [signature, remember] = useState(""),
    [tested, mark] = useState(false);
  const version = history.find((v) => v.version === head),
    total = p.rows + p.heldOut;
  const opts = { models: selected, folds, metric, strategy, compare };
  const key = JSON.stringify(opts),
    stale = key !== signature;
  const reason = !config.target
    ? "Choose classification or regression and a target in Edit setup."
    : !head || dirty
      ? "Preview and apply your plan first. An empty plan is allowed."
      : p.readiness.blockers.length
        ? p.readiness.blockers.join(". ")
        : p.rows < 6
          ? "At least six training rows are required."
          : !selected.length
            ? "Select a model to compare."
            : "";
  return (
    <article className="space-y-4">
      <h2>Compare models</h2>
      <p>
        {config.task} · {config.target || "No target"} ·{" "}
        {head ? "Version " + head : "Original"} · {p.readiness.strategy} ·{" "}
        {folds} folds
      </p>
      <p>
        {p.rows} training ({number((p.rows * 100) / total)}%) · {p.heldOut} test
        ({number((p.heldOut * 100) / total)}%) · {describe(version?.steps)}
      </p>
      <p>
        Changing algorithms or folds keeps the same test rows. Confirm that
        upstream processing did not use future or test information.
      </p>
      <fieldset>
        <legend>Models to compare</legend>
        <div className="grid sm:grid-cols-2 gap-2">
          {Object.keys(models)
            .filter((k) => k !== "dummy" && !(cls && k === "ridge"))
            .map((k) => (
              <label className="choice" key={k}>
                <input
                  type="checkbox"
                  checked={selected.includes(k)}
                  onChange={(e) =>
                    pick(
                      e.target.checked
                        ? [...selected, k]
                        : selected.filter((v) => v !== k),
                    )
                  }
                />
                {models[k]}
              </label>
            ))}
        </div>
      </fieldset>
      <div className="grid sm:grid-cols-2 gap-3">
        <label>
          Cross-validation folds
          <select value={folds} onChange={(e) => count(+e.target.value)}>
            {[2, 3, 4, 5].map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        </label>
        <label>
          Primary metric
          <select value={metric} onChange={(e) => measure(e.target.value)}>
            {metrics(cls).map((k) => (
              <option key={k} value={k}>
                {labels[k]}
              </option>
            ))}
          </select>
        </label>
      </div>
      <details>
        <summary>Compare preprocessing strategies</summary>
        <p>
          Minimal fills numeric gaps with the mean. Your saved plan runs first,
          then fills any remaining numeric gaps with the mean. The recommended
          alternative uses median fill and standardization instead of the plan.
          All three complete text handling automatically.
        </p>
        <label>
          Primary preparation
          <select value={strategy} onChange={(e) => prepare(e.target.value)}>
            {Object.entries(modes).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </label>
        <label className="choice">
          <input
            type="checkbox"
            checked={compare}
            onChange={(e) => toggle(e.target.checked)}
          />
          Compare all three on the same folds
        </label>
      </details>
      {reason && (
        <div className="warning">
          {reason}{" "}
          {config.target && (
            <button
              type="button"
              onClick={() => visit(!head || dirty ? 14 : 5)}
            >
              {!head || dirty ? "Open processing plan" : "Review readiness"}
            </button>
          )}
        </div>
      )}
      <button
        type="button"
        className="primary"
        disabled={!!reason}
        onClick={() =>
          run("Comparing folds", async () => {
            set(undefined);
            finish(undefined);
            let next = await call<Run | { job: string }>(
              "evaluate?background=true",
              token,
              opts,
            );
            if ("job" in next) {
              const id = next.job;
              for (let i = 0; i < 90; i++) {
                await new Promise((resolve) => setTimeout(resolve, 1200));
                const t = await call<{
                  state: string;
                  result?: { detail?: string };
                }>("job/" + id);
                if (t.state === "completed") break;
                if (!["running", "queued"].includes(t.state))
                  throw Error(
                    t.result?.detail ||
                      "Comparison interrupted. Check Activity & Tasks.",
                  );
                if (i === 89)
                  throw Error(
                    "Still processing. Open Activity & Tasks to inspect the result.",
                  );
              }
              next = await call<Run>("collect/" + id, token, {});
            }
            set(next);
            changed();
            remember(key);
            choose("");
            mark((await call<Log>("experiments", token)).tested);
          })
        }
      >
        Compare models
      </button>
      {result && stale && (
        <p role="status">
          Settings changed. Compare again or view the earlier run in Versions
          &amp; Experiments.
        </p>
      )}
      {result && !stale && (
        <>
          <Results data={result} />
          <button
            type="button"
            onClick={() =>
              run("Preparing report", async () => {
                await call("export/evaluation", token);
              })
            }
          >
            Evaluation PDF
          </button>
          <h3>Reserved test evaluation</h3>
          <p>
            Choose once using cross-validation. The selected pipeline will refit
            on all training rows before scoring the reserved test rows.
          </p>
          {tested && (
            <p className="warning">
              A test result was already inspected on this dataset. Reuse can
              bias interpretation.
            </p>
          )}
          <label>
            Final model
            <select
              value={choice}
              onChange={(e) => {
                choose(e.target.value);
                finish(undefined);
              }}
            >
              <option value="">Select a comparison result</option>
              {result.results.map((r, i) => (
                <option key={r.model + r.strategy} value={i}>
                  {models[r.model]} · {modes[r.strategy]}
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            disabled={!choice}
            onClick={async () => {
              if (
                !(await approve(
                  tested
                    ? "Previous test results remain saved. This is repeated testing and may be biased."
                    : "Reviewing test scores spends the independent evaluation. Save your selection now?",
                  "Evaluate selected model",
                ))
              )
                return;
              const cell = result.results[+choice];
              run("Evaluating test", async () => {
                finish(
                  await call<Run>("final", token, {
                    run: result.run,
                    model: cell.model,
                    strategy: cell.strategy,
                    acknowledge: tested,
                  }),
                );
                mark(true);
                changed();
              });
            }}
          >
            Evaluate on reserved test
          </button>
          {final && <Results data={final} />}
        </>
      )}
    </article>
  );
}
export function History({
  token,
  history,
  head,
  sourceRows,
  visit,
}: { sourceRows: number; visit: (i: number) => void } & Base) {
  const [data, set] = useState<Log>(),
    [error, fail] = useState(""),
    [page, move] = useState(0);
  useEffect(() => {
    let active = true;
    set(undefined);
    fail("");
    call<Log>("experiments?page=" + page, token)
      .then((v) => {
        if (active) set(v);
      })
      .catch(() => {
        if (active)
          fail("Cannot load experiment history. Reopen this dataset.");
      });
    return () => {
      active = false;
    };
  }, [token, page]);
  return (
    <article className="space-y-2">
      <h2>Versions &amp; Experiments</h2>
      <p>
        Original · {sourceRows} uploaded rows. Each version rebuilds from the
        original. Undo follows navigation history. Compare scores only within a
        run unless the target, row assignments, folds and metric match.
      </p>
      {error && <p role="alert">{error}</p>}
      {data && data.runs.filter((r) => r.stage === "evaluation").length > 1 && (
        <details>
          <summary>Are these comparisons compatible?</summary>
          {data.runs
            .filter((r) => r.stage === "evaluation")
            .map((r, i, all) =>
              i === 0 ? (
                <p key={r.run ?? r.created}>
                  Reference · latest visible comparison v{r.version}
                </p>
              ) : (
                <p key={r.run ?? r.created}>
                  v{r.version} ·{" "}
                  {r.assignments &&
                  r.settings?.target === all[0].settings?.target &&
                  r.settings?.task === all[0].settings?.task &&
                  r.metric === all[0].metric &&
                  r.options?.strategy === all[0].options?.strategy &&
                  JSON.stringify(r.assignments) ===
                    JSON.stringify(all[0].assignments)
                    ? "Same folds, target and metric. Check feature and preprocessing differences."
                    : "Incompatible or unverified comparison. Do not infer improvement."}
                </p>
              ),
            )}
        </details>
      )}
      {history.map((v) => {
        const runs = data?.runs.filter((r) => r.version === v.version) ?? [];
        return (
          <details key={v.version}>
            <summary>
              Version {v.version}
              {head === v.version ? " · active" : ""} · {v.rows} rows ·{" "}
              {runs.length
                ? "Evaluated"
                : data
                  ? "No results on this page"
                  : "Loading"}
            </summary>
            <p>
              {new Date(v.created * 1000).toLocaleString()} ·{" "}
              {describe(v.steps)}
            </p>
            <p>
              {v.settings?.task} · {v.settings?.target} · seed{" "}
              {v.settings?.seed} · training {v.trainingRows ?? "unknown"} →{" "}
              {v.rows} · test {v.testingRows ?? "unknown"} · columns{" "}
              {Object.keys(v.input ?? {}).length} →{" "}
              {Object.keys(v.output ?? {}).length} · {v.affected} affected rows
              · quality {v.initialScore ?? "unknown"} → {v.score}
            </p>
            <p>
              Recipe source · original upload. Previous selection ·{" "}
              {v.parent ? "v" + v.parent : "original"}.{" "}
              {v.settings?.group
                ? "Grouped by " + v.settings.group
                : v.settings?.time
                  ? "Chronological by " + v.settings.time
                  : ""}
            </p>
            <button type="button" onClick={() => visit(4)}>
              Compare or download
            </button>{" "}
            {head === v.version && (
              <button type="button" onClick={() => visit(7)}>
                Run experiment
              </button>
            )}
            {runs.map((r) => (
              <details key={r.run ?? r.created}>
                <summary>
                  {new Date(r.created * 1000).toLocaleString()} ·{" "}
                  {r.stage === "final" ? "Test evaluation" : "Cross-validation"}{" "}
                  {r.best &&
                    names(r.settings?.task === "classification")[r.best]}
                </summary>
                <Results data={r} />
              </details>
            ))}
          </details>
        );
      })}
      <button type="button" disabled={!page} onClick={() => move(page - 1)}>
        Newer results
      </button>{" "}
      <button
        type="button"
        disabled={data?.runs.length !== 10}
        onClick={() => move(page + 1)}
      >
        Older results
      </button>
    </article>
  );
}
