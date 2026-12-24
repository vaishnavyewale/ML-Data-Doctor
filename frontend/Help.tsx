import { useState } from "react";

const topics = [
  [
    "Getting started and uploads",
    "Try the synthetic example or upload a CSV, XLSX or flat Parquet file. Use unique column names. Check encoding, missing tokens and the selected sheet. Use text for padded codes.",
  ],
  [
    "Completeness and uniqueness",
    "The displayed score multiplies the fraction of present cells by the fraction of distinct rows and scales to 100. It cannot detect incorrect values or guarantee useful features.",
  ],
  [
    "Issues and preparation",
    "Review evidence and risk before adding a treatment. Median resists extreme values. Filling missing values can hide collection problems. Keep legitimate repeated observations and extremes.",
  ],
  [
    "Encoding and scaling",
    "One-hot creates a feature per known level. Unknown levels produce zeros. Ordinal requires an explicit order and maps unknowns to -1. Standardization uses mean and standard deviation. Robust scaling uses median and IQR. Min-max maps training extrema to zero and one.",
  ],
  [
    "Splits and ML readiness",
    "Classification predicts a label. Regression predicts a number. Choose the outcome before analysis. Use time or group boundaries when records are related. Confirm that predictors will be available at prediction time.",
  ],
  [
    "Experiments",
    "Apply a supervised version first. Cross-validation refits each fold using training records only. Compare strategies on the same folds. Final test performance remains unknown.",
  ],
  [
    "Changes and drift",
    "Compare a reference distribution with an active version. PSI summarizes changes in bin shares. Inspect missingness and collection changes before drawing conclusions.",
  ],
  [
    "Validation rules",
    "Set expected types, required fields, allowed values or ranges. Test draft rules before approval. Review the source before correcting violations.",
  ],
  [
    "Background tasks and recovery",
    "Sign in before uploading for durable jobs. Open Background Tasks to inspect results. If a worker stops, wait for expiry before resubmitting.",
  ],
  [
    "Export and restoration",
    "Preview and apply even an empty recipe to export it. Use CSV for interchange, Parquet for typed data, PDF for review and the bundle for replay. Undo selects the parent version. Restore selects a saved recipe.",
  ],
  [
    "Privacy and security",
    "Uploads stay on the configured services. Restrict access to volumes and backups. Exports can contain sensitive data. Avoid private values in optional model questions. Never load an unknown serialized pipeline.",
  ],
  [
    "Statistical glossary",
    "A percentile marks a position in sorted observations. The median is the 50th percentile. The interquartile range spans the central half. IQR fences flag unusual values, including genuine extremes.",
  ],
  [
    "Troubleshooting",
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
