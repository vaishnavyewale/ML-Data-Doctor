import type { Profile } from "./client";
export const fmt = (v: number) =>
  v.toLocaleString(undefined, { maximumSignificantDigits: 6 });
export const typeLabel = (dtype: string) => {
  if (/^(u?int)/i.test(dtype)) return "Integer";
  if (/^(float|double|decimal)/i.test(dtype)) return "Decimal";
  if (/^(string|str|object)/i.test(dtype)) return "Text";
  if (/^date/i.test(dtype)) return "Date and time";
  if (/^bool/i.test(dtype)) return "Boolean";
  return dtype;
};
export const percentage = (share: number) =>
  share > 0 && share < 0.0001
    ? "<0.01%"
    : (100 * share).toLocaleString("en", { maximumFractionDigits: 2 }) + "%";
export function Overview({ p }: { p: Profile }) {
  const missing = p.columns
    .filter((c) => c.missing)
    .sort((a, b) => b.missing - a.missing);
  const types = new Map<string, number>(),
    issues = new Map<string, number>();
  for (const c of p.columns) {
    const label = typeLabel(c.dtype);
    types.set(label, (types.get(label) ?? 0) + 1);
  }
  for (const i of p.issues)
    issues.set(i.severity, (issues.get(i.severity) ?? 0) + 1);
  return (
    <div className="grid gap-4 md:grid-cols-2">
      {(
        [
          [
            "Missing cells by column",
            missing.map((c) => [c.name, c.missing]),
            missing[0]?.missing ?? 1,
          ],
          ["Column types", [...types], p.columns.length],
          ["Findings by severity", [...issues], p.issues.length],
        ] as [string, [string, number][], number][]
      ).map(([title, items, max]) => (
        <article key={title}>
          <h3>{title}</h3>
          {title.startsWith("Missing") && !!items.length && (
            <p>
              Bars compare counts up to {max}. Percentages use all {p.rows}{" "}
              rows.
            </p>
          )}
          {!items.length && <p>None detected.</p>}
          <div className="overflow-auto max-h-52">
            {items.map(([label, n]) => (
              <div
                key={label}
                className="bar"
                title={
                  n + " of " + (title.startsWith("Missing") ? p.rows : max)
                }
              >
                <span>{label}</span>
                <meter value={n} max={max} />
                <b>
                  {n}
                  {title.startsWith("Missing") && (
                    <>
                      <br />
                      {percentage(n / p.rows)}
                    </>
                  )}
                </b>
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

export function Box({
  stats: s,
  zoom = false,
}: {
  stats: Record<string, number>;
  zoom?: boolean;
}) {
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
      <h3>Box plot · {zoom ? "typical values" : "full range"}</h3>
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
        median. Whiskers show the minimum and maximum of the displayed
        observations.
      </p>
    </figure>
  );
}
