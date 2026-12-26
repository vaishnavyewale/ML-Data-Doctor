import { Box, fmt, typeLabel, percentage } from "./Visuals";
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
          "Data Quality Score",
        ].map((name, i) => (
          <article key={name}>
            <small>{name}</small>
            <strong className="block text-2xl mt-1">
              {values(p)[i].toLocaleString()}
              {i === 4 && <span className="text-sm"> / 100</span>}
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
function AdvancedStats({
  stats,
  outliers,
}: {
  stats: Record<string, number>;
  outliers: number;
}) {
  const groups: [string, string[][]][] = [
    [
      "Central tendency",
      [
        ["count", "Valid observations"],
        ["mean", "Mean"],
        ["50%", "Median"],
      ],
    ],
    [
      "Spread and variability",
      [
        ["std", "Standard deviation"],
        ["variance", "Variance"],
        ["range", "Range"],
        ["IQR", "Interquartile range"],
      ],
    ],
    [
      "Percentiles",
      [
        ["p5", "5th"],
        ["25%", "25th"],
        ["50%", "50th"],
        ["75%", "75th"],
        ["p95", "95th"],
      ],
    ],
    [
      "Distribution",
      [
        ["skew", "Skewness"],
        ["kurtosis", "Kurtosis"],
        ["zero %", "Zero values"],
        ["negative %", "Negative values"],
        ["outliers", "Potential outliers"],
      ],
    ],
  ];
  const known = new Set([
    "min",
    "max",
    ...groups.flatMap(([, pairs]) => pairs.map(([k]) => k)),
  ]);
  const extra = Object.keys(stats)
    .filter((k) => !known.has(k))
    .map((k) => [k, k]);
  if (extra.length) groups.push(["Additional statistics", extra]);
  return (
    <details>
      <summary>Advanced statistics</summary>
      <p>
        All observed values, including extremes. IQR spans the middle half.
        Skewness describes asymmetry and kurtosis describes tail weight.
      </p>
      <div className="stat-groups">
        {groups.map(([title, pairs]) => (
          <section key={title}>
            <h4>{title}</h4>
            <dl>
              {pairs.map(([k, label]) => {
                const v = k === "outliers" ? outliers : stats[k];
                return (
                  <div key={k}>
                    <dt>{label}</dt>
                    <dd>
                      {Number.isFinite(v)
                        ? k === "zero %" || k === "negative %"
                          ? percentage(v / 100)
                          : fmt(v)
                        : "Unavailable"}
                    </dd>
                  </div>
                );
              })}
            </dl>
          </section>
        ))}
      </div>
    </details>
  );
}

export function Explore({ p }: { p: Profile }) {
  const [idx, select] = useState(0);
  const c = p.columns[idx] ?? p.columns[0];
  const [zoom, setZoom] = useState(false);
  const view = zoom && c.typical ? c.typical : c;
  const valid = p.rows - c.missing;
  const outliers =
    p.issues.find((i) => i.kind === "outliers" && i.column === c.name)?.count ??
    0;
  const peak = Math.max(1, ...p.columns.map((col) => col.missing));
  const [filter, set] = useState("");
  return (
    <div className="grid lg:grid-cols-2 gap-4">
      <article>
        <h2>Missing values</h2>
        <p>
          Select a column. Bars compare missing counts with the largest count.
          Percentages use all rows.
        </p>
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
                  onClick={() => {
                    select(i);
                    setZoom(false);
                  }}
                >
                  <span>{x.name}</span>
                  <meter min={0} max={peak} value={x.missing} />
                  <b>{percentage(x.missing / p.rows)}</b>
                </button>
              ),
          )}
        </div>
      </article>
      <article>
        <h2>{c.name}</h2>
        <p>
          <abbr title={c.dtype}>{typeLabel(c.dtype)}</abbr> · {c.unique} unique
          · {c.missing} missing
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
                    "Outside IQR fences": outliers,
                  }).map(([k, v]) => (
                    <div key={k}>
                      <dt>{k}</dt>
                      <dd>
                        <b>{Number.isFinite(v) ? fmt(v) : "Unavailable"}</b>
                      </dd>
                    </div>
                  ))}
                </dl>
                <AdvancedStats stats={c.stats} outliers={outliers} />
                {c.typical && (
                  <>
                    <fieldset
                      aria-label="Display range"
                      className="flex flex-wrap gap-2"
                    >
                      <button
                        type="button"
                        aria-pressed={!zoom}
                        onClick={() => setZoom(false)}
                      >
                        Full range
                      </button>
                      <button
                        type="button"
                        aria-pressed={zoom}
                        onClick={() => setZoom(true)}
                      >
                        Zoom to typical values
                      </button>
                    </fieldset>
                    <p role="status">
                      Showing {fmt(view.stats.min)} to {fmt(view.stats.max)}.{" "}
                      {zoom ? c.typical.outside : 0} of {valid} observations
                      outside this view.
                    </p>
                    {zoom && (
                      <p>
                        Display only · values within 1.5 IQR below Q1 and above
                        Q3. The box summarizes this subset. Data and full
                        statistics are unchanged.
                      </p>
                    )}
                  </>
                )}
                <Box stats={view.stats} zoom={zoom && !!c.typical} />
              </>
            )}
            <h3>{c.numeric ? "Histogram" : "Most Common Values"}</h3>
            {!!view.bins.length && (
              <p>
                {c.numeric ? "Value or interval" : "Category"} · count and
                percentage of {p.rows - c.missing} observed values. Missing
                values are excluded.
              </p>
            )}
            {!view.bins.length && <p>No observed values.</p>}
            {view.bins.map(([label, n]) => (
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
                  max={Math.max(...view.bins.map((x) => x[1]))}
                  value={n}
                />
                <b>
                  {n} ({percentage(n / valid)})
                </b>
              </div>
            ))}
          </>
        )}
      </article>
    </div>
  );
}
