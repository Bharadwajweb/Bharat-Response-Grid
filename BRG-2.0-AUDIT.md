# Bharat Response Grid 2.0 — repository audit and gap analysis

Audit date: 2026-12-10  
Baseline: `46d32db` (`feat: implement dynamic route loading and add coastal hubs data`)

## Executive assessment

The repository contains a substantial demonstration application, not an operational emergency-response system. **Do not rely on it to receive distress reports, issue alerts, protect sensitive information, or direct evacuations.** The most urgent issues are false report acknowledgements, demonstration authentication, unauthenticated operational APIs and WebSockets, synthetic routing and data presented with operational language, and a Vercel configuration that does not deploy the Express gateway.

This phase documents existing behavior and gaps; it does not alter, remove, or redesign any existing feature. Findings are source-based unless marked as verified below. Priorities reflect possible impact, not an exhaustive security certification.

## Scope and method

Inventoried tracked repository files, manifests, configuration, routes, page data sources, storage and key services; inspected the authentication, citizen reporting, routing, feed, WebSocket and API paths in detail. Ran the checks listed below against an isolated local server. This is not a line-by-line review of every page, dataset, spreadsheet or asset; no deployed environment, live production data, infrastructure settings, accessibility audit, penetration test, or expert validation of scientific models was inspected. Findings are not proof of absence of other defects.

## Current architecture

- **Frontend:** Vite, React 19, TypeScript, React Router, Tailwind 3, Zustand, Leaflet, Chart.js, i18next and Framer Motion. `src/App.tsx` lazy-loads most pages. Client guard checks an in-memory Zustand boolean; it is not a server security boundary.
- **Gateway:** `server.ts` runs Express, mounts `src/server/routes/api.ts` at `/api`, attaches a `ws` server at `/ws`, and serves Vite in development or built `dist` files in Node production. The API client uses relative `/api` URLs; the socket client always connects to the current host at `/ws`.
- **Storage:** `src/server/database/db.ts` instantiates an in-memory seeded repository; checking `DATABASE_URL` only records whether it is configured. There is no active PostgreSQL connection or durable write path. `src/server/database/schema.sql` is a schema specification, not an applied migration. Restarts and separate instances lose or diverge in state. Frontend incident state is separately seeded and managed by Zustand.
- **Services:** Open-Meteo and USGS requests have in-memory TTL caches and offline fallback data. Risk, decisions, routes and research are local TypeScript models. Geographic catalogs are bundled data. `backend/app/main.py` is a separate, minimal FastAPI prototype; the Node entry point does not start it.
- **Deployment:** `vercel.json` builds static `dist` and rewrites all paths to `index.html`; no Vercel API function or long-running WebSocket service is configured. The separately described Node server must be hosted by a compatible long-running runtime; Vercel configuration alone does not deploy it. A deployed environment was not tested.

## Feature inventory

| Area | Existing implementation | Key limitation |
|---|---|---|
| Login, profile, users | Demo identities, client guard, profile and user views | Password is not sent; no real server session or role enforcement. User management uses mock data. |
| Command overview and incidents | Dashboard, filters, incident details and mock-backed client store; API also exposes incident CRUD | Client and server have separate state; a page action is not necessarily a durable server mutation. |
| Operations, resources, communications, analytics | Mission/team, shelter, resource, channel and chart interfaces | Operations, communications, users and analytics import mock data; shelters fetch the API with a mock fallback. |
| GIS and geography | Leaflet map, geographic hierarchy, district catalog, `/api/gis/all` and map layers | Bundled and seeded layers are not authoritative real-time operational records; custom additions are in memory. |
| Weather and earthquakes | Open-Meteo and USGS server fetchers, cached/offline paths; earthquake UI uses API | Weather page uses bundled `STATE_WEATHER_DATA`, not the weather API; offline seismic examples carry synthetic relative timestamps. |
| Decision support, routes and simulation | Decision model, route generator, scenario UI | Route geometry is interpolated, not a road graph; simulation cannot establish operational safety. |
| Research | Seeded Monte Carlo benchmark and results page | Synthetic comparisons and fixed confidence/p-value values do not establish measured performance or statistical significance. |
| Citizen portal | Public form, API submission, shelter and alert displays, telephone links | A failed submission still shows a generated tracking ID and success message; location and advice are hard-coded. |
| Status and settings | Status page, settings, locale/theme/jurisdiction controls | Several health values are constants and client settings/state are not durable. |

