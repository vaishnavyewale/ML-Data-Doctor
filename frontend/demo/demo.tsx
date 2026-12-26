import { actionNames } from "../operations";
import { createRoot } from "react-dom/client";
import { useEffect, useState } from "react";
import { Comparison } from "../Comparison";
import { Metrics, Explore, Sample } from "../Profile";
import { Overview } from "../Visuals";
import type { Profile, Step } from "../client";
import { Workflow, type Study } from "./Workflow";
import "../style.css";
import "./demo.css";

type Report = { before: Profile; after: Profile; steps: Step[]; ml: Study };
const examples = {
  employees: "Employee records",
  commerce: "E-commerce orders",
  students: "Student performance",
};
const repo = "https://github.com/vaishnavyewale/ML-Data-Doctor";

const views = {
  overview: "Overview",
  explore: "Explore columns",
  review: "Review suggestions",
  compare: "Before and after",
  ml: "ML workflow",
};
type Dataset = keyof typeof examples;
type View = keyof typeof views;
function selection() {
  const params = new URLSearchParams(location.search);
  const sample = params.get("sample") || "";
  const view = params.get("view") || "";
  return {
    name: Object.hasOwn(examples, sample)
      ? (sample as Dataset)
      : ("employees" as const),
    tab: Object.hasOwn(views, view) ? (view as View) : ("overview" as const),
  };
}
const downloads = [
  [".csv", "Original CSV"],
  ["-clean.csv", "Cleaned CSV"],
  [".pdf", "Cleaned quality PDF"],
  ["-readiness.pdf", "ML readiness PDF"],
  ["-evaluation.pdf", "Model comparison PDF"],
];

