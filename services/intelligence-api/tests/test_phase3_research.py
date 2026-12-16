"""Phase 3 tests: Impact Graph, Multi-Hazard Fusion, Digital Twin, and Bottleneck Detection."""

from app.engines.bottlenecks import detect_resource_bottlenecks
from app.engines.digital_twin import run_digital_twin_simulation
from app.engines.impact_graph import build_disaster_impact_graph, fuse_multi_hazard_observations


def test_disaster_impact_graph_detects_cascading_disruption():
    graph = build_disaster_impact_graph(
        hazards=[{"id": "HZ-1", "title": "Adyar Flood", "severity": "critical", "lat": 13.0067, "lng": 80.2206, "radius_km": 15.0}],
        shelters=[{"id": "SH-1", "name": "Adyar School", "status": "active", "location": {"coordinates": {"lat": 13.0012, "lng": 80.256}}}],
        hospitals=[{"id": "H-1", "name": "RGGGH", "availableBeds": 100, "icuBedsAvailable": 10, "coordinates": {"lat": 13.0815, "lng": 80.2775}}],
        road_closures=[{"id": "RC-1", "roadName": "Adyar Bridge", "severity": "critical", "lat": 13.04, "lng": 80.265, "radius_km": 3.0}],
        resources=[{"id": "RES-1", "name": "Boats", "available": 12, "coordinates": {"lat": 13.045, "lng": 80.24}}],
    )
    assert graph["node_count"] == 5
    assert any(e["relation"] == "threatens_shelter" for e in graph["edges"])
    assert any(e["relation"] == "medical_referral_blocked" for e in graph["edges"])
    assert len(graph["cascading_impacts"]) >= 2


def test_multi_hazard_fusion_compound_detection():
    empty = fuse_multi_hazard_observations(region_name="Empty", lat=17.68, lng=83.21, observations=[])
    assert empty["status"] == "NO_OBSERVATIONS"
    assert empty["fused_multi_hazard_index"] is None

    fused = fuse_multi_hazard_observations(
        region_name="Bapatla Coast",
        lat=15.9,
        lng=80.46,
        observations=[
            {"source": "IMD", "hazard_type": "cyclone", "lat": 15.95, "lng": 80.5, "intensity": 82.0, "feed_status": "LIVE"},
            {"source": "CWC", "hazard_type": "flood", "lat": 16.0, "lng": 80.4, "intensity": 74.0, "feed_status": "CACHED"},
        ],
    )
    assert fused["status"] == "FUSED"
    assert fused["active_hazard_count"] == 2
    assert any("Compound Coastal Hazard" in f for f in fused["compound_factors"])


def test_digital_twin_always_marked_simulated():
    sim = run_digital_twin_simulation(
        disaster_type="cyclone",
        lat=15.9,
        lng=80.45,
        severity="critical",
        radius_km=60.0,
        population_exposure=100000,
        available_shelter_capacity=5000,
        available_hospital_beds=150,
        road_closure_ratio=0.35,
    )
    assert sim["simulation_mode"] == "SIMULATED"
    assert sim["projected_impacts"]["shelter_capacity_gap"] > 0
    assert sim["projected_impacts"]["hospital_bed_gap"] > 0


def test_bottleneck_detection():
    res = detect_resource_bottlenecks(
        incidents=[{"id": "I1", "severity": "critical", "status": "responding", "location": {"state": "Assam"}}],
        resources=[{"id": "R1", "name": "Life Jackets", "state": "Tamil Nadu", "quantity": 100, "available": 5}],
        shelters=[{"id": "S1", "name": "Barmer Camp", "capacity": 100, "occupancy": 99, "foodStock": "low", "waterStock": "critical", "location": {"state": "Rajasthan"}}],
        hospitals=[{"id": "H1", "name": "District Hosp", "state": "Assam", "availableBeds": 10, "icuBedsAvailable": 1, "oxygenStatus": "low"}],
    )
    domains = {b["domain"] for b in res["bottlenecks"]}
    assert {"resource", "geographic_gap", "shelter", "medical"}.issubset(domains)

