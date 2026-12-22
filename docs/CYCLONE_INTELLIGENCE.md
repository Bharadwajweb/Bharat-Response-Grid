# Cyclone Intelligence Module

Explainable coastal cyclone-exposure screening for India's basins, built on live GDACS track, wind-swath and forecast-cone geometry with Census 2011 coastal district populations. **Planning-grade screening only** — not an IMD cyclone warning, storm-surge forecast or evacuation order.

## Components

| Layer | Files |
| --- | --- |
| Types | `src/types/cyclone.ts` |
| Reference data | `src/data/cycloneCoast.ts` (60 curated coastal hubs, district mapping and Census 2011 district populations, transparent vulnerability heuristic) |
| Feed adapter | `src/server/services/feeds/gdacs.ts` (GDACS tropical-cyclone event list + per-event geometry, cached with provenance), existing `imd.ts` / `incois.ts` (reported offline until authorised) |
| Engine | `src/server/services/cycloneEngine.ts` (haversine, point-in-polygon, geometry parser, explainable risk scoring, exposure, confidence) |
| Service | `src/server/services/cycloneService.ts` |
| API | `src/server/routes/cyclone.ts`, mounted at `/api/cyclone` in `src/server/app.ts` |
| UI | `src/pages/CycloneIntelligencePage.tsx`, `src/components/cyclone/*` |
| Tests | `tests/cyclone-intelligence.test.ts` |

## Analytical engine

- **Track & geometry** — parses the GDACS `polygons/getgeometry` FeatureCollection: buffered observed track positions (`Point_Polygon_Point_*`, ring centroid), 60 / 90 / 120 km/h wind swaths (`Poly_Green` / `Poly_Orange` / `Poly_Red`, marked observed or forecast by timestamp) and the forecast uncertainty cone (`Poly_Cones`). No track or cone is synthesised when geometry is unavailable.
- **Wind exposure** — a hub inside a GDACS wind swath takes that swath's threshold (60 → 25, 90 → 55, 120 → 85 on a linear 40–200 km/h scale). Hubs outside every swath have no wind-exposure value; the factor is marked missing rather than assumed zero.
- **Track proximity** — minimum great-circle distance to any observed track position or the forecast cone ring; scored 100 at 0 km down to 0 at 400 km.
- **Coastal vulnerability** — transparent 0–1 planning heuristic: coastal baseline 0.35, low-lying/deltaic shore +0.25, island hub +0.25, port +0.05, cyclone-prone state +0.10 (clamped to 1).
- **Population exposure** — surrounding district population (Census 2011 planning reference) on a log scale: 1 lakh = 0, 2 crore = 100.
- **System severity** — GDACS maximum sustained wind / 220 km/h; the GDACS alert score is used only when wind speed is missing.
- **Risk score (0–100)** — weighted mean: wind swath exposure 35%, track/cone proximity 20%, coastal vulnerability 20%, population exposure 15%, system severity 10%. Thresholds: Critical ≥ 75, High ≥ 55, Moderate ≥ 35, otherwise Low. Missing inputs are removed and remaining weights re-normalised; if every factor is missing no score is issued.
- **Scope rule** — a hub is assessed only when it lies inside a wind swath or within 600 km of the observed track or forecast cone; other hubs are reported as *not assessed* rather than low risk.
- **Exposed population** — district population × planning fraction: ≤ 50% inside a ≥120 km/h swath, 35% at ≥90 km/h, 20% at ≥60 km/h and ≤ 10% within 600 km outside swaths.
- **Data confidence** — GDACS delivery state, geometry/track/swath/cone availability, hub metadata completeness and official-feed configuration (IMD, INCOIS) combined into a 0–100 score and label.

## API

| Method & path | Description |
| --- | --- |
| `GET /api/cyclone/overview` | India-relevant systems (up to 6 most recent in the North Indian Ocean or affecting India), focus event detail, zone sources, methodology and disclaimer |
| `GET /api/cyclone/event/:id` | Full geometry (track, swaths, cone), 60-hub assessments and confidence for one event (`id` = `eventid-episodeid`) |
| `GET /api/cyclone/sources` | Provenance status for GDACS, IMD and INCOIS |

All `/api` routes share a 300 requests/minute per-client baseline limit (`src/server/middleware/rateLimit.ts`).

## Research inspiration

- UN Sendai Framework for Disaster Risk Reduction 2015–2030 (exposure/vulnerability framing).
- Multi-criteria decision analysis: weighted additive scoring with explicit weights, explanations and weight re-normalisation.
- WMO/IMD cyclone intensity classification (wind-speed thresholds) for the exposure scale.
- OGC simple-feature geometry: point-in-polygon and ring-distance operations.

## Limitations

- GDACS aggregates JTWC / RSMC geometry; it is **not** an IMD forecast. IMD and INCOIS feeds are shown offline until authorised access is configured.
- Wind swaths are GDACS impact buffers for the system snapshot; wind is not interpolated between swaths.
- Coastal hub districts, populations and vulnerability ratings are planning references (Census 2011). Verify with IMD, INCOIS and SDMA before operational use.
- No forecast track beyond the geometry returned by GDACS is modelled; no storm surge or rainfall-runoff coupling is performed.
