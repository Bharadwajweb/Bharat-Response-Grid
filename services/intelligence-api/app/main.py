"""FastAPI entrypoint for Bharat Response Grid 2.0 Intelligence Service."""

from contextlib import asynccontextmanager
from datetime import datetime, timezone
import asyncio
import logging
from typing import Any

from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from app.adapters.official_feeds import ADAPTER_REGISTRY
from app.cache import cache_backend
from app.config import settings
from app.ingestion import ingestion_loop, run_ingestion_cycle
from app.engines.allocation import allocate_shelters_mcda
from app.engines.anomaly import detect_observation_anomaly
from app.engines.bottlenecks import detect_resource_bottlenecks
from app.engines.confidence import compute_data_confidence
from app.engines.digital_twin import run_digital_twin_simulation
from app.engines.geospatial import cluster_spatial_points, point_in_polygon
from app.engines.hazards import (
    analyze_cyclone_hazard,
    analyze_earthquake_event,
    analyze_fire_hotspots,
    analyze_flood_hazard,
)
from app.engines.impact_graph import build_disaster_impact_graph, fuse_multi_hazard_observations
from app.engines.risk import compute_explainable_risk
from app.engines.routing import compute_evacuation_route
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

@asynccontextmanager
async def lifespan(_app: FastAPI):
    await cache_backend.connect()
    task = asyncio.create_task(ingestion_loop(interval_seconds=300))
    try:
        yield
    finally:
        task.cancel()
        await cache_backend.close()


