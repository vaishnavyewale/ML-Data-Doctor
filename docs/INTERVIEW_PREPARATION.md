# Interview preparation

## A 30-second explanation

ML Data Doctor helps someone decide how to prepare a table for an ML task. It profiles data, explains statistical warnings and previews a user-selected pipeline. Its design keeps outcomes out of feature transformations and separates fitting from application. Users can inspect both results and export the decisions.

## Questions to practice

**Why does this need a backend?**

Pandas, OpenPyXL and scikit-learn run in Python. A typed HTTP contract isolates their dependencies from React. The client sends bytes and choices, then renders compact JSON and downloads files. Processing in the browser could reduce transfer but would require a different execution environment and resource model.

**What happens if someone changes the plan after previewing?**

React clears its candidate on edits. A new server preview replaces the previous candidate, producing a new ticket. Apply promotes the stored candidate only when the ticket matches and then consumes it. It never recomputes a second potentially different output.

**How does the system avoid leakage?**

The objective determines whether a split is required. The pipeline receives feature columns from training rows only. The holdout uses transform. Test observations cannot change medians or scaling parameters. The source parser does inspect file-wide types. Leakage through time, groups or future information still requires domain checks. Discuss how to refit inside each cross-validation fold.

**Why can the quality score reach 100 for a useless dataset?**

It measures completeness times distinctness. Unique random identifiers with no missing cells can score perfectly while providing no generalizable signal. Check remaining findings, availability at inference and downstream metrics against a baseline.

**When is median imputation harmful?**

If missingness is concentrated in a subgroup, a global median may erase differences. Single-value filling also reduces dispersion. Compare missing flags, domain-specific methods or estimators with native missing-value handling using training folds.

**Would you remove a 500 from [1,2,3,4,500]?**

The upper fence is 7, so I would flag 500 and inspect units and source records. A real large order is meaningful. An input mistake may need source correction. Clipping is one explicit option when justified.

**What is the difference between a recipe and a fitted model artifact?**

The configuration records what to learn. Replay learns parameters again. The joblib pipeline stores the actual fitted parameters for compatible feature frames. Training-only deduplication is outside it. Serialized Python objects require a trusted source and compatible versions.

**How would you scale the service?**

A multi-worker deployment cannot depend on a single dictionary. Start with identity and authorization, then persistent metadata, private object storage, retention rules, quota enforcement and job workers for large fits. Use version checks to prevent concurrent stale approvals. These are future design choices.

**How did you test it?**

Describe a unit test with an extreme held-out value, an API integration test for a consumed ticket and a Playwright test that checks the actual downloaded median. Mention what the tests omit, especially live inference, public hosting and production load.

**What role does generative AI play?**

It is optional and explanatory. A bounded question and aggregate finding counts go to a local endpoint. There is no raw row context or tool access. The deterministic analysis works independently. A model can still hallucinate, so a human must review its claims.

## Resume language

Use only statements you can demonstrate and explain. Describe AI-assisted development honestly.

- Developed an AI-assisted local data preparation project with React, TypeScript, FastAPI, Pandas and scikit-learn.
- Integrated explainable quality checks, training-only preprocessing, preview approval and reproducible pipeline exports.
- Validated synthetic data workflows with 23 Python tests and two Chromium scenarios, including verification of downloaded CSV content.

Avoid claiming production usage, accuracy gains, autonomous ML diagnosis or cloud deployment.
