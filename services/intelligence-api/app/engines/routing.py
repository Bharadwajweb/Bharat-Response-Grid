"""Road-network Evacuation Routing Engine (OSRM + A* hazard-aware corridor fallback).

CRITICAL SAFETY POLICY:
- Evacuation routes MUST be labeled `UNVERIFIED` unless road conditions, closures, and
  active hazard avoidance checks have been explicitly evaluated and passed.
- Never present an unverified or fallback route as a guaranteed safe emergency corridor.
"""

import heapq
import math
from typing import Any

import httpx

from app.config import settings
from app.engines.geospatial import min_distance_to_segment_km, point_in_polygon
from app.engines.hazards import haversine_km


# Strategic Indian National Highway & Coastal Evacuation Graph (fallback when OSRM is unreachable)
HIGHWAY_NODES: dict[str, tuple[float, float]] = {
    "VIZAG": (17.6868, 83.2185),
    "ANAKAPALLE": (17.6913, 83.0039),
    "RAJAMAHENDRAVARAM": (17.0005, 81.8040),
    "VIJAYAWADA": (16.5062, 80.6480),
    "GUNTUR": (16.3067, 80.4365),
    "BAPATLA": (15.9044, 80.4675),
    "ONGOLE": (15.5057, 80.0499),
    "NELLORE": (14.4426, 79.9865),
    "TIRUPATI": (13.6288, 79.4192),
    "CHENNAI": (13.0827, 80.2707),
    "ADYAR": (13.0012, 80.2560),
    "KANCHIPURAM": (12.8342, 79.7036),
    "BENGALURU": (12.9716, 77.5946),
    "HYDERABAD": (17.3850, 78.4867),
    "BHUBANESWAR": (20.2961, 85.8245),
    "CUTTACK": (20.4625, 85.8830),
    "PURI": (19.8135, 85.8312),
    "KOLKATA": (22.5726, 88.3639),
    "MUMBAI": (19.0760, 72.8777),
    "PUNE": (18.5204, 73.8567),
    "SURAT": (21.1702, 72.8311),
    "DELHI": (28.6139, 77.2090),
    "CHANDIGARH": (30.7333, 76.7794),
    "MANDI": (31.7080, 76.9318),
    "KULLU": (31.9579, 77.1095),
    "GUWAHATI": (26.1445, 91.7362),
    "PATNA": (25.5941, 85.1376),
}

HIGHWAY_EDGES: list[tuple[str, str]] = [
    ("VIZAG", "ANAKAPALLE"),
    ("ANAKAPALLE", "RAJAMAHENDRAVARAM"),
    ("RAJAMAHENDRAVARAM", "VIJAYAWADA"),
    ("VIJAYAWADA", "GUNTUR"),
    ("GUNTUR", "BAPATLA"),
    ("BAPATLA", "ONGOLE"),
    ("GUNTUR", "ONGOLE"),
    ("ONGOLE", "NELLORE"),
    ("NELLORE", "TIRUPATI"),
    ("NELLORE", "CHENNAI"),
    ("TIRUPATI", "CHENNAI"),
    ("TIRUPATI", "BENGALURU"),
    ("CHENNAI", "ADYAR"),
    ("CHENNAI", "KANCHIPURAM"),
    ("KANCHIPURAM", "BENGALURU"),
    ("VIJAYAWADA", "HYDERABAD"),
    ("HYDERABAD", "BENGALURU"),
    ("VIZAG", "BHUBANESWAR"),
    ("BHUBANESWAR", "PURI"),
    ("BHUBANESWAR", "CUTTACK"),
    ("CUTTACK", "KOLKATA"),
    ("MUMBAI", "PUNE"),
    ("MUMBAI", "SURAT"),
    ("PUNE", "HYDERABAD"),
    ("DELHI", "CHANDIGARH"),
    ("CHANDIGARH", "MANDI"),
    ("MANDI", "KULLU"),
    ("PATNA", "KOLKATA"),
    ("PATNA", "GUWAHATI"),
]


