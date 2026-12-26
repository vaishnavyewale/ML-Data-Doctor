export type Runner = (label: string, fn: () => Promise<void>) => void;
export type LibraryItem = { name: string; id: string; created: number };
export type Step = { value?: string; action: string; column: string | null };
export type Issue = {
  group?: string;
  risk?: string;
  examples?: number[];
  severity: string;
  percent: number | null;
  id: string;
  kind: string;
  count: number;
  column: string | null;
  reason: string;
  cost: string;
  action: string | null;
};
export type Profile = {
  outlyingRows?: number;
  unlabelled?: number;
  duplicatesExcluded?: number;
  sampleIds: number[];
  changes?: {
    row: string;
    column: string;
    before: number;
    after: number;
    percent: number | null;
  }[];
  clipped?: Record<string, number>;
  distributions?: {
    column: string;
    labels: string[];
    before: number[];
    after: number[];
  }[];
  changedExamples?: {
    row: number;
    cells: {
      operation?: string | null;
      column: string;
      before: string | null;
      after: string | null;
    }[];
  }[];
  removedExamples?: number[];
  removedKeys?: (string | null)[];
  removedKey?: string;
  modifiedCells?: number;
  modifiedRows?: number;
  removedColumns?: string[];
  addedColumns?: string[];
  affected?: number;
  removed?: number;
  readiness: {
    checks?: { title: string; state: string; detail: string }[];
    unusable?: string[];
    needsEncoding?: string[];
    featureCount?: number;
    status: string;
    score: number | null;
    classes?: Record<string, number>;
    strategy: string;
    categories: Record<string, number | null>;
    weights: Record<string, number>;
    deductions: Record<string, number>;
    maxFolds?: number;
    blockers: string[];
    risks: { status: string; column: string; reason: string }[];
  };
  relationships: {
    sampleRows: number;
    sampled: boolean;
    pairs: {
      columns: string[];
      n: number;
      pearson?: number;
      spearman?: number;
      mi?: number;
      cramer?: number;
    }[];
  };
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
    role?: string;
    repeated?: number;
    formats?: number;
    dtype: string;
    numeric: boolean;
    unique: number;
    missing: number;
    stats: Record<string, number>;
    typical?: {
      stats: Record<string, number>;
      bins: [string, number][];
      outside: number;
    } | null;
    bins: [string, number][];
  }[];
};
export type Config = {
  task: string;
  target: string | null;
  seed?: number;
  holdout?: number;
  identifiers?: string[];
  unavailable?: string[];
  feature_overrides?: string[];
  text?: string[];
  time?: string;
  group?: string;
  shuffle?: boolean;
  stratify?: boolean;
  availability_confirmed?: boolean;
  method?: string;
  family?: string;
  exclude_missing_target?: boolean;
  deduplicate_before_split?: boolean;
};
export type Version = {
  preparation?: { blockers: string[]; warnings: boolean; automatic: boolean };
  trainingRows?: number;
  testingRows?: number;
  initialScore?: number;
  input?: Record<string, string>;
  output?: Record<string, string>;
  settings?: Config;
  affected?: number;
  created: number;
  parent: number;
  version: number;
  score: number;
  rows: number;
  steps: Step[];
};
export type Upload = {
  id: string;
  name: string;
  head: number;
  history: Version[];
  settings?: Config;
  before?: Profile;
  after?: Profile;
  token: string;
  columns: string[];
  rows: number;
};
export type Preview = {
  alreadyApplied?: boolean;
  ticket: string;
  after: Profile;
};
export async function call<T>(
  path: string,
  token = "",
  body?: object,
  ticket = "",
  method?: string,
  options?: object,
): Promise<T> {
  const raw = body instanceof File;
  const r = await fetch("/api/" + path, {
    method: method ?? (path === "session" ? "DELETE" : body ? "POST" : "GET"),
    signal: AbortSignal.timeout(120000),
    headers: {
      "X-Doctor": "1",
      ...(options
        ? { "X-Import": encodeURIComponent(JSON.stringify(options)) }
        : {}),
      ...(token ? { Authorization: "Bearer " + token } : {}),
      ...(ticket ? { "X-Preview": ticket } : {}),
      "Content-Type": raw ? "application/octet-stream" : "application/json",
    },
    body: raw ? body : JSON.stringify(body),
  });
  if (!r.ok)
    throw Error(
      (await r.json().catch(() => ({}))).detail ||
        "Request failed (" + r.status + "). Check the local service.",
    );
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
