"""Backend predictions must equal the probabilities the research notebook produced for the same URLs."""
import pandas as pd
import pytest

from conftest import FIXTURES

TOL = 1e-9


@pytest.mark.parametrize("rep", ["R2", "R1"])
def test_matches_notebook_locked_test_predictions(engine, rep):
    df = pd.read_csv(FIXTURES / f"notebook_test_errors_{rep}.csv")
    for url, p in zip(df.URL, df.p):
        got = engine.score(url, rep)["phishing_probability"]
        assert abs(got - p) < TOL, (url, got, p)


def test_matches_notebook_activedns_scores(engine):
    df = pd.read_csv(FIXTURES / "notebook_activedns_sample.csv")
    for d, r2, r1a, r1b in df.itertuples(index=False):
        assert abs(engine.score(d, "R2")["phishing_probability"] - r2) < TOL, d
        assert abs(engine.score(f"https://www.{d}", "R1")["phishing_probability"] - r1a) < TOL, d
        assert abs(engine.score(f"https://www.{d}/", "R1")["phishing_probability"] - r1b) < TOL, d


def test_matches_notebook_smoke_tests(engine):
    df = pd.read_csv(FIXTURES / "notebook_smoke_tests.csv")
    for row in df.itertuples(index=False):
        for rep in ("R1", "R2"):
            s = engine.score(row.url, rep)
            assert abs(s["phishing_probability"] - getattr(row, f"{rep}_score")) < 5e-5, (row.url, rep)
            assert s["prediction"] == getattr(row, f"{rep}_result")


def test_r2_ignores_format_but_r1_does_not(engine):
    a, b = "https://www.seusl.ac.lk", "https://www.seusl.ac.lk/"
    assert engine.score(a, "R2")["features"] == engine.score(b, "R2")["features"]
    assert engine.score(a, "R2")["phishing_probability"] == engine.score(b, "R2")["phishing_probability"]
    assert engine.score(a, "R1")["features"] != engine.score(b, "R1")["features"]
