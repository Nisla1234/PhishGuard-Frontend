"""Demo examples. Labels come ONLY from verified ground truth (the PhiUSIIL locked test set).
Sri Lankan institutional URLs have no dataset label and are marked as unlabelled illustrations.
Phishing examples are shown as plain text by the frontend and must never be rendered as clickable links."""

EXAMPLES = [
    {"group": "Labelled legitimate (PhiUSIIL locked test set)", "label": "legitimate", "source": "PhiUSIIL test set",
     "urls": ["https://www.gateshead.gov.uk", "https://www.dailyherald.com", "https://www.kuka.com", "https://www.oxy.com"]},
    {"group": "Labelled phishing (PhiUSIIL locked test set)", "label": "phishing", "source": "PhiUSIIL test set",
     "urls": ["http://homebankiggaliciaar.atsnx.com/", "https://panelonllne--hxmgaiciatest.repl.co",
              "http://oakhillvillagepa-access.ml/secure/document/authentication/", "https://attsupporttt.boxmode.io/",
              "http://cg65794.tw1.ru/pagomente/recibir_paquete.php"]},
    {"group": "Sri Lankan government and institutions", "label": None, "source": "No dataset label: illustration only",
     "urls": ["https://www.gov.lk/", "https://www.cbsl.gov.lk/", "https://www.seusl.ac.lk/"]},
    {"group": "Shortcut demonstration (same site, different format)", "label": None,
     "source": "Compare the main model with the full-URL research model",
     "urls": ["https://www.seusl.ac.lk", "https://www.seusl.ac.lk/", "https://www.google.com", "https://www.google.com/"]},
]
