# Flood Intelligence Module

Explainable flood-risk analysis for flood-prone Indian river corridors. Built on modelled open data and transparent planning heuristics — **not** official CWC/IMD flood forecasts and never a probability of flooding.

## Components

| Layer | Files |
| --- | --- |
| Types | `src/types/flood.ts` |
| Reference data | `src/data/floodStations.ts` (17 river-corridor stations, Census 2011 district populations, approximate historical events) |
| Feed adapters | `src/server/services/feeds/flood.ts` (Open-Meteo rainfall, GloFAS discharge, elevation), `src/server/services/feeds/bhuvan.ts` (offline status), existing `cwc.ts` / `imd.ts` |
| Engine | `src/server/services/floodEngine.ts` |
| Service | `src/server/services/floodService.ts` |
| API | `src/server/routes/flood.ts`, mounted at `/api/flood` in `src/server/app.ts` |
| UI | `src/pages/FloodIntelligencePage.tsx`, `src/components/flood/*` |
| Tests | `tests/flood-intelligence.test.ts` |

## Analytical engine

- **Rainfall accumulation** — observed 24h / 72h / 7-day totals, next-24h forecast total, peak hourly intensity, wet hours, IMD 24h category, daily and hourly series. Completed hours are observed; the current hour onward is treated as forecast.
- **River discharge** — GloFAS modelled daily discharge: current value, 7-day mean/max, anomaly ratio, trend (last 3 days vs previous 3 days), forecast peak and peak ratio.
- **Explainable risk score (0–100)** — weighted mean of five factors, each reported with raw value, weight, effective weight, weighted points and a plain-language explanation:
  - Rainfall accumulation 32% (45% × 24h vs IMD extremely-heavy 204.4 mm, 35% × 72h vs 300 mm, 20% × forecast vs IMD heavy 115.5 mm)
  - River discharge anomaly 26% (doubling above the 7-day mean = 100)
  - Terrain elevation 16% (exponential decay, 400 m scale)
  - Population exposure density 16% (15,000 people/km² = 100)
  - Drainage capacity 10% (rating inverted)
  - Missing inputs are flagged and remaining weights re-normalised. If neither rainfall nor river discharge is present, the score is `null` (`UNKNOWN`) — zero risk is never reported for missing hazard data.
  - Thresholds: Critical ≥ 75, High ≥ 55, Moderate ≥ 35, otherwise Low.
- **Population exposure** — district population (Census 2011) × floodplain share, scaled by a fixed piecewise-linear exposure curve (3% at score 0 → 85% at score 100).
- **Historical comparison** — heuristic severity index per recorded event from 24h rainfall, fatalities and affected population (log-scaled), closest analog against the current score. Indicative only.
- **Data confidence** — weighted composite of rainfall freshness, discharge freshness, elevation source, input completeness and source reliability. Not a probability of flooding.
- **What-if scenarios** — operator-supplied rainfall/discharge/terrain/drainage inputs scored through the same model and clearly labelled `SIMULATED`; never merged into live station scores.

## API

| Method | Path | Description |
| --- | --- | --- |
| GET | `/api/flood/overview` | All station assessments, national summary, source status, methodology |
| GET | `/api/flood/stations` | Station reference register |
| GET | `/api/flood/station/:id` | Single station assessment (404 when unknown) |
| GET | `/api/flood/sources` | Feed status with LIVE/CACHED/STALE/OFFLINE provenance |
| POST | `/api/flood/assess` | Zod-validated what-if scorer, 30 requests/min per IP |

## Data provenance

- Open-Meteo Forecast API (hourly precipitation), Open-Meteo Flood API (GloFAS modelled river discharge) and Open-Meteo Elevation API (Copernicus DEM 90 m) are used live with TTL caching, stale fallback and provenance reporting.
- CWC, IMD district warnings and ISRO Bhuvan flood layers are reported **OFFLINE** until authorised feeds are configured; no observations are fabricated.

## Verification

- `pnpm test` — engine, parser and API route tests in `tests/flood-intelligence.test.ts`
- `pnpm build`, `pnpm lint`
- Browser check of `/flood`: map layers, station register, charts, risk breakdown, what-if scenario, mobile layout
