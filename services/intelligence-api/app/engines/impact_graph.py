"""Disaster Impact Graph & Multi-Hazard Intelligence Fusion Engine.

Models cascading operational dependencies:
Hazard -> Road/Corridor -> Population Sector -> Hospital / Shelter / Resource Depot.
"""

from typing import Any

from app.engines.geospatial import min_distance_to_segment_km, point_in_polygon
from app.engines.hazards import haversine_km


def build_disaster_impact_graph(
    *,
    hazards: list[dict[str, Any]],
    shelters: list[dict[str, Any]],
    hospitals: list[dict[str, Any]],
    road_closures: list[dict[str, Any]],
    resources: list[dict[str, Any]],
) -> dict[str, Any]:
    nodes: list[dict[str, Any]] = []
    edges: list[dict[str, Any]] = []
    cascading_impacts: list[dict[str, Any]] = []

    for hz in hazards:
        nodes.append({
            "id": str(hz.get("id", "HZ-1")),
            "type": "hazard",
            "label": str(hz.get("title", hz.get("hazard_type", "Hazard"))),
            "severity": str(hz.get("severity", "high")),
            "lat": float(hz.get("lat", 0.0)),
            "lng": float(hz.get("lng", 0.0)),
        })

    for sh in shelters:
        coords = sh.get("location", {}).get("coordinates") or sh.get("coordinates") or {}
        s_lat, s_lng = float(coords.get("lat", 0.0)), float(coords.get("lng", 0.0))
        sh_id = str(sh.get("id"))
        exposed = False
        for hz in hazards:
            h_lat, h_lng = float(hz.get("lat", 0.0)), float(hz.get("lng", 0.0))
            rad = float(hz.get("radius_km", 20.0))
            d = haversine_km(h_lat, h_lng, s_lat, s_lng)
            if d <= rad:
                exposed = True
                edges.append({
                    "from": str(hz.get("id", "HZ-1")),
                    "to": sh_id,
                    "relation": "threatens_shelter",
                    "distance_km": round(d, 2),
                })
                cascading_impacts.append({
                    "node_id": sh_id,
                    "node_type": "shelter",
                    "impact": "Shelter lies inside active hazard radius; evacuation capacity at risk.",
                    "severity": "critical",
                })
        nodes.append({
            "id": sh_id,
            "type": "shelter",
            "label": str(sh.get("name")),
            "status": "at_risk" if exposed else str(sh.get("status", "active")),
            "lat": s_lat,
            "lng": s_lng,
        })

    for h in hospitals:
        coords = h.get("coordinates") or {}
        h_lat, h_lng = float(coords.get("lat", 0.0)), float(coords.get("lng", 0.0))
        h_id = str(h.get("id"))
        beds = int(h.get("availableBeds", h.get("available_beds", 0)))
        icu = int(h.get("icuBedsAvailable", h.get("icu_beds_available", 0)))
        nodes.append({
            "id": h_id,
            "type": "hospital",
            "label": str(h.get("name")),
            "status": "saturated" if beds <= 15 or icu <= 2 else "operational",
            "lat": h_lat,
            "lng": h_lng,
        })
        # Link closest shelters to hospital
        for sh in shelters:
            s_coords = sh.get("location", {}).get("coordinates") or sh.get("coordinates") or {}
            d = haversine_km(h_lat, h_lng, float(s_coords.get("lat", 0.0)), float(s_coords.get("lng", 0.0)))
            if d <= 50.0:
                blocked_by_closure = any(
                    min_distance_to_segment_km(
                        float(rc.get("lat", 0.0)),
                        float(rc.get("lng", 0.0)),
                        h_lat,
                        h_lng,
                        float(s_coords.get("lat", 0.0)),
                        float(s_coords.get("lng", 0.0)),
                    ) <= float(rc.get("radiusKm", rc.get("radius_km", 2.0)))
                    for rc in road_closures
                )
                edges.append({
                    "from": str(sh.get("id")),
                    "to": h_id,
                    "relation": "medical_referral_blocked" if blocked_by_closure else "medical_referral",
                    "distance_km": round(d, 2),
                })
                if blocked_by_closure:
                    cascading_impacts.append({
                        "node_id": f"{sh.get('id')}->{h_id}",
                        "node_type": "corridor",
                        "impact": "Active road closure intersects shelter-to-hospital medical corridor.",
                        "severity": "high",
                    })

    for rc in road_closures:
        nodes.append({
            "id": str(rc.get("id")),
            "type": "road_closure",
            "label": str(rc.get("roadName", rc.get("road_name", "Road Closure"))),
            "severity": str(rc.get("severity", "high")),
            "lat": float(rc.get("lat", 0.0)),
            "lng": float(rc.get("lng", 0.0)),
        })

    for res in resources:
        coords = res.get("coordinates")
        if coords:
            nodes.append({
                "id": str(res.get("id")),
                "type": "resource_depot",
                "label": str(res.get("name")),
                "available": int(res.get("available", 0)),
                "lat": float(coords.get("lat", 0.0)),
                "lng": float(coords.get("lng", 0.0)),
            })

    return {
        "node_count": len(nodes),
        "edge_count": len(edges),
        "nodes": nodes,
        "edges": edges,
        "cascading_impacts": cascading_impacts,
    }


def fuse_multi_hazard_observations(
    *,
    region_name: str,
    lat: float,
    lng: float,
    observations: list[dict[str, Any]],
) -> dict[str, Any]:
    """Geographically aligns multiple hazard observations into a unified multi-hazard summary."""
    aligned: list[dict[str, Any]] = []
    compound_factors: list[str] = []
    max_intensity = 0.0

    for obs in observations:
        dist = haversine_km(lat, lng, float(obs.get("lat", lat)), float(obs.get("lng", lng)))
        if dist > float(obs.get("influence_radius_km", 150.0)):
            continue
        raw_int = float(obs.get("intensity", 0.0))
        attenuated = round(raw_int * max(0.15, 1.0 - dist / 200.0), 2)
        max_intensity = max(max_intensity, attenuated)
        aligned.append({
            "source": obs.get("source", "UNKNOWN"),
            "hazard_type": obs.get("hazard_type", "other"),
            "distance_km": round(dist, 2),
            "attenuated_intensity": attenuated,
            "feed_status": obs.get("feed_status", "OFFLINE"),
        })

    hazard_types = {a["hazard_type"] for a in aligned}
    if "cyclone" in hazard_types and "flood" in hazard_types:
        compound_factors.append("Compound Coastal Hazard: Cyclone storm surge + inland flood rainfall.")
    if "earthquake" in hazard_types and "landslide" in hazard_types:
        compound_factors.append("Secondary Cascading Hazard: Seismic shaking elevates slope-failure landslide risk.")

    compound_bonus = min(15.0, max(0, len(hazard_types) - 1) * 7.5)
    fused_index = round(min(100.0, max_intensity + compound_bonus), 2) if aligned else None

    return {
        "region_name": region_name,
        "coordinates": {"lat": lat, "lng": lng},
        "aligned_observations": aligned,
        "active_hazard_count": len(aligned),
        "compound_factors": compound_factors,
        "fused_multi_hazard_index": fused_index,
        "status": "NO_OBSERVATIONS" if not aligned else "FUSED",
    }

