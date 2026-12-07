# Architecture

```
 Browser (Vercel)                         API (Render)                                  Files
 ┌──────────────────────────┐  HTTPS     ┌──────────────────────────────────────┐      ┌───────────────────────────┐
 │ React app                │  POST      │ FastAPI                               │      │ models/*.joblib (SHA-256  │
 │  - URL input, examples   │ /predict ─▶│  middleware: CORS, 8 KB body limit,   │      │  checked at start-up)     │
 │  - draws verdict, gauge, │            │  rate limit, no-store headers         │      │ app/ml/phishguard_*.py    │
 │    anatomy, SHAP, R1     │◀─ JSON ────│  validate_url  (text checks only)     │─────▶│  (byte-identical copies   │
 │  - session history in    │            │  Engine.score  (R2, then R1)          │      │   of the notebook code)   │
 │    localStorage          │            │   └ phishguard_inference.check_url    │      │ research_summary.json     │
 │  - never predicts        │            │  Engine.explain (SHAP TreeExplainer)  │      └───────────────────────────┘
 └──────────────────────────┘            └──────────────────────────────────────┘
```

## Request flow for `POST /predict`

1. **Body limit and rate limit.** Bodies over 8 KB get 413; more than 120 predictions per minute from one address get 429.
2. **Validation** (`inference_engine.validate_url`). Rejects empty input, more than 2,048 characters, whitespace or
   control characters, schemes other than http/https (so `javascript:`, `data:`, `ftp:` are refused), hosts that fail to
   parse, and dotless hosts that are not IP addresses. Errors are returned as one sentence and never echo the URL.
3. **Scoring** (`Engine.score`). Calls `phishguard_inference.check_url` and `predict_probability`, the same functions
   the notebook used: canonicalise → features → raw model score → calibrator → tier. R2 decides the verdict; R1 is
   computed the same way and returned under `comparison`.
4. **Explanation** (`Engine.explain`). SHAP TreeExplainer on the R2 HistGradientBoosting model's raw log-odds (before
   Platt calibration). Contributions plus the base value add up to the model's raw output; a test checks this.
5. **Observations.** Descriptive facts about the URL (IP host, punycode, `@`, many subdomains, lure words…). They are
   labelled as descriptions, not model reasons.
6. **Logging.** Only the registrable domain, the verdict and the time taken. Paths and query strings are never logged.

## Why two models

| | R2 (served) | R1 (comparison) |
|---|---|---|
| Reads | host core only | the whole URL |
| Locked-test ROC-AUC | 0.844 | 0.997 |
| Adds "/" to 26,970 legitimate homepages | 0 changes | 100% flipped to phishing |

The R1 score is real but mostly measures the PhiUSIIL collection format. Showing both side by side makes the shortcut
visible during demonstrations, which is the dissertation's central finding.

## Integrity guarantees

* `config.EXPECTED_SHA256` holds the notebook's hashes for both bundles and both modules. If the main model or the modules
  do not match, the API refuses to serve predictions and `/health` reports the problem.
* At load, the engine asserts the saved feature order equals `phishguard_features.FEATURE_SETS`, that
  `classes_ == [0, 1]`, and that class 1 is phishing.
* The API reports `prediction_label` in the PhiUSIIL convention (0 = phishing, 1 = legitimate) and states the convention
  in every response (`label_convention`).

## Frontend structure

```
src/
  services/api.ts        only place that talks to the API; base URL from VITE_API_BASE_URL
  state/AppState.tsx     current result (sessionStorage) and history (localStorage)
  components/            AnatomyStrip, RiskGauge, VerdictPanel, ShapChart, FeatureTable, ComparisonPanel, ...
  pages/                 Landing, Analyze, Analysis, Analytics, HowItWorks, Research, Demo, NotFound
  lib/report.ts          JSON and PDF export (jsPDF, loaded on demand)
```

Session statistics (Dashboard) and research statistics (Research page) are kept apart on purpose: the dashboard counts
only this browser's checks, and research figures are read from `GET /research-summary`, which carries a note that they
are not live statistics.
