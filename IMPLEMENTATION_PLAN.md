# Implementation roadmap
Baseline 2904582 on main matches origin. Preserve the untracked local Pandas loader. PROJECT_SPEC.md defines the workflow and safety principles. All other modules start empty.

1. Establish environment, version loader, test malformed input and cap resources.
2. Build profiles, evidence-based warnings and recommendations. Confirm objective and target. Separate exploratory analysis from held-out evaluation.
3. Build an ordered, opt-in sklearn pipeline, train-only fit, validation, replay and exports. Require preview before apply.
4. Expose the workflow through FastAPI with isolated expiring in-memory sessions. Keep files local. Provide optional local explanations without giving a model execution authority.
5. Build a responsive React TypeScript dashboard and charts. Test the API and real browser with synthetic data including downloads.
6. Document modules, formulas, operations, trade-offs and learning path. Review changes, run checks, push without rewriting history and verify remote. Begin interactive lessons.

Release criteria include original preservation, reproducible configuration, visible remaining risks, no secrets or datasets in Git and explicit reporting of untested paths.
