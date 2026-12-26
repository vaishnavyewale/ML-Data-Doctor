import { actionNames } from "./operations";
import { useState } from "react";
import { call, type Issue, type Profile, type Step } from "./client";
type Evidence = {
  rows: number;
  indices: number[];
  columns: string[];
  column: string | null;
  sample: (string | number | null)[][];
  totalGroups?: number;
  groups?: number[];
  kept?: boolean[];
  low?: number;
  high?: number;
  proposed?: number[];
};
function Affected({ issue, token }: { issue: Issue; token: string }) {
  const [data, set] = useState<Evidence>(),
    [page, move] = useState(0),
    [error, fail] = useState(""),
    [busy, wait] = useState(false);
  async function load(n: number) {
    wait(true);
    fail("");
    try {
      set(
        await call<Evidence>("issues/" + issue.id + "/rows?page=" + n, token),
      );
      move(n);
    } catch {
      fail("Cannot load rows. Reopen the current analysis.");
    } finally {
      wait(false);
    }
  }
  return (
    <details
      className="evidence"
      onToggle={(e) => {
        if (e.currentTarget.open && !data && !busy) void load(0);
      }}
    >
      <summary>View affected rows · {issue.kind}</summary>
      {busy && <p role="status">Loading records…</p>}
      {error && <p role="alert">{error}</p>}
      {data && (
        <>
          <p>
            {issue.reason} · Source indices start at zero. {data.rows} matching{" "}
            {data.rows === 1 ? "record" : "records"}.
          </p>
          {data.groups && (
            <p>
              {data.totalGroups} duplicate{" "}
              {data.totalGroups === 1 ? "group" : "groups"} including the first
              occurrence. Removal is optional.
            </p>
          )}
          {data.low != null && (
            <p>
              IQR boundaries · {data.low.toPrecision(6)} to{" "}
              {data.high?.toPrecision(6)}. Extremes may be legitimate. Preview
              again after earlier steps.
            </p>
          )}
          <div className="overflow-auto">
            <table>
              <thead>
                <tr>
                  <th>Source index</th>
                  {data.groups && <th>Group / proposal</th>}
                  {data.proposed && <th>If clipped</th>}
                  {data.columns.map((c) => (
                    <th key={c}>{c}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {data.sample.map((row, i) => (
                  <tr key={data.indices[i]}>
                    <th>{data.indices[i]}</th>
                    {data.groups && (
                      <td>
                        <span
                          className={
                            data.kept?.[i] ? "decision keep" : "decision remove"
                          }
                        >
                          {data.groups[i]} ·{" "}
                          {data.kept?.[i] ? "Keep" : "Remove"}
                        </span>
                      </td>
                    )}
                    {data.proposed && <td>{data.proposed[i]}</td>}
                    {row.map((v, j) => (
                      <td key={data.columns[j]}>
                        {data.column === data.columns[j] ? (
                          <mark>{v ?? "Missing"}</mark>
                        ) : (
                          (v ?? "Missing")
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <button
            type="button"
            disabled={busy || !page}
            onClick={() => void load(page - 1)}
          >
            Previous
          </button>{" "}
          Page {page + 1}{" "}
          <button
            type="button"
            disabled={busy || (page + 1) * 10 >= data.rows}
            onClick={() => void load(page + 1)}
          >
            Next
          </button>
        </>
      )}
    </details>
  );
}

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
      i.group ??
        (section === "Outliers" && ["skew", "outliers"].includes(i.kind)
          ? "tails"
          : isKey
            ? "key"
            : (i.action ??
              (["inconsistent labels", "whitespace"].includes(i.kind)
                ? "normalize"
                : i.kind))),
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
  token: string;
  profile: Profile;
  steps: Step[];
  dismissed: number[];
  dismiss: (ids: number[]) => void;
  add: (step: Step) => void;
  customize: (column: string, action: string) => void;
};
export function Review({
  token,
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
            {section} ·{" "}
            {section === "Duplicate rows"
              ? profile.duplicates +
                " extra " +
                (profile.duplicates === 1 ? "row" : "rows")
              : section === "Missing values"
                ? profile.missing +
                  " missing " +
                  (profile.missing === 1 ? "cell" : "cells") +
                  " across " +
                  profile.columns.filter((c) => c.missing).length +
                  " column" +
                  (profile.columns.filter((c) => c.missing).length === 1
                    ? ""
                    : "s")
                : section === "Outliers" && profile.outlyingRows
                  ? profile.outlyingRows +
                    " distinct IQR " +
                    (profile.outlyingRows === 1
                      ? "outlier row"
                      : "outlier rows")
                  : rows.size + (rows.size === 1 ? " finding" : " findings")}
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
                          {active
                            ? "In plan"
                            : i.action === "deduplicate"
                              ? "Add duplicate removal"
                              : "Add " + actionNames[i.action]}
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
                {all
                  .filter(
                    (x) =>
                      [
                        "duplicates",
                        "outliers",
                        "missing",
                        "empty",
                        "constant",
                        "single class",
                        "target copy",
                        "invalid regression",
                        "whitespace",
                        "mixed values",
                        "numeric text",
                        "invalid dates",
                        "inconsistent labels",
                        "imbalance",
                        "rare labels",
                      ].includes(x.kind) ||
                      x.kind.endsWith(" anomaly") ||
                      (x.kind === "identifier" && col?.repeated),
                  )
                  .map((x) => (
                    <Affected key={x.id} issue={x} token={token} />
                  ))}
              </div>
            );
          })}
        </article>
      ))}
    </>
  );
}
