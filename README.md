# ML Data Doctor 🩺

**An explainable, ML-focused data preparation assistant for tabular datasets.**

ML Data Doctor aims to help machine learning practitioners understand, analyze and prepare raw datasets through intelligent recommendations, human-approved transformations and reproducible preprocessing pipelines.

> **Project Status:** Early Development — Phase 1: Dataset Profiler

## 🎯 Vision

Preparing data for machine learning involves more than handling missing values or encoding categorical columns.

ML Data Doctor aims to make this process more understandable, reliable and reproducible by combining rule-based data analysis with contextual AI explanations.

## ✨ Planned Features

- CSV and Excel dataset ingestion.
- Automated dataset profiling.
- Data-quality issue detection.
- Context-aware preprocessing recommendations.
- Explainable AI-assisted guidance.
- Human-approved transformations.
- Reusable Scikit-learn pipelines.
- Dataset validation and export.
- Detailed processing reports.

## 🏗️ Planned Technology Stack

| Component | Technology |
|---|---|
| Frontend | React, Next.js, Tailwind CSS |
| Backend | Python, FastAPI |
| Data Processing | Pandas, NumPy |
| Machine Learning | Scikit-learn |
| AI Assistance | LLM API |
| Database | PostgreSQL |
| Testing | Pytest |
| Deployment | Docker, Cloud |

## 🧠 Design Philosophy

- Preserve original datasets.
- Avoid silent data loss.
- Prevent preprocessing leakage.
- Explain recommendations.
- Maintain reproducibility.
- Validate every transformation.
- Keep users in control of ambiguous decisions.

## 📁 Project Structure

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

## ⚙️ Local Setup

### 1. Clone the repository

```bash
git clone YOUR_REPOSITORY_URL
cd ML-Data-Doctor
```

### 2. Create a virtual environment

```bash
py -m venv .venv
```

### 3. Activate it on Windows PowerShell

```powershell
.\.venv\Scripts\Activate.ps1
```

### 4. Install dependencies

```bash
python -m pip install -r requirements.txt
```

## 🗺️ Development Roadmap

- [ ] Phase 1 — Dataset Profiler
- [ ] Phase 2 — Intelligence and Recommendations
- [ ] Phase 3 — Preprocessing Engine
- [ ] Phase 4 — Validation
- [ ] Phase 5 — Application Development
- [ ] Phase 6 — Generative AI Integration
- [ ] Phase 7 — Production Readiness

## 📄 Documentation

See [PROJECT_SPEC.md](PROJECT_SPEC.md) for the detailed project specification, architecture, development phases and engineering principles.

## ⚠️ Current Status

This project is under active development. Features listed above represent planned functionality and should not be considered implemented yet.
