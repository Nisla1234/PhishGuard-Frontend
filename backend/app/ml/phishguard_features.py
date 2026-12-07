"""
phishguard_features.py — the ONE source of truth for URL parsing and feature extraction.

Used identically for training, validation, testing, saved-model inference and any
future web application.  Purely offline: no DNS, WHOIS, HTML fetching or web APIs.
The registrable domain (eTLD+1) is computed ONLY as a grouping key for
leakage-resistant splitting. It is never used as a model input.

Two feature representations are provided:

  R1  "Full-URL"        — the 24 lexical features specified in the draft Chapter 3
                           (Table 3.2). Computed from the whole URL string.
  R2  "Host-normalised" — features computed from the hostname only, after removing the
                           scheme, a leading 'www.', the port, the path/query/fragment and
                           the public suffix (TLD). Designed to be immune to the
                           collection-format artefacts found in PhiUSIIL (https/www/path).
"""
from __future__ import annotations

import ipaddress
import math
import re
from collections import Counter
from urllib.parse import urlsplit

import tldextract

FEATURE_EXTRACTOR_VERSION = "1.0.0"

# Offline, deterministic Public Suffix List: the snapshot bundled with tldextract.
# suffix_list_urls=() disables any network download; cache_dir=None disables caching.
_EXTRACT = tldextract.TLDExtract(suffix_list_urls=(), cache_dir=None)

_SCHEME_RE = re.compile(r"^[a-zA-Z][a-zA-Z0-9+.\-]*://")
SUSPICIOUS_KEYWORDS = (
    "login", "signin", "verify", "account", "update", "secure", "banking", "confirm",
    "password", "webscr", "ebayisapi", "otp", "wallet", "support", "billing",
)
SPECIAL_CHARS = set("@?=&%!~*+$#;,")

R1_FEATURES = [
    "url_length", "hostname_length", "path_length", "query_length", "tld_length",
    "subdomain_count", "path_depth", "query_param_count",
    "dot_count", "hyphen_count", "underscore_count", "slash_count", "special_char_count", "digit_count",
    "digit_ratio", "letter_ratio", "hostname_url_ratio", "url_entropy",
    "is_https", "has_ip_address", "has_at_symbol", "has_double_slash_redirect", "has_punycode",
    "suspicious_keyword_count",
]

R2_FEATURES = [
    "core_length", "label_count", "subdomain_count", "hyphen_count", "digit_count",
    "digit_ratio", "max_label_length", "mean_label_length", "core_entropy",
    "max_consonant_run", "vowel_ratio", "has_ip_address", "has_punycode",
    "suspicious_keyword_count",
]

FEATURE_SETS = {"R1": R1_FEATURES, "R2": R2_FEATURES}


# --------------------------------------------------------------------------- parsing
def canonicalize_url(raw) -> str | None:
    """Minimal, documented canonicalisation. Returns None for unusable input.
    1. strip surrounding whitespace; reject empty / non-string
    2. if no scheme is present, prepend 'http://' (documented assumption)
    3. lower-case the scheme and the host; path/query/fragment are left unchanged
    The original URL is always preserved separately by the caller."""
    if not isinstance(raw, str):
        return None
    u = raw.strip()
    if not u or any(c.isspace() for c in u):
        return None if not u else u.replace(" ", "%20")
    if not _SCHEME_RE.match(u):
        u = "http://" + u
    scheme, rest = u.split("://", 1)
    m = re.search(r"[/?#]", rest)
    authority, tail = (rest[: m.start()], rest[m.start():]) if m else (rest, "")
    return f"{scheme.lower()}://{authority.lower()}{tail}"


def _fallback_split(u: str):
    scheme, rest = u.split("://", 1) if "://" in u else ("", u)
    m = re.search(r"[/?#]", rest)
    netloc, tail = (rest[: m.start()], rest[m.start():]) if m else (rest, "")
    path, query, frag = tail, "", ""
    if "#" in path:
        path, frag = path.split("#", 1)
    if "?" in path:
        path, query = path.split("?", 1)
    return scheme, netloc, path, query, frag


def parse_url(u: str) -> dict:
    """Split a canonical URL into components. Never raises."""
    try:
        s = urlsplit(u)
        scheme, netloc, path, query, frag = s.scheme, s.netloc, s.path, s.query, s.fragment
    except ValueError:  # e.g. malformed IPv6 brackets
        scheme, netloc, path, query, frag = _fallback_split(u)
    host = netloc.rsplit("@", 1)[-1]
    if host.startswith("["):  # IPv6 literal
        host = host[1: host.find("]")] if "]" in host else host[1:]
    else:
        host = host.split(":", 1)[0]
    host = host.strip(".").lower()
    return {"scheme": scheme.lower(), "netloc": netloc, "host": host,
            "path": path, "query": query, "fragment": frag}


def is_ip(host: str) -> bool:
    try:
        ipaddress.ip_address(host)
        return True
    except ValueError:
        return bool(re.fullmatch(r"(0x[0-9a-f]+|\d+)(\.(0x[0-9a-f]+|\d+)){0,3}", host))  # obfuscated IPv4


