"""Phase 2 tests: GIS clustering, geofencing, OSRM/A* unverified route safety, and MCDA shelter allocation."""

import httpx
import pytest

from app.engines.allocation import allocate_shelters_mcda
from app.engines.geospatial import cluster_spatial_points, point_in_polygon
from app.engines.routing import astar_highway_route, compute_evacuation_route


def test_geofence_point_in_polygon_and_clustering():
    poly = [(12.9, 80.1), (13.2, 80.1), (13.2, 80.35), (12.9, 80.35)]
    assert point_in_polygon(13.05, 80.22, poly) is True
    assert point_in_polygon(17.68, 83.21, poly) is False

    clusters = cluster_spatial_points(
        [
            {"id": "I1", "lat": 13.01, "lng": 80.22, "severity": "critical"},
            {"id": "I2", "lat": 13.05, "lng": 80.25, "severity": "high"},
            {"id": "I3", "lat": 17.68, "lng": 83.21, "severity": "medium"},
        ],
        radius_km=25.0,
    )
    assert len(clusters) == 2
    assert clusters[0]["count"] == 2
    assert clusters[0]["max_severity"] == "critical"


@pytest.mark.asyncio
async def test_unverified_route_label_and_osrm_fallback():
    osrm_ok = {
        "routes": [
            {
                "distance": 14500.0,
                "duration": 1200.0,
                "geometry": {"coordinates": [[80.2206, 13.0067], [80.2560, 13.0012]]},
            }
        ]
    }
    ok_transport = httpx.MockTransport(lambda req: httpx.Response(200, json=osrm_ok))
    unverified_res = await compute_evacuation_route(
        origin_lat=13.0067,
        origin_lng=80.2206,
        dest_lat=13.0012,
        dest_lng=80.2560,
        road_closures=[],
        hazard_zones=[],
        road_conditions_verified=False,
        transport=ok_transport,
    )
    assert unverified_res["route_verification_status"] == "UNVERIFIED"
    assert "UNVERIFIED" in unverified_res["warning"]

    # OSRM unreachable -> A* fallback MUST be marked UNVERIFIED
    fail_transport = httpx.MockTransport(lambda req: httpx.Response(503))
    fallback_res = await compute_evacuation_route(
        origin_lat=17.6868,
        origin_lng=83.2185,
        dest_lat=16.5062,
        dest_lng=80.6480,
        road_closures=[],
        hazard_zones=[],
        road_conditions_verified=True,
        transport=fail_transport,
    )
    assert fallback_res["engine"] == "astar_fallback"
    assert fallback_res["route_verification_status"] == "UNVERIFIED"
    assert len(fallback_res["coordinates"]) >= 2


def test_astar_avoids_closed_corridor():
    # Block Rajamahendravaram along coastal NH16 -> route between Vizag and Guntur must stay valid or detour
    res = astar_highway_route(
        origin=(17.6868, 83.2185),
        destination=(15.5057, 80.0499),
        road_closures=[{"road_name": "Bapatla Coastal Road", "lat": 15.9044, "lng": 80.4675, "radius_km": 12.0}],
        hazard_zones=[],
    )
    assert res["found"] is True
    assert "BAPATLA" not in res["waypoints"]


def test_mcda_shelter_allocation_and_insufficient_capacity():
    shelters = [
        {
            "id": "SH-FULL",
            "name": "Full Camp",
            "status": "full",
            "capacity": 400,
            "occupancy": 400,
            "location": {"coordinates": {"lat": 13.02, "lng": 80.22}},
        },
        {
            "id": "SH-GOOD",
            "name": "Adyar Safe School",
            "status": "active",
            "capacity": 1000,
            "occupancy": 200,
            "medicalSupport": True,
            "accessibilityScore": 0.9,
            "foodStock": "adequate",
            "waterStock": "adequate",
            "location": {"coordinates": {"lat": 13.001, "lng": 80.256}},
        },
    ]
    hospitals = [
        {"id": "H1", "name": "RGGGH", "status": "operational", "availableBeds": 200, "coordinates": {"lat": 13.08, "lng": 80.27}}
    ]
    res = allocate_shelters_mcda(
        origin_lat=13.006,
        origin_lng=80.22,
        evacuee_demand=1200,
        shelters=shelters,
        hospitals=hospitals,
        hazard_zones=[],
    )
    assert res["sufficient_capacity"] is False
    assert res["capacity_deficit"] == 400
    assert len(res["rejected_shelters"]) == 1
    assert res["ranked_shelters"][0]["shelter_id"] == "SH-GOOD"

