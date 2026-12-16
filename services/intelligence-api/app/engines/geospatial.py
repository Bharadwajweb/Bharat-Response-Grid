"""Geospatial operations: point-in-polygon geofencing, spatial clustering, and PostGIS query templates."""

import math
from typing import Any

from app.engines.hazards import haversine_km


def point_in_polygon(lat: float, lng: float, polygon: list[tuple[float, float]]) -> bool:
    """Ray-casting point-in-polygon check for (lat, lng) coordinates."""
    if len(polygon) < 3:
        return False
    inside = False
    j = len(polygon) - 1
    for i in range(len(polygon)):
        yi, xi = polygon[i]
        yj, xj = polygon[j]
        intersects = ((yi > lat) != (yj > lat)) and (
            lng < (xj - xi) * (lat - yi) / ((yj - yi) if abs(yj - yi) > 1e-12 else 1e-12) + xi
        )
        if intersects:
            inside = not inside
        j = i
    return inside


def cluster_spatial_points(
    points: list[dict[str, Any]],
    radius_km: float = 25.0,
) -> list[dict[str, Any]]:
    """DBSCAN-inspired density/radius spatial clustering over point features."""
    visited = [False] * len(points)
    clusters: list[dict[str, Any]] = []

    for i, p in enumerate(points):
        if visited[i]:
            continue
        visited[i] = True
        group = [p]
        queue = [p]
        while queue:
            cur = queue.pop(0)
            for j, cand in enumerate(points):
                if visited[j]:
                    continue
                if haversine_km(cur["lat"], cur["lng"], cand["lat"], cand["lng"]) <= radius_km:
                    visited[j] = True
                    group.append(cand)
                    queue.append(cand)

        centroid_lat = sum(g["lat"] for g in group) / len(group)
        centroid_lng = sum(g["lng"] for g in group) / len(group)
        clusters.append({
            "cluster_id": f"CLU-{len(clusters) + 1:03d}",
            "centroid": {"lat": round(centroid_lat, 5), "lng": round(centroid_lng, 5)},
            "count": len(group),
            "member_ids": [g.get("id") for g in group],
            "max_severity": _highest_severity([str(g.get("severity", "low")) for g in group]),
            "radius_km": round(
                max((haversine_km(centroid_lat, centroid_lng, g["lat"], g["lng"]) for g in group), default=0.0),
                2,
            ),
        })
    return clusters


def _highest_severity(sevs: list[str]) -> str:
    order = {"critical": 4, "high": 3, "medium": 2, "low": 1}
    best = "low"
    best_rank = 0
    for s in sevs:
        r = order.get(s.lower(), 1)
        if r > best_rank:
            best_rank = r
            best = s.lower()
    return best


def min_distance_to_segment_km(
    p_lat: float,
    p_lng: float,
    a_lat: float,
    a_lng: float,
    b_lat: float,
    b_lng: float,
) -> float:
    """Approximate minimum distance in km from point P to segment AB using local equirectangular projection."""
    cos_lat = math.cos(math.radians((a_lat + b_lat + p_lat) / 3.0))
    kx = 111.32 * cos_lat
    ky = 110.57
    ax, ay = a_lng * kx, a_lat * ky
    bx, by = b_lng * kx, b_lat * ky
    px, py = p_lng * kx, p_lat * ky

    dx, dy = bx - ax, by - ay
    seg_len_sq = dx * dx + dy * dy
    if seg_len_sq < 1e-9:
        return math.hypot(px - ax, py - ay)
    t = max(0.0, min(1.0, ((px - ax) * dx + (py - ay) * dy) / seg_len_sq))
    proj_x, proj_y = ax + t * dx, ay + t * dy
    return math.hypot(px - proj_x, py - proj_y)


# Reference PostGIS spatial query templates executed when PostgreSQL/PostGIS is attached
POSTGIS_QUERIES = {
    "nearby_shelters": """
        SELECT id, name, capacity, occupancy,
               ST_Distance(geom, ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography) / 1000.0 AS distance_km
        FROM shelters
        WHERE status = 'active'
          AND ST_DWithin(geom, ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography, $3 * 1000.0)
        ORDER BY distance_km ASC;
    """,
    "point_in_geofences": """
        SELECT id, name, hazard_type, severity
        FROM geofences
        WHERE active = TRUE
          AND (expires_at IS NULL OR expires_at > NOW())
          AND ST_Covers(area_geom, ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography);
    """,
}

