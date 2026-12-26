import { useState } from "react";

import { actions, actionNames } from "./operations";
const topics = [
  [
    "How do I upload my dataset?",
    "Sign in to keep versions, then choose a CSV, XLSX or flat Parquet file. Use unique column names and store padded identifiers as text.",
  ],
  [
    "How is my quality score calculated?",
    "Multiply the percentage of present cells by the fraction of distinct rows. Incorrect values and unusual salaries can still score 100. ML readiness assesses suitability for a specific prediction task.",
  ],
  [
    "How do I clean my dataset?",
    "Review Issues shows evidence and flags unusual records. Add only justified steps, then preview the plan and inspect affected rows. Keep legitimate extremes and repeated visits.",
  ],
  [
    "How do I prepare columns for machine learning?",
    "Choose a column in Feature Preparation to see compatible steps. Identifiers stay in exports and are excluded from training. Search here for a particular operation.",
  ],
  [
    "How do I choose a target or change a split?",
    "Choose Edit setup. Regression predicts a number and classification predicts a label. Exclude missing outcomes explicitly. Group related people or use time order when appropriate.",
  ],
  [
    "Why is model comparison disabled?",
    "Choose a target and reserve test rows in Edit setup. Open ML Readiness to fix blockers, then preview and save a plan, even if it has no steps. A perfect quality score is optional. Gaps in predictors and text categories can be handled automatically inside each training fold.",
  ],
  [
    "How do I compare models?",
    "Select algorithms in Experiments and run the comparison. Cross-validation checks each model on the same unseen portions of the training rows. Equal scores can reflect similar automatic filling or encoding.",
  ],
  [
    "Why is there no recommended model?",
    "The Reference Baseline predicts without using your input features. Similar scores or inconsistent improvements across folds make a winner hard to justify. Check which inputs are useful before using your reserved test rows.",
  ],
  [
    "How do I understand my results?",
    "Lower MAE and RMSE mean smaller errors. Higher R² means better fit relative to a constant but can be negative. Use the final test once after making your choice.",
  ],
  [
    "How has my data changed?",
    "Compare versions with Data Changes & Drift. PSI measures changes in distribution. One-hot encoding creates a separate column for each training category, so a larger schema may be expected.",
  ],
  [
    "How do I validate my data?",
    "Review suggested expectations in Data Validation Rules. Edit or disable unsuitable rules and inspect failures before saving. A saved rule can be checked against another dataset.",
  ],
  [
    "How do I restore or download a version?",
    "Use Compare & Export to restore a saved version. Undo selects the previous version. Download CSV for interchange, Parquet for typed data or the bundle for replay.",
  ],
  [
    "Why did a task fail?",
    "Inspect Activity & Tasks for input and service errors. Correct invalid settings and submit a new comparison. Retry unchanged work only after a temporary outage clears.",
  ],
  ...Object.entries(actions).map(([key, text]) => [actionNames[key], text]),
  [
    "Privacy and security",
    "Uploads stay on the configured services. Restrict access to volumes and backups. Exports can contain sensitive data. Avoid private values in optional model questions. Never load an unknown serialized pipeline.",
  ],
  [
    "Statistical glossary",
    "A percentile marks a position in sorted observations. The median is the 50th percentile. The interquartile range spans the central half. IQR fences flag unusual values, including genuine extremes.",
  ],
  [
    "Why isn’t something working?",
    "If analysis is blocked, check target completeness, class sizes and feature roles. For a failed preview, check step ordering, type and missing values. Reopen a saved dataset when a session expires.",
  ],
];

export function Help() {
  const [query, search] = useState("");
  const visible = topics.filter((t) =>
    t.join(" ").toLowerCase().includes(query.trim().toLowerCase()),
  );
  return (
    <section className="space-y-3">
      <label>
        Search help
        <input
          value={query}
          onChange={(e) => search(e.target.value)}
          placeholder="Try median, split or export"
        />
      </label>
      {visible.map(([title, body]) => (
        <details key={title}>
          <summary>{title}</summary>
          <p>{body}</p>
        </details>
      ))}
      {!visible.length && <p>No matching topics. Try a shorter phrase.</p>}
    </section>
  );
}
