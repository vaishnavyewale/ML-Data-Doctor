import type { Issue, Profile, Step } from "./client";
import { available } from "./Preparation";

function category(i: Issue) {
  if (i.kind === "identifier") return "Identifiers";
  if (["empty", "missing", "target missing"].includes(i.kind))
    return "Missing values";
  if (i.kind === "duplicates") return "Duplicate rows";
  if (i.kind === "outliers" || i.kind.endsWith(" anomaly")) return "Outliers";
  if (
    [
      "numeric text",
      "mixed values",
      "whitespace",
      "invalid dates",
      "inconsistent labels",
    ].includes(i.kind)
  )
    return "Types and labels";
  if (i.severity === "blocking") return "Supervised learning blockers";
  return "Feature review";
}
export function groupIssues(profile: Profile) {
  const groups = new Map<string, Map<string, number[]>>();
  for (const [index, i] of profile.issues.entries()) {
    const role = profile.columns.find((c) => c.name === i.column)?.role;
    const isKey =
      role === "identifier" &&
      ["identifier", "missing", "high cardinality"].includes(i.kind);
    const tail =
      i.kind === "skew" &&
      profile.issues.some(
        (x) => x.kind === "outliers" && x.column === i.column,
      );
    const section = isKey ? "Identifiers" : tail ? "Outliers" : category(i);
    const key = JSON.stringify([
      i.column,
      section === "Outliers" && ["skew", "outliers"].includes(i.kind)
        ? "tails"
        : isKey
          ? "key"
          : (i.action ??
            (["inconsistent labels", "whitespace"].includes(i.kind)
              ? "normalize"
              : i.kind)),
    ]);
    const rows = groups.get(section) ?? new Map<string, number[]>();
    rows.set(key, [...(rows.get(key) ?? []), index]);
    groups.set(section, rows);
  }
  return groups;
}
function primaryIssue(items: Issue[]) {
  return (
    items.find((i) => i.kind === "identifier") ??
    items.find((i) => i.action) ??
    items[0]
  );
}

export function RemainingFindings({ profile }: { profile: Profile }) {
  const groups = Array.from(groupIssues(profile).values()).flatMap((rows) =>
    Array.from(rows.values()),
  );
  return (
    <article>
      <h2>Remaining findings · {groups.length}</h2>
      {groups.length === 0 && (
        <p>No further issues detected by these checks.</p>
      )}
      {groups.map((ids) => {
        const items = ids.map((index) => profile.issues[index]);
        const main = primaryIssue(items);
        return (
          <div key={main.id}>
            <p>
              <b>
                {main.column ?? "Dataset"} / {main.kind}
              </b>{" "}
              · {main.reason} {main.cost}
            </p>
            {items.length > 1 && (
              <details>
                <summary>Related evidence ({items.length - 1})</summary>
                {items
                  .filter((item) => item !== main)
                  .map((item) => (
                    <p key={item.id}>
                      <b>{item.kind}</b> · {item.reason} {item.cost}
                    </p>
                  ))}
              </details>
            )}
          </div>
        );
      })}
    </article>
  );
}

type Props = {
  profile: Profile;
  steps: Step[];
  dismissed: number[];
  dismiss: (ids: number[]) => void;
  add: (step: Step) => void;
  customize: (column: string, action: string) => void;
};
export function Review({
  profile,
  steps,
  dismissed,
  dismiss,
  add,
  customize,
}: Props) {
  const groups = groupIssues(profile);
  function selected(i: Issue) {
    return steps.some((s) => s.action === i.action && s.column === i.column);
  }
  const pending = Array.from(groups.values())
    .flatMap((g) => Array.from(g.values()))
    .filter(
      (ids) =>
        !ids.some(
          (id) => dismissed.includes(id) || selected(profile.issues[id]),
        ),
    ).length;
  return (
    <>
      <p role="status" className="plan-status">
        {steps.length} selected / {pending} to review. Preview the complete plan
        before applying.
      </p>
      {Array.from(groups, ([section, rows]) => (
        <article key={section} className="issue-group">
          <h3>
            {section} ({rows.size})
          </h3>
          {Array.from(rows, ([key, ids]) => {
            const all = ids.map((id) => profile.issues[id]);
            const i = primaryIssue(all);
            const col = profile.columns.find((c) => c.name === i.column);
            const active = selected(i),
              hidden = dismissed.includes(ids[0]);
            const canAdd =
              i.action && available(profile, steps, i.column ?? "", i.action);
            return (
              <div key={key} className="issue-row">
                <div>
                  <b>{i.column ?? "Dataset"}</b>
                  <p>
                    {i.kind === "identifier"
                      ? col?.unique +
                        " distinct, " +
                        col?.repeated +
                        " repeated, " +
                        col?.missing +
                        " missing"
                      : i.kind +
                        (i.percent === null
                          ? " (aggregate)"
                          : " / " +
                            i.count +
                            (i.count === 1 ? " row (" : " rows (") +
                            i.percent.toFixed(1) +
                            "%)")}
                  </p>
                </div>
                <div>
                  <small>
                    {i.severity === "blocking" ? "Blocking / " : ""}
                    {i.risk === "Review"
                      ? "Review evidence"
                      : i.risk === "Restricted"
                        ? "Protected role"
                        : i.risk + " risk"}
                  </small>
                  <details>
                    <summary>Evidence and trade-offs</summary>
                    {all.map((item) => (
                      <div key={item.id}>
                        <b>{item.kind}</b>
                        <p>
                          {item.reason} {item.cost}
                        </p>
                        {!!item.examples?.length && (
                          <p>
                            Example source indices (from zero):{" "}
                            {item.examples.join(", ")}
                          </p>
                        )}
                      </div>
                    ))}
                    {i.action && !canAdd && !active && (
                      <p>
                        Review earlier steps in the plan before adding this
                        treatment.
                      </p>
                    )}
                  </details>
                </div>
                <div className="flex flex-wrap gap-2">
                  {hidden ? (
                    <button
                      type="button"
                      onClick={() =>
                        dismiss(dismissed.filter((id) => !ids.includes(id)))
                      }
                    >
                      Restore suggestion
                    </button>
                  ) : (
                    <>
                      {i.action && (
                        <button
                          type="button"
                          disabled={!canAdd}
                          onClick={() =>
                            i.action &&
                            add({ action: i.action, column: i.column })
                          }
                        >
                          {active ? "In plan" : "Add " + i.action}
                        </button>
                      )}
                      {col?.role === "feature" && !active && (
                        <button
                          type="button"
                          onClick={() => customize(col.name, i.action ?? "")}
                        >
                          Customize
                        </button>
                      )}
                      {!active && (
                        <button
                          type="button"
                          onClick={() => dismiss([...dismissed, ...ids])}
                        >
                          Dismiss
                        </button>
                      )}
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </article>
      ))}
    </>
  );
}
