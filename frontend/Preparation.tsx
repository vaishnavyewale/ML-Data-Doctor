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
  if (!col || col.role !== "feature") return false;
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

export function Changes({ after }: { after: Profile }) {
  return (
    <details>
      <summary>Changed and removed records</summary>
      <p>
        Source indices start at zero. Up to 20 rows per list, five cells per
        changed row and 120 characters per value. Schema changes are listed
        separately.
      </p>
      <p>Removed indices · {after.removedExamples?.join(", ") || "None"}</p>
      <p>Removed columns · {after.removedColumns?.join(", ") || "None"}</p>
      <p>Added columns · {after.addedColumns?.join(", ") || "None"}</p>
      {after.changedExamples?.map((r) => (
        <p key={r.row}>
          Index {r.row} ·{" "}
          {r.cells.map((c) => (
            <span key={c.column}>
              {c.column} <del>{c.before ?? "Missing"}</del> →{" "}
              <ins>{c.after ?? "Missing"}</ins>{" "}
            </span>
          ))}
        </p>
      ))}
    </details>
  );
}
