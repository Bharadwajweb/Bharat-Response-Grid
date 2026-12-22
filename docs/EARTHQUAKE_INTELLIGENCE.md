# Earthquake Intelligence Module

Explainable earthquake exposure screening for the India region built on observed USGS earthquake solutions. **Planning-grade screening only — BRG does not predict earthquakes and issues no official warning.**

## Components

| Layer | Files |
| --- | --- |
| Types | `src/types/earthquake.ts` |
| Reference data | `src/data/earthquakeExposure.ts` (46 reference cities with approximate Census 2011 populations and city-level BIS IS 1893 seismic zones) |
| Feed adapters | `src/server/services/feeds/usgs.ts` (`fetchUsgs` M2.5+ past-day GeoJSON summary feed; `fetchUsgsHistory` FDSN M4.5+ 30-day India-region query) |
| Engine | `src/server/services/earthquakeEngine.ts` (depth bands, energy relation, attenuation model, exposure screening, explainable impact scoring, history analytics, confidence) |
| Service | `src/server/services/earthquakeService.ts` (`getEarthquakeOverview`, `getEarthquakeSources`; legacy `fetchLiveEarthquakes` retained) |
| API | `src/server/routes/earthquake.ts`, mounted at `/api/earthquake` in `src/server/app.ts` |
| UI | `src/pages/EarthquakeIntelligencePage.tsx`, `src/components/earthquake/*` |
| Tests | `tests/earthquake-intelligence.test.ts` |

## Analytical engine

- **Feed ingestion** — observed USGS solutions only. The daily feed (`2.5_day.geojson`, TTL 5 min) lists M2.5+ events globally; the module screens the India-region box 6–38°N, 68–98°E (the same reference box used by the Fire and Cyclone modules). The FDSN event web service supplies M4.5+ events for the trailing 30 days inside that box (up to the 300 most recent solutions, TTL 30 min) for seismicity analytics. Responses are validated (GeoJSON feature collection, finite coordinates/magnitude/time) and cached with provenance; rejection of invalid payloads leaves previous data marked stale or unavailable.
- **Depth analysis** — operational screening bands: shallow ≤ 35 km, intermediate 35–70 km, deep > 70 km. Seismological conventions differ (shallow is often defined as 0–70 km).
- **Energy estimate** — Gutenberg–Richter energy–magnitude relation: $$\log_{10} E\,[\text{J}] = 4.8 + 1.5\,M$$ with TNT equivalent at $$4.184 \times 10^9$$ J per ton. This is a model estimate, not a measurement of radiated energy.
- **Shaking intensity (screening heuristic)** — $$MMI = 1.5\,M - 1.8\,\log_{10} R + 0.4$$ where $$R$$ is hypocentral distance in km ($$\sqrt{d^2 + z^2}$$, minimum 5 km), clamped to MMI 1–12. The inverse gives the epicentral radius where the threshold is reached and returns 0 when the hypocentral radius is smaller than the depth.
- **Reference-city exposure** — 46 reference cities; straight-line epicentral distance, estimated MMI per city, reference cities at MMI III+ listed (top 12), population summed at MMI V+ (moderate) and MMI VI+ (strong shaking) within 500 km. Population figures are Census 2011 planning references, not census-tract exposure counts.
- **Impact score (0–100)** — population exposure 35% (log scale: 10,000 = 0, 10 crore = 100), magnitude 30% (M2.5 = 0, M7.5+ = 100), seismic zone vulnerability 20% (population-weighted BIS IS 1893 city zones II = 25, III = 50, IV = 75, V = 100 among cities at MMI V+), focal depth 15% (shallow 100, intermediate 60, deep 25). Thresholds: Critical ≥ 75, High ≥ 55, Moderate ≥ 35, otherwise Low. Missing inputs are removed and remaining weights re-normalised; no score is issued when every factor is missing. Zero exposure (reference cities in range but none at MMI V+) is scored as zero, distinct from missing exposure.
- **30-day seismicity analytics** — magnitude bins (4.5–4.9, 5.0–5.9, 6.0–6.9, 7.0+), depth-band counts, mean/median depth, zero-filled UTC daily counts, daily average, today-vs-average activity ratio, nearest-reference-city attribution (events within 300 km), largest events and top 10 by magnitude. Analytics describe observed seismicity only; an active month is not a forecast.
- **Data confidence** — feed/history delivery states, in-region and catalog counts, and reference-table completeness combined into a 0–100 score and label.

## API

| Method & path | Description |
| --- | --- |
| `GET /api/earthquake/overview` | Feed status, assessed in-region events (24h, sorted by impact then magnitude), 30-day history analytics, confidence, sources, methodology and disclaimer |
| `GET /api/earthquake/sources` | Provenance status for the USGS daily feed and FDSN history query |

The legacy `GET /api/earthquakes/latest?minMag=` endpoint continues to serve the global past-day feed for the legacy Earthquake page consumers. All `/api` routes share the 300 requests/minute per-client baseline limit (`src/server/middleware/rateLimit.ts`).

## Research inspiration

- USGS Earthquake Hazards Program feeds and FDSN event web service (observed solutions).
- Gutenberg–Richter energy–magnitude relation (Gutenberg & Richter, 1956).
- Modified Mercalli Intensity as the shaking scale; simplified attenuation heuristics in the spirit of ShakeMap / PAGER-style screening (not a reimplementation).
- BIS IS 1893 (Part 1):2016 seismic zone map (Annex E) for city-level zone references.
- UN Sendai Framework framing for exposure and vulnerability.

## UI

`/earthquakes` renders a stylized dark canvas map (satellite imagery remains exclusive to the India GIS page) with observed epicentres scaled by magnitude and coloured by impact level, estimated MMI V/VI footprints for the selected event, 30-day catalog events, an event list, a factor-by-factor analysis panel with exposed reference cities, 30-day seismicity analytics, and confidence/sources/methodology panels. Events with the feed offline show an explicit message rather than an empty success state.

## Limitations

- USGS solutions are reviewed/automatic estimates with their own uncertainty; magnitudes are not a direct measure of damage.
- The attenuation equation is a deliberately simple heuristic calibrated for screening only. It ignores rupture geometry, directivity, site amplification (Vs30), basin effects, soil liquefaction and building stock vulnerability. It is not a ShakeMap, PAGER loss estimate or IMD intensity report.
- Reference cities are a sparse 46-city set; seismic zones are approximate city-level references and cities on zone boundaries must adopt the higher zone.
- The FDSN history query is capped at the 300 most recent M4.5+ events and a 30-day window; the daily feed excludes events below M2.5 and USGS feed revisions can change counts.
- No earthquake early warning, aftershock forecasting or prediction is implemented or implied.