def split_domain(host: str) -> dict:
    """Return subdomain / registrable label / public suffix / registrable domain."""
    if not host or is_ip(host):
        return {"subdomain": "", "domain": host, "suffix": "", "registrable": host}
    t = _EXTRACT(host)
    reg = getattr(t, "top_domain_under_public_suffix", None)
    if reg is None:
        reg = t.registered_domain
    return {"subdomain": t.subdomain, "domain": t.domain, "suffix": t.suffix,
            "registrable": reg or host}


def registrable_domain(raw_url) -> str:
    """Grouping key for leakage-resistant splitting. NOT a model feature."""
    cu = canonicalize_url(raw_url)
    if cu is None:
        return ""
    return split_domain(parse_url(cu)["host"])["registrable"]


# --------------------------------------------------------------------------- helpers
def shannon_entropy(s: str) -> float:
    if not s:
        return 0.0
    n = len(s)
    return -sum((c / n) * math.log2(c / n) for c in Counter(s).values())


def _max_consonant_run(s: str) -> int:
    best = cur = 0
    for ch in s:
        if ch.isalpha() and ch not in "aeiou":
            cur += 1
            best = max(best, cur)
        else:
            cur = 0
    return best


def _kw_count(s: str) -> int:
    s = s.lower()
    return sum(s.count(k) for k in SUSPICIOUS_KEYWORDS)


# --------------------------------------------------------------------------- R1
def extract_r1(raw_url) -> dict:
    u = canonicalize_url(raw_url)
    if u is None:
        raise ValueError(f"Unusable URL: {raw_url!r}")
    p = parse_url(u)
    d = split_domain(p["host"])
    host, path, query = p["host"], p["path"], p["query"]
    L = len(u)
    after_scheme = u.split("://", 1)[1]
    sub = d["subdomain"]
    digits = sum(ch.isdigit() for ch in u)
    return {
        "url_length": L,
        "hostname_length": len(host),
        "path_length": len(path),
        "query_length": len(query),
        "tld_length": len(d["suffix"]),
        "subdomain_count": 0 if not sub else sub.count(".") + 1,
        "path_depth": len([seg for seg in path.split("/") if seg]),
        "query_param_count": len([kv for kv in re.split(r"[&;]", query) if kv]) if query else 0,
        "dot_count": u.count("."),
        "hyphen_count": u.count("-"),
        "underscore_count": u.count("_"),
        "slash_count": u.count("/"),
        "special_char_count": sum(ch in SPECIAL_CHARS for ch in u),
        "digit_count": digits,
        "digit_ratio": digits / max(L, 1),
        "letter_ratio": sum(ch.isascii() and ch.isalpha() for ch in u) / max(L, 1),
        "hostname_url_ratio": len(host) / max(L, 1),
        "url_entropy": shannon_entropy(u),
        "is_https": int(p["scheme"] == "https"),
        "has_ip_address": int(is_ip(host)),
        "has_at_symbol": int("@" in u),
        # '//' anywhere after the 'scheme://' separator (draft used u[7:]; this is scheme-length independent)
        "has_double_slash_redirect": int("//" in after_scheme),
        "has_punycode": int("xn--" in host),
        "suspicious_keyword_count": _kw_count(u),
    }


# --------------------------------------------------------------------------- R2
def host_core(raw_url) -> str:
    """Hostname with scheme, port, path, a single leading 'www.' and the public suffix removed."""
    u = canonicalize_url(raw_url)
    if u is None:
        raise ValueError(f"Unusable URL: {raw_url!r}")
    host = parse_url(u)["host"]
    if host.startswith("www."):
        host = host[4:]
    if is_ip(host):
        return host
    d = split_domain(host)
    core = host[: -(len(d["suffix"]) + 1)] if d["suffix"] and host.endswith("." + d["suffix"]) else host
    return core or host


def extract_r2(raw_url) -> dict:
    core = host_core(raw_url)
    ip = is_ip(core)
    labels = [lab for lab in core.split(".") if lab] if not ip else [core]
    letters = [ch for ch in core if ch.isalpha()]
    n = max(len(core), 1)
    return {
        "core_length": len(core),
        "label_count": len(labels),
        "subdomain_count": 0 if ip else max(len(labels) - 1, 0),
        "hyphen_count": core.count("-"),
        "digit_count": sum(ch.isdigit() for ch in core),
        "digit_ratio": sum(ch.isdigit() for ch in core) / n,
        "max_label_length": max((len(lab) for lab in labels), default=0),
        "mean_label_length": (sum(len(lab) for lab in labels) / len(labels)) if labels else 0.0,
        "core_entropy": shannon_entropy(core),
        "max_consonant_run": _max_consonant_run(core),
        "vowel_ratio": (sum(ch in "aeiou" for ch in letters) / len(letters)) if letters else 0.0,
        "has_ip_address": int(ip),
        "has_punycode": int("xn--" in core),
        "suspicious_keyword_count": _kw_count(core),
    }


EXTRACTORS = {"R1": extract_r1, "R2": extract_r2}


def extract(raw_url, representation: str) -> list:
    """Feature vector in the fixed column order of FEATURE_SETS[representation]."""
    f = EXTRACTORS[representation](raw_url)
    return [float(f[c]) for c in FEATURE_SETS[representation]]


def extract_frame(urls, representation: str):
    import pandas as pd
    rows = [EXTRACTORS[representation](u) for u in urls]
    return pd.DataFrame(rows, columns=FEATURE_SETS[representation]).astype("float64")
