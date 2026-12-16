"""Domain-specific Hazard Intelligence Engines (Flood, Cyclone, Earthquake, Fire).

Note: Earthquake module performs ingestion, magnitude/depth attenuation exposure, and
infrastructure proximity analytics ONLY. It deliberately does NOT perform earthquake prediction.
"""

import math
from typing import Any


def haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    r = 6371.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2.0 * r * math.atan2(math.sqrt(a), math.sqrt(1.0 - a))


def analyze_flood_hazard(
    rainfall_24h_mm: float | None,
    river_level_m: float | None,
    danger_mark_m: float | None,
    elevation_m: float,
    population_in_basin: int,
) -> dict[str, Any]:
    missing: list[str] = []
    if rainfall_24h_mm is None:
        missing.append("rainfall_24h_mm")
    if river_level_m is None or danger_mark_m is None:
        missing.append("river_gauge_observation")

    rain_score = min(100.0, ((rainfall_24h_mm or 0.0) / 204.5) * 100.0) if rainfall_24h_mm is not None else 50.0
    if river_level_m is not None and danger_mark_m is not None:
        margin = river_level_m - danger_mark_m
        river_score = max(0.0, min(100.0, 60.0 + margin * 20.0))
    else:
        river_score = 50.0

    # Low-lying terrain (< 25m) increases inundation susceptibility
    terrain_score = max(10.0, min(100.0, 100.0 - elevation_m * 1.5))
    flood_risk_index = round(0.45 * rain_score + 0.35 * river_score + 0.20 * terrain_score, 2)

    exposed_estimate = round(population_in_basin * (flood_risk_index / 100.0) * 0.45)

    return {
        "hazard_type": "flood",
        "flood_risk_index": flood_risk_index,
        "imd_rainfall_category": (
            "Unknown" if rainfall_24h_mm is None else
            "Extremely Heavy (>=204.5mm)" if rainfall_24h_mm >= 204.5 else
            "Very Heavy (115.6-204.4mm)" if rainfall_24h_mm >= 115.6 else
            "Heavy (64.5-115.5mm)" if rainfall_24h_mm >= 64.5 else
            "Moderate/Light (<64.5mm)"
        ),
        "river_above_danger_m": None if (river_level_m is None or danger_mark_m is None) else round(river_level_m - danger_mark_m, 2),
        "terrain_susceptibility_score": round(terrain_score, 2),
        "estimated_population_exposed": exposed_estimate,
        "missing_inputs": missing,
        "disclaimer": "Heuristic flood exposure index using IMD rainfall thresholds & terrain elevation; not a 2D hydrodynamic simulation.",
    }


def analyze_cyclone_hazard(
    sustained_wind_kmh: float,
    central_pressure_hpa: float | None,
    distance_from_track_km: float,
    coastal_distance_km: float,
) -> dict[str, Any]:
    wind_score = min(100.0, (sustained_wind_kmh / 220.0) * 100.0)
    track_decay = math.exp(-distance_from_track_km / 90.0) * 100.0
    coastal_vuln = math.exp(-coastal_distance_km / 40.0) * 100.0

    cyclone_index = round(0.45 * wind_score + 0.35 * track_decay + 0.20 * coastal_vuln, 2)
    imd_class = (
        "Super Cyclonic Storm" if sustained_wind_kmh >= 222 else
        "Extremely Severe Cyclonic Storm" if sustained_wind_kmh >= 166 else
        "Very Severe Cyclonic Storm" if sustained_wind_kmh >= 118 else
        "Severe Cyclonic Storm" if sustained_wind_kmh >= 89 else
        "Cyclonic Storm" if sustained_wind_kmh >= 62 else
        "Depression / Deep Depression"
    )
    return {
        "hazard_type": "cyclone",
        "imd_classification": imd_class,
        "cyclone_exposure_index": cyclone_index,
        "track_proximity_factor": round(track_decay, 2),
        "coastal_surge_vulnerability": round(coastal_vuln, 2),
        "central_pressure_hpa": central_pressure_hpa,
    }


def analyze_earthquake_event(
    magnitude: float,
    depth_km: float,
    epicenter_lat: float,
    epicenter_lng: float,
    target_lat: float,
    target_lng: float,
) -> dict[str, Any]:
    """Post-event / real-time seismic attenuation heuristic (NO prediction)."""
    epicentral_dist_km = haversine_km(epicenter_lat, epicenter_lng, target_lat, target_lng)
    hypocentral_dist_km = math.sqrt(epicentral_dist_km ** 2 + max(1.0, depth_km) ** 2)
    # Simple GMPE-inspired attenuation proxy for triage prioritization only
    intensity_proxy = max(0.0, min(100.0, (magnitude * 15.0) - 22.0 * math.log10(hypocentral_dist_km)))
    return {
        "hazard_type": "earthquake",
        "magnitude": magnitude,
        "depth_km": depth_km,
        "epicentral_distance_km": round(epicentral_dist_km, 2),
        "hypocentral_distance_km": round(hypocentral_dist_km, 2),
        "shaking_exposure_proxy": round(intensity_proxy, 2),
        "prediction_disclaimer": "Post-event seismic exposure estimation only. Earthquake prediction is scientifically impossible and not implemented.",
    }


def analyze_fire_hotspots(
    hotspots: list[dict[str, Any]],
    cluster_radius_km: float = 10.0,
) -> dict[str, Any]:
    """Spatial clustering of NASA FIRMS thermal anomalies."""
    visited = [False] * len(hotspots)
    clusters: list[dict[str, Any]] = []

    for i, pt in enumerate(hotspots):
        if visited[i]:
            continue
        visited[i] = True
        members = [pt]
        for j in range(i + 1, len(hotspots)):
            if visited[j]:
                continue
            d = haversine_km(pt["lat"], pt["lng"], hotspots[j]["lat"], hotspots[j]["lng"])
            if d <= cluster_radius_km:
                visited[j] = True
                members.append(hotspots[j])

        avg_lat = sum(m["lat"] for m in members) / len(members)
        avg_lng = sum(m["lng"] for m in members) / len(members)
        max_frp = max((float(m.get("frp", 0.0)) for m in members), default=0.0)
        clusters.append({
            "centroid": {"lat": round(avg_lat, 4), "lng": round(avg_lng, 4)},
            "hotspot_count": len(members),
            "max_frp_mw": round(max_frp, 2),
            "severity": "critical" if len(members) >= 5 or max_frp >= 80 else "high" if len(members) >= 2 else "medium",
        })

    return {
        "hazard_type": "fire",
        "total_hotspots": len(hotspots),
        "cluster_count": len(clusters),
        "clusters": clusters,
    }

