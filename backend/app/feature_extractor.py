"""Thin wrapper around the research feature extractor.

The actual implementation lives in ``app/ml/phishguard_features.py``. That file is a byte-identical copy of the
module written by the research notebook (verified by SHA-256 at start-up), so the API computes exactly the same
feature values as the notebook did during evaluation. Do not edit that file; edit nothing here that changes values.
"""
from __future__ import annotations

import sys
from pathlib import Path

_ML_DIR = Path(__file__).resolve().parent / "ml"
if str(_ML_DIR) not in sys.path:
    sys.path.insert(0, str(_ML_DIR))

import phishguard_features as pf  # noqa: E402  (research module, unchanged)

FEATURE_SETS = pf.FEATURE_SETS
canonicalize_url = pf.canonicalize_url
parse_url = pf.parse_url
split_domain = pf.split_domain
host_core = pf.host_core
is_ip = pf.is_ip


def extract(url: str, representation: str) -> dict[str, float]:
    """Feature dictionary in the frozen column order of the given representation."""
    values = pf.extract(url, representation)
    return dict(zip(pf.FEATURE_SETS[representation], values))


def url_anatomy(url: str) -> dict:
    """Split a URL into the parts shown in the UI. Purely descriptive; not used by the model."""
    cu = pf.canonicalize_url(url)
    p = pf.parse_url(cu)
    host = p["host"]
    www = host.startswith("www.")
    bare = host[4:] if www else host
    d = pf.split_domain(bare)
    sub = d["subdomain"] if not pf.is_ip(bare) else ""
    rest = cu.split("://", 1)[1]
    after_host = rest[len(p["netloc"]):] if rest.lower().startswith(p["netloc"].lower()) else ""
    return {
        "scheme": p["scheme"],
        "www": "www." if www else "",
        "subdomain": sub,
        "name": d["domain"] if d["suffix"] else bare,
        "suffix": d["suffix"],
        "path": after_host,
        "is_ip": pf.is_ip(bare),
        "host_core": pf.host_core(url),
        "registrable_domain": d["registrable"],
    }
