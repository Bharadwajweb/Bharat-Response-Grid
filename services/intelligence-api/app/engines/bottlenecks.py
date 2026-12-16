"""Resource & Medical Bottleneck Detection Engine."""

from typing import Any


def detect_resource_bottlenecks(
    *,
    incidents: list[dict[str, Any]],
    resources: list[dict[str, Any]],
    shelters: list[dict[str, Any]],
    hospitals: list[dict[str, Any]],
) -> dict[str, Any]:
    bottlenecks: list[dict[str, Any]] = []

    # 1. Resource stock depletion (< 25% available)
    for r in resources:
        qty = max(1, int(r.get("quantity", 1)))
        avail = int(r.get("available", 0))
        ratio = avail / qty
        if ratio <= 0.25:
            bottlenecks.append({
                "domain": "resource",
                "id": r.get("id"),
                "name": r.get("name"),
                "state": r.get("state"),
                "severity": "critical" if ratio <= 0.10 else "high",
                "metric": f"{avail}/{qty} remaining ({round(ratio * 100)}%)",
                "recommendation": f"Reallocate {r.get('name')} from national/adjacent state reserve to {r.get('state')}.",
            })

    # 2. Geographic gap: states with critical/high active incidents lacking available medical/rescue resources
    active_states = {
        str(inc.get("location", {}).get("state", ""))
        for inc in incidents
        if str(inc.get("status", "")) != "resolved" and str(inc.get("severity", "")) in ("critical", "high")
    }
    resource_states = {str(r.get("state", "")) for r in resources if int(r.get("available", 0)) > 0}
    for st in sorted(active_states):
        if st and st not in resource_states and "National" not in resource_states:
            bottlenecks.append({
                "domain": "geographic_gap",
                "id": f"GAP-{st.upper()[:4]}",
                "name": f"Zero Pre-Positioned State Stock in {st}",
                "state": st,
                "severity": "high",
                "metric": "0 active state depot units available",
                "recommendation": f"Dispatch mobile logistics convoy from nearest National Warehouse to {st}.",
            })

    # 3. Shelter food/water/occupancy bottlenecks
    for s in shelters:
        cap = max(1, int(s.get("capacity", 1)))
        occ = int(s.get("occupancy", 0))
        occ_pct = occ / cap
        food = str(s.get("foodStock", s.get("food_stock", "adequate"))).lower()
        water = str(s.get("waterStock", s.get("water_stock", "adequate"))).lower()
        if occ_pct >= 0.90 or food in ("critical", "none") or water in ("critical", "none"):
            bottlenecks.append({
                "domain": "shelter",
                "id": s.get("id"),
                "name": s.get("name"),
                "state": s.get("location", {}).get("state", ""),
                "severity": "critical" if (food == "critical" or water == "critical" or occ_pct >= 0.98) else "high",
                "metric": f"Occupancy {round(occ_pct * 100)}% | Food={food} | Water={water}",
                "recommendation": "Open standby relief camp and dispatch emergency water/ration convoy.",
            })

    # 4. Hospital bed & ICU saturation
    for h in hospitals:
        avail_beds = int(h.get("availableBeds", h.get("available_beds", 0)))
        icu = int(h.get("icuBedsAvailable", h.get("icu_beds_available", 0)))
        oxy = str(h.get("oxygenStatus", h.get("oxygen_status", "adequate"))).lower()
        if avail_beds <= 25 or icu <= 4 or oxy in ("low", "critical"):
            bottlenecks.append({
                "domain": "medical",
                "id": h.get("id"),
                "name": h.get("name"),
                "state": h.get("state", ""),
                "severity": "critical" if (icu <= 2 or oxy == "critical") else "high",
                "metric": f"Beds={avail_beds}, ICU={icu}, O2={oxy}",
                "recommendation": "Trigger inter-district trauma diversion and deploy mobile medical unit.",
            })

    return {
        "bottleneck_count": len(bottlenecks),
        "critical_count": sum(1 for b in bottlenecks if b["severity"] == "critical"),
        "bottlenecks": bottlenecks,
    }

