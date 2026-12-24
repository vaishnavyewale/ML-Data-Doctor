import { useState } from "react";
import {
  LineChart,
  Line,
  ScatterChart,
  Scatter,
  XAxis,
  YAxis,
  ResponsiveContainer,
  Tooltip,
  Legend,
  CartesianGrid,
} from "recharts";
import { call, type Runner, type Profile } from "./client";

const tick = (n: number) =>
  Intl.NumberFormat(undefined, {
    notation: "compact",
    maximumSignificantDigits: 3,
  }).format(n);
type Point = (number | string)[];
export function Relationships({
  p,
  token,
  run,
}: {
  p: Profile;
  token: string;
  run: Runner;
}) {
  const cols = p.columns
    .filter((c) => c.numeric && c.role === "feature")
    .map((c) => c.name);
  const [x, X] = useState(cols[0] ?? ""),
    [y, Y] = useState(cols[1] ?? ""),
    [z, Z] = useState(""),
    [group, G] = useState(""),
    [agg, A] = useState("mean"),
    [filter, F] = useState("");
  const [data, D] = useState<{ total: number; points: Point[] }>();
  const pairs = p.relationships.pairs;
  const axes = cols.filter((c) =>
    pairs.some((t) => t.pearson !== undefined && t.columns.includes(c)),
  );
  const groups = [...new Set(data?.points.map((r) => String(r[2])))];
  const pick = (
    label: string,
    v: string,
    set: (s: string) => void,
    options: string[],
  ) => (
    <label>
      {label}
      <select
        value={v}
        onChange={(e) => {
          set(e.target.value);
          D(undefined);
          F("");
        }}
      >
        {options.map((c) => (
          <option key={c} value={c}>
            {c || "None"}
          </option>
        ))}
      </select>
    </label>
  );
  return (
    <article className="space-y-3">
      <h2>Feature relationships</h2>
      <p>
        Pearson measures linear association. Spearman compares ranks. Neither
        establishes causation. Cramér’s V measures association in a contingency
        table. Mutual information measures dependence in nats for discrete
        levels. Low-cardinality numbers in these two measures are treated as
        labels.
      </p>
      <h3>Pearson correlation heatmap</h3>
      <p>
        First 16 columns · {p.relationships.sampleRows} sampled training rows at
        most per pair. Blank cells have insufficient variation or support.
      </p>
      {!axes.length ? (
        <p>No comparable numerical pairs.</p>
      ) : (
        <div className="overflow-auto">
          <table>
            <thead>
              <tr>
                <th>Feature</th>
                {axes.map((c) => (
                  <th key={c}>{c}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {axes.map((a) => (
                <tr key={a}>
                  <th>{a}</th>
                  {axes.map((b) => {
                    const pair = pairs.find(
                      (t) => t.columns.includes(a) && t.columns.includes(b),
                    );
                    const v = a === b ? 1 : pair?.pearson;
                    return (
                      <td
                        key={b}
                        title={
                          a +
                          " / " +
                          b +
                          (a !== b && pair ? " · n=" + pair.n : "")
                        }
                        style={{
                          background:
                            v === undefined
                              ? "transparent"
                              : (v < 0
                                  ? "rgba(225,153,44,"
                                  : "rgba(16,160,146,") +
                                Math.abs(v) * 0.42 +
                                ")",
                        }}
                      >
                        {v?.toFixed(2)}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {cols.length < 2 ? (
        <p>Choose a dataset with at least two numeric input features.</p>
      ) : (
        <>
          <h3>{z ? "Dual-axis line chart" : "Scatter plot"}</h3>
          <div className="grid sm:grid-cols-3 gap-3">
            {pick("Ordered X", x, X, cols)}
            {pick("Left Y", y, Y, cols)}
            {pick("Right Y for lines", z, Z, [
              "",
              ...cols.filter((c) => c !== x && c !== y),
            ])}
            {z
              ? pick("Aggregate repeated X", agg, A, ["mean", "median", "sum"])
              : pick("Group by", group, G, [
                  "",
                  ...p.columns
                    .filter(
                      (c) =>
                        !c.numeric && c.role === "feature" && c.unique <= 10,
                    )
                    .map((c) => c.name),
                ])}
          </div>
          <p>
            {z
              ? "Choose an ordered measurement for X. Each line uses its own scale in the original column units. Matching slopes can be misleading."
              : "Up to 500 complete training points, sampled with a fixed seed. Choose a category with at most ten levels for grouping."}
          </p>
          <button
            type="button"
            disabled={new Set([x, y, ...(z ? [z] : [])]).size !== (z ? 3 : 2)}
            onClick={() =>
              run("Loading chart", async () =>
                D(
                  await call(
                    "relationship?" +
                      new URLSearchParams({
                        x,
                        y,
                        z,
                        group: z ? "" : group,
                        aggregate: agg,
                      }),
                    token,
                  ),
                ),
              )
            }
          >
            Draw chart
          </button>
          {data && (
            <>
              <p>
                {data.total} complete training rows · {data.points.length}{" "}
                plotted points before filtering
              </p>
              {group && !z && pick("Show category", filter, F, ["", ...groups])}
              {data.points.length > 0 && (
                <ResponsiveContainer width="100%" height={330}>
                  {z ? (
                    <LineChart
                      data={data.points.map((r) => ({
                        x: r[0],
                        y: r[1],
                        z: r[2],
                      }))}
                      margin={{ bottom: 20, right: 10 }}
                    >
                      <CartesianGrid strokeOpacity={0.2} />
                      <XAxis
                        stroke="var(--axis)"
                        tick={{ fill: "var(--axis)" }}
                        tickFormatter={tick}
                        dataKey="x"
                        type="number"
                        domain={["dataMin", "dataMax"]}
                        name={x}
                        label={{
                          value: x,
                          position: "insideBottom",
                          offset: -8,
                        }}
                      />
                      <YAxis
                        stroke="var(--axis)"
                        tick={{ fill: "var(--axis)" }}
                        tickFormatter={tick}
                        width={65}
                      />
                      <YAxis
                        stroke="var(--axis)"
                        tick={{ fill: "var(--axis)" }}
                        yAxisId="right"
                        orientation="right"
                        tickFormatter={tick}
                        width={65}
                      />
                      <Tooltip />
                      <Legend verticalAlign="top" />
                      <Line
                        isAnimationActive={false}
                        name={y + " (left)"}
                        dataKey="y"
                        stroke="var(--after)"
                        strokeWidth={2}
                        dot={data.points.length < 2}
                      />
                      <Line
                        isAnimationActive={false}
                        name={z + " (right)"}
                        dataKey="z"
                        stroke="var(--secondary)"
                        strokeWidth={2}
                        strokeDasharray="6 3"
                        yAxisId="right"
                        dot={data.points.length < 2}
                      />
                    </LineChart>
                  ) : (
                    <ScatterChart margin={{ bottom: 20, left: 15 }}>
                      <CartesianGrid strokeOpacity={0.2} />
                      <XAxis
                        stroke="var(--axis)"
                        tick={{ fill: "var(--axis)" }}
                        tickFormatter={tick}
                        dataKey="x"
                        type="number"
                        name={x}
                        label={{
                          value: x,
                          position: "insideBottom",
                          offset: -8,
                        }}
                      />
                      <YAxis
                        stroke="var(--axis)"
                        tick={{ fill: "var(--axis)" }}
                        type="number"
                        dataKey="y"
                        name={y}
                        tickFormatter={tick}
                        width={65}
                        label={{ value: y, angle: -90, position: "insideLeft" }}
                      />
                      <Tooltip />
                      <Legend verticalAlign="top" />
                      {(group ? groups : ["All rows"])
                        .filter((g) => !filter || filter === g)
                        .map((g, i) => (
                          <Scatter
                            isAnimationActive={false}
                            key={g}
                            name={g}
                            fill={
                              "hsl(" + ((i * 137 + 170) % 360) + " 65% 43%)"
                            }
                            data={data.points
                              .filter((r) => !group || String(r[2]) === g)
                              .map((r) => ({ x: r[0], y: r[1] }))}
                          />
                        ))}
                    </ScatterChart>
                  )}
                </ResponsiveContainer>
              )}
              <details>
                <summary>Chart values in axis order</summary>
                <pre>{JSON.stringify(data.points, null, 2)}</pre>
              </details>
            </>
          )}
        </>
      )}
    </article>
  );
}
