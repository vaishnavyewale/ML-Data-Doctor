import { approve } from "./Setup";
import { useState, useEffectEvent, useEffect } from "react";
import { call, type Upload, type Runner, type LibraryItem } from "./client";
export function Library({
  run,
  open,
  user,
}: {
  run: Runner;
  open: (v: Upload) => void;
  user: string;
}) {
  const [notice, notify] = useState("");
  const [name, set] = useState(""),
    [password, pass] = useState(""),
    [q, search] = useState(""),
    [page, move] = useState(0),
    [items, list] = useState<LibraryItem[]>([]);
  function load() {
    run("Loading library", async () =>
      list(
        await call<LibraryItem[]>(
          "library?q=" + encodeURIComponent(q) + "&page=" + page,
        ),
      ),
    );
  }
  const initial = useEffectEvent((index: number) => {
    if (index === page) load();
  });
  useEffect(() => {
    if (user) initial(page);
  }, [user, page]);
  function sign(register: boolean) {
    run("Signing in", async () => {
      if (register) await call("register", "", { name, password });
      await call("login", "", { name, password });
      location.reload();
    });
  }
  if (!user)
    return (
      <details className="account">
        <summary>Sign in or create a local account</summary>
        <p>
          Guest uploads expire. Signing in saves new uploads to your personal
          library.
        </p>
        <div className="grid md:grid-cols-2 gap-3">
          <label>
            Username
            <input
              autoComplete="username"
              value={name}
              onChange={(e) => set(e.target.value)}
            />
          </label>
          <label>
            Password · 12 characters minimum
            <input
              autoComplete="current-password"
              type="password"
              value={password}
              onChange={(e) => pass(e.target.value)}
            />
          </label>
        </div>
        <div className="flex gap-2 mt-3">
          <button type="button" className="primary" onClick={() => sign(false)}>
            Sign in
          </button>
          <button type="button" onClick={() => sign(true)}>
            Create account
          </button>
        </div>
      </details>
    );
  return (
    <article className="mt-6">
      <h2>Dataset library</h2>
      {notice && (
        <p role="status" className="warning">
          {notice}
        </p>
      )}
      <div className="flex flex-wrap gap-2 items-end">
        <label className="grow">
          Search by name
          <input value={q} onChange={(e) => search(e.target.value)} />
        </label>
        <button
          type="button"
          onClick={() => {
            if (page) move(0);
            else load();
          }}
        >
          Search
        </button>
      </div>
      {!items.length && <p>No datasets on this page.</p>}
      {items.map((i) => (
        <div className="entry" key={i.id}>
          <b>{i.name}</b>
          <small>{new Date(i.created * 1000).toLocaleDateString()}</small>
          <button
            type="button"
            onClick={() =>
              run("Opening", async () =>
                open(await call<Upload>("library/" + i.id + "/open", "", {})),
              )
            }
          >
            Open
          </button>
          <button
            type="button"
            onClick={async () => {
              if (
                await approve(
                  "Permanently delete the source, history and results?",
                )
              )
                run("Deleting", async () => {
                  const result = await call<{ cleanupPending?: boolean }>(
                    "library/" + i.id,
                    "",
                    undefined,
                    "",
                    "DELETE",
                  );
                  if (result.cleanupPending)
                    notify(
                      "Removed from your library. Original file deletion is pending. The server retries once storage is available.",
                    );
                  list(items.filter((v) => v.id !== i.id));
                });
            }}
          >
            Delete
          </button>
        </div>
      ))}
      <button type="button" disabled={!page} onClick={() => move(page - 1)}>
        Previous
      </button>{" "}
      <button
        type="button"
        disabled={items.length < 20}
        onClick={() => move(page + 1)}
      >
        Next
      </button>
    </article>
  );
}

export function ImportOptions({ update }: { update: (x: object) => void }) {
  const [data, set] = useState<Record<string, unknown>>({});
  function change(key: string, value: unknown) {
    const next = { ...data, [key]: value };
    set(next);
    update(next);
  }
  return (
    <details>
      <summary>Import settings</summary>
      <div className="grid gap-3 mt-3">
        <label>
          Delimiter
          <select onChange={(e) => change("delimiter", e.target.value)}>
            <option value="auto">Detect</option>
            <option>,</option>
            <option>;</option>
            <option value={"\t"}>Tab</option>
            <option>|</option>
          </select>
        </label>
        <label>
          Encoding
          <select onChange={(e) => change("encoding", e.target.value)}>
            {["auto", "utf-8-sig", "utf-16", "cp1252"].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </label>
        <label>
          Headers
          <select onChange={(e) => change("header", e.target.value === "yes")}>
            <option value="yes">First row</option>
            <option value="no">Generate names</option>
          </select>
        </label>
        <label>
          Excel sheet
          <input onChange={(e) => change("sheet", e.target.value || null)} />
        </label>
        {["missing", "columns"].map((x) => (
          <label key={x}>
            {x === "missing" ? "Missing tokens" : "Only these columns"} · comma
            separated
            <input
              onChange={(e) =>
                change(
                  x,
                  e.target.value
                    .split(",")
                    .map((s) => s.trim())
                    .filter(Boolean),
                )
              }
            />
          </label>
        ))}
      </div>
    </details>
  );
}
