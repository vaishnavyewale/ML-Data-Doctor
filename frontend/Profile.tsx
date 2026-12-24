import { Box, fmt } from "./Visuals";
import { useState } from "react";
import type { Profile } from "./client";
export function Metrics({ p, base }: { p: Profile; base?: Profile }) {
  const values = (x: Profile) => [
    x.rows,
    x.columns.length,
    x.missing,
    x.duplicates,
    x.score,
  ];
  return (
    <>
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        {[
          "Rows",
          "Columns",
          "Missing cells",
          "Duplicate rows",
          "Completeness × uniqueness",
        ].map((name, i) => (
          <article key={name}>
            <small>{name}</small>
            <strong className="block text-2xl mt-1">
              {values(p)[i].toLocaleString()}
            </strong>
            {base && <small>Was {values(base)[i]}</small>}
          </article>
        ))}
      </div>
      <p>
        100 × fraction of cells present × fraction of distinct rows. This score
        cannot establish ML readiness.
      </p>
    </>
  );
}
export function Sample({ p, title }: { p: Profile; title: string }) {
  return (
    <article>
      <h2>{title}</h2>
      <p>
        First {p.sample.length} rows · {(p.memory / 1024).toFixed(1)} KiB in
        memory
      </p>
      <div className="overflow-auto max-h-80">
        <table>
          <thead>
            <tr>
              {p.columns.map((c) => (
                <th key={c.name}>{c.name}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {p.sample.map((row, i) => (
              <tr key={p.sampleIds[i]}>
                {row.map((x, j) => (
                  <td key={p.columns[j].name}>{x ?? <em>Missing</em>}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </article>
  );
}
export function Explore({ p }: { p: Profile }) {
  const [idx, select] = useState(0);
  const c = p.columns[idx];
  const [filter, set] = useState("");
  return (
    <div className="grid lg:grid-cols-2 gap-4">
      <article>
        <h2>Missing values</h2>
        <p>Select a column to see its distribution.</p>
        <input
          placeholder="Find a column"
          aria-label="Find a column"
          value={filter}
          onChange={(e) => set(e.target.value)}
        />
        <div className="max-h-80 overflow-auto mt-3">
          {p.columns.map(
            (x, i) =>
              x.name.toLowerCase().includes(filter.toLowerCase()) && (
                <button
                  type="button"
                  className="bar"
                  key={x.name}
                  aria-pressed={idx === i}
                  onClick={() => select(i)}
                >
                  <span>{x.name}</span>
                  <meter min={0} max={p.rows} value={x.missing} />
                  <b>{((100 * x.missing) / p.rows).toFixed(1)}%</b>
                </button>
              ),
          )}
        </div>
      </article>
      <article>
        <h2>{c.name}</h2>
        <p>
          {c.dtype} · {c.unique} unique · {c.missing} missing
        </p>
        {c.role === "identifier" ? (
          <div>
            <p>
              Protected identifier · {c.repeated}{" "}
              {c.repeated === 1 ? "repeat" : "repeats"} beyond the first
              occurrence. Repeated group identifiers may be intentional. Kept in
              exports and excluded from model inputs.
            </p>
            {c.formats === 1 && (
              <p>All observed identifiers have the same length.</p>
            )}
            {(c.formats ?? 0) > 1 && (
              <p className="warning">
                {c.formats} different lengths. Confirm that these formats are
                expected.
              </p>
            )}
          </div>
        ) : (
          <>
            {c.numeric && (
              <>
                <dl className="grid grid-cols-2 lg:grid-cols-4 gap-2">
                  {Object.entries({
                    Valid: p.rows - c.missing,
                    Missing: c.missing,
                    Mean: c.stats.mean,
                    Median: c.stats["50%"],
                    Minimum: c.stats.min,
                    Maximum: c.stats.max,
                    "Standard deviation": c.stats.std,
                    "Outside IQR fences":
                      p.issues.find(
                        (i) => i.kind === "outliers" && i.column === c.name,
                      )?.count ?? 0,
                  }).map(([k, v]) => (
                    <div key={k}>
                      <dt>{k}</dt>
                      <dd>
                        <b>{Number.isFinite(v) ? fmt(v) : "Unavailable"}</b>
                      </dd>
                    </div>
                  ))}
                </dl>
                <Box stats={c.stats} />
              </>
            )}
            <details>
              <summary>Advanced statistics</summary>
              <p>
                Standard deviation measures spread in column units. Variance is
                its square. IQR spans the 25th to 75th percentiles. Skew
                describes asymmetry and kurtosis describes tail weight.
              </p>
              <div className="flex gap-2 flex-wrap mb-4">
                {Object.entries(c.stats).map(([k, v]) => (
                  <small key={k}>
                    {k} <b>{+v.toPrecision(5)}</b>
                  </small>
                ))}
              </div>
            </details>
            <h3>{c.numeric ? "Histogram" : "Most Common Values"}</h3>
            {!!c.bins.length && (
              <p>
                {c.numeric ? "Value or interval" : "Category"} · count and
                percentage of {p.rows - c.missing} observed values. Missing
                values are excluded.
              </p>
            )}
            {!c.bins.length && <p>No observed values.</p>}
            {c.bins.map(([label, n]) => (
              <div
                key={label}
                className="bar"
                title={label + " · " + n + " observations"}
              >
                <span>
                  {c.numeric
                    ? label
                        .split(" – ")
                        .map((x) => fmt(Number(x)))
                        .join(" – ")
                    : label}
                </span>
                <meter
                  min={0}
                  max={Math.max(...c.bins.map((x) => x[1]))}
                  value={n}
                />
                <b>
                  {n} ({((100 * n) / (p.rows - c.missing)).toFixed(1)}%)
                </b>
              </div>
            ))}
          </>
        )}
      </article>
    </div>
  );
}