## API contract inventory

Express routes are mounted under `/api`; responses generally use `{ status: 'success', data }`, with exceptions noted below. There is no checked-in OpenAPI contract or contract-test suite for the Express API. Inputs and errors are not uniformly validated. None of the Express routes shown below has server authentication or authorization middleware.

| Method and path | Contract / behavior | Notable gap |
|---|---|---|
| GET `/status`, `/health`, `/system/status`, `/system/health` | Service status object | DB and socket report connected with fixed socket count; not actual dependency health. |
| POST `/auth/login` | `{email, role?}` → `{status, token, user}` | No password check; unmatched user falls back to central admin; token is not verified by protected APIs. |
| GET `/auth/me` | `{status, user}` | Returns first demo user without session. |
| GET `/incidents` | Optional severity/status/type/state/district/search filters; `{status,total,data}` | Only some filter enums validated. |
| GET `/incidents/:id`; POST `/incidents`; PATCH `/incidents/:id` | Read/create/update incident | Create uses defaults and `validateIncident`; patch spreads arbitrary input without equivalent validation or writable-field allowlist. |
| GET `/weather`, `/weather/current`, `/weather/regions` | Current feed with `region`, or regions | Unknown regions fall back to Visakhapatnam; current precipitation is labeled `rainfall24h`. |
| GET `/earthquakes`, `/earthquakes/latest` | Feed with `minMag`, source, timestamps and disclaimer | Parameter validation is limited; offline examples are not live observations. |
| POST `/decision/analyze`, `/risk/analyze`, `/routes/recommend` | Analysis inputs → `{status,data}` | Defaults and limited input validation; synthetic outputs must not be treated as verified decisions. |
| GET `/shelters`, `/shelters/:id`; PATCH `/shelters/:id` | Shelter list/read/update | Patch spreads arbitrary body; no capacity, ownership or permission enforcement. |
| GET `/resources`, `/teams`, `/hospitals`, `/infrastructure`, `/roads`, `/hazards`, `/safezones`, `/evacuation-routes` | Seeded operational lists | In-memory data, no freshness or authority guarantees. |
| GET/POST `/citizen/reports`; PATCH `/citizen/reports/:id/verify` | List/create reports; update status and possibly create incident | Contact details are included in the public list and GIS aggregate; no access control, meaningful validation or idempotency. Repeated verification can create duplicate incidents. |
| POST `/closed-loop/block-road`; PATCH `/roads/:id/status` | Change road and propagate demo effects | Unknown block-road ID falls back to first road; closed loop shifts waypoints and changes sample occupancy, rather than verifying field changes. |
| GET/POST `/alerts` | List/create CAP-shaped JSON objects | Unauthenticated creation; not verified CAP 1.2 XML, signing, distribution, or delivery. Defaults include `Actual`. |
| GET `/research/scenarios`; POST `/research/run`, `/research/benchmark` | Scenario listing and benchmark result | Results are simulated and statistical values are not calculated from valid inference. |
| GET `/gis/hierarchy`, `/gis/states`, `/gis/districts`, `/gis/all`; POST `/gis/districts`, `/gis/operational-areas` | Geographic hierarchy and layers; runtime additions | Runtime additions do not persist and district creation marks input verified without verification. |
| GET `/analytics` | KPI, by-type counts, recent audit entries | Some metrics are fixed constants; includes audit data without access control. |

The FastAPI prototype only defines `/api/system/status`, `/api/decision/analyze` and `/healthz`. Its decision request uses `hazardCoord`, unlike Express `currentHazardCoord`, and the output shape differs. It reports connected infrastructure without probes. It is not a drop-in implementation of the frontend's Express contract.

## Prioritized gaps and recommended next phases

### P0 — safety, security and operational truth

