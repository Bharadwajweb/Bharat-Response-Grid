# Fire Intelligence Module

Explainable active-fire screening for India built on NASA FIRMS VIIRS detections and GDACS significant wildfire events. **Planning-grade screening only** — satellite thermal anomalies are not confirmed wildfires.

## Components

| Layer | Files |
| --- | --- |
| Types | `src/types/fire.ts` |
| Reference data | `src/data/fireSettlements.ts` (46 reference settlements with approximate Census 2011 urban populations) |
| Feed adapters | `src/server/services/feeds/firms.ts` (public NOAA-20 VIIRS C2 South Asia 24h CSV snapshot; existing `fetchFirms()` MAP_KEY path retained), `src/server/services/feeds/gdacs.ts` (`fetchGdacsFires`, GWIS-sourced significant wildfire events) |
| Engine | `src/server/services/fireEngine.ts` (FIRMS row parser, grid clustering, settlement proximity, explainable risk scoring, temporal analysis, confidence) |
| Service | `src/server/services/fireService.ts` |
| API | `src/server/routes/fire.ts`, mounted at `/api/fire` in `src/server/app.ts` |
| UI | `src/pages/FireIntelligencePage.tsx`, `src/components/fire/*` |
| Tests | `tests/fire-intelligence.test.ts` |

## Analytical engine

- **FIRMS ingestion** — parses the public `J1_VIIRS_C2_South_Asia_24h.csv` snapshot (`acq_date`, `acq_time` UTC → ISO), validates coordinates/timestamps, normalises VIIRS confidence (high / nominal / low / unknown), fire radiative power (MW) and day/night flag. Detections are filtered to the India bounding box (6–38°N, 68–98°E).
- **Hotspot clustering** — grid-based: detections in the same 0.25° cell (~28 km) form one cluster with an FRP-weighted centroid, detection count, confidence mix, night count, earliest/latest acquisition and radius. Fixed cells avoid chaining across long burning belts.
- **Settlement proximity** — straight-line (haversine) distance to the nearest reference settlement; scored 100 at 0 km down to 0 at 200 km.
- **Risk score (0–100)** — fire radiative power 30% (peak FRP, 40 MW = 100), cluster size 15% (25 detections = 100), detection confidence 10% (high 100 / nominal 60 / low 30 averaged), settlement proximity 25%, population exposure 20% (Census 2011 settlement population on a log scale: 1 lakh = 0, 2 crore = 100). Thresholds: Critical ≥ 75, High ≥ 55, Moderate ≥ 35, otherwise Low. Missing inputs re-normalise remaining weights; no score is issued when every factor is missing.
- **Temporal analysis** — daily detection counts, high-confidence counts, night-time detections and total FRP for the latest seven days in the snapshot.
- **GDACS events** — significant (Orange/Red) wildfire events from GDACS (GWIS) affecting India or inside the India bounding box, with burned area (hectares) and nearest settlement; absent events are shown as none rather than fabricated.
- **Data confidence** — FIRMS delivery state, detection/cluster counts, settlement table completeness and GDACS state combined into a 0–100 score and label.

## API

| Method & path | Description |
| --- | --- |
| `GET /api/fire/overview` | Hotspot summary, India hotspot points (for the map), top 60 scored clusters with full 924-cluster count, temporal series, GDACS events, sources, methodology and disclaimer |
| `GET /api/fire/sources` | Provenance status for NASA FIRMS and GDACS wildfires |

All `/api` routes share a 300 requests/minute per-client baseline limit (`src/server/middleware/rateLimit.ts`).

## Research inspiration

- NASA FIRMS active-fire products (VIIRS 375 m I-band detections, fire radiative power).
- GWIS / GDACS wildfire event reporting.
- Grid-based spatial clustering and multi-criteria weighted scoring with explicit weights and explanations.
- UN Sendai Framework framing for settlement exposure.

## Limitations

- FIRMS detections include agricultural residue burning, industrial heat sources and false positives; confidence is the satellite product's own rating.
- The public 24-hour CSV snapshot is a rolling window, not a full fire-season archive.
- Settlement coordinates and Census 2011 populations are planning references; straight-line proximity does not reflect roads, terrain or wind-driven spread.
- No fire-spread model is implemented and no official forest-department alert is issued.
