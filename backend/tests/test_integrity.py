"""The served model must be the exact model evaluated in the dissertation."""
from app import config
from app import feature_extractor as fe


def test_all_artifacts_match_notebook_hashes(engine):
    assert engine.integrity == {k: True for k in config.EXPECTED_SHA256}, engine.integrity


def test_feature_order_is_frozen(engine):
    assert engine.bundles["R2"]["features"] == fe.FEATURE_SETS["R2"]
    assert engine.bundles["R1"]["features"] == fe.FEATURE_SETS["R1"]
    assert len(fe.FEATURE_SETS["R2"]) == 14 and len(fe.FEATURE_SETS["R1"]) == 24


def test_class_mapping(engine):
    for rep in ("R1", "R2"):
        b = engine.bundles[rep]
        assert list(b["model"].classes_) == [0, 1]           # column 1 of predict_proba = class 1
        assert b["positive_class"] == 1                        # class 1 = phishing inside the model
        assert b["label_mapping"]["raw_label_0"] == "phishing"  # PhiUSIIL raw labels: 0 phishing, 1 legitimate


def test_models_and_thresholds_are_the_published_ones(engine):
    assert type(engine.bundles["R2"]["model"]).__name__ == "HistGradientBoostingClassifier"
    assert type(engine.bundles["R1"]["model"]).__name__ == "RandomForestClassifier"
    assert abs(engine.bundles["R2"]["t_low"] - 0.182282) < 1e-6
    assert abs(engine.bundles["R2"]["t_high"] - 0.676379) < 1e-6
