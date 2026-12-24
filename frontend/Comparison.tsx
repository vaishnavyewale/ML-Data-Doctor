import { useState } from "react";
import type { Profile } from "./client";

type Pair = [string, number, number];
function Bars({ rows }: { rows: Pair[] }) {
  const max = Math.max(1, ...rows.flatMap(([, a, b]) => [a, b]));
  return (
    <div className="comparison">
      <p>
        <span className="swatch prior" /> Before &nbsp;{" "}
        <span className="swatch next" /> After
      </p>
      {rows.map(([name, a, b], index) => (
        <div key={JSON.stringify([index, name])} className="pair">
          <span>{name}</span>
          <div>
            {[a, b].map((v, i) => (
              <div
                key={i === 0 ? "before" : "after"}
                className="track"
                title={name + " / " + (i ? "After" : "Before") + " / " + v}
              >
                <span aria-hidden="true">
                  <span
                    className={i ? "next" : "prior"}
                    style={{ width: (100 * v) / max + "%" }}
                  />
                </span>
                <b>
                  <span className="sr-only">{i ? "After " : "Before "}</span>
                  {v.toLocaleString()}
                </b>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

export function Comparison({
  before,
  after,
}: {
  before: Profile;
  after: Profile;
}) {
  const [column, choose] = useState("");
  const charts = after.distributions ?? [];
  const current = charts.find((c) => c.column === column) ?? charts[0];
  const outliers = (p: Profile) =>
    p.issues
      .filter((i) => i.kind === "outliers")
      .reduce((sum, i) => sum + i.count, 0);
  return (
    <div className="grid md:grid-cols-2 gap-4">
      <article>
        <h3>Quality changes</h3>
        <Bars
          rows={[
            ["Missing cells", before.missing, after.missing],
            ["Duplicate rows", before.duplicates, after.duplicates],
            ["Outlying cells", outliers(before), outliers(after)],
          ]}
        />
        <p>
          Counts use each version's own rows and IQR fences. A lower count alone
          cannot establish improvement.
        </p>
      </article>
      <article>
        <h3>Distribution changes</h3>
        {current ? (
          <>
            <label>
              Changed feature
              <select
                value={current.column}
                onChange={(e) => choose(e.target.value)}
              >
                {charts.map((c) => (
                  <option key={c.column}>{c.column}</option>
                ))}
              </select>
            </label>
            <Bars
              rows={current.labels.map((label, i) => [
                label,
                current.before[i],
                current.after[i],
              ])}
            />
            <p>
              Nonmissing training values only. Both series use the same
              intervals or category labels. Interval limits are rounded for
              display.
            </p>
          </>
        ) : (
          <p>
            No changed features with comparable values. Check schema changes
            under changed records.
          </p>
        )}
      </article>
    </div>
  );
}