def _segment_blocked(
    a: tuple[float, float],
    b: tuple[float, float],
    road_closures: list[dict[str, Any]],
    hazard_zones: list[dict[str, Any]],
) -> tuple[bool, list[str]]:
    reasons: list[str] = []
    for cl in road_closures:
        c_lat = float(cl.get("lat", 0.0))
        c_lng = float(cl.get("lng", 0.0))
        buf = float(cl.get("radius_km", 2.0))
        if min_distance_to_segment_km(c_lat, c_lng, a[0], a[1], b[0], b[1]) <= buf:
            reasons.append(f"Road closure: {cl.get('road_name', 'Blocked segment')}")

    for hz in hazard_zones:
        if hz.get("polygon"):
            poly = [(float(pt[0]), float(pt[1])) for pt in hz["polygon"]]
            mid_lat, mid_lng = (a[0] + b[0]) / 2.0, (a[1] + b[1]) / 2.0
            if point_in_polygon(a[0], a[1], poly) or point_in_polygon(b[0], b[1], poly) or point_in_polygon(mid_lat, mid_lng, poly):
                reasons.append(f"Active hazard geofence: {hz.get('name', 'Hazard Zone')}")
        elif "lat" in hz and "lng" in hz:
            h_lat, h_lng = float(hz["lat"]), float(hz["lng"])
            h_rad = float(hz.get("radius_km", 5.0))
            if min_distance_to_segment_km(h_lat, h_lng, a[0], a[1], b[0], b[1]) <= h_rad:
                reasons.append(f"Hazard buffer ({h_rad}km): {hz.get('name', 'Hazard Zone')}")
    return len(reasons) > 0, reasons


def astar_highway_route(
    origin: tuple[float, float],
    destination: tuple[float, float],
    road_closures: list[dict[str, Any]],
    hazard_zones: list[dict[str, Any]],
) -> dict[str, Any]:
    """Hazard-aware A* shortest-path routing over strategic Indian highway graph."""
    nodes = dict(HIGHWAY_NODES)
    nodes["__ORIGIN__"] = origin
    nodes["__DEST__"] = destination

    adj: dict[str, list[tuple[str, float]]] = {k: [] for k in nodes}

    def add_edge(u: str, v: str) -> None:
        blocked, _ = _segment_blocked(nodes[u], nodes[v], road_closures, hazard_zones)
        if blocked:
            return
        dist = haversine_km(nodes[u][0], nodes[u][1], nodes[v][0], nodes[v][1]) * 1.18  # road sinuosity factor
        adj[u].append((v, dist))
        adj[v].append((u, dist))

    for u, v in HIGHWAY_EDGES:
        add_edge(u, v)

    # Connect origin & destination to 3 nearest strategic highway nodes
    base_keys = list(HIGHWAY_NODES.keys())
    for endpoint in ("__ORIGIN__", "__DEST__"):
        nearest = sorted(
            base_keys,
            key=lambda k: haversine_km(nodes[endpoint][0], nodes[endpoint][1], nodes[k][0], nodes[k][1]),
        )[:3]
        for n_key in nearest:
            add_edge(endpoint, n_key)

    # Direct hop if close (< 45 km) and unblocked
    if haversine_km(origin[0], origin[1], destination[0], destination[1]) < 45.0:
        add_edge("__ORIGIN__", "__DEST__")

    # A* search
    open_heap: list[tuple[float, float, str]] = [(0.0, 0.0, "__ORIGIN__")]
    g_score: dict[str, float] = {"__ORIGIN__": 0.0}
    came_from: dict[str, str] = {}
    closed: set[str] = set()

    while open_heap:
        _, cur_g, current = heapq.heappop(open_heap)
        if current == "__DEST__":
            path_keys = [current]
            while current in came_from:
                current = came_from[current]
                path_keys.append(current)
            path_keys.reverse()
            coords = [[round(nodes[k][0], 5), round(nodes[k][1], 5)] for k in path_keys]
            return {
                "found": True,
                "distance_km": round(cur_g, 2),
                "duration_min": round((cur_g / 45.0) * 60.0, 1),
                "coordinates": coords,
                "waypoints": path_keys,
            }
        if current in closed:
            continue
        closed.add(current)

        for nxt, weight in adj[current]:
            if nxt in closed:
                continue
            tentative = cur_g + weight
            if tentative < g_score.get(nxt, math.inf):
                g_score[nxt] = tentative
                came_from[nxt] = current
                h = haversine_km(nodes[nxt][0], nodes[nxt][1], destination[0], destination[1])
                heapq.heappush(open_heap, (tentative + h, tentative, nxt))

    return {
        "found": False,
        "distance_km": None,
        "duration_min": None,
        "coordinates": [],
        "waypoints": [],
    }


def inspect_route_hazards(
    coordinates: list[list[float]],
    road_closures: list[dict[str, Any]],
    hazard_zones: list[dict[str, Any]],
) -> list[str]:
    conflicts: list[str] = []
    for idx in range(len(coordinates) - 1):
        a = (coordinates[idx][0], coordinates[idx][1])
        b = (coordinates[idx + 1][0], coordinates[idx + 1][1])
        blocked, reasons = _segment_blocked(a, b, road_closures, hazard_zones)
        if blocked:
            for r in reasons:
                if r not in conflicts:
                    conflicts.append(r)
    return conflicts