1. **Fail safely when report delivery fails.** `src/pages/CitizenPortalPage.tsx:60–86` creates a random tracking ID and shows success after a failed request; lines 70–75 force Visakhapatnam coordinates and lines 130–135 give fixed directional and shelter advice. Replace false acknowledgement with an explicit failure and emergency-contact guidance; only confirm durable receipt, and require meaningful location capture and verified, context-specific guidance.
2. **Enforce actual authentication and resource authorization.** `src/server/routes/api.ts:109–140` accepts no password, falls back to a central demo identity and returns that identity from `/auth/me`. `src/pages/LoginPage.tsx:167–200` does not submit the password and falls back to client-only authentication. The API is mounted without authentication in `server.ts`. Establish real server-verified identity, sessions, per-operation role and jurisdiction checks, and safe public citizen access. Do not trust client-supplied actor, role, jurisdiction or token strings.
3. **Restrict sensitive reads and events.** `GET /citizen/reports` and `/gis/all` include report contact information, and `src/server/websocket/wsHandler.ts` accepts unauthenticated connections and rebroadcasts arbitrary client events. Separate public and authorized data, minimize personal data, enforce event-level access, validate event types, and add rate and payload limits.
4. **Separate simulation from operational advice and alerts.** `src/server/services/routingEngine.ts` scores seeded shelters and generates interpolated arcs, fixed risk values, elevation and traffic statements; it does not use an OSM road network or blocked-road graph. `src/server/routes/api.ts:478–555` shifts waypoints and generates an `Actual` alert. Treat these outputs as simulation until real data, authoritative workflows, human approval and domain validation are in place. Remove unsupported claims of road verification and guaranteed available slots in the eventual operational implementation.
5. **Make source provenance truthful.** Weather UI uses bundled data (`src/pages/WeatherIntelligencePage.tsx`); offline earthquake events have relative synthetic timestamps (`src/server/services/earthquakeService.ts`); weather `rainfall24h` is populated from current precipitation (`src/server/services/weatherService.ts`). Label all examples and stale results accurately, preserve real observation timestamps, distinguish forecast from observation, and never present fallbacks as official warnings or observations.
6. **Resolve production advisories.** `pnpm audit --prod` found 4 high and 1 moderate advisories: body-parser GHSA-27r3-jxmh-p828; react-router GHSA-2rq8-3rm6-2w8f and GHSA-qhgm-jj2j-75wj; ws GHSA-37g9-w4hg-h9qr; qs GHSA-6pq8-jhm2-2vcw. Assess affected code paths (the SSR-specific React Router advisory may not apply to this client-only deployment), update and lock compatible patched versions, then rerun tests and audit. No dependency changes were made in this phase.

### P1 — reliable architecture and contracts

7. **Choose and deploy a real gateway topology.** Static Vercel rewrite does not expose Express or `/ws`. Specify API and real-time hosting, same-origin routing/CORS, TLS, health probes and environment settings; test deployed SPA deep links, API calls and socket reconnection. `.env.example` lists `VITE_SOCKET_URL`, but `src/utils/socket.ts` does not read it.
8. **Implement durable storage and a single source of truth.** Replace in-memory entity arrays with an explicitly migrated and tested persistence layer; reconcile client stores and server data, transactions, ID uniqueness, concurrency, backups and recovery. `DATABASE_URL` being configured does not activate persistence.
9. **Harden all input and workflow boundaries.** Validate typed and bounded requests, allowed writable fields and status transitions on the server; derive identity and privilege from the authenticated session. Make report verification and multi-step dispatch idempotent and transactional, reject unknown IDs and surface partial failure honestly.
10. **Define versioned contracts.** Document Express requests, responses, errors, authorization and event schemas with an OpenAPI specification and shared runtime validation. Decide whether FastAPI is a prototype or supported implementation and eliminate or explicitly document contract drift.
11. **Use real health and audit evidence.** Replace fixed connectivity/count values with actual probes, timestamps and degraded states. Store audit entries durably with server-derived actor, operation, target and outcome; limit access and apply a retention policy. Avoid displaying unsupported official affiliation or transport/security claims.

### P2 — evidence, quality and maintainability

12. **Validate research methodology.** `src/server/services/researchService.ts` generates metrics using hand-selected distributions and sets fixed `pValueEstimated: 0.0001` and fixed interval offsets. Benchmark actual algorithms on documented datasets, compute appropriate statistics, publish limitations, and obtain independent domain review before claiming effectiveness.
13. **Establish automated coverage and delivery checks.** Add unit tests for validation, model boundaries and feeds; API integration and permission tests; browser tests for report failure, login, maps and offline behavior; deployment smoke checks and CI. The current manifest has no test script and no conventional `*.test.*` or `*.spec.*` files were found.
14. **Improve dependency and build hygiene.** The repository has both `pnpm-lock.yaml` and `bun.lock` but no `packageManager` declaration. The deployed build explicitly uses pnpm, while README instructions use npm. Standardize and document the supported manager and runtime, pin Python dependencies with a lock, and audit both ecosystems. Vite warns that the main JS chunk exceeds 500 kB minified.
15. **Review accessibility, localization and dataset governance.** Check keyboard and assistive-technology journeys, responsive layouts, contrast, translations and emergency-contact accuracy. Document source licensing, versioning, completeness and update procedures for district and operational datasets; validate them with appropriate authorities.

