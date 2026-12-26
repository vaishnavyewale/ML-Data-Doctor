import { useState } from "react";
import { algorithmName, ModelTable, number } from "../Experiments";
import type { Profile, Step } from "../client";
import { actionNames } from "../operations";

type Model = {
  model: string;
  strategy: string;
  summary: Record<string, { mean: number; sd: number } | null>;
  folds: {
    fold: number;
    train: number;
    validation: number;
    features: number;
    score: number;
  }[];
};
export type Study = {
  task: "classification" | "regression";
  target: string;
  seed: number;
  split: string;
  training: number;
  testing: number;
  duplicates: number;
  identifiers: string[];
  steps: Step[];
  checks: NonNullable<Profile["readiness"]["checks"]>;
  status: string;
  models: Model[];
  metric: "mae" | "f1";
  recommended: string | null;
  reason: string;
};

export function Workflow({ study }: { study: Study }) {
  const { task, target, models, metric, recommended, training, testing } =
    study;
  const cls = task === "classification";
  const label = cls ? "Macro F1" : "MAE";
  const name = (key: string) => algorithmName(key, task);
  const mean = (m: Model) => {
    const value = m.summary[metric]?.mean;
    if (value == null) throw Error("The published metric is missing.");
    return value;
  };
  const ranked = [...models].sort((a, b) =>
    cls ? mean(b) - mean(a) : mean(a) - mean(b),
  );
  const [chosen, choose] = useState(recommended ?? ranked[0].model);
  const current = models.find((m) => m.model === chosen) ?? ranked[0];
  const leader = ranked[0];
  const baseline = models.find((m) => m.model === "dummy");
  return (
    <section className="space-y-4 walkthrough" aria-label="Guided ML workflow">
      <div className="ml-setup">
        <article>
          <small>01 · Choose what to predict</small>
          <h3>
            {cls ? "Classification" : "Regression"} · {target}
          </h3>
          <p>
            {target === "years"
              ? "Estimate years of experience from the other employee features."
              : cls
                ? "Predict whether an order came from the web or a store."
                : "Estimate a student's score from study hours, attendance and class group."}
          </p>
          <div className="split-key">
            <b>{training} training</b>
            <b>{testing} reserved</b>
          </div>
          <div aria-hidden="true" className="split-track">
            <div
              style={{ width: `${(100 * training) / (training + testing)}%` }}
            />
          </div>
          <p>
            80/20 {study.split} split · Seed {study.seed}.{" "}
            {study.duplicates > 0 &&
              `Removed ${study.duplicates} extra duplicates before splitting. `}
            Started from the original sample. The test rows stayed out of
            comparison.
          </p>
          <small>Excluded identifier · {study.identifiers.join(", ")}</small>
        </article>
        <article>
          <small>02 · Prepare your data</small>
          <h3>ML readiness · {study.status}</h3>
          <p>
            Precomputed checks on the training rows. Expand a check for details.
          </p>
          {study.checks.map((c) => (
            <details key={c.title}>
              <summary>
                <span className="check-row">
                  {c.title}
                  <b>{c.state}</b>
                </span>
              </summary>
              <p>{c.detail}</p>
            </details>
          ))}
        </article>
      </div>
      <article className="space-y-3">
        <small>03 · Train and compare</small>
        <h3>Model comparison · {leader.folds.length}-fold cross-validation</h3>
        <p>
          These scores were computed in Python. All models used the same folds.
          The sample plan (
          {study.steps
            .map((s) => `${actionNames[s.action]} for ${s.column}`)
            .join(", ")}
          ) and automatic encoding were fitted again on each training fold.
        </p>
        <div className="result-summary">
          <strong>
            {recommended
              ? `Recommended model · ${name(recommended)}`
              : "No clear winner"}
          </strong>
          <p>
            {recommended && !cls && baseline && mean(baseline) > 0
              ? `Average absolute error was ${number(mean(leader))} ${target === "years" ? "years" : "points"} across folds, ${((1 - mean(leader) / mean(baseline)) * 100).toFixed(1)}% lower than the baseline.`
              : study.reason}
          </p>
          {recommended && (
            <details>
              <summary>Why this model?</summary>
              <p>{study.reason}</p>
            </details>
          )}
          {baseline && (
            <p>
              Reference Baseline · {number(mean(baseline))} {label} using the
              training {cls ? "majority class" : "mean"}.
            </p>
          )}
          <p>
            {cls
              ? "Higher macro F1 is better. Each class counts equally. The synthetic department pattern strongly predicts channel. Check for shortcuts in real data."
              : "Lower MAE means smaller absolute errors in target units. R² can be negative."}{" "}
            These small synthetic samples cannot establish real-world
            performance.
          </p>
        </div>
        <ModelTable
          rows={ranked}
          cls={cls}
          recommended={recommended}
          mode="selected"
        />
        <section className="fold-review">
          <div>
            <label>
              Inspect precomputed folds
              <select value={chosen} onChange={(e) => choose(e.target.value)}>
                {ranked.map((m) => (
                  <option key={m.model} value={m.model}>
                    {name(m.model)}
                  </option>
                ))}
              </select>
            </label>
            <p aria-live="polite">
              {name(current.model)} · Mean {label} {number(mean(current))} ·
              Standard deviation {number(current.summary[metric]?.sd)}
            </p>
          </div>
          <div className="fold-bars">
            {current.folds.map((f) => (
              <div className="bar" key={f.fold}>
                <span>Fold {f.fold}</span>
                <meter
                  aria-label={`Fold ${f.fold} ${label}`}
                  min={0}
                  max={
                    cls ? 1 : Math.max(1, ...current.folds.map((x) => x.score))
                  }
                  value={f.score}
                  title={`${f.train} training · ${f.validation} validation · ${f.features} features`}
                />
                <b>{number(f.score)}</b>
              </div>
            ))}
          </div>
        </section>
        <details>
          <summary>How many rows and features did each fold use?</summary>
          {current.folds.map((f) => (
            <p key={f.fold}>
              Fold {f.fold} · {f.train} training rows · {f.validation}{" "}
              validation rows · {f.features} features
            </p>
          ))}
        </details>
        <p>
          Final testing is reserved for the local workflow. Choose a model
          before inspecting test scores. Repeated testing can bias your
          conclusions.
        </p>
      </article>
    </section>
  );
}
