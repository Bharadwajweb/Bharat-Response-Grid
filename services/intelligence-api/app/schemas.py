"""Pydantic v2 domain contracts for BRG 2.0 Intelligence Service."""

from datetime import datetime
from enum import Enum
from typing import Any, Literal
from pydantic import BaseModel, Field


class FeedStatus(str, Enum):
    LIVE = "LIVE"
    CACHED = "CACHED"
    SIMULATED = "SIMULATED"
    STALE = "STALE"
    OFFLINE = "OFFLINE"


class DataSourceName(str, Enum):
    IMD = "IMD"
    CWC = "CWC"
    INCOIS = "INCOIS"
    NASA_FIRMS = "NASA_FIRMS"
    USGS = "USGS"
    ISRO_BHUVAN = "ISRO_BHUVAN"
    OPEN_METEO = "OPEN_METEO"
    OSM = "OSM"


class ObservationEnvelope(BaseModel):
    source: DataSourceName
    feed_status: FeedStatus
    observed_at: datetime | None = None
    ingested_at: datetime
    age_seconds: float | None = None
    confidence_score: float = Field(ge=0.0, le=100.0)
    source_url: str
    license_note: str
    is_available: bool
    error: str | None = None
    validation_errors: list[str] = Field(default_factory=list)
    records: list[dict[str, Any]] = Field(default_factory=list)


class DataConfidenceRequest(BaseModel):
    source: DataSourceName
    feed_status: FeedStatus
    observed_at: datetime | None = None
    expected_fields: list[str] = Field(default_factory=list)
    present_fields: list[str] = Field(default_factory=list)
    schema_valid: bool = True


class DataConfidenceResult(BaseModel):
    confidence_score: float = Field(ge=0.0, le=100.0)
    reliability_component: float
    freshness_component: float
    completeness_component: float
    validation_component: float
    freshness_status: FeedStatus
    notes: list[str]


class RiskFactorContribution(BaseModel):
    factor: str
    raw_value: float | str | None
    normalized_score: float = Field(ge=0.0, le=100.0)
    weight: float = Field(ge=0.0, le=1.0)
    weighted_contribution: float
    rationale: str


class RiskAssessmentRequest(BaseModel):
    region_code: str = Field(..., min_length=2, max_length=64)
    region_name: str = Field(..., min_length=2, max_length=128)
    lat: float = Field(..., ge=-90.0, le=90.0)
    lng: float = Field(..., ge=-180.0, le=180.0)
    hazard_type: Literal["flood", "cyclone", "earthquake", "fire", "multi_hazard"] = "multi_hazard"

    # Nullable inputs — missing values MUST NOT be treated as zero risk
    hazard_intensity: float | None = Field(default=None, ge=0.0, le=100.0)
    exposure_index: float | None = Field(default=None, ge=0.0, le=100.0)
    vulnerability_index: float | None = Field(default=None, ge=0.0, le=100.0)
    infrastructure_resilience: float | None = Field(default=None, ge=0.0, le=100.0)
    population_density_per_km2: float | None = Field(default=None, ge=0.0)
    data_freshness_status: FeedStatus = FeedStatus.OFFLINE
    observation_age_seconds: float | None = Field(default=None, ge=0.0)
    source_reliability: float = Field(default=0.75, ge=0.0, le=1.0)


class ExplainableRiskResult(BaseModel):
    region_code: str
    region_name: str
    hazard_type: str
    overall_score: float = Field(ge=0.0, le=100.0)
    risk_level: Literal["critical", "high", "medium", "low", "unknown"]
    confidence_score: float = Field(ge=0.0, le=100.0)
    uncertainty_margin: float = Field(ge=0.0, le=50.0)
    data_freshness_status: FeedStatus
    factor_breakdown: list[RiskFactorContribution]
    missing_inputs: list[str]
    model_disclaimer: str
    model_version: str = "brg-heuristic-mcda-v2.0"
    computed_at: datetime


class AnomalyCheckRequest(BaseModel):
    metric_name: str
    unit: str
    historical_values: list[float] = Field(..., min_length=3)
    latest_value: float
    physical_min: float | None = None
    physical_max: float | None = None


class AnomalyCheckResult(BaseModel):
    metric_name: str
    latest_value: float
    mean: float
    std_dev: float
    z_score: float
    iqr_outlier: bool
    physical_bounds_violated: bool
    is_anomaly: bool
    severity: Literal["normal", "moderate_anomaly", "severe_anomaly"]
    explanation: str

