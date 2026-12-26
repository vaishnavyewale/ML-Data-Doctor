import { useEffect, useState } from "react";
import { call, type Step, type Profile } from "./client";
import { available } from "./Preparation";
import { actionNames } from "./operations";

export function Guide({
  original,
  profile,
  head,
  dirty,
  steps,
  rejected,
  token,
  visit,
  setup,
  preview,
}: {
  original: Profile;
  profile: Profile;
  head: number;
  dirty: boolean;
  steps: Step[];
  rejected: number[];
  token: string;
  visit: (i: number) => void;
  setup: () => void;
  preview: (s: Step[]) => void;
}) {
  const [evaluated, mark] = useState(false);
  useEffect(() => {
    let active = true;
    mark(false);
    if (head)
      call<{ evaluated: number[] }>("experiments?summary=true", token)
        .then((d) => {
          if (active) mark(d.evaluated.includes(head));
        })
        .catch(() => {
          if (active) mark(false);
        });
    return () => {
      active = false;
    };
  }, [head, token]);
  // Cross-validation always starts from the original training partition.
  const checks = [...(profile.readiness.checks ?? [])];
  if (
    profile !== original &&
    !checks.some((c) => c.title === "Cross-validation")
  ) {
    const capacity = original.readiness.checks?.find(
      (c) => c.title === "Cross-validation",
    );
    if (capacity) checks.push(capacity);
  }
  if (!checks.length)
    return (
      <article>
        <h2>Machine Learning Readiness · Setup required</h2>
        <p>
          Choose a prediction target and reserve test rows. A high quality score
          cannot establish model suitability.
        </p>
        <button className="primary" type="button" onClick={setup}>
          Prepare for ML
        </button>
      </article>
    );
  const blockers = original.readiness.blockers;
  const ready = !!head && !dirty;
  const review =
    profile.readiness.status === "Review recommended" ||
    checks.some((c) => ["Review", "Pending", "Blocked"].includes(c.state));
  const status =
    blockers.length || !ready
      ? "Preparation required"
      : evaluated
        ? "Models evaluated"
        : review
          ? "Review recommended"
          : "Ready to train";
  const next = [...steps];
  // Use only existing, compatible, non-destructive fill suggestions. The model pipeline covers the rest.
  original.issues.forEach((i, index) => {
    if (
      !rejected.includes(index) &&
      i.column &&
      i.action &&
      ["mode", "median"].includes(i.action) &&
      !steps.some((s) => s.column === i.column) &&
      available(original, next, i.column, i.action)
    )
      next.push({ column: i.column, action: i.action });
  });
  return (
    <article className="space-y-3">
      <small>2 · Prepare your data</small>
      <h2>Machine Learning Readiness · {status}</h2>
      <p>
        {blockers.length
          ? "Resolve blockers before comparison."
          : ready
            ? "You can compare models. Review any warnings before interpreting scores."
            : "Review and save a plan to compare models. An empty plan is allowed."}{" "}
        {head
          ? "Showing saved version " + head + "."
          : "Showing original training rows."}{" "}
        {dirty && "Draft changes are not included in these checks."}
      </p>
      {!!blockers.length && (
        <button type="button" onClick={setup}>
          Edit setup to resolve blockers
        </button>
      )}
      {blockers.map((b) => (
        <p key={b} className="warning">
          {b} · Check roles, the target and split settings.
        </p>
      ))}
      {original.unlabelled ? (
        <p>
          {original.unlabelled} missing target{" "}
          {original.unlabelled === 1 ? "row was" : "rows were"} excluded.
          Original records are preserved.
        </p>
      ) : null}
      {original.duplicatesExcluded ? (
        <p>
          Excluded {original.duplicatesExcluded} confirmed duplicate{" "}
          {original.duplicatesExcluded === 1 ? "row" : "rows"} before splitting.
        </p>
      ) : null}
      {checks.map((c) => (
        <details key={c.title}>
          <summary>
            <span className="check-row">
              {c.title}
              <b>{c.state}</b>
            </span>
          </summary>
          {c.detail}
        </details>
      ))}
      <p>
        Automatic filling and encoding fit inside each training fold. Scaling is
        optional. Review predictor availability and how the source was prepared.
        Unknown leakage is unresolved.
      </p>
      {ready && !blockers.length ? (
        <button className="primary" type="button" onClick={() => visit(7)}>
          3 · Train and compare
        </button>
      ) : (
        !blockers.length && (
          <>
            <h3>Proposed plan</h3>
            {next.length ? (
              <ol>
                {next.map((s, i) => (
                  <li key={JSON.stringify(s)}>
                    {i + 1}. {actionNames[s.action]} ·{" "}
                    {s.column ?? "Entire dataset"} {s.value}{" "}
                    {i >= steps.length ? "(suggested)" : ""}
                  </li>
                ))}
              </ol>
            ) : (
              <p>
                No manual steps needed. Remaining numeric gaps use the fold
                mean. Text gaps use the most common category before automatic
                one-hot encoding.
              </p>
            )}
            <p>
              Review the preview before saving. Nothing is applied until you
              approve it.
            </p>
            <button
              type="button"
              className="primary"
              onClick={() => preview(next)}
            >
              Review &amp; Apply Recommended Steps
            </button>
          </>
        )
      )}
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => visit(2)}>
          Review issues
        </button>
        <button type="button" onClick={() => visit(3)}>
          Prepare features
        </button>
        <button type="button" onClick={() => visit(14)}>
          Customize plan
        </button>
      </div>
    </article>
  );
}