## Verification results

- `pnpm run build`: **passed** (`tsc -b` and Vite build); Vite emitted a warning about a chunk over 500 kB. `server.ts` is outside the `tsconfig.node.json` include; successful build is not full backend type coverage.
- `pnpm run lint`: **passed** (`oxlint`).
- `pnpm audit --prod`: **failed**, reporting 5 advisories (4 high, 1 moderate); applicability and patched dependency selection require follow-up. Development dependencies and Python packages were not audited.
- Isolated Express smoke checks on port 3417: `GET /api/incidents` returned 200 and three seeded records without credentials; invalid severity returned 400; unknown API path returned 404. Invalid credentials still returned `DEMO-CENTRAL`; `/api/auth/me` without a session returned `DEMO-CENTRAL`; an unauthenticated `/ws` connection received a handshake. The latter three are confirmed security gaps, not passing authentication tests. The test server was stopped.
- Python backend source parsed successfully with `ast.parse`; dependencies, service startup and endpoint behavior were not tested.
- Isolated dev-server startup reported `WebSocket server error: Port 24678 is already in use` for Vite's development socket; HTTP and application `/ws` smoke checks still completed. This was an isolated concurrent-server check, not evidence of deployed socket health.
- No automated test script or conventional test files were found. Browser end-to-end, upstream live feeds, durable database integration and actual deployment were not tested.

## Changed files

- `BRG-2.0-AUDIT.md` — added this architecture and gap analysis. No application code, feature, dependency, deployment configuration or dataset was changed.

## Post-audit progress (2026-12-22)

Tracked against the phases above; this section records what has since been implemented on `v0/software-implementation-tools-82c0dd24`.

- **P0 #6 advisories — resolved.** `express` 5.3.0, `ws` 8.23.4 and `react-router-dom` 7.18.8 with pnpm overrides for `body-parser >= 2.4.0` and `qs >= 6.16.1`; `pnpm audit --prod` now reports no known vulnerabilities.
- **P1 #10 contracts — partial.** Endpoint, provenance and methodology documentation added for Flood (`docs/FLOOD_INTELLIGENCE.md`), Cyclone (`docs/CYCLONE_INTELLIGENCE.md`) and Fire (`docs/FIRE_INTELLIGENCE.md`) modules; runtime validation uses Zod at the Flood and secure-incident boundaries.
- **P2 #13 tests — partial.** `pnpm test` covers feed adapters, flood, cyclone, fire and earthquake engines plus API security boundaries (63 tests). Frontend component tests, browser E2E automation and CI smoke checks remain open.
- **P2 #14 hygiene — resolved.** `packageManager: pnpm@10.34.3` declared, duplicate `bun.lock` removed, single pnpm lockfile.
- **New intelligence modules.** Cyclone Intelligence (`/cyclone`, `/api/cyclone`) and Fire Intelligence (`/fire`, `/api/fire`) added with explainable scoring, provenance status, 60-unit coastal hub and 46-settlement reference tables.
- **Earthquake Intelligence (spec §5C) — implemented.** `/earthquakes` upgraded from an observation list to an assessed module backed by `/api/earthquake/overview` and `/api/earthquake/sources`: USGS M2.5+ past-day feed plus a USGS FDSN M4.5+ 30-day India-region catalog (both provenance-tracked), depth-band and Gutenberg–Richter energy analysis, simplified MMI attenuation screening against 46 reference cities with Census 2011 populations and city-level BIS IS 1893 seismic zones, explainable weighted impact scoring with re-normalisation for missing inputs, 30-day seismicity analytics, data-confidence scoring, docs (`docs/EARTHQUAKE_INTELLIGENCE.md`) and 16 tests. No prediction or early warning is claimed or implied.
- **Spec §10 rate limiting.** Baseline 300 requests/minute per-client limiter applied to `/api` (`src/server/middleware/rateLimit.ts`), in addition to the stricter Flood scenario limit.
- **Still open.** CAP alert signing/distribution, OSRM road-network routing, PostGIS spatial queries, official IMD/CWC/INCOIS/Bhuvan authorised feeds, OpenAPI file, Redis/Docker deployment topology, full accessibility and browser-test coverage.
