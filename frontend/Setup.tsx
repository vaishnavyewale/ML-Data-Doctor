import { useState, useEffect } from "react";
import { call } from "./client";

export function approve(message: string, action = "Confirm") {
  const dialog = document.createElement("dialog");
  dialog.setAttribute("aria-label", action);
  const text = document.createElement("p");
  text.textContent = message;
  const buttons = document.createElement("div");
  buttons.className = "flex gap-2 justify-end";
  for (const label of ["Cancel", action]) {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = label;
    if (label === action) b.className = "primary";
    b.onclick = () => dialog.close(label);
    buttons.append(b);
  }
  dialog.append(text, buttons);
  document.body.append(dialog);
  dialog.showModal();
  return new Promise<boolean>((resolve) => {
    dialog.onclose = () => {
      resolve(dialog.returnValue === action);
      dialog.remove();
    };
  });
}
export function Multi({
  names,
  title,
  values,
  change,
}: {
  names: string[];
  title: string;
  values: string[];
  change: (value: string[]) => void;
}) {
  const [q, search] = useState("");
  return (
    <details>
      <summary>
        {title} · {values.length}
      </summary>
      <input
        aria-label={"Search " + title}
        placeholder="Find columns"
        value={q}
        onChange={(e) => search(e.target.value)}
      />
      <div className="max-h-44 overflow-auto">
        {names
          .filter((n) => n.toLowerCase().includes(q.toLowerCase()))
          .map((n) => (
            <label key={n} className="choice">
              <input
                type="checkbox"
                checked={values.includes(n)}
                onChange={(e) =>
                  change(
                    e.target.checked
                      ? [...values, n]
                      : values.filter((x) => x !== n),
                  )
                }
              />
              {n}
            </label>
          ))}
      </div>
    </details>
  );
}
export function Eligibility({
  token,
  target,
  exclude,
  dedupe,
  change,
  remove,
  back,
}: {
  token: string;
  target: string;
  exclude: boolean;
  dedupe: boolean;
  change: (v: boolean) => void;
  remove: (v: boolean) => void;
  back: () => void;
}) {
  const [page, move] = useState(0);
  const [info, set] = useState<{
    missing: number;
    visible: number;
    indices: number[];
    duplicates: number;
    labelled: number;
    columns: string[];
    sample: (string | number | null)[][];
  }>();
  const [error, fail] = useState("");
  useEffect(() => {
    let active = true;
    call<NonNullable<typeof info>>(
      "eligibility?" +
        new URLSearchParams({ column: target, page: String(page) }),
      token,
    )
      .then((data) => {
        if (active) set(data);
      })
      .catch(() => {
        if (active) fail("Could not check target counts. Reopen the dataset.");
      });
    return () => {
      active = false;
    };
  }, [target, page, token]);
  if (error) return <p role="alert">{error}</p>;
  if (!info) return <p role="status">Checking labelled rows…</p>;
  return (
    <div className="space-y-2">
      {!!info.missing && (
        <div className="warning">
          <strong>
            {info.missing} {info.missing === 1 ? "row has" : "rows have"} no
            value in {target}.
          </strong>{" "}
          Supervised learning needs known outcomes. The original records stay
          intact.
          <details>
            <summary>View affected rows</summary>Source indices (from zero) ·{" "}
            {info.indices.join(", ")}
            {info.visible < info.missing && (
              <p>
                Only {info.visible} affected training rows can be shown while a
                split is active. Reserved records remain hidden.
              </p>
            )}
            <div className="overflow-auto">
              <table>
                <thead>
                  <tr>
                    <th>Index</th>
                    {info.columns.map((c) => (
                      <th key={c}>{c}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {info.sample.map((row, i) => (
                    <tr key={info.indices[i]}>
                      <th>{info.indices[i]}</th>
                      {row.map((v, j) => (
                        <td key={info.columns[j]}>
                          {info.columns[j] === target ? (
                            <mark>Missing</mark>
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
            <div>
              <button
                type="button"
                disabled={!page}
                onClick={() => move(page - 1)}
              >
                Previous
              </button>
              <button
                type="button"
                disabled={(page + 1) * 20 >= info.visible}
                onClick={() => move(page + 1)}
              >
                Next
              </button>
            </div>
          </details>
          <label className="choice">
            <input
              type="checkbox"
              checked={exclude}
              onChange={(e) => change(e.target.checked)}
            />
            Exclude missing targets and continue
          </label>
          <button
            type="button"
            onClick={() => document.getElementById("target")?.focus()}
          >
            Change target
          </button>{" "}
          <button type="button" onClick={back}>
            Return to exploration
          </button>
        </div>
      )}
      {!!info.duplicates && (
        <label className="choice">
          <input
            type="checkbox"
            checked={dedupe}
            onChange={(e) => remove(e.target.checked)}
          />
          Exclude {info.duplicates} exact duplicate{" "}
          {info.duplicates === 1 ? "row" : "rows"} before splitting. Only select
          this if repeats are errors.
        </label>
      )}
      <p>
        {info.labelled - (dedupe ? info.duplicates : 0)} eligible labelled rows.
        No target values will be filled or clipped.
      </p>
    </div>
  );
}
