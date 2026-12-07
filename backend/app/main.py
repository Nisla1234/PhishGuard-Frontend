"""PhishGuard API — serves the research models. Never fetches, opens or resolves the submitted URL."""
from __future__ import annotations

import json
import logging
import time
from collections import defaultdict, deque
from contextlib import asynccontextmanager

from fastapi import FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from . import config
from .examples import EXAMPLES
from .inference_engine import Engine, InvalidURL
from .schemas import ErrorResponse, HealthResponse, PredictRequest, PredictResponse

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
log = logging.getLogger("phishguard.api")

STATE: dict = {"engine": None, "error": None}


@asynccontextmanager
async def lifespan(app: FastAPI):
    try:
        STATE["engine"] = Engine()
    except Exception as exc:  # keep the process alive so /health can report the problem
        STATE["error"] = str(exc)
        log.exception("Model failed to load")
    yield


app = FastAPI(
    title="PhishGuard API",
    version=config.MODEL_VERSION,
    description="Zero-fetch phishing URL risk prediction. The submitted URL is analysed as text only: it is never "
                "visited, resolved or downloaded. Predictions come from the research models evaluated in the "
                "PhishGuard dissertation (R2 host-normalised model, with the R1 full-URL model for comparison).",
    lifespan=lifespan,
)
app.add_middleware(
    CORSMiddleware, allow_origins=config.CORS_ORIGINS, allow_origin_regex=config.CORS_ORIGIN_REGEX,
    allow_methods=["GET", "POST"], allow_headers=["Content-Type"], max_age=600,
)

_hits: dict[str, deque] = defaultdict(deque)


@app.exception_handler(RequestValidationError)
async def validation_error(request: Request, exc: RequestValidationError):
    # Return one plain sentence instead of Pydantic's internal error list. Never echo the submitted URL back.
    first = exc.errors()[0] if exc.errors() else {}
    field = (first.get("loc") or ["", ""])[-1]
    if field == "url" and first.get("type") == "string_too_short":
        msg = "Enter a URL to analyse."
    elif field == "url" and first.get("type") == "string_too_long":
        msg = f"This URL is longer than {config.MAX_URL_LENGTH} characters, the maximum PhishGuard accepts."
    elif field == "url":
        msg = "Send the URL as text in the 'url' field."
    else:
        msg = "The request is not in the expected format: {\"url\": \"https://example.com\"}."
    return JSONResponse({"detail": msg}, status_code=422)


@app.middleware("http")
async def guard(request: Request, call_next):
    # Request-size limit
    cl = request.headers.get("content-length")
    if cl and cl.isdigit() and int(cl) > config.MAX_BODY_BYTES:
        return JSONResponse({"detail": "Request body is too large."}, status_code=413)
    # Simple per-client rate limit for /predict
    if request.url.path == "/predict" and request.method == "POST":
        ip = (request.headers.get("x-forwarded-for", "").split(",")[0].strip() or
              (request.client.host if request.client else "unknown"))
        q = _hits[ip]; now = time.monotonic()
        while q and now - q[0] > 60:
            q.popleft()
        if len(q) >= config.RATE_LIMIT_PER_MINUTE:
            return JSONResponse({"detail": "Too many requests. Wait a minute and try again."}, status_code=429)
        q.append(now)
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["Referrer-Policy"] = "no-referrer"
    response.headers["Cache-Control"] = "no-store"
    return response


def engine() -> Engine:
    if STATE["engine"] is None:
        raise HTTPException(status_code=503, detail="The model is not available. Check /health.")
    return STATE["engine"]


@app.get("/", include_in_schema=False)
def root():
    return {"service": "PhishGuard API", "docs": "/docs", "health": "/health"}


@app.get("/health", response_model=HealthResponse, tags=["system"])
def health():
    e = STATE["engine"]
    if e is None:
        return HealthResponse(status="degraded", model_loaded=False, model_name="unavailable",
                              model_version=config.MODEL_VERSION, feature_count=0, comparison_model_loaded=False,
                              integrity_verified=False, explanations_available=False)
    rep = config.PRIMARY_REPRESENTATION
    return HealthResponse(status="ok", model_loaded=True, model_name=e.bundles[rep]["model_family"] + " (R2, host-normalised)",
                          model_version=config.MODEL_VERSION, feature_count=len(e.bundles[rep]["features"]),
                          comparison_model_loaded=config.COMPARISON_REPRESENTATION in e.bundles,
                          integrity_verified=e.integrity_verified, explanations_available=e.explainer is not None)


@app.post("/predict", response_model=PredictResponse, responses={422: {"model": ErrorResponse}, 503: {"model": ErrorResponse}},
          tags=["prediction"])
def predict(req: PredictRequest):
    try:
        return engine().predict(req.url, req.include_comparison, req.include_explanation)
    except InvalidURL as exc:
        raise HTTPException(status_code=422, detail=str(exc))
    except HTTPException:
        raise
    except Exception:
        log.exception("Prediction failed")
        raise HTTPException(status_code=500, detail="The model could not analyse this URL. Try a different URL.")


@app.get("/model-info", tags=["research"])
def model_info():
    return engine().model_info()


@app.get("/research-summary", tags=["research"])
def research_summary():
    """Results of the research notebook on the locked test set (not live website statistics)."""
    with open(config.MODEL_DIR / "research_summary.json", encoding="utf-8") as f:
        return json.load(f)


@app.get("/examples", tags=["research"])
def examples():
    return EXAMPLES
