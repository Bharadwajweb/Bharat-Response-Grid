"""FastAPI entrypoint for Bharat Response Grid 2.0 Intelligence Service."""

from datetime import datetime, timezone
import logging
from typing import Any

from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from app.adapters.official_feeds import ADAPTER_REGISTRY
from app.config import settings
from app.engines.anomaly import detect_observation_anomaly
from app.engines.confidence import compute_data_confidence
from app.engines.hazards import (
    analyze_cyclone_hazard,
    analyze_earthquake_event,
    analyze_fire_hotspots,
    analyze_flood_hazard,
)
from app.engines.risk import compute_explainable_risk
from app.schemas import (
    AnomalyCheckRequest,
    AnomalyCheckResult,
    DataConfidenceRequest,
    DataConfidenceResult,
    DataSourceName,
    ExplainableRiskResult,
    ObservationEnvelope,
    RiskAssessmentRequest,
)

logging.basicConfig(
    level=logging.INFO,
    format='{"timestamp":"%(asctime)s","level":"%(levelname)s","logger":"%(name)s","message":"%(message)s"}',
)

app = FastAPI(
    title="Bharat Response Grid 2.0 — Intelligence API",
    version=settings.service_version,
    description="Geospatial analytics, official feed adapters, explainable risk scoring, and hazard intelligence.",
)

origins = [o.strip() for o in settings.allowed_origins.split(",") if o.strip()]
app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=True,
    allow_methods=["GET", "POST"],
    allow_headers=["Authorization", "Content-Type"],
)


class FloodAnalyzeRequest(BaseModel):
    rainfall_24h_mm: float | None = Field(default=None, ge=0.0)
    river_level_m: float | None = None
    danger_mark_m: float | None = None
    elevation_m: float = Field(default=15.0, ge=-50.0, le=9000.0)
    population_in_basin: int = Field(default=10000, ge=0)


class CycloneAnalyzeRequest(BaseModel):
    sustained_wind_kmh: float = Field(..., ge=0.0)
    central_pressure_hpa: float | None = None
    distance_from_track_km: float = Field(..., ge=0.0)
    coastal_distance_km: float = Field(..., ge=0.0)


class EarthquakeAnalyzeRequest(BaseModel):
    magnitude: float = Field(..., ge=0.0, le=10.5)
    depth_km: float = Field(..., ge=0.0, le=800.0)
    epicenter_lat: float = Field(..., ge=-90.0, le=90.0)
    epicenter_lng: float = Field(..., ge=-180.0, le=180.0)
    target_lat: float = Field(..., ge=-90.0, le=90.0)
    target_lng: float = Field(..., ge=-180.0, le=180.0)


class FireHotspotsRequest(BaseModel):
    hotspots: list[dict[str, Any]]
    cluster_radius_km: float = Field(default=10.0, gt=0.0, le=200.0)


@app.get("/health")
async def health() -> dict[str, Any]:
    return {
        "status": "ok",
        "service": settings.service_name,
        "version": settings.service_version,
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "registered_adapters": [s.value for s in ADAPTER_REGISTRY.keys()],
    }


@app.get("/api/v1/feeds/{source}", response_model=ObservationEnvelope)
async def fetch_official_feed(
    source: DataSourceName,
    lat: float = Query(default=17.6868, ge=-90.0, le=90.0),
    lng: float = Query(default=83.2185, ge=-180.0, le=180.0),
) -> ObservationEnvelope:
    adapter = ADAPTER_REGISTRY.get(source)
    if adapter is None:
        raise HTTPException(status_code=404, detail=f"Unknown adapter {source}")
    return await adapter.fetch(lat=lat, lng=lng)


@app.post("/api/v1/confidence", response_model=DataConfidenceResult)
async def score_confidence(req: DataConfidenceRequest) -> DataConfidenceResult:
    return compute_data_confidence(req)


@app.post("/api/v1/risk/assess", response_model=ExplainableRiskResult)
async def assess_risk(req: RiskAssessmentRequest) -> ExplainableRiskResult:
    return compute_explainable_risk(req)


@app.post("/api/v1/anomalies/detect", response_model=AnomalyCheckResult)
async def detect_anomaly(req: AnomalyCheckRequest) -> AnomalyCheckResult:
    return detect_observation_anomaly(req)


@app.post("/api/v1/hazards/flood/analyze")
async def flood_analyze(req: FloodAnalyzeRequest) -> dict[str, Any]:
    return analyze_flood_hazard(
        req.rainfall_24h_mm,
        req.river_level_m,
        req.danger_mark_m,
        req.elevation_m,
        req.population_in_basin,
    )


@app.post("/api/v1/hazards/cyclone/analyze")
async def cyclone_analyze(req: CycloneAnalyzeRequest) -> dict[str, Any]:
    return analyze_cyclone_hazard(
        req.sustained_wind_kmh,
        req.central_pressure_hpa,
        req.distance_from_track_km,
        req.coastal_distance_km,
    )


@app.post("/api/v1/hazards/earthquake/analyze")
async def earthquake_analyze(req: EarthquakeAnalyzeRequest) -> dict[str, Any]:
    return analyze_earthquake_event(
        req.magnitude,
        req.depth_km,
        req.epicenter_lat,
        req.epicenter_lng,
        req.target_lat,
        req.target_lng,
    )


@app.post("/api/v1/hazards/fire/analyze")
async def fire_analyze(req: FireHotspotsRequest) -> dict[str, Any]:
    return analyze_fire_hotspots(req.hotspots, req.cluster_radius_km)

