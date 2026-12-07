from __future__ import annotations

from typing import Literal, Optional

from pydantic import BaseModel, Field


class PredictRequest(BaseModel):
    url: str = Field(..., min_length=1, max_length=4096, examples=["https://example.com/login"])
    include_comparison: bool = Field(True, description="Also score the URL with the full-URL research model (R1).")
    include_explanation: bool = Field(True, description="Include SHAP feature contributions for the primary model.")


class ModelScore(BaseModel):
    representation: Literal["R1", "R2"]
    model_name: str
    prediction: Literal["PHISHING", "LEGITIMATE"]
    prediction_label: int = Field(..., description="PhiUSIIL convention: 0 = phishing, 1 = legitimate")
    phishing_probability: float
    legitimate_probability: float
    confidence: float = Field(..., description="Calibrated probability of the predicted class (not a safety guarantee)")
    risk_level: Literal["HIGH", "MEDIUM", "LOW"]
    risk_category: str
    recommended_action: str
    features: dict[str, float]


class Contribution(BaseModel):
    feature: str
    value: float
    contribution: float


class Explanation(BaseModel):
    method: str
    base_value: float
    unit: str
    contributions: list[Contribution]


class Anatomy(BaseModel):
    scheme: str
    www: str
    subdomain: str
    name: str
    suffix: str
    path: str
    is_ip: bool
    host_core: str
    registrable_domain: str


class Observation(BaseModel):
    code: str
    text: str
    severity: Literal["info", "notice", "warning"]


class PredictResponse(BaseModel):
    url: str
    canonical_url: str
    verdict: Literal["PHISHING", "SUSPICIOUS", "LEGITIMATE"]
    headline: str
    message: str
    prediction: Literal["PHISHING", "LEGITIMATE"]
    prediction_label: int
    label_convention: str
    phishing_probability: float
    legitimate_probability: float
    confidence: float
    confidence_definition: str
    probability_type: str
    risk_level: Literal["HIGH", "MEDIUM", "LOW"]
    risk_category: str
    recommended_action: str
    thresholds: dict[str, float]
    threshold_policy: str
    features: dict[str, float]
    anatomy: Anatomy
    observations: list[Observation]
    explanation: Optional[Explanation] = None
    comparison: Optional[ModelScore] = None
    model_name: str
    model_version: str
    analysis_timestamp: str
    processing_ms: float
    disclaimer: str


class HealthResponse(BaseModel):
    status: Literal["ok", "degraded"]
    model_loaded: bool
    model_name: str
    model_version: str
    feature_count: int
    comparison_model_loaded: bool
    integrity_verified: bool
    explanations_available: bool


class ErrorResponse(BaseModel):
    detail: str
