"""Loads the research model bundles once and turns a URL into a verified prediction.

Scoring is delegated to ``app/ml/phishguard_inference.py``, the same functions the research notebook used for the
locked-test evaluation, so the API reproduces the notebook's probabilities exactly.
"""
from __future__ import annotations

import hashlib
import logging
import re
import time
from datetime import datetime, timezone
from pathlib import Path

import joblib
import numpy as np
import pandas as pd

from . import config
from . import feature_extractor as fe  # also puts app/ml on sys.path

import phishguard_inference as pinf  # noqa: E402  (research module, unchanged)

log = logging.getLogger("phishguard.engine")

VERDICT_TEXT = {
    "HIGH": ("PHISHING", "Phishing website detected",
             "Do not proceed to this website. The machine learning model classified this URL as likely phishing."),
    "MEDIUM": ("SUSPICIOUS", "Suspicious — review recommended",
               "The model cannot confidently tell from the URL alone. Verify the website independently before you "
               "enter any personal or payment information."),
    "LOW": ("LEGITIMATE", "Legitimate URL",
            "No strong phishing indicators were detected by the trained model. Always verify the website "
            "independently before sharing sensitive information."),
}
TIER_TO_LEVEL = {"HIGH": "HIGH", "MEDIUM": "MEDIUM", "LOWER": "LOW"}
MODEL_NAMES = {"R2": "HistGradientBoosting (host-normalised, Platt-calibrated)",
               "R1": "Random Forest (full-URL, isotonic-calibrated)"}


class InvalidURL(ValueError):
    """Raised for input that is not an analysable http(s) URL. The message is safe to show to users."""


def _sha256(path: Path) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


_SCHEME_RE = re.compile(r"^([a-zA-Z][a-zA-Z0-9+.\-]*)://")
_OTHER_SCHEME_RE = re.compile(r"^(javascript|data|file|ftp|mailto|blob|about|vbscript|chrome|tel|sms):", re.I)
_HOST_RE = re.compile(r"^[\w\-.]+$", re.UNICODE)


def validate_url(raw: str) -> str:
    """Return the trimmed URL or raise InvalidURL. Never fetches anything."""
    if not isinstance(raw, str):
        raise InvalidURL("Enter a URL as text.")
    u = raw.strip()
    if not u:
        raise InvalidURL("Enter a URL to analyse.")
    if len(u) > config.MAX_URL_LENGTH:
        raise InvalidURL(f"This URL is longer than {config.MAX_URL_LENGTH} characters, the maximum PhishGuard accepts.")
    if any(ord(c) < 32 or ord(c) == 127 for c in u) or any(c.isspace() for c in u):
        raise InvalidURL("URLs cannot contain spaces or control characters. Check that you pasted a single URL.")
    m = _SCHEME_RE.match(u)
    if m and m.group(1).lower() not in ("http", "https"):
        raise InvalidURL("Only http:// and https:// web addresses can be analysed.")
    if not m and _OTHER_SCHEME_RE.match(u):
        raise InvalidURL("Only http:// and https:// web addresses can be analysed.")
    cu = fe.canonicalize_url(u)
    if cu is None:
        raise InvalidURL("This does not look like a web address.")
    host = fe.parse_url(cu)["host"]
    if not host or not _HOST_RE.match(host) or ".." in host:
        raise InvalidURL("The web address has no valid host name (for example, example.com).")
    if "." not in host and not fe.is_ip(host):
        raise InvalidURL("Include the full domain, for example example.com rather than just example.")
    return u


