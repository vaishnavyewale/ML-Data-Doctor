import { actionNames } from "./operations";
import type { Profile, Step } from "./client";

const numbers = [
  "mean",
  "median",
  "scale",
  "robust",
  "minmax",
  "log",
  "power",
  "clip",
];
const labels = [
  "onehot",
  "normalize",
  "ordinal",
  "frequency",
  "rare",
  "numeric",
];
const fills = ["median", "mode", "mean", "constant"];
const scalers = ["scale", "minmax", "robust"];

export function available(
  p: Profile,
  steps: Step[],
  feature: string,
  action: string,
) {
  if (action === "deduplicate")
    return p.duplicates > 0 && !steps.some((s) => s.action === action);
  const col = p.columns.find((c) => c.name === feature);
  if (col?.role !== "feature") return false;
  const prior = steps.filter((s) => s.column === feature).map((s) => s.action);
  if (
    prior.includes(action) ||
    prior.includes("drop") ||
    prior.includes("onehot")
  )
    return false;
  if (action === "drop") return !prior.length;
  const numeric =
    col.numeric ||
    prior.some((a) => ["ordinal", "frequency", "numeric"].includes(a));
  const filled = prior.some((a) => fills.includes(a));
  if (
    (numbers.includes(action) && !numeric) ||
    (labels.includes(action) && numeric)
  )
    return false;
  if (scalers.includes(action) && prior.some((a) => scalers.includes(a)))
    return false;
  if ([...fills, "indicator"].includes(action) && (!col.missing || filled))
    return false;
  if (action === "onehot" && (col.unique > 32 || (!filled && col.missing > 0)))
    return false;
  if (action === "clip" && (col.unique < 3 || p.rows - col.missing < 5))
    return false;
  if (
    action === "numeric" &&
    !p.issues.some((i) => i.column === feature && i.action === "numeric")
  )
    return false;
  return col.unique > 0 || action === "indicator";
}

export function Impact({
  after,
  remove,
}: {
  after: Profile;
  remove?: () => void;
}) {
  if (!Object.keys(after.clipped ?? {}).length) return null;
  return (
    <article>
      <h3>Review clipping before approval</h3>
      <p>
        Training values outside the quartiles by more than 1.5 interquartile
        ranges are capped. Real extremes may matter. Showing up to ten largest
        changes per feature at the clipping step.
      </p>
      {Object.entries(after.clipped ?? {}).map(([c, n]) => (
        <p key={c}>
          {c} · {n} clipped
        </p>
      ))}
      <div className="overflow-auto">
        <table>
          <thead>
            <tr>
              {["Column", "Source index", "Original", "Proposed", "Change"].map(
                (k) => (
                  <th key={k}>{k}</th>
                ),
              )}
            </tr>
          </thead>
          <tbody>
            {after.changes?.map((x) => (
              <tr key={JSON.stringify(x)}>
                <td>{x.column}</td>
                <td>{x.row}</td>
                <td>{x.before}</td>
                <td>{x.after}</td>
                <td>
                  {x.percent === null
                    ? "Undefined"
                    : x.percent.toFixed(2) + "%"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {remove && (
        <button type="button" onClick={remove}>
          Keep extremes · remove clipping
        </button>
      )}
    </article>
  );
}

export function canMove(
  p: Profile,
  steps: Step[],
  index: number,
  offset: number,
) {
  const to = index + offset;
  if (
    to < 0 ||
    to >= steps.length ||
    steps[index].action === "deduplicate" ||
    steps[to].action === "deduplicate"
  )
    return false;
  const ordered = [...steps];
  [ordered[index], ordered[to]] = [ordered[to], ordered[index]];
  return ordered.every((s, i) =>
    available(p, ordered.slice(0, i), s.column ?? "", s.action),
  );
}
export function skippedReason(p: Profile, s: Step) {
  const col = p.columns.find((c) => c.name === s.column);
  if (s.action === "deduplicate")
    return p.duplicatesExcluded
      ? "Duplicate rows were already handled before splitting."
      : "No exact duplicates remain in training.";
  const name = actionNames[s.action] + " · " + s.column;
  if (col?.role === "target")
    return name + " was skipped. Feature steps cannot transform the target.";
  if (!col) return name + " was skipped because this column is absent.";
  if (col.role !== "feature")
    return (
      name +
      " was skipped because the column is " +
      (col.role === "identifier"
        ? "a protected identifier"
        : "excluded from model inputs") +
      "."
    );
  if ([...fills, "indicator"].includes(s.action) && !col.missing)
    return name + " was skipped because no training values are missing.";
  if (s.action === "onehot" && col.unique > 32)
    return name + " exceeds the limit of 32 categories.";
  if (s.action === "onehot" && col.missing)
    return name + " needs missing categories filled first.";
  if (!col.unique)
    return name + " has no observed training values to learn from.";
  if (s.action === "clip")
    return (
      name + " needs at least five observed values and three distinct values."
    );
  return (
    name +
    " was skipped. Check its " +
    (col.numeric ? "numeric" : "text") +
    " type and preceding steps in Feature Preparation."
  );
}

export function Changes({ after }: { after: Profile }) {
  const cells =
    after.changedExamples?.flatMap((row) =>
      row.cells.map((c) => ({ ...c, row: row.row })),
    ) ?? [];
  const removed = after.removedExamples ?? [];
  return (
    <details>
      <summary>Changed and removed records</summary>
      <p>
        Source indices start at zero. Previews show up to 20 rows per table,
        five changes per row and 120 characters per value.
      </p>
      <div className="overflow-auto">
        <table>
          <caption>
            Modified records · {cells.length} of{" "}
            {after.modifiedCells ?? cells.length} changed cells shown
          </caption>
          <thead>
            <tr>
              <th>Source index</th>
              <th>Column</th>
              <th>Previous</th>
              <th>New</th>
              <th>Operation</th>
            </tr>
          </thead>
          <tbody>
            {cells.map((c) => (
              <tr key={c.row + ":" + c.column}>
                <th>{c.row}</th>
                <td>{c.column}</td>
                <td>
                  <del>{c.before ?? "Missing"}</del>
                </td>
                <td>
                  <ins>{c.after ?? "Missing"}</ins>
                </td>
                <td>
                  {c.operation ? actionNames[c.operation] : "See ordered plan"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="overflow-auto">
        <table>
          <caption>
            Removed records · {removed.length} of {after.removed ?? 0} shown
          </caption>
          <thead>
            <tr>
              <th>Source index</th>
              {after.removedKey && <th>{after.removedKey}</th>}
              <th>Removal reason</th>
            </tr>
          </thead>
          <tbody>
            {removed.map((id, i) => (
              <tr key={id}>
                <th>{id}</th>
                {after.removedKey && (
                  <td>{after.removedKeys?.[i] ?? "Missing"}</td>
                )}
                <td>Exact duplicate · first occurrence kept</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p>Removed columns · {after.removedColumns?.join(", ") || "None"}</p>
      <p>Added columns · {after.addedColumns?.join(", ") || "None"}</p>
    </details>
  );
}