async def compute_evacuation_route(
    *,
    origin_lat: float,
    origin_lng: float,
    dest_lat: float,
    dest_lng: float,
    road_closures: list[dict[str, Any]],
    hazard_zones: list[dict[str, Any]],
    road_conditions_verified: bool = False,
    transport: httpx.AsyncBaseTransport | None = None,
) -> dict[str, Any]:
    """Compute road-network evacuation route via OSRM, checking closures/hazards and falling back to A*."""
    osrm_url = (
        f"{settings.osrm_base_url.rstrip('/')}/route/v1/driving/"
        f"{origin_lng},{origin_lat};{dest_lng},{dest_lat}?overview=full&geometries=geojson"
    )

    osrm_coords: list[list[float]] = []
    distance_km: float | None = None
    duration_min: float | None = None
    engine_used = "osrm"
    osrm_error: str | None = None

    try:
        async with httpx.AsyncClient(timeout=settings.http_timeout_seconds, transport=transport) as client:
            resp = await client.get(osrm_url)
            resp.raise_for_status()
            payload = resp.json()
        routes = payload.get("routes") or []
        if not routes:
            raise ValueError("OSRM returned no routes")
        best = routes[0]
        raw_coords = best.get("geometry", {}).get("coordinates") or []
        # OSRM GeoJSON is [lng, lat] -> convert to [lat, lng]
        osrm_coords = [[float(c[1]), float(c[0])] for c in raw_coords if len(c) >= 2]
        distance_km = round(float(best.get("distance", 0.0)) / 1000.0, 2)
        duration_min = round(float(best.get("duration", 0.0)) / 60.0, 1)
    except (httpx.HTTPError, ValueError, KeyError) as exc:
        osrm_error = str(exc)
        engine_used = "astar_fallback"

    if engine_used == "osrm":
        conflicts = inspect_route_hazards(osrm_coords, road_closures, hazard_zones)
        if conflicts:
            # OSRM route crosses a blocked road or hazard zone — try hazard-avoiding A* corridor
            astar_res = astar_highway_route(
                (origin_lat, origin_lng),
                (dest_lat, dest_lng),
                road_closures,
                hazard_zones,
            )
            if astar_res["found"]:
                return {
                    "engine": "astar_hazard_avoidance",
                    "route_verification_status": "UNVERIFIED",
                    "warning": (
                        "UNVERIFIED ROUTE: Primary OSRM route intersected reported hazard/closure "
                        f"({'; '.join(conflicts)}). Showing macro A* detour; verify local road passability before dispatch."
                    ),
                    "distance_km": astar_res["distance_km"],
                    "duration_min": astar_res["duration_min"],
                    "coordinates": astar_res["coordinates"],
                    "hazard_conflicts": conflicts,
                    "road_conditions_verified": False,
                }
            return {
                "engine": "osrm",
                "route_verification_status": "UNVERIFIED",
                "warning": (
                    "UNVERIFIED & HAZARD-CONFLICTED ROUTE: Route passes near active closures/hazards "
                    f"({'; '.join(conflicts)}). Do not treat as a safe evacuation route."
                ),
                "distance_km": distance_km,
                "duration_min": duration_min,
                "coordinates": osrm_coords,
                "hazard_conflicts": conflicts,
                "road_conditions_verified": False,
            }

        is_verified = bool(road_conditions_verified and len(conflicts) == 0)
        return {
            "engine": "osrm",
            "route_verification_status": "VERIFIED_SAFE" if is_verified else "UNVERIFIED",
            "warning": (
                None
                if is_verified
                else "UNVERIFIED ROUTE: Road-network geometry retrieved via OSRM, but live field road conditions and dynamic hazards have not been verified."
            ),
            "distance_km": distance_km,
            "duration_min": duration_min,
            "coordinates": osrm_coords,
            "hazard_conflicts": [],
            "road_conditions_verified": is_verified,
        }

    # OSRM unreachable -> A* fallback (NEVER labeled verified)
    astar_res = astar_highway_route(
        (origin_lat, origin_lng),
        (dest_lat, dest_lng),
        road_closures,
        hazard_zones,
    )
    return {
        "engine": "astar_fallback",
        "route_verification_status": "UNVERIFIED",
        "warning": (
            f"UNVERIFIED ROUTE (OSRM offline: {osrm_error}): Computed over macro highway graph. "
            "Local road conditions and hazard avoidance are NOT verified."
        ),
        "distance_km": astar_res["distance_km"],
        "duration_min": astar_res["duration_min"],
        "coordinates": astar_res["coordinates"],
        "hazard_conflicts": [],
        "road_conditions_verified": False,
        "route_found": astar_res["found"],
    }