class Engine:
    def __init__(self, model_dir: Path = config.MODEL_DIR):
        self.model_dir = Path(model_dir)
        self.bundles: dict[str, dict] = {}
        self.integrity: dict[str, bool] = {}
        self.explainer = None
        self.load()

    # ------------------------------------------------------------------ loading and verification
    def load(self) -> None:
        ml_dir = Path(fe.__file__).resolve().parent / "ml"
        files = {
            "phishguard_R2_bundle.joblib": self.model_dir / "phishguard_R2_bundle.joblib",
            "phishguard_R1_bundle.joblib": self.model_dir / "phishguard_R1_bundle.joblib",
            "phishguard_features.py": ml_dir / "phishguard_features.py",
            "phishguard_inference.py": ml_dir / "phishguard_inference.py",
        }
        for name, path in files.items():
            ok = path.exists() and _sha256(path) == config.EXPECTED_SHA256[name]
            self.integrity[name] = ok
            if not ok:
                log.error("Integrity check failed for %s", name)
        primary = f"phishguard_{config.PRIMARY_REPRESENTATION}_bundle.joblib"
        for must in (primary, "phishguard_features.py", "phishguard_inference.py"):
            if not self.integrity[must]:
                raise RuntimeError(f"Model integrity check failed for {must}; refusing to serve predictions.")
        for rep in (config.PRIMARY_REPRESENTATION, config.COMPARISON_REPRESENTATION):
            name = f"phishguard_{rep}_bundle.joblib"
            if not self.integrity[name]:
                continue
            b = joblib.load(files[name])
            assert b["representation"] == rep, "bundle representation mismatch"
            assert list(b["features"]) == list(fe.FEATURE_SETS[rep]), f"{rep}: feature order mismatch"
            assert list(getattr(b["model"], "classes_", [0, 1])) == [0, 1], f"{rep}: unexpected class order"
            assert b["positive_class"] == 1, f"{rep}: positive class must be 1 (phishing)"
            self.bundles[rep] = b
            log.info("Loaded %s (%s, %d features)", rep, type(b["model"]).__name__, len(b["features"]))
        if config.ENABLE_EXPLANATIONS:
            try:
                import shap  # optional dependency
                self.explainer = shap.TreeExplainer(self.bundles[config.PRIMARY_REPRESENTATION]["model"])
            except Exception as exc:  # explanations are optional; predictions never depend on them
                log.warning("SHAP explanations unavailable: %s", exc)
                self.explainer = None

    @property
    def integrity_verified(self) -> bool:
        return all(self.integrity.values())

    # ------------------------------------------------------------------ scoring
    def score(self, url: str, rep: str) -> dict:
        b = self.bundles[rep]
        res = pinf.check_url(url, b)                      # identical to the notebook checker
        p = float(res["phishing_score"])                  # rounded to 4 dp by the research module
        p_full = float(pinf.predict_probability([url], b)[0])
        tier = str(pinf.assign_tier([p_full], b["t_low"], b["t_high"])[0])
        pred = "PHISHING" if p_full >= b["decision_threshold"] else "LEGITIMATE"
        category, action = pinf.RISK_ACTIONS[tier]
        return {
            "representation": rep, "model_name": MODEL_NAMES[rep], "prediction": pred,
            "prediction_label": 0 if pred == "PHISHING" else 1,
            "phishing_probability": p_full, "legitimate_probability": 1.0 - p_full,
            "confidence": max(p_full, 1.0 - p_full), "risk_level": TIER_TO_LEVEL[tier],
            "risk_category": category, "recommended_action": action, "features": res["features"],
            "_rounded": p,
        }

    def explain(self, url: str) -> dict | None:
        if self.explainer is None:
            return None
        rep = config.PRIMARY_REPRESENTATION
        X = pd.DataFrame([fe.extract(url, rep)])
        sv = self.explainer.shap_values(X)
        sv = np.asarray(sv[1] if isinstance(sv, list) else sv)
        if sv.ndim == 3:
            sv = sv[:, :, 1]
        base = self.explainer.expected_value
        base = float(np.ravel(base)[-1])
        contribs = [{"feature": f, "value": float(X.iloc[0][f]), "contribution": float(c)}
                    for f, c in zip(X.columns, sv[0])]
        contribs.sort(key=lambda d: abs(d["contribution"]), reverse=True)
        return {"method": "SHAP TreeExplainer (exact, tree path-dependent)", "base_value": base,
                "unit": "log-odds of phishing, before Platt calibration (positive pushes towards phishing)",
                "contributions": contribs}

    @staticmethod
    def observations(url: str, anatomy: dict, r1: dict, r2: dict) -> list[dict]:
        """Descriptive URL characteristics. These are NOT model explanations."""
        obs = []
        if anatomy["is_ip"]:
            obs.append({"code": "ip_host", "severity": "warning",
                        "text": "The host is a raw IP address instead of a domain name."})
        if r2.get("has_punycode"):
            obs.append({"code": "punycode", "severity": "warning",
                        "text": "The host uses punycode (xn--), which can disguise look-alike characters."})
        if r1.get("has_at_symbol"):
            obs.append({"code": "at_symbol", "severity": "warning",
                        "text": "The URL contains '@'. Browsers ignore everything before it, which can hide the real host."})
        n_sub = int(r2.get("subdomain_count", 0))
        if n_sub >= 3:
            obs.append({"code": "deep_subdomains", "severity": "warning",
                        "text": f"The host has {n_sub} subdomain levels in front of the registered name."})
        elif n_sub >= 1:
            obs.append({"code": "subdomain", "severity": "notice",
                        "text": f"The host has {n_sub} subdomain level{'s' if n_sub > 1 else ''} in front of the registered name "
                                f"({anatomy['registrable_domain']}). Free hosting services use this pattern, but so do many organisations."})
        words = sorted({k for k in fe.pf.SUSPICIOUS_KEYWORDS if k in url.lower()})
        if words:
            obs.append({"code": "keywords", "severity": "notice",
                        "text": "Contains action words often used in phishing: " + ", ".join(words) + "."})
        if int(r2.get("digit_count", 0)) >= 5:
            obs.append({"code": "digits", "severity": "notice",
                        "text": f"The host name contains {int(r2['digit_count'])} digits."})
        if int(r2.get("hyphen_count", 0)) >= 2:
            obs.append({"code": "hyphens", "severity": "notice",
                        "text": f"The host name contains {int(r2['hyphen_count'])} hyphens."})
        if r2.get("core_length", 0) >= 30:
            obs.append({"code": "long_host", "severity": "notice",
                        "text": f"The host name is long ({int(r2['core_length'])} characters without www. and the suffix)."})
        if anatomy["scheme"] == "http":
            obs.append({"code": "no_https", "severity": "info",
                        "text": "The link does not use HTTPS. HTTPS alone never proves a site is genuine."})
        if not obs:
            obs.append({"code": "none", "severity": "info",
                        "text": "No notable structural characteristics were observed in this URL."})
        return obs

    def predict(self, raw_url: str, include_comparison: bool = True, include_explanation: bool = True) -> dict:
        t0 = time.perf_counter()
        url = validate_url(raw_url)
        rep = config.PRIMARY_REPRESENTATION
        b = self.bundles[rep]
        main = self.score(url, rep)
        anatomy = fe.url_anatomy(url)
        r1_feats = fe.extract(url, "R1")
        verdict, headline, message = VERDICT_TEXT[main["risk_level"]]
        comp = None
        if include_comparison and config.COMPARISON_REPRESENTATION in self.bundles:
            comp = self.score(url, config.COMPARISON_REPRESENTATION)
            comp.pop("_rounded")
        main.pop("_rounded")
        out = {
            "url": url, "canonical_url": fe.canonicalize_url(url),
            "verdict": verdict, "headline": headline, "message": message,
            "prediction": main["prediction"], "prediction_label": main["prediction_label"],
            "label_convention": "PhiUSIIL convention: 0 = phishing, 1 = legitimate (the model internally scores class 1 = phishing)",
            "phishing_probability": main["phishing_probability"], "legitimate_probability": main["legitimate_probability"],
            "confidence": main["confidence"],
            "confidence_definition": "Calibrated probability of the predicted class. It describes the model's estimate for "
                                     "URLs like this one in the research data, not a guarantee about this website.",
            "probability_type": b["score_kind"],
            "risk_level": main["risk_level"], "risk_category": main["risk_category"],
            "recommended_action": main["recommended_action"],
            "thresholds": {"t_low": float(b["t_low"]), "t_high": float(b["t_high"]),
                           "decision_threshold": float(b["decision_threshold"])},
            "threshold_policy": (f"Chosen on development data only. HIGH: probability ≥ {b['t_high']:.3f}, the lowest level at which "
                                 f"at least 95% of development URLs were phishing. LOW: probability < {b['t_low']:.3f}, the highest "
                                 f"level below which at most 5% of development phishing fell. MEDIUM: in between."),
            "features": main["features"], "anatomy": anatomy,
            "observations": self.observations(url, anatomy, r1_feats, main["features"]),
            "explanation": self.explain(url) if include_explanation else None,
            "comparison": comp,
            "model_name": MODEL_NAMES[rep], "model_version": config.MODEL_VERSION,
            "analysis_timestamp": datetime.now(timezone.utc).isoformat(timespec="seconds"),
            "processing_ms": round((time.perf_counter() - t0) * 1000, 2),
            "disclaimer": pinf.DISCLAIMER,
        }
        log.info("predict host=%s verdict=%s ms=%.1f", anatomy["registrable_domain"], verdict, out["processing_ms"])
        return out

    def model_info(self) -> dict:
        b = self.bundles[config.PRIMARY_REPRESENTATION]
        return {
            "primary": {"representation": config.PRIMARY_REPRESENTATION, "model_name": MODEL_NAMES[config.PRIMARY_REPRESENTATION],
                        "features": b["features"], "calibration": b["calibration_method"], "t_low": b["t_low"],
                        "t_high": b["t_high"], "trained_on": b["trained_on"], "params": b["model_params"]},
            "comparison": ({"representation": config.COMPARISON_REPRESENTATION,
                            "model_name": MODEL_NAMES[config.COMPARISON_REPRESENTATION],
                            "features": self.bundles[config.COMPARISON_REPRESENTATION]["features"]}
                           if config.COMPARISON_REPRESENTATION in self.bundles else None),
            "model_version": config.MODEL_VERSION,
            "integrity": self.integrity,
            "library_versions": b["versions"],
        }