app = FastAPI(
    title="Bharat Response Grid 2.0 — Intelligence API",
    version=settings.service_version,
    description="Geospatial analytics, official feed adapters, explainable risk scoring, and hazard intelligence.",
    lifespan=lifespan,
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


@app.post("/api/v1/ingestion/trigger")
async def trigger_ingestion() -> dict[str, Any]:
    summary = await run_ingestion_cycle()
    return {"status": "completed", "feeds": summary}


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


class EvacuationRouteRequest(BaseModel):
    origin_lat: float = Field(..., ge=-90.0, le=90.0)
    origin_lng: float = Field(..., ge=-180.0, le=180.0)
    dest_lat: float = Field(..., ge=-90.0, le=90.0)
    dest_lng: float = Field(..., ge=-180.0, le=180.0)
    road_closures: list[dict[str, Any]] = Field(default_factory=list)
    hazard_zones: list[dict[str, Any]] = Field(default_factory=list)
    road_conditions_verified: bool = False


class ShelterAllocationRequest(BaseModel):
    origin_lat: float = Field(..., ge=-90.0, le=90.0)
    origin_lng: float = Field(..., ge=-180.0, le=180.0)
    evacuee_demand: int = Field(default=500, ge=1)
    shelters: list[dict[str, Any]] = Field(default_factory=list)
    hospitals: list[dict[str, Any]] = Field(default_factory=list)
    hazard_zones: list[dict[str, Any]] = Field(default_factory=list)


class SpatialClusterRequest(BaseModel):
    points: list[dict[str, Any]]
    radius_km: float = Field(default=25.0, gt=0.0, le=500.0)


class GeofenceCheckRequest(BaseModel):
    lat: float = Field(..., ge=-90.0, le=90.0)
    lng: float = Field(..., ge=-180.0, le=180.0)
    polygon: list[tuple[float, float]] = Field(..., min_length=3)


@app.post("/api/v1/routing/evacuate")
async def route_evacuate(req: EvacuationRouteRequest) -> dict[str, Any]:
    return await compute_evacuation_route(
        origin_lat=req.origin_lat,
        origin_lng=req.origin_lng,
        dest_lat=req.dest_lat,
        dest_lng=req.dest_lng,
        road_closures=req.road_closures,
        hazard_zones=req.hazard_zones,
        road_conditions_verified=req.road_conditions_verified,
    )


@app.post("/api/v1/evacuation/allocate-shelters")
async def allocate_shelters(req: ShelterAllocationRequest) -> dict[str, Any]:
    return allocate_shelters_mcda(
        origin_lat=req.origin_lat,
        origin_lng=req.origin_lng,
        evacuee_demand=req.evacuee_demand,
        shelters=req.shelters,
        hospitals=req.hospitals,
        hazard_zones=req.hazard_zones,
    )


@app.post("/api/v1/gis/cluster")
async def gis_cluster(req: SpatialClusterRequest) -> dict[str, Any]:
    clusters = cluster_spatial_points(req.points, req.radius_km)
    return {"cluster_count": len(clusters), "clusters": clusters}


@app.post("/api/v1/gis/geofence/check")
async def gis_geofence_check(req: GeofenceCheckRequest) -> dict[str, Any]:
    inside = point_in_polygon(req.lat, req.lng, req.polygon)
    return {"inside": inside}


class ImpactGraphRequest(BaseModel):
    hazards: list[dict[str, Any]] = Field(default_factory=list)
    shelters: list[dict[str, Any]] = Field(default_factory=list)
    hospitals: list[dict[str, Any]] = Field(default_factory=list)
    road_closures: list[dict[str, Any]] = Field(default_factory=list)
    resources: list[dict[str, Any]] = Field(default_factory=list)


class MultiHazardFusionRequest(BaseModel):
    region_name: str
    lat: float = Field(..., ge=-90.0, le=90.0)
    lng: float = Field(..., ge=-180.0, le=180.0)
    observations: list[dict[str, Any]] = Field(default_factory=list)


class DigitalTwinRequest(BaseModel):
    disaster_type: str
    lat: float = Field(..., ge=-90.0, le=90.0)
    lng: float = Field(..., ge=-180.0, le=180.0)
    severity: str = "high"
    radius_km: float = Field(..., gt=0.0, le=500.0)
    population_exposure: int = Field(..., ge=0)
    available_shelter_capacity: int = Field(default=3000, ge=0)
    available_hospital_beds: int = Field(default=500, ge=0)
    road_closure_ratio: float = Field(default=0.15, ge=0.0, le=0.95)


class BottleneckRequest(BaseModel):
    incidents: list[dict[str, Any]] = Field(default_factory=list)
    resources: list[dict[str, Any]] = Field(default_factory=list)
    shelters: list[dict[str, Any]] = Field(default_factory=list)
    hospitals: list[dict[str, Any]] = Field(default_factory=list)


@app.post("/api/v1/intelligence/impact-graph")
async def intelligence_impact_graph(req: ImpactGraphRequest) -> dict[str, Any]:
    return build_disaster_impact_graph(
        hazards=req.hazards,
        shelters=req.shelters,
        hospitals=req.hospitals,
        road_closures=req.road_closures,
        resources=req.resources,
    )


@app.post("/api/v1/intelligence/fusion")
async def intelligence_fusion(req: MultiHazardFusionRequest) -> dict[str, Any]:
    return fuse_multi_hazard_observations(
        region_name=req.region_name,
        lat=req.lat,
        lng=req.lng,
        observations=req.observations,
    )


@app.post("/api/v1/simulation/digital-twin")
async def simulation_digital_twin(req: DigitalTwinRequest) -> dict[str, Any]:
    return run_digital_twin_simulation(
        disaster_type=req.disaster_type,
        lat=req.lat,
        lng=req.lng,
        severity=req.severity,
        radius_km=req.radius_km,
        population_exposure=req.population_exposure,
        available_shelter_capacity=req.available_shelter_capacity,
        available_hospital_beds=req.available_hospital_beds,
        road_closure_ratio=req.road_closure_ratio,
    )


@app.post("/api/v1/intelligence/bottlenecks")
async def intelligence_bottlenecks(req: BottleneckRequest) -> dict[str, Any]:
    return detect_resource_bottlenecks(
        incidents=req.incidents,
        resources=req.resources,
        shelters=req.shelters,
        hospitals=req.hospitals,
    )

