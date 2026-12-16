# Bharat Response Grid 2.0 — Architecture & Deployment Guide

## 1. Service Boundaries

| Layer | Technology | Responsibility |
| --- | --- | --- |
| **Frontend Command UI** | React 19, TypeScript, Vite, Tailwind, Leaflet, Chart.js, Zustand | Command visualization, GIS overlays, Citizen SOS & CAP Alert views, offline snapshot cache. Never holds API secrets or authoritative RBAC enforcement. |
| **Gateway API** (`services/gateway-api`) | Node.js, Express, TypeScript, `ws`, Zod, Helmet | Authentication (`scrypt` + JWT access/refresh), server-side RBAC (7 roles), Incident/Shelter/Hospital/Resource CRUD, OASIS CAP 1.2 Alert Engine, WebSocket real-time hub, Audit logging, rate limiting. |
| **Intelligence API** (`services/intelligence-api`) | Python 3.12, FastAPI, Pydantic v2, httpx | Official data source adapters (`IMD`, `CWC`, `INCOIS`, `NASA FIRMS`, `USGS`, `ISRO Bhuvan`, `Open-Meteo`, `OSM`), Data Confidence Engine, Explainable Risk Engine, Anomaly Detection, Hazard Analyzers. |
| **Spatial & Cache Store** | PostgreSQL 16 + PostGIS 3.4, Redis 7 | `GEOGRAPHY(Point/Polygon, 4326)` storage, GIST spatial indexes, CAP 1.2 deduplication, audit history, feed caching. |

## 2. Deployment Separation (Vercel Frontend vs Backend Services)

- The Vite React frontend deploys to static edge hosting (e.g., **Vercel**) and **never** assumes Express or WebSocket servers live on the same Vercel origin.
- Configure `VITE_GATEWAY_API_URL` and `VITE_GATEWAY_WS_URL` (e.g., `https://api.brg-domain.example` and `wss://api.brg-domain.example/ws`) in Vercel environment variables.
- Deploy `services/gateway-api` and `services/intelligence-api` as containerized services (Fly.io, Render, Railway, AWS ECS, or Kubernetes) alongside managed PostgreSQL/PostGIS and Redis.
- Never set `SEED_DEV_USERS=true` in production (`NODE_ENV=production` automatically disables dev user seeding and fails fast if `JWT_ACCESS_SECRET` / `JWT_REFRESH_SECRET` are missing).

## 3. Research & Standards Attribution

- **UN Sendai Framework (2015–2030)**: Multi-factor risk decomposition (`Hazard`, `Exposure`, `Vulnerability`, `Coping Capacity`).
- **OASIS CAP 1.2**: Standard XML/JSON alert schema (`urn:oasis:names:tc:emergency:cap:1.2`) with `urgency`, `severity`, `certainty`, `area/polygon`, deduplication, and official vs analytical separation.
- **Uncertainty & Non-Zero Defaulting**: Missing/offline telemetry never produces a zero-risk score; unavailable feeds explicitly surface `OFFLINE` / `STALE` / `CACHED` statuses and widen uncertainty margins.

