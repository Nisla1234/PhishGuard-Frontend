"""
phishguard_inference.py — the ONE implementation of scoring, calibration, the risk decision
layer and user-facing recommendations. The notebook evaluation, the saved-model checker and any
future web app all call these functions, so they cannot drift apart.
"""
from __future__ import annotations

import numpy as np
import pandas as pd

import phishguard_features as pf

RISK_ACTIONS = {
    "HIGH": ("HIGH RISK", "DO NOT PROCEED"),
    "MEDIUM": ("MEDIUM / UNCERTAIN RISK", "CAUTION — VERIFY INDEPENDENTLY"),
    "LOWER": ("LOWER MODEL-ASSESSED RISK",
              "LOWER MODEL-ASSESSED RISK — PROCEED ONLY IF YOU INDEPENDENTLY TRUST THE SITE"),
}
DISCLAIMER = ("This is a statistical estimate from the URL text only. The website was NOT visited. "
              "A lower score is never a guarantee that a website is safe.")


def raw_scores(model, X) -> np.ndarray:
    """Phishing score from a fitted sklearn estimator. Column 1 of predict_proba must be class 1 (phishing)."""
    if hasattr(model, "predict_proba"):
        classes = list(getattr(model, "classes_", [0, 1]))
        return model.predict_proba(X)[:, classes.index(1)]
    return model.decision_function(X)


def _logit(p):
    p = np.clip(np.asarray(p, dtype=float), 1e-6, 1 - 1e-6)
    return np.log(p / (1 - p))


def calibration_input(scores, score_type):
    return _logit(scores) if score_type == "proba" else np.asarray(scores, dtype=float)


def fit_calibrator(scores, y, method, score_type):
    """method in {'none','platt','isotonic'}; returns a picklable sklearn object or None."""
    from sklearn.isotonic import IsotonicRegression
    from sklearn.linear_model import LogisticRegression
    if method == "none":
        return None
    if method == "platt":
        return LogisticRegression(C=1e6, max_iter=1000).fit(calibration_input(scores, score_type).reshape(-1, 1), y)
    if method == "isotonic":
        return IsotonicRegression(out_of_bounds="clip", y_min=0.0, y_max=1.0).fit(np.asarray(scores, dtype=float), y)
    raise ValueError(method)


def apply_calibrator(scores, calibrator, method, score_type):
    if method == "none":
        return np.clip(np.asarray(scores, dtype=float), 0, 1)
    if method == "platt":
        return calibrator.predict_proba(calibration_input(scores, score_type).reshape(-1, 1))[:, 1]
    return calibrator.predict(np.asarray(scores, dtype=float))


def assign_tier(p, t_low, t_high):
    p = np.asarray(p, dtype=float)
    return np.where(p >= t_high, "HIGH", np.where(p >= t_low, "MEDIUM", "LOWER"))


def predict_probability(urls, bundle) -> np.ndarray:
    X = pf.extract_frame(list(urls), bundle["representation"])
    assert list(X.columns) == bundle["features"], "Feature order mismatch between extractor and model"
    s = raw_scores(bundle["model"], X)
    return apply_calibrator(s, bundle["calibrator"], bundle["calibration_method"], bundle["score_type"])


def check_url(url: str, bundle) -> dict:
    """User-facing prediction for one URL."""
    p = float(predict_probability([url], bundle)[0])
    tier = str(assign_tier([p], bundle["t_low"], bundle["t_high"])[0])
    label = "PHISHING" if p >= bundle["decision_threshold"] else "LEGITIMATE"
    category, action = RISK_ACTIONS[tier]
    feats = dict(zip(bundle["features"], pf.extract(url, bundle["representation"])))
    return {"url": url, "canonical_url": pf.canonicalize_url(url), "representation": bundle["representation"],
            "predicted_result": label, "phishing_score": round(p, 4),
            "score_kind": bundle["score_kind"], "risk_category": category, "recommended_action": action,
            "features": feats, "disclaimer": DISCLAIMER}
