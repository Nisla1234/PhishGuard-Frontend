# Viva demonstration script (about 10 minutes)

Before the viva: open the deployed site once to wake the Render server (or run both locally), clear the Dashboard
history, and have the Swagger page (`/docs`) open in a second tab.

## 1. Landing page (1 min)

* Point at the hero box: "The model only reads the host core. Scheme, `www.`, suffix and path are removed."
* Say why: in PhiUSIIL the legitimate URLs are almost all bare `https://www.` homepages, so any model that reads the
  whole URL can learn the format instead of the website.
* The top bar shows *Model online, verified*: the server checked the SHA-256 fingerprints of the model files against
  the notebook's outputs when it started.

## 2. The anomaly that started it (2 min)

Go to **Demo**, press **Run all examples**, scroll to the shortcut rows.

| URL | Main model (R2) | Full-URL model (R1) |
|---|---|---|
| https://www.seusl.ac.lk | 18.2%, legitimate | 0.3%, legitimate |
| https://www.seusl.ac.lk/ | 18.2%, legitimate | 100%, phishing |
| https://www.google.com | 24.5%, suspicious | 0.3%, legitimate |
| https://www.google.com/ | 24.5%, suspicious | 100%, phishing |

"One trailing slash flips R1. R2 does not move. In the stress test, adding a slash made R1 flag all 26,970 legitimate
homepages; R2 changed by exactly zero. That is why the app serves R2 even though its test ROC-AUC is lower."

Be ready for: *"So google.com is suspicious?"* Answer: "Yes, 0.245 is in the review band. A short, plain name gives the
model little to read; on plain domains its ROC-AUC is only 0.643, and the dissertation reports that. I did not add an
allow-list, because the verdict would then no longer be the model's."

## 3. A labelled phishing URL (2 min)

On **Analyze**, choose `hxxp://homebankiggaliciaar[.]atsnx[.]com/` from the examples (it is shown defanged and is not a
link).

* Verdict: phishing, 96.8%, beyond the 0.676 high-risk threshold.
* SHAP chart: the label count (a subdomain stuffed into the host) pushes most towards phishing.
* The anatomy strip shows `homebankiggaliciaar` as a subdomain of `atsnx.com`: the bank-like word is not the real domain.

## 4. Full risk analysis (2 min)

Click **Open the full risk analysis**.

* Gauge zones come from the API response, not from the UI code.
* Threshold policy: chosen on development data only. High: the lowest level where at least 95% of development URLs were
  phishing. Low: the level below which at most 5% of development phishing fell.
* Feature table: all 14 inputs with their SHAP values. "SHAP values plus the base value equal the model's raw log-odds;
  an automated test checks that."
* Download the PDF report to show the export.

## 5. Honesty about results (1 min)

Open **Research**. Point out the note at the top: these are locked-test results, not live statistics.
R2: ROC-AUC 0.844 (95% CI 0.784–0.895), MCC 0.644. On test, the high-risk tier was 96.5% phishing and the lower-risk tier
15.3% phishing. There is no labelled Sri Lankan dataset, so `.lk` accuracy is unknown.

## 6. Engineering evidence (2 min)

* Swagger `/docs`: show `POST /predict` with `{"url": "javascript:alert(1)"}` → 422 with a plain message.
* Tests: `python -m pytest -q` → 29 passed. Mention parity: the API reproduces the notebook's own probabilities to 1e-9
  for 1,008 URLs, with the same feature code (byte-identical copies, hash-checked).
* Security: nothing is fetched (no HTML, DNS or reputation lookups), bodies over 8 KB are refused, rate limiting, CORS
  limited to the site, only the registrable domain is logged.

## Likely questions

* **Why not use R1 since it scores 0.997?** Its accuracy mostly comes from the collection format; it fails the
  trailing-slash test completely.
* **Why is the suspicious band so wide?** On test, 64% of URLs fall there; their phishing rate (24.3%) is too mixed to
  call either way. The tool asks for a manual check instead of guessing.
* **Could it be fooled?** Yes: a phishing page on a normal-looking or hacked legitimate domain looks clean from its
  address. URL-only detection is one layer, not a complete defence.
* **Where do the example labels come from?** Labelled examples are from the PhiUSIIL locked test set. Sri Lankan and
  shortcut examples have no label and are marked that way.
