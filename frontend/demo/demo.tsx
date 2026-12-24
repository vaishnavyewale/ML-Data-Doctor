import { actionNames } from "../operations";
import { createRoot } from "react-dom/client";
import { useEffect, useState } from "react";
import { Comparison } from "../Comparison";
import { Metrics, Explore, Sample } from "../Profile";
import { Overview } from "../Visuals";
import type { Profile, Step } from "../client";
import "../style.css";
import "./demo.css";

type Report = { before: Profile; after: Profile; steps: Step[] };
const examples = {
  employees: "Employee records",
  commerce: "E-commerce orders",
  students: "Student performance",
};
const repo = "https://github.com/vaishnavyewale/ML-Data-Doctor";

function Dashboard({ name }: { name: keyof typeof examples }) {
  const [report, set] = useState<Report>();
  const [error, fail] = useState(false);
  const [tab, visit] = useState("Overview");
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
  return (
    <section className="space-y-4">
      <h2>{examples[name]}</h2>
      <div className="flex flex-wrap gap-2">
        {[
          "Overview",
          "Explore columns",
          "Review suggestions",
          "Before and after",
        ].map((t) => (
          <button
            type="button"
            key={t}
            aria-pressed={t === tab}
            onClick={() => visit(t)}
          >
            {t}
          </button>
        ))}
      </div>
      {tab === "Overview" && (
        <>
          <Metrics p={before} />
          <Overview p={before} />
          <Sample p={before} title="Original sample" />
        </>
      )}
      {tab === "Explore columns" && <Explore p={before} />}
      {tab === "Review suggestions" &&
        before.issues
          .filter(
            (i) =>
              i.kind !== "high cardinality" ||
              !before.columns.some(
                (c) => c.name === i.column && c.role === "identifier",
              ),
          )
          .map((i) => (
            <article key={i.id}>
              <small>
                {i.column ?? "Dataset"} / {i.risk}
              </small>
              <h3>{i.kind}</h3>
              <p>
                {i.reason} {i.cost}
              </p>
            </article>
          ))}
      {tab === "Before and after" && (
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
      <article>
        <h3>Sample downloads</h3>
        <div className="flex flex-wrap gap-4">
          {[
            [".csv", "Original CSV"],
            ["-clean.csv", "Cleaned CSV"],
            [".pdf", "Cleaned quality PDF"],
          ].map(([suffix, label]) => (
            <a key={suffix} download href={path + suffix}>
              {label}
            </a>
          ))}
        </div>
      </article>
    </section>
  );
}
function Demo() {
  const [name, select] = useState<keyof typeof examples>("employees");
  return (
    <>
      <header>
        <div className="wrap flex justify-between">
          <b>ML Data Doctor</b>
          <a href="#local">Use your own data</a>
        </div>
      </header>
      <main className="wrap space-y-6">
        <section className="hero">
          <small>INTERACTIVE SAMPLE LAB</small>
          <h1>Explore the evidence behind a cleaning decision.</h1>
          <p>
            These synthetic examples were processed in advance by the Python
            engine. Explore the results here. Custom uploads and editing are
            available in the free local application.
          </p>
          <div className="flex flex-wrap gap-2">
            {(Object.keys(examples) as (keyof typeof examples)[]).map((k) => (
              <button
                type="button"
                key={k}
                aria-pressed={k === name}
                onClick={() => select(k)}
              >
                {examples[k]}
              </button>
            ))}
          </div>
        </section>
        <Dashboard key={name} name={name} />
        <article id="local">
          <h2>Run the full workspace locally</h2>
          <p>
            The demo provides fixed reports only. The local application adds
            custom CSV, Excel and Parquet uploads, editable plans, saved
            versions and model comparisons. With the documented local defaults,
            files are processed on your machine. No paid API or project
            subscription is required.
          </p>
          <ol>
            <li>Install Docker with Compose and clone the repository.</li>
            <li>
              Follow the setup guide to create private credentials and enable
              initial registration.
            </li>
            <li>
              Start Compose and open the local workspace at 127.0.0.1 on port
              8000.
            </li>
          </ol>
          <p>
            <a href={repo + "/blob/main/docs/DEPLOYMENT.md"}>
              Installation guide
            </a>{" "}
            · <a href={repo}>GitHub repository</a>
          </p>
        </article>
      </main>
    </>
  );
}
const root = document.getElementById("root");
if (!root) throw Error("Could not find the sample workspace.");
createRoot(root).render(<Demo />);
