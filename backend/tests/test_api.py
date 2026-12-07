import pytest

REQUIRED = ["https://www.google.com/", "https://www.wikipedia.org/", "https://www.gov.lk/",
            "https://www.cbsl.gov.lk/", "https://www.seusl.ac.lk/"]


def test_health(client):
    h = client.get("/health").json()
    assert h["status"] == "ok" and h["model_loaded"] and h["integrity_verified"] and h["feature_count"] == 14


@pytest.mark.parametrize("url", REQUIRED)
def test_required_urls_are_scored_by_the_real_model(client, engine, url):
    r = client.post("/predict", json={"url": url})
    assert r.status_code == 200
    body = r.json()
    # The API must return exactly what the research engine computes; no overrides exist anywhere.
    direct = engine.score(url, "R2")
    assert body["phishing_probability"] == direct["phishing_probability"]
    assert body["prediction"] == direct["prediction"]
    assert abs(body["phishing_probability"] + body["legitimate_probability"] - 1) < 1e-12
    assert body["prediction_label"] == (0 if body["prediction"] == "PHISHING" else 1)
    assert len(body["features"]) == 14 and body["comparison"]["representation"] == "R1"


def test_verdict_follows_threshold_policy(client):
    for url in ["http://homebankiggaliciaar.atsnx.com/", "https://www.gov.lk/", "https://www.google.com/"]:
        b = client.post("/predict", json={"url": url}).json()
        p, t = b["phishing_probability"], b["thresholds"]
        expected = "PHISHING" if p >= t["t_high"] else ("SUSPICIOUS" if p >= t["t_low"] else "LEGITIMATE")
        assert b["verdict"] == expected


@pytest.mark.parametrize("bad", ["", "   ", "javascript:alert(1)", "ftp://example.com", "hello", "a b.com",
                                 "http://", "http://exa mple.com", "x" * 3000])
def test_rejects_invalid_input(client, bad):
    r = client.post("/predict", json={"url": bad})
    assert r.status_code == 422
    assert isinstance(r.json()["detail"], str)


def test_body_size_limit(client):
    r = client.post("/predict", content=b'{"url":"' + b"a" * 20000 + b'"}', headers={"content-type": "application/json"})
    assert r.status_code == 413


def test_no_scheme_is_accepted(client):
    assert client.post("/predict", json={"url": "seusl.ac.lk"}).status_code == 200


def test_explanation_is_consistent_with_model(client, engine):
    b = client.post("/predict", json={"url": "https://paypal.com.secure-login.verify-account.xyz/signin"}).json()
    e = b["explanation"]
    import math
    raw = engine.bundles["R2"]["model"].predict_proba([[c["value"] for c in sorted(e["contributions"], key=lambda c: engine.bundles["R2"]["features"].index(c["feature"]))]])[0, 1]
    total = e["base_value"] + sum(c["contribution"] for c in e["contributions"])
    assert abs(1 / (1 + math.exp(-total)) - raw) < 1e-6   # SHAP values add up to the model's raw log-odds


def test_supporting_endpoints(client):
    assert client.get("/examples").status_code == 200
    rs = client.get("/research-summary").json()
    assert rs["selected_models"]["R2"]["test_metrics"]["roc_auc"]["value"] == pytest.approx(0.8440, abs=1e-4)
    assert client.get("/model-info").json()["integrity"]["phishguard_R2_bundle.joblib"] is True
