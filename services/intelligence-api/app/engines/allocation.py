"""Multi-Criteria Decision Analysis (MCDA) Shelter & Medical Facility Allocation Engine.

Research inspiration:
- Multi-criteria decision analysis (weighted linear combination / TOPSIS-inspired normalization)
  for emergency shelter siting and evacuation demand assignment.
"""

from typing import Any

from app.engines.geospatial import point_in_polygon
from app.engines.hazards import haversine_km


MCDA_WEIGHTS = {
    "capacity_headroom": 0.28,
    "travel_proximity": 0.24,
    "hazard_safety": 0.24,
    "medical_proximity": 0.14,
    "accessibility_supplies": 0.10,
}

STOCK_SCORE = {"adequate": 1.0, "low": 0.55, "critical": 0.2, "none": 0.0}


def allocate_shelters_mcda(
    *,
    origin_lat: float,
    origin_lng: float,
    evacuee_demand: int,
    shelters: list[dict[str, Any]],
    hospitals: list[dict[str, Any]],
    hazard_zones: list[dict[str, Any]],
) -> dict[str, Any]:
    candidates: list[dict[str, Any]] = []
    rejected: list[dict[str, Any]] = []
    total_available_capacity = 0

    for sh in shelters:
        sh_status = str(sh.get("status", "active")).lower()
        capacity = int(sh.get("capacity", 0))
        occupancy = int(sh.get("occupancy", 0))
        remaining = max(0, capacity - occupancy)

        if sh_status in ("closed", "full") or remaining <= 0:
            rejected.append({
                "id": sh.get("id"),
                "name": sh.get("name"),
                "reason": f"Shelter status is '{sh_status}' with {remaining} remaining spaces.",
            })
            continue

        total_available_capacity += remaining
        coords = sh.get("location", {}).get("coordinates") or sh.get("coordinates") or {}
        s_lat = float(coords.get("lat", 0.0))
        s_lng = float(coords.get("lng", 0.0))

        dist_km = haversine_km(origin_lat, origin_lng, s_lat, s_lng)
        est_travel_min = round((dist_km * 1.25 / 40.0) * 60.0, 1)

        # Criterion 1: Capacity headroom against demand (0-100)
        cap_ratio = min(1.0, remaining / max(1, evacuee_demand))
        cap_score = round(cap_ratio * 100.0, 2)

        # Criterion 2: Travel proximity (0-100, decays over 80 km)
        prox_score = round(max(0.0, 100.0 - (dist_km / 80.0) * 100.0), 2)

        # Criterion 3: Hazard exposure safety (100 = well outside hazard zones, 0 = inside active zone)
        hazard_safety = 100.0
        hazard_notes: list[str] = []
        for hz in hazard_zones:
            if hz.get("polygon"):
                poly = [(float(p[0]), float(p[1])) for p in hz["polygon"]]
                if point_in_polygon(s_lat, s_lng, poly):
                    hazard_safety = min(hazard_safety, 10.0)
                    hazard_notes.append(f"Inside hazard zone: {hz.get('name', 'Hazard')}")
            elif "lat" in hz and "lng" in hz:
                hz_dist = haversine_km(s_lat, s_lng, float(hz["lat"]), float(hz["lng"]))
                hz_rad = float(hz.get("radius_km", 10.0))
                if hz_dist <= hz_rad:
                    hazard_safety = min(hazard_safety, 15.0)
                    hazard_notes.append(f"Within {hz_rad}km hazard buffer ({hz_dist:.1f}km away)")
                elif hz_dist <= hz_rad * 2.0:
                    hazard_safety = min(hazard_safety, 65.0)

        # Criterion 4: Medical support & nearest operational hospital with beds
        nearest_hosp = None
        nearest_hosp_km = 999.0
        for h in hospitals:
            if str(h.get("status", "operational")) == "offline":
                continue
            h_coords = h.get("coordinates") or {}
            hd = haversine_km(s_lat, s_lng, float(h_coords.get("lat", 0.0)), float(h_coords.get("lng", 0.0)))
            if hd < nearest_hosp_km:
                nearest_hosp_km = hd
                nearest_hosp = h

        med_base = 35.0 if sh.get("medicalSupport") or sh.get("medical_support") else 10.0
        hosp_bonus = max(0.0, 65.0 - (nearest_hosp_km / 50.0) * 65.0) if nearest_hosp else 0.0
        med_score = round(min(100.0, med_base + hosp_bonus), 2)

        # Criterion 5: Accessibility & relief supplies
        acc = float(sh.get("accessibilityScore", sh.get("accessibility_score", 0.75)))
        food = STOCK_SCORE.get(str(sh.get("foodStock", sh.get("food_stock", "adequate"))).lower(), 0.5)
        water = STOCK_SCORE.get(str(sh.get("waterStock", sh.get("water_stock", "adequate"))).lower(), 0.5)
        supply_score = round(((0.4 * acc) + (0.3 * food) + (0.3 * water)) * 100.0, 2)

        mcda_score = round(
            MCDA_WEIGHTS["capacity_headroom"] * cap_score
            + MCDA_WEIGHTS["travel_proximity"] * prox_score
            + MCDA_WEIGHTS["hazard_safety"] * hazard_safety
            + MCDA_WEIGHTS["medical_proximity"] * med_score
            + MCDA_WEIGHTS["accessibility_supplies"] * supply_score,
            2,
        )

        candidates.append({
            "shelter_id": sh.get("id"),
            "name": sh.get("name"),
            "mcda_score": mcda_score,
            "remaining_capacity": remaining,
            "capacity": capacity,
            "occupancy": occupancy,
            "distance_km": round(dist_km, 2),
            "estimated_travel_min": est_travel_min,
            "nearest_hospital": (
                {
                    "id": nearest_hosp.get("id"),
                    "name": nearest_hosp.get("name"),
                    "distance_km": round(nearest_hosp_km, 2),
                    "available_beds": nearest_hosp.get("availableBeds", nearest_hosp.get("available_beds", 0)),
                }
                if nearest_hosp
                else None
            ),
            "hazard_notes": hazard_notes,
            "criteria_breakdown": {
                "capacity_headroom": cap_score,
                "travel_proximity": prox_score,
                "hazard_safety": round(hazard_safety, 2),
                "medical_proximity": med_score,
                "accessibility_supplies": supply_score,
            },
            "coordinates": {"lat": s_lat, "lng": s_lng},
        })

    candidates.sort(key=lambda c: c["mcda_score"], reverse=True)

    # Greedy allocation plan across top-ranked shelters until evacuee_demand is met
    remaining_demand = evacuee_demand
    allocation_plan: list[dict[str, Any]] = []
    for c in candidates:
        if remaining_demand <= 0:
            break
        assign = min(remaining_demand, c["remaining_capacity"])
        remaining_demand -= assign
        allocation_plan.append({
            "shelter_id": c["shelter_id"],
            "shelter_name": c["name"],
            "assigned_evacuees": assign,
            "mcda_score": c["mcda_score"],
            "distance_km": c["distance_km"],
        })

    return {
        "evacuee_demand": evacuee_demand,
        "total_available_capacity": total_available_capacity,
        "capacity_deficit": max(0, evacuee_demand - total_available_capacity),
        "sufficient_capacity": total_available_capacity >= evacuee_demand,
        "ranked_shelters": candidates,
        "allocation_plan": allocation_plan,
        "rejected_shelters": rejected,
        "methodology": "Weighted Multi-Criteria Decision Analysis (MCDA) over capacity headroom, proximity, hazard exposure, medical access, and supply/accessibility readiness.",
    }

