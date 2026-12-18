# ML Data Doctor — Project Specification

## 1. Project Overview

**ML Data Doctor** is an explainable, ML-focused data preparation assistant for tabular datasets.

Users upload raw CSV or Excel datasets, inspect their quality, understand potential problems, review recommended preprocessing operations, and export reliable ML-ready datasets and reusable Python pipelines.

The system combines deterministic rule-based analysis with an LLM-powered explanation layer and human approval.

## 2. Vision

Build a reliable, reproducible and explainable data preparation platform that helps beginners and intermediate ML practitioners prepare tabular data for machine learning.

The objective is not to blindly automate every transformation. It is to recommend appropriate operations, explain their reasoning, validate their results and preserve user control.

## 3. Target Audience

- Beginner machine learning practitioners.
- Intermediate ML practitioners.
- Students building ML projects.
- Developers preparing tabular datasets.

## 4. Initial Data Scope

Initial supported formats:

- CSV
- Excel (.xlsx)

Initial focus:

- Numerical columns.
- Categorical columns.
- Missing values.
- Duplicate records.
- Data types.
- Statistical distributions.
- Basic data-quality issues.

Text and time-series datasets are potential future extensions.

## 5. Core Product Workflow

1. Upload a tabular dataset.
2. Inspect its structure and preview its contents.
3. Generate a dataset profiling report.
4. Detect potential data-quality problems.
5. Identify the intended ML objective with user confirmation.
6. Generate preprocessing recommendations.
7. Explain recommendations.
8. Allow users to approve, reject or modify transformations.
9. Execute approved transformations.
10. Validate the resulting dataset.
11. Export processed data, reusable pipelines and reports.

## 6. System Architecture

### Frontend
- React
- Next.js
- Tailwind CSS

### Backend
- Python
- FastAPI

### Data Processing
- Pandas
- NumPy
- Scikit-learn
- Scikit-learn Pipelines
- ColumnTransformer

### Intelligence
- Deterministic rule-based recommendation engine.
- LLM-powered explanation and assistance layer.
- Human approval for ambiguous decisions.

### Database and Storage
- PostgreSQL
- Local file storage initially.
- Object storage as a future extension.

### Testing and Deployment
- Pytest
- Docker
- Cloud deployment

## 7. Hybrid Intelligence Strategy

### Rule-Based Engine

Responsible for:
- Detecting data-quality issues.
- Evaluating dataset characteristics.
- Generating preprocessing recommendations.
- Applying deterministic decision rules.
- Validating transformation requirements.

### LLM Layer

Responsible for:
- Explaining detected problems.
- Explaining recommendations.
- Answering contextual dataset questions.
- Helping users understand preprocessing decisions.

The LLM must not directly execute arbitrary transformations.

### Human Approval

Users retain control over ambiguous or context-dependent transformations.

## 8. Core Modules

1. Dataset Ingestion
2. Dataset Profiler
3. Data Quality Analyzer
4. ML Objective Assistant
5. Recommendation Engine
6. LLM Explanation Layer
7. Preprocessing Engine
8. Validation Engine
9. Export and Reporting

## 9. Development Phases

### Phase 1 — Dataset Profiler
- CSV and Excel ingestion.
- Dataset preview.
- Dataset dimensions.
- Column identification.
- Data-type inspection.
- Numerical and categorical summaries.
- Missing-value analysis.
- Initial quality report.

### Phase 2 — Intelligence and Recommendations
- Problem detection.
- ML objective identification.
- Rule-based recommendations.
- Recommendation explanations.
- User approval workflow.

### Phase 3 — Preprocessing Engine
- Missing-value imputation.
- Categorical encoding.
- Numerical scaling.
- Feature engineering.
- Reusable Scikit-learn pipelines.

### Phase 4 — Validation
- Data integrity checks.
- Transformation validation.
- Train/test separation.
- Data leakage prevention.

### Phase 5 — Application Development
- FastAPI backend.
- Next.js frontend.
- Dataset management.
- Interactive dashboard.
- Export functionality.

### Phase 6 — Generative AI
- LLM integration.
- Conversational dataset assistance.
- Contextual explanations.

### Phase 7 — Production Readiness
- Comprehensive automated tests.
- Benchmarking.
- Dockerization.
- Deployment.
- Security improvements.
- Documentation.

## 10. Engineering Principles

1. Never overwrite original datasets.
2. Never silently discard data.
3. Prevent preprocessing data leakage.
4. Maintain reproducibility.
5. Explain recommendations and uncertainty.
6. Validate transformations.
7. Preserve transformation history.
8. Require human approval for ambiguous decisions.
9. Protect uploaded datasets.
10. Prefer reliable implementations over unnecessary complexity.
11. Evaluate ML readiness relative to the intended task.
12. Benchmark recommendation quality and processing reliability.

## 11. Initial Project Structure

```text
ML-Data-Doctor/
├── data/
│   ├── raw/
│   └── processed/
├── src/
│   └── ml_data_doctor/
│       ├── profiler/
│       ├── detectors/
│       ├── recommendations/
│       ├── preprocessing/
│       └── validation/
├── tests/
├── reports/
├── notebooks/
├── PROJECT_SPEC.md
├── README.md
├── requirements.txt
└── .gitignore
```

## 12. Current Progress

- [x] Project direction finalized.
- [x] Initial architecture defined.
- [x] Python virtual environment created.
- [x] Initial dependencies installed.
- [x] Initial directory structure created.
- [x] `.gitignore` created.
- [x] `requirements.txt` created.
- [x] Data directory placeholders created.
- [ ] Dataset ingestion implementation.
- [ ] Dataset profiler implementation.

**Current Development Stage:** Phase 1 — Dataset Profiler.
