import type { Profile } from "./client";
export const fmt = (v: number) =>
  v.toLocaleString(undefined, { maximumSignificantDigits: 6 });
export function Overview({ p }: { p: Profile }) {
  const missing = p.columns
    .filter((c) => c.missing)
    .sort((a, b) => b.missing - a.missing);
  const types = new Map<string, number>(),
    issues = new Map<string, number>();
  for (const c of p.columns) types.set(c.dtype, (types.get(c.dtype) ?? 0) + 1);
  for (const i of p.issues)
    issues.set(i.severity, (issues.get(i.severity) ?? 0) + 1);
  return (
    <div className="grid gap-4 md:grid-cols-2">
      {(
        [
          [
            "Missing cells by column",
            missing.map((c) => [c.name, c.missing]),
            p.rows,
          ],
          ["Column types", [...types], p.columns.length],
          ["Findings by severity", [...issues], p.issues.length],
        ] as [string, [string, number][], number][]
      ).map(([title, items, max]) => (
        <article key={title}>
          <h3>{title}</h3>
          {!items.length && <p>None detected.</p>}
          <div className="overflow-auto max-h-52">
            {items.map(([label, n]) => (
              <div key={label} className="bar" title={n + " of " + max}>
                <span>{label}</span>
                <meter value={n} max={max} />
                <b>{n}</b>
              </div>
            ))}
          </div>
        </article>
      ))}
      <article>
        <h3>Next action</h3>
        <p>
          {p.issues.find((i) => i.severity === "blocking")?.reason ??
            p.readiness.blockers[0] ??
            p.issues.find((i) => i.action)?.reason ??
            "Review feature roles and the intended use before export."}
        </p>
      </article>
    </div>
  );
}

export function Box({ stats: s }: { stats: Record<string, number> }) {
  const keys = ["min", "25%", "50%", "75%", "max"];
  if (!keys.every((k) => Number.isFinite(s[k])) || s.min === s.max) return null;
  const pos = (k: string) => 5 + (90 * (s[k] - s.min)) / (s.max - s.min);
  const text = keys
    .map(
      (k, i) =>
        ["Minimum", "Q1", "Median", "Q3", "Maximum"][i] + " " + fmt(s[k]),
    )
    .join(" / ");
  return (
    <figure>
      <h3>Box plot · full range</h3>
      <svg role="img" aria-label={text} viewBox="0 0 100 14" width="100%">
        <title>{text}</title>
        <path
          stroke="currentColor"
          strokeWidth=".5"
          d="M5 7H95 M5 4V10 M95 4V10"
        />
        <rect
          x={pos("25%")}
          width={pos("75%") - pos("25%")}
          y="2"
          height="10"
          fill="#149486"
        />
        <path d={"M" + pos("50%") + " 1V13"} stroke="currentColor" />
      </svg>
      <figcaption>{text}</figcaption>
      <p>
        The box spans the middle half of observations. The center mark is the
        median. Whiskers show the observed extremes.
      </p>
    </figure>
  );
}
