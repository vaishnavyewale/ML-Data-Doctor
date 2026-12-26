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
type Log = { runs: Run[]; tested: boolean; more: boolean; evaluated: number[] };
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
export const modes: Record<string, string> = {
  selected: "Your saved plan",
  minimal: "Minimal preparation",
  recommended: "Median and standardization",
};
const names = (cls: boolean): Record<string, string> => ({
  linear: cls ? "Logistic Regression" : "Linear Regression",
  tree: cls ? "Decision Tree Classifier" : "Decision Tree Regressor",
  forest: cls ? "Random Forest Classifier" : "Random Forest Regressor",
  ridge: "Ridge Regression",
  dummy: cls
    ? "Reference Baseline · majority class"
    : "Reference Baseline · training mean",
});
export function algorithmName(key: string, objective?: string) {
  if (!objective && key === "linear") return "Linear family";
  return names(objective === "classification")[key] ?? "Unknown model";
}
export function recommendedIndex(
  rows: { model: string; strategy: string }[],
  recommended: string | null,
  mode: string,
) {
  if (!recommended || recommended === "dummy") return "";
  const i = rows.findIndex(
    (r) => r.model === recommended && r.strategy === mode,
  );
  return i < 0 ? "" : String(i);
}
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
export function ModelTable({
  rows,
  cls,
  recommended,
  mode,
}: {
  rows: {
    model: string;
    strategy: string;
    summary: Record<string, { mean: number } | null>;
  }[];
  cls: boolean;
  recommended?: string | null;
  mode?: string;
}) {
  const keys = metrics(cls);
  return (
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
          {rows.map((r) => {
            const highlight =
              !!recommended && r.model === recommended && r.strategy === mode;
            return (
              <tr
                key={r.model + ":" + r.strategy}
                className={highlight ? "recommended" : undefined}
              >
                <th>
                  {names(cls)[r.model]}
                  {highlight && <small className="block">Recommended</small>}
                </th>
                <td>{modes[r.strategy]}</td>
                {keys.map((k) => (
                  <td key={k}>{number(r.summary[k]?.mean)}</td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
function Results({ data, pending = false }: { data: Run; pending?: boolean }) {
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
        <div className="metric-cards">
          {keys.map((k) => (
            <div key={k}>
              <span>{labels[k]} </span>
              <b>{number(data.metrics[k])}</b>{" "}
            </div>
          ))}
        </div>
        <Matrix item={data} />
      </section>
    );
  const metric = data.metric || (cls ? "f1" : "mae"),
    mode = data.options?.strategy ?? "selected";
  const lower = metric === "mae" || metric === "rmse";
  const ordered = data.results
    .map((r) => ({ ...r, model: r.model ?? data.model }))
    .sort((a, b) => {
      if (a.strategy !== b.strategy)
        return a.strategy === mode
          ? -1
          : b.strategy === mode
            ? 1
            : a.strategy.localeCompare(b.strategy);
      const x = a.summary[metric]?.mean,
        y = b.summary[metric]?.mean;
      return x == null
        ? y == null
          ? 0
          : 1
        : y == null
          ? -1
          : lower
            ? x - y
            : y - x;
    });
  const ranked = ordered.filter((c) => c.strategy === mode);
  const best = ranked.find((c) => c.model === data.best)?.summary[metric]?.mean;
  const baseline = ranked.find((c) => c.model === "dummy")?.summary[metric]
    ?.mean;
  const gain =
    best != null && baseline != null
      ? lower
        ? baseline - best
        : best - baseline
      : null;

  const peak = Math.max(
    1e-10,
    ...ranked.map((r) => Math.abs(r.summary[metric]?.mean ?? 0)),
  );
  return (
    <div className="space-y-3">
      <h3>Cross-validation · version {data.version}</h3>
      {data.options && (
        <details>
          <summary>Evaluation settings</summary>
          <p>
            {data.settings?.target} · {data.training} training rows ·{" "}
            {data.testing} reserved for testing · {data.split} split · seed{" "}
            {data.settings?.seed} · {data.options.folds} folds
          </p>
        </details>
      )}
      <div className="result-summary">
        <strong>
          {data.recommended ? "Recommended model" : "Best observed mean"} ·{" "}
          {data.best ? models[data.best] : "No complete score"}
        </strong>
        <p>
          {labels[metric]} {number(best)} · {modes[mode]}
        </p>
        {metric === "mae" && best != null && (
          <p>
            Predictions were off by about {number(best)} target units on average
            during cross-validation.
          </p>
        )}
        {gain != null &&
          baseline != null &&
          data.best !== "dummy" &&
          (gain > 0 ? (
            <p>
              {lower && baseline > 0
                ? ((100 * gain) / baseline).toFixed(1) +
                  "% lower " +
                  labels[metric]
                : cls
                  ? number(gain * 100) +
                    " percentage points higher " +
                    labels[metric]
                  : number(gain) + " higher " + labels[metric]}{" "}
              than the Reference Baseline on average.
            </p>
          ) : (
            <p>No improvement over the Reference Baseline.</p>
          ))}
        {!data.recommended && (
          <p>
            No clear recommendation.{" "}
            {data.best === "dummy"
              ? "The Reference Baseline matched or beat the other complete scores. Review your predictors before testing."
              : "The evidence may be incomplete or the differences too small to rely on. Review the fold results."}
          </p>
        )}
        {data.training < 100 && (
          <p>Small training sample. Fold results can vary substantially.</p>
        )}
        {pending && (
          <p>
            Final testing pending. Review the folds and choose a pipeline before
            inspecting reserved data.
          </p>
        )}
        <details>
          <summary>How was this assessed?</summary>
          {data.reason}
        </details>
      </div>
      <ModelTable
        rows={ordered}
        cls={cls}
        recommended={data.recommended}
        mode={mode}
      />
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
  const maxFolds = p.readiness.maxFolds ?? 5;
  const [selected, pick] = useState(["linear", "tree"]),
    [folds, count] = useState(maxFolds === 2 ? 2 : 3),
    [metric, measure] = useState(cls ? "f1" : "mae"),
    [strategy, prepare] = useState("selected"),
    [compare, toggle] = useState(false);
  const [explicit, selectExplicit] = useState<{
    model: string;
    strategy: string;
  }>();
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
        : folds > maxFolds
          ? "Choose fewer folds in Advanced evaluation."
          : !selected.length
            ? "Select a model to compare."
            : "";
  if (!config.target)
    return (
      <article>
        <h2>ML setup required</h2>
        <p>
          Choose a prediction target and train/test split in Edit setup before
          comparing models.
        </p>
      </article>
    );
  return (
    <article className="space-y-4">
      <h2>3 · Train and compare</h2>
      <p>
        Analysis · {head ? "Version " + head : "Original"} ·{" "}
        {p.readiness.strategy} · {folds} folds
      </p>
      <p>
        {p.rows} training ({((p.rows * 100) / total).toFixed(1)}%) · {p.heldOut}{" "}
        test ({((p.heldOut * 100) / total).toFixed(1)}%) ·{" "}
        {describe(version?.steps)}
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
      <p>
        {selected.some((k) => ["linear", "ridge"].includes(k))
          ? "Scaling is optional. It can help when numeric inputs use very different units."
          : "Decision trees and forests do not require scaling."}
      </p>
      <details>
        <summary>
          Advanced evaluation · {folds} folds · {labels[metric]}
        </summary>
        <div className="grid sm:grid-cols-2 gap-3">
          <label>
            Cross-validation folds
            <select value={folds} onChange={(e) => count(+e.target.value)}>
              {[2, 3, 4, 5].map((n) => (
                <option key={n} disabled={n > maxFolds}>
                  {n}
                </option>
              ))}
            </select>
          </label>
          {maxFolds >= 2 && maxFolds < 5 && (
            <p>
              Your training classes, groups or dates support up to {maxFolds}{" "}
              folds.
            </p>
          )}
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
      </details>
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
            const prior = next.results.findIndex(
              (c) =>
                c.model === explicit?.model && c.strategy === explicit.strategy,
            );
            choose(
              prior >= 0
                ? String(prior)
                : recommendedIndex(next.results, next.recommended, strategy),
            );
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
          <Results data={result} pending={!final && !tested} />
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
                const chosen =
                  e.target.value === ""
                    ? undefined
                    : result.results[Number(e.target.value)];
                selectExplicit(
                  chosen
                    ? { model: chosen.model, strategy: chosen.strategy }
                    : undefined,
                );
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
          {choice && (
            <p>
              Selected · {models[result.results[+choice].model]} ·{" "}
              {modes[result.results[+choice].strategy]}.{" "}
              {result.results[+choice].model === "dummy"
                ? "This reference ignores the predictors. Choose a predictive model to evaluate learned relationships."
                : "The selected algorithm and preparation will be refitted on the training rows."}
            </p>
          )}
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
  setup,
  restore,
  visit,
}: {
  setup: () => void;
  restore: (n: number) => void;
  sourceRows: number;
  visit: (i: number) => void;
} & Base) {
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
        const done = data?.evaluated.includes(v.version) || runs.length > 0;
        const explore = !v.settings?.target;
        const cv = runs.find((r) => r.stage === "evaluation");
        const state = done
          ? "Models evaluated"
          : explore
            ? "ML setup required"
            : !v.preparation
              ? "Review saved setup"
              : v.preparation.blockers.length
                ? "Preparation required"
                : v.preparation.warnings
                  ? "Review recommended"
                  : "Ready to train";
        return (
          <details key={v.version}>
            <summary>
              Version {v.version}
              {head === v.version ? " · active" : ""} ·{" "}
              {explore ? "Exploration" : v.settings?.task} · {v.rows} rows ·{" "}
              {data ? state : "Checking history"}
            </summary>
            <p>
              {new Date(v.created * 1000).toLocaleString()} · Quality{" "}
              {v.initialScore ?? "unknown"} → {v.score}/100 · {v.affected}{" "}
              affected rows
            </p>
            <p>
              Columns {Object.keys(v.input ?? {}).length} →{" "}
              {Object.keys(v.output ?? {}).length}. Source · original upload.
              Previous selection · {v.parent ? "v" + v.parent : "original"}.
            </p>
            <ol>
              {v.steps.map((step, i) => (
                <li key={JSON.stringify(step)}>
                  {i + 1}. {describe([step])}
                </li>
              ))}
            </ol>
            {!explore && (
              <p>
                Target · {v.settings?.target} · {v.trainingRows ?? "Unknown"}{" "}
                training → {v.rows} processed · {v.testingRows ?? "unknown"}{" "}
                test ·{" "}
                {v.settings?.group
                  ? "Grouped by " + v.settings.group
                  : v.settings?.time
                    ? "Chronological by " + v.settings.time
                    : v.settings?.shuffle === false
                      ? "Ordered"
                      : v.settings?.stratify &&
                          v.settings.task === "classification"
                        ? "Stratified"
                        : "Random"}{" "}
                · seed {v.settings?.seed}
              </p>
            )}
            {data && !done && <p>No experiments run yet.</p>}
            {done && !runs.length && (
              <p>
                Results are outside this page. Browse saved pages or check the
                guest history limit.
              </p>
            )}
            {cv && (
              <p>
                Cross-validation ·{" "}
                {cv.recommended
                  ? "Recommended " +
                    algorithmName(cv.recommended, cv.settings?.task)
                  : "No clear winner"}{" "}
                {cv.best &&
                  cv.metric &&
                  " · Best " +
                    labels[cv.metric] +
                    " " +
                    number(
                      cv.results.find(
                        (c) =>
                          c.model === cv.best &&
                          c.strategy === cv.options?.strategy,
                      )?.summary[cv.metric]?.mean,
                    )}
              </p>
            )}
            {!done && (
              <ul>
                {explore ? (
                  <>
                    <li>Select a prediction target.</li>
                    <li>Reserve test rows.</li>
                    <li>Refit compatible steps on training data.</li>
                  </>
                ) : v.preparation?.blockers.length ? (
                  v.preparation.blockers
                    .slice(0, 3)
                    .map((b) => <li key={b}>{b}</li>)
                ) : (
                  <>
                    <li>Review predictor availability and the split.</li>
                    {v.preparation?.automatic && (
                      <li>Check automatic filling and encoding.</li>
                    )}
                    <li>Choose compatible models to compare.</li>
                  </>
                )}
              </ul>
            )}
            {head === v.version ? (
              <>
                <button type="button" onClick={() => visit(4)}>
                  Compare or download
                </button>{" "}
                <button
                  type="button"
                  onClick={
                    explore
                      ? setup
                      : () => visit(v.preparation?.blockers.length ? 5 : 7)
                  }
                >
                  {explore
                    ? "Prepare for ML"
                    : v.preparation?.blockers.length
                      ? "Review preparation"
                      : "Run experiment"}
                </button>
              </>
            ) : (
              <button type="button" onClick={() => restore(v.version)}>
                Restore v{v.version} to continue
              </button>
            )}
            {runs.map((r) => (
              <details key={r.run ?? r.created}>
                <summary>
                  {new Date(r.created * 1000).toLocaleString()} · View results ·{" "}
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
      {(page > 0 || data?.more) && (
        <>
          <button type="button" disabled={!page} onClick={() => move(page - 1)}>
            Newer results
          </button>{" "}
          <button
            type="button"
            disabled={!data?.more}
            onClick={() => move(page + 1)}
          >
            Older results
          </button>
        </>
      )}
    </article>
  );
}
