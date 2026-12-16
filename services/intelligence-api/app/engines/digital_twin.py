"""Digital Twin Disaster Scenario Simulation Engine.

All outputs are explicitly labeled SIMULATED and rely on transparent mathematical heuristics
for preparedness planning — never presented as live telemetry or scientifically validated forecasts.
"""

import math
from typing import Any


SEVERITY_MULT = {
    "critical": 1.45,
    "high": 1.18,
    "medium": 0.90,
    "low": 0.60,
}


def run_digital_twin_simulation(
    *,
    disaster_type: str,
    lat: float,
    lng: float,
    severity: str,
    radius_km: float,
    population_exposure: int,
    available_shelter_capacity: int = 3000,
    available_hospital_beds: int = 500,
    road_closure_ratio: float = 0.15,
) -> dict[str, Any]:
    mult = SEVERITY_MULT.get(severity.lower(), 1.0)
    area_km2 = round(math.pi * radius_km * radius_km, 1)

    evacuation_fraction = min(0.85, 0.25 * mult)
    estimated_evacuees = round(population_exposure * evacuation_fraction)
    shelter_capacity_gap = max(0, estimated_evacuees - available_shelter_capacity)

    casualty_care_demand = round(population_exposure * 0.004 * mult)
    hospital_bed_gap = max(0, casualty_care_demand - available_hospital_beds)

    evacuation_speed_factor = max(0.35, 1.0 - road_closure_ratio)
    est_evacuation_hours = round((radius_km / (12.0 * evacuation_speed_factor)) * mult, 1)

    return {
        "simulation_mode": "SIMULATED",
        "disclaimer": "SIMULATED DIGITAL TWIN OUTPUT: Mathematical scenario estimate for preparedness drills; not a live observation or validated physical forecast.",
        "inputs": {
            "disaster_type": disaster_type,
            "epicenter": {"lat": lat, "lng": lng},
            "severity": severity,
            "radius_km": radius_km,
            "population_exposure": population_exposure,
            "road_closure_ratio": road_closure_ratio,
        },
        "projected_impacts": {
            "affected_area_km2": area_km2,
            "estimated_evacuees": estimated_evacuees,
            "shelter_capacity_gap": shelter_capacity_gap,
            "medical_surge_beds_needed": casualty_care_demand,
            "hospital_bed_gap": hospital_bed_gap,
            "estimated_evacuation_window_hours": est_evacuation_hours,
        },
        "resource_requirements": [
            {"category": "NDRF/SDRF Rescue Teams", "quantity": max(2, round(estimated_evacuees / 4500))},
            {"category": "Emergency Medical Kits", "quantity": round(estimated_evacuees * 0.12)},
            {"category": "Potable Water (Liters/day)", "quantity": estimated_evacuees * 5},
            {
                "category": "Rescue Boats" if disaster_type in ("flood", "cyclone", "tsunami") else "Heavy Debris Units",
                "quantity": max(4, round(estimated_evacuees / 3500)),
            },
        ],
        "operational_phases": [
            {"phase": "T+0 to 1h", "objective": "CAP 1.2 Alert Broadcast & EOC Activation", "hours": 1},
            {"phase": "T+1 to 6h", "objective": "Priority Corridor Evacuation & Road Clearance", "hours": max(2, round(est_evacuation_hours))},
            {"phase": "T+6 to 24h", "objective": "Search & Rescue, Trauma Triage, Shelter Stabilization", "hours": 18},
            {"phase": "T+24 to 72h", "objective": "Relief Replenishment & Infrastructure Restoration", "hours": 48},
        ],
    }

