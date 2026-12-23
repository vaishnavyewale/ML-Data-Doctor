export type Step = { action: string; column: string | null };
export type Issue = {
  kind: string;
  count: number;
  column: string | null;
  reason: string;
  cost: string;
  action: string | null;
};
export type Profile = {
  rows: number;
  heldOut: number;
  missing: number;
  duplicates: number;
  score: number;
  memory: number;
  issues: Issue[];
  sample: (number | string | null)[][];
  columns: {
    name: string;
    dtype: string;
    numeric: boolean;
    unique: number;
    missing: number;
    stats: Record<string, number>;
    bins: [string, number][];
  }[];
};
export type Version = {
  version: number;
  score: number;
  rows: number;
  steps: Step[];
};
export type Upload = { token: string; columns: string[]; rows: number };
export type Preview = { ticket: string; after: Profile };
export async function call<T>(
  path: string,
  token = "",
  body?: object,
  ticket = "",
): Promise<T> {
  const raw = body instanceof File;
  const r = await fetch("/api/" + path, {
    method: path === "session" ? "DELETE" : body ? "POST" : "GET",
    headers: {
      "X-Doctor": "1",
      ...(token ? { Authorization: "Bearer " + token } : {}),
      ...(ticket ? { "X-Preview": ticket } : {}),
      "Content-Type": raw ? "application/octet-stream" : "application/json",
    },
    body: raw ? body : JSON.stringify(body),
  });
  if (!r.ok) throw Error((await r.json()).detail || "Request failed");
  if (path.startsWith("export/")) {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(await r.blob());
    link.download =
      r.headers.get("content-disposition")?.split('"')[1] || "dataset";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 10000);
    return undefined as T;
  }
  return r.json();
}
