"""Unit and integration tests for BRG 2.0 FastAPI Intelligence Service."""

from datetime import datetime, timedelta, timezone
import json

import httpx
import pytest
from fastapi.testclient import TestClient

from app.adapters.official_feeds import OpenMeteoAdapter, UsgsEarthquakeAdapter
from app.engines.anomaly import detect_observation_anomaly
from app.engines.confidence import compute_data_confidence
from app.engines.hazards import analyze_earthquake_event, analyze_fire_hotspots, analyze_flood_hazard
from app.engines.risk import compute_explainable_risk
from app.main import app
from app.schemas import (
    AnomalyCheckRequest,
    DataConfidenceRequest,
    DataSourceName,
    FeedStatus,
    RiskAssessmentRequest,
)

client = TestClient(app)


def test_health_endpoint():
    res = client.get("/health")
    assert res.status_code == 200
    body = res.json()
    assert body["status"] == "ok"
    assert "OPEN_METEO" in body["registered_adapters"]
    assert "USGS" in body["registered_adapters"]


def test_offline_feed_never_treated_as_zero_risk():
    req = RiskAssessmentRequest(
        region_code="AP-VIZ",
        region_name="Visakhapatnam",
        lat=17.6868,
        lng=83.2185,
        hazard_type="cyclone",
        hazard_intensity=None,
        data_freshness_status=FeedStatus.OFFLINE,
    )
    result = compute_explainable_risk(req)
    assert result.risk_level == "unknown"
    assert result.overall_score > 0
    assert "hazard_intensity" in result.missing_inputs
    assert result.uncertainty_margin > 15.0


def test_explainable_risk_breakdown_and_disclaimer():
    req = RiskAssessmentRequest(
        region_code="TN-CHN",
        region_name="Chennai Adyar",
        lat=13.0067,
        lng=80.2206,
        hazard_type="flood",
        hazard_intensity=85.0,
        exposure_index=80.0,
        vulnerability_index=70.0,
        infrastructure_resilience=40.0,
        population_density_per_km2=24000.0,
        data_freshness_status=FeedStatus.LIVE,
        observation_age_seconds=60.0,
        source_reliability=0.95,
    )
    res = compute_explainable_risk(req)
    assert res.risk_level == "critical"
    assert len(res.factor_breakdown) == 5
    assert res.missing_inputs == []
    assert "not a scientifically validated" in res.model_disclaimer.lower()


def test_data_confidence_stale_and_offline():
    stale_time = datetime.now(timezone.utc) - timedelta(hours=5)
    stale_res = compute_data_confidence(
        DataConfidenceRequest(
            source=DataSourceName.IMD,
            feed_status=FeedStatus.STALE,
            observed_at=stale_time,
            expected_fields=["rainfall", "wind"],
            present_fields=["rainfall"],
            schema_valid=True,
        )
    )
    assert stale_res.confidence_score <= 55.0
    assert any("STALE" in n or "missing" in n for n in stale_res.notes)

    offline_res = compute_data_confidence(
        DataConfidenceRequest(
            source=DataSourceName.CWC,
            feed_status=FeedStatus.OFFLINE,
            observed_at=None,
            expected_fields=["water_level"],
            present_fields=[],
        )
    )
    assert offline_res.confidence_score <= 15.0


def test_anomaly_detection():
    req = AnomalyCheckRequest(
        metric_name="river_level",
        unit="m",
        historical_values=[2.1, 2.2, 2.0, 2.3, 2.1, 2.2],
        latest_value=5.8,
        physical_min=0.0,
        physical_max=20.0,
    )
    res = detect_observation_anomaly(req)
    assert res.is_anomaly is True
    assert res.severity == "severe_anomaly"
    assert res.z_score > 3.5


@pytest.mark.asyncio
async def test_adapter_cache_fallback_and_invalid_payload():
    adapter = OpenMeteoAdapter()

    # 1. Valid live response
    valid_payload = {
        "latitude": 17.69,
        "longitude": 83.22,
        "current": {
            "time": datetime.now(timezone.utc).isoformat(),
            "temperature_2m": 29.5,
            "relative_humidity_2m": 82,
            "wind_speed_10m": 44.0,
            "rain": 12.4,
            "surface_pressure": 1004.2,
            "weather_code": 63,
        },
    }
    ok_transport = httpx.MockTransport(lambda req: httpx.Response(200, json=valid_payload))
    env_live = await adapter.fetch(transport=ok_transport, lat=17.69, lng=83.22)
    assert env_live.feed_status == FeedStatus.LIVE
    assert env_live.is_available is True
    assert len(env_live.records) == 1

    # 2. Upstream fails -> falls back to CACHED instead of inventing live data
    fail_transport = httpx.MockTransport(lambda req: httpx.Response(503))
    env_cached = await adapter.fetch(transport=fail_transport, lat=17.69, lng=83.22)
    assert env_cached.feed_status == FeedStatus.CACHED
    assert env_cached.is_available is True
    assert "CACHED" in (env_cached.error or "")

    # 3. Invalid schema with no cache -> OFFLINE
    fresh_adapter = UsgsEarthquakeAdapter()
    bad_transport = httpx.MockTransport(lambda req: httpx.Response(200, content=json.dumps({"unexpected": True})))
    env_offline = await fresh_adapter.fetch(transport=bad_transport, feed="bad")
    assert env_offline.feed_status == FeedStatus.OFFLINE
    assert env_offline.is_available is False


def test_hazard_engines_no_earthquake_prediction():
    eq = analyze_earthquake_event(6.2, 12.0, 23.4, 70.2, 23.0, 70.1)
    assert "impossible" in eq["prediction_disclaimer"].lower()
    flood = analyze_flood_hazard(210.0, 14.5, 13.0, 5.0, 100000)
    assert flood["flood_risk_index"] > 70.0
    fires = analyze_fire_hotspots([
        {"lat": 21.1, "lng": 79.0, "frp": 45.0},
        {"lat": 21.12, "lng": 79.02, "frp": 90.0},
        {"lat": 26.5, "lng": 92.1, "frp": 15.0},
    ])
    assert fires["cluster_count"] == 2

