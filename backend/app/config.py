"""Runtime configuration. Everything that differs between environments comes from environment variables."""
from __future__ import annotations

import os
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
MODEL_DIR = Path(os.getenv("PHISHGUARD_MODEL_DIR", BASE_DIR / "models"))

# SHA-256 of the artifacts produced by the executed research notebook (see the notebook's SHA256SUMS.txt).
# The API refuses to start if a file does not match, so the deployed model is provably the evaluated one.
EXPECTED_SHA256 = {
    "phishguard_R2_bundle.joblib": "1e58addfa77fc1fe2b0406ee6f03e5211d089999619c75ffe877d7471e561b53",
    "phishguard_R1_bundle.joblib": "36b9fbec90ac606f006370f607b1e08a1503962731f41ea01b8370b0049c3676",
    "phishguard_features.py": "c7edb8f14e24257e3194f825257bb07fade04ba502d2018368dfab00dba4ebcf",
    "phishguard_inference.py": "d5dba1a87165983503ba5b6fe99b53343f9353450350a37b3b1568fcee53f6cb",
}

PRIMARY_REPRESENTATION = "R2"      # host-normalised model: makes the verdict shown to users
COMPARISON_REPRESENTATION = "R1"   # full-URL model: shown for research comparison only
MODEL_VERSION = "1.0.0"

MAX_URL_LENGTH = int(os.getenv("PHISHGUARD_MAX_URL_LENGTH", "2048"))
MAX_BODY_BYTES = int(os.getenv("PHISHGUARD_MAX_BODY_BYTES", "8192"))
RATE_LIMIT_PER_MINUTE = int(os.getenv("PHISHGUARD_RATE_LIMIT_PER_MINUTE", "120"))
ENABLE_EXPLANATIONS = os.getenv("PHISHGUARD_ENABLE_EXPLANATIONS", "true").lower() == "true"

# Comma-separated list of allowed browser origins, e.g. "https://phishguard.vercel.app,http://localhost:5173".
CORS_ORIGINS = [o.strip() for o in os.getenv(
    "CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173,http://localhost:4173").split(",") if o.strip()]
# Optional regex, e.g. "https://phishguard-.*\\.vercel\\.app" to allow Vercel preview deployments.
CORS_ORIGIN_REGEX = os.getenv("CORS_ORIGIN_REGEX") or None