function Dashboard({
  name,
  tab,
  visit,
}: {
  name: Dataset;
  tab: View;
  visit: (tab: View) => void;
}) {
  const [report, set] = useState<Report>();
  const [error, fail] = useState(false);
  const path = "./samples/" + name;
  useEffect(() => {
    const controller = new AbortController();
    fetch(path + ".json", { signal: controller.signal })
      .then((r) => {
        if (!r.ok) throw Error();
        return r.json();
      })
      .then(set)
      .catch(() => {
        if (!controller.signal.aborted) fail(true);
      });
    return () => controller.abort();
  }, [path]);
  if (error)
    return (
      <p role="alert">
        Sample unavailable. Check that the static build includes its samples
        folder.
      </p>
    );
  if (!report) return <p role="status">Opening sample...</p>;
  const { before, after, steps } = report;
  // Start on the featured measure while preserving the untouched sample and schema.
  const featured = {
    employees: "salary",
    commerce: "unit_price",
    students: "attendance",
  }[name];
  const columns = before.columns
    .slice()
    .sort((a, b) => Number(b.name === featured) - Number(a.name === featured));
  return (
    <section className="space-y-4">
      <div className="view-heading">
        <h2 id="sample" tabIndex={-1}>
          {examples[name]}
        </h2>
        <a href="#downloads">Sample downloads ↓</a>
      </div>
      <fieldset className="view-tabs" aria-label="Explore sample">
        {(Object.keys(views) as View[]).map((t) => (
          <button
            type="button"
            key={t}
            aria-pressed={t === tab}
            onClick={() => visit(t)}
          >
            {views[t]}
          </button>
        ))}
      </fieldset>
      {tab === "overview" && (
        <>
          <Metrics p={before} />
          <Overview p={before} />
          <Sample p={before} title="Original sample" />
        </>
      )}
      {tab === "explore" && <Explore p={{ ...before, columns }} />}
      {tab === "review" && (
        <article className="suggestions">
          <h3>Preprocessing recommendations</h3>
          <p>
            Review each suggestion against the original data. The sample recipe
            uses only the steps marked as included.
          </p>
          {before.issues
            .filter(
              (i) =>
                !before.issues.some(
                  (other) =>
                    other !== i &&
                    other.column === i.column &&
                    other.group === i.group &&
                    (other.kind === "identifier" ||
                      (other.action && !i.action)),
                ),
            )
            .map((i) => {
              const included = steps.some(
                (s) => s.action === i.action && s.column === i.column,
              );
              return (
                <div className="suggestion" key={i.id}>
                  <div>
                    <small>
                      {i.column ?? "Dataset"} · {i.risk}
                    </small>
                    <h3>{i.kind}</h3>
                  </div>
                  <div>
                    <b>
                      {i.action ? actionNames[i.action] : "Review at source"}
                    </b>
                    <p>
                      {i.reason} {i.cost}
                    </p>
                  </div>
                  <strong>
                    {included ? "Included in recipe" : "Kept unchanged"}
                  </strong>
                </div>
              );
            })}
          <button
            type="button"
            className="primary"
            onClick={() => visit("compare")}
          >
            Review the outcome →
          </button>
        </article>
      )}
      {tab === "ml" && <Workflow study={report.ml} />}
      {tab === "compare" && (
        <>
          <article>
            <h3>Precomputed cleaning recipe</h3>
            {steps.map((s) => (
              <p key={s.action}>
                {actionNames[s.action]} · {s.column ?? "exact duplicate rows"}
              </p>
            ))}
            {name === "employees" && (
              <p>
                The large salary remains unchanged. Its validity requires source
                review.
              </p>
            )}
          </article>
          <Metrics p={after} base={before} />
          <Comparison before={before} after={after} />
          <div className="grid lg:grid-cols-2 gap-3">
            <Sample p={before} title="Before" />
            <Sample p={after} title="After" />
          </div>
        </>
      )}
      <article id="downloads">
        <h3>Sample downloads</h3>
        <p>
          The quality report covers exploration. The ML reports cover a separate
          training split from the original sample.
        </p>
        <div className="downloads">
          {downloads.map(([suffix, label]) => (
            <a key={suffix} download href={path + suffix}>
              {label} <span aria-hidden="true">↓</span>
            </a>
          ))}
        </div>
      </article>
    </section>
  );
}
function Demo() {
  const [{ name, tab }, select] = useState(selection);
  const [dark, theme] = useState(
    () => matchMedia("(prefers-color-scheme: dark)").matches,
  );
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? "dark" : "light";
  }, [dark]);
  useEffect(() => {
    const back = () => select(selection());
    window.addEventListener("popstate", back);
    return () => window.removeEventListener("popstate", back);
  }, []);
  function navigate(sample: Dataset, view: View) {
    if (sample === name && view === tab) return;
    history.pushState(null, "", `?sample=${sample}&view=${view}`);
    select({ name: sample, tab: view });
  }
  return (
    <>
      <header>
        <div className="wrap demo-head">
          <b className="brand">
            <span aria-hidden="true" className="logo">
              +
            </span>
            ML Data Doctor
          </b>
          <div className="links">
            <a href={repo}>GitHub</a>
            <a href={`${repo}/blob/main/docs/ARCHITECTURE.md`}>Documentation</a>
            <a href={`${repo}/blob/main/docs/DEPLOYMENT.md`}>
              Installation guide
            </a>
          </div>
          <button type="button" onClick={() => theme(!dark)}>
            {dark ? "Light mode" : "Dark mode"}
          </button>
        </div>
      </header>
      <main className="wrap space-y-6">
        <section className="hero">
          <div>
            <small>INTERACTIVE DEMO · SYNTHETIC DATA</small>
            <h1>From messy data to model comparison</h1>
            <p>
              Explore precomputed results from the Python engine. No sign-in,
              uploads or live training.
            </p>
            <fieldset className="datasets" aria-label="Sample datasets">
              {(Object.keys(examples) as Dataset[]).map((k) => (
                <button
                  type="button"
                  key={k}
                  aria-pressed={k === name}
                  onClick={() => navigate(k, "overview")}
                >
                  {examples[k]}
                </button>
              ))}
            </fieldset>
          </div>
          <aside className="spotlight">
            <small>QUESTION TO EXPLORE</small>
            <h2>
              {name === "employees"
                ? "Should you change an unusually high salary?"
                : name === "commerce"
                  ? "Why do two classifiers get the same score?"
                  : "What happens when attendance is missing?"}
            </h2>
            <button
              type="button"
              onClick={() => {
                navigate(
                  name,
                  name === "employees"
                    ? "explore"
                    : name === "commerce"
                      ? "ml"
                      : "compare",
                );
                document.getElementById("sample")?.focus();
                document.getElementById("sample")?.scrollIntoView();
              }}
            >
              {name === "employees"
                ? "Inspect the salary distribution"
                : name === "commerce"
                  ? "Compare classifiers"
                  : "Compare the distributions"}{" "}
              →
            </button>
          </aside>
        </section>
        <Dashboard
          key={name}
          name={name}
          tab={tab}
          visit={(view) => navigate(name, view)}
        />
        <article id="local">
          <h2>Use your own data locally</h2>
          <p>
            Install the full workspace to upload files, edit plans, save
            versions, train models and evaluate a selected model on reserved
            test rows. With the documented defaults, your files stay on your
            machine. No paid API or project subscription is required.
          </p>
          <div className="links">
            <a href={`${repo}/blob/main/README.md`}>Local setup instructions</a>
            <a href={repo}>GitHub repository</a>
            <a href={`${repo}/blob/main/docs/ARCHITECTURE.md`}>Architecture</a>
          </div>
        </article>
      </main>
    </>
  );
}
const root = document.getElementById("root");
if (!root) throw Error("Could not find the sample workspace.");
createRoot(root).render(<Demo />);
