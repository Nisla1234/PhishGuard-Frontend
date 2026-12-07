# PhishGuard

Zero-fetch phishing URL risk prediction. Paste a web address and PhishGuard estimates its phishing risk from the
address text alone. The website is never visited, resolved or downloaded.

This is the practical part of the final-year dissertation *Machine Learning-Based Phishing Website (URL) Detection and
Risk Prediction System* (South Eastern University of Sri Lanka). The web app serves the exact models evaluated in the
research notebook; their SHA-256 fingerprints are checked every time the server starts.

| Part | Stack | Hosting |
|---|---|---|
| `frontend/` | React 19, TypeScript, Vite, Tailwind CSS 4, Framer Motion, Lucide, Recharts, jsPDF | Vercel |
| `backend/` | FastAPI, Uvicorn, scikit-learn 1.9.1, SHAP, tldextract (offline suffix list) | Render (or any Docker host) |

## The models

| | Main model (served) | Comparison model |
|---|---|---|
| Name | R2: HistGradientBoosting + Platt calibration | R1: Random Forest + isotonic calibration |
| Input | 14 features of the **host core** (scheme, `www.`, port, path and public suffix removed) | 24 features of the **whole URL** |
| Test ROC-AUC (95% CI) | 0.844 (0.784–0.895) | 0.997 (0.997–0.998) |
| Why | Immune to the PhiUSIIL collection-format shortcut | Shown to demonstrate that shortcut |

In PhiUSIIL, legitimate URLs are almost all bare `https://www.` homepages. A one-line rule using only that pattern is
99.73% accurate on the test set, and adding a trailing slash makes R1 call 100% of 26,970 legitimate homepages
phishing. R2 does not change at all. That is why `google.com/`, `wikipedia.org/` and `seusl.ac.lk/` were flagged by the
earlier full-URL checker, and why the app serves R2.

Risk tiers come from thresholds fixed on development data only:

* probability < 0.182 → **Legitimate URL** (lower model-assessed risk)
* 0.182 ≤ probability < 0.676 → **Suspicious, review recommended**
* probability ≥ 0.676 → **Phishing website detected**

There is no allow-list, block-list or hardcoded verdict anywhere in the code. The browser never predicts; it only
displays what `POST /predict` returns.

> Note: the development brief mentioned an older Random Forest (`random_forest_selected_development_model.joblib`).
> That file was not provided, so it is not used. The app serves the models produced by the final research notebook.

## Repository layout

```
phishguard/
├─ backend/
│  ├─ app/            FastAPI app, validation, inference engine
│  │  └─ ml/          phishguard_features.py and phishguard_inference.py: byte-identical copies from the notebook
│  ├─ models/         R1 and R2 bundles, metadata, research_summary.json
│  ├─ tests/          integrity, parity and API tests (+ fixtures exported by the notebook)
│  ├─ scripts/        compare_with_colab.py
│  ├─ Dockerfile, requirements.txt, requirements-dev.txt
├─ frontend/          React app (pages: Landing, Analyze, Risk analysis, Dashboard, How it works, Research, Demo)
├─ docs/              architecture, API, Windows guide, deployment, viva demonstration
└─ render.yaml        Render blueprint for the API
```

## Run it locally (Windows PowerShell)

Full step-by-step instructions, including installing Python and Node, are in
[`docs/windows-setup.md`](docs/windows-setup.md). The short version:

```powershell
# Terminal 1: API
cd backend
py -3.13 -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements-dev.txt
uvicorn app.main:app --reload --port 8000

# Terminal 2: website
cd frontend
npm install
Copy-Item .env.example .env.local
npm run dev
```

Open http://localhost:5173. API documentation is at http://127.0.0.1:8000/docs.

## Tests

```powershell
cd backend
python -m pytest -q
```

29 tests check that the model files match the notebook's hashes, that feature order and class mapping are unchanged,
that predictions equal the notebook's own outputs (to 1e-9) on 1,008 URLs (1,808 predictions), that a trailing slash cannot change R2,
that the required URLs (google.com/, wikipedia.org/, gov.lk/, cbsl.gov.lk/, seusl.ac.lk/) are scored by the real model,
and that invalid input, oversized bodies and SHAP explanations behave correctly.

## Deploy

* API on Render: [`docs/deployment.md`](docs/deployment.md#1-deploy-the-api-on-render)
* Website on Vercel: [`docs/deployment.md`](docs/deployment.md#2-deploy-the-website-on-vercel)

## Documentation

* [Architecture](docs/architecture.md)
* [API reference](docs/api-documentation.md)
* [Windows setup](docs/windows-setup.md)
* [Deployment and troubleshooting](docs/deployment.md)
* [Viva demonstration script](docs/viva-demonstration.md)

## Limitations

Predictions are statistical estimates from URL text. A phishing page on a clean-looking or compromised legitimate
domain will not be caught. Performance on plain domains (no subdomain) is weak (ROC-AUC 0.643). There is no labelled
Sri Lankan dataset, so accuracy on `.lk` sites is not known; Sri Lankan examples in the app illustrate behaviour only.

## Licence

MIT. The PhiUSIIL dataset is not included; it is available from the UCI Machine Learning Repository (ID 967).
