# API reference

Base URL: your Render address (for example `https://phishguard-api.onrender.com`) or `http://127.0.0.1:8000` locally.
Interactive documentation: `/docs` (Swagger UI).

## `GET /health`

```json
{
  "status": "ok",
  "model_loaded": true,
  "model_name": "HistGradientBoosting (R2, host-normalised)",
  "model_version": "1.0.0",
  "feature_count": 14,
  "comparison_model_loaded": true,
  "integrity_verified": true,
  "explanations_available": true
}
```

`status` is `"error"` and `model_loaded` is `false` if a model file is missing or its hash does not match.

## `POST /predict`

Request (JSON, at most 8 KB):

```json
{ "url": "https://www.seusl.ac.lk/", "include_comparison": true, "include_explanation": true }
```

Response (shortened; real values for this URL):

```json
{
  "url": "https://www.seusl.ac.lk/",
  "canonical_url": "https://www.seusl.ac.lk/",
  "verdict": "LEGITIMATE",
  "headline": "Legitimate URL",
  "prediction": "LEGITIMATE",
  "prediction_label": 1,
  "label_convention": "PhiUSIIL convention: 0 = phishing, 1 = legitimate (the model internally scores class 1 = phishing)",
  "phishing_probability": 0.18157589083706344,
  "legitimate_probability": 0.8184241091629365,
  "confidence": 0.8184241091629365,
  "risk_level": "LOW",
  "risk_category": "LOWER MODEL-ASSESSED RISK",
  "thresholds": { "t_low": 0.182282, "t_high": 0.676379, "decision_threshold": 0.5 },
  "features": { "core_length": 5.0, "label_count": 1.0, "...": "14 values" },
  "anatomy": { "scheme": "https", "www": "www.", "subdomain": "", "name": "seusl", "suffix": "ac.lk", "path": "/",
               "is_ip": false, "host_core": "seusl", "registrable_domain": "seusl.ac.lk" },
  "observations": [{ "code": "none", "text": "No notable structural characteristics were observed in this URL.", "severity": "info" }],
  "explanation": { "method": "SHAP TreeExplainer (exact, tree path-dependent)", "base_value": 0.787,
                   "contributions": [{ "feature": "label_count", "value": 1.0, "contribution": -1.103 }] },
  "comparison": { "representation": "R1", "prediction": "PHISHING", "phishing_probability": 1.0, "...": "..." },
  "model_name": "HistGradientBoosting (host-normalised, Platt-calibrated)",
  "model_version": "1.0.0",
  "processing_ms": 103.0,
  "disclaimer": "This is a statistical estimate from the URL text only. The website was NOT visited. ..."
}
```

| Field | Meaning |
|---|---|
| `verdict` | `PHISHING` (p ≥ t_high), `SUSPICIOUS` (t_low ≤ p < t_high) or `LEGITIMATE` (p < t_low) |
| `prediction` | Binary answer at the 0.5 cut-off, kept for comparison with the research metrics |
| `prediction_label` | 0 = phishing, 1 = legitimate (PhiUSIIL convention) |
| `phishing_probability` | Calibrated probability from R2 (Platt) |
| `confidence` | max(p, 1 − p): the calibrated probability of the predicted class |
| `explanation.contributions` | SHAP values in log-odds before calibration, sorted by size |
| `comparison` | Same URL scored by the R1 full-URL model |

### Errors

| Status | When | Body |
|---|---|---|
| 422 | Empty, too long, spaces, non-http(s) scheme, invalid host | `{"detail": "Only http:// and https:// web addresses can be analysed."}` |
| 413 | Request body over 8 KB | `{"detail": "Request body is too large."}` |
| 429 | More than `RATE_LIMIT_PER_MINUTE` predictions per minute | `{"detail": "Too many requests. Wait a minute and try again."}` |
| 503 | Model failed to load or failed its integrity check | `{"detail": "The model is not available. Check /health."}` |
| 500 | Unexpected error (details are logged, never returned) | `{"detail": "The model could not analyse this URL. Try a different URL."}` |

## Other endpoints

* `GET /model-info`: model names, feature lists, calibration, thresholds and per-file integrity results.
* `GET /research-summary`: the research figures shown on the Research page, read from the notebook outputs.
* `GET /examples`: example URLs with their verified dataset labels (or `null` when no label exists).

## Environment variables (backend)

| Variable | Default | Purpose |
|---|---|---|
| `CORS_ORIGINS` | `http://localhost:5173,http://127.0.0.1:5173,http://localhost:4173` | Comma-separated list of allowed site origins |
| `CORS_ORIGIN_REGEX` | empty | Optional, e.g. `https://phishguard-.*\.vercel\.app` for preview deployments |
| `MAX_URL_LENGTH` | 2048 | Longest accepted URL |
| `MAX_BODY_BYTES` | 8192 | Largest accepted request body |
| `RATE_LIMIT_PER_MINUTE` | 120 | Per-client limit on `/predict` |
| `ENABLE_EXPLANATIONS` | true | Turn SHAP off to save CPU |
| `PHISHGUARD_MODEL_DIR` | `backend/models` | Where the bundles live |

## Parity check with Colab

Run this cell at the end of the research notebook to export the notebook's own probabilities for any list of URLs:

```python
import pandas as pd, joblib, phishguard_inference as pinf
urls = ["https://www.seusl.ac.lk/", "https://www.google.com/", "http://homebankiggaliciaar.atsnx.com/"]
b2 = joblib.load("phishguard_outputs/models/phishguard_R2_bundle.joblib")
b1 = joblib.load("phishguard_outputs/models/phishguard_R1_bundle.joblib")
pd.DataFrame({"url": urls,
              "R2_prob": pinf.predict_probability(urls, b2),
              "R1_prob": pinf.predict_probability(urls, b1)}).to_csv("colab_predictions.csv", index=False)
from google.colab import files; files.download("colab_predictions.csv")
```

Then compare with the backend (PowerShell, inside `backend`):

```powershell
python scripts\compare_with_colab.py C:\Users\you\Downloads\colab_predictions.csv
```

It prints the largest difference and exits with code 0 when every probability matches within 1e-6.
