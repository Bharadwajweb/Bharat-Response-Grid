-- Bharat Response Grid 2.0 — Initial PostgreSQL + PostGIS Schema
-- Migration: 001_initial_postgis.sql
-- Spatial Reference System: EPSG:4326 (WGS 84)

CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ─── Users & RBAC ───
CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL,
    email TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL CHECK (
        role IN (
            'national_admin',
            'state_officer',
            'district_officer',
            'responder',
            'medical_coordinator',
            'resource_manager',
            'citizen'
        )
    ),
    command_level TEXT NOT NULL CHECK (command_level IN ('national', 'state', 'district', 'public')),
    state_assigned TEXT,
    district_assigned TEXT,
    avatar_initials TEXT NOT NULL DEFAULT 'BR',
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended')),
    last_active_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS refresh_tokens (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash TEXT UNIQUE NOT NULL,
    expires_at TIMESTAMPTZ NOT NULL,
    revoked_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ─── Security Audit Log ───
CREATE TABLE IF NOT EXISTS audit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    actor_id TEXT,
    actor_email TEXT,
    actor_role TEXT,
    action TEXT NOT NULL,
    resource_type TEXT NOT NULL,
    resource_id TEXT,
    severity TEXT NOT NULL DEFAULT 'info' CHECK (severity IN ('info', 'warning', 'critical')),
    details JSONB NOT NULL DEFAULT '{}'::jsonb,
    ip_address TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON audit_logs (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_action ON audit_logs (action);

-- ─── Incidents ───
CREATE TABLE IF NOT EXISTS incidents (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    disaster_type TEXT NOT NULL,
    severity TEXT NOT NULL CHECK (severity IN ('critical', 'high', 'medium', 'low')),
    status TEXT NOT NULL CHECK (status IN ('reported', 'verified', 'responding', 'contained', 'resolved')),
    state TEXT NOT NULL,
    district TEXT NOT NULL,
    area TEXT NOT NULL,
    geom GEOGRAPHY(Point, 4326) NOT NULL,
    affected_population INTEGER DEFAULT 0,
    casualties INTEGER DEFAULT 0,
    description TEXT NOT NULL,
    reported_by TEXT,
    assigned_teams JSONB NOT NULL DEFAULT '[]'::jsonb,
    notes JSONB NOT NULL DEFAULT '[]'::jsonb,
    timeline JSONB NOT NULL DEFAULT '[]'::jsonb,
    reported_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_incidents_geom ON incidents USING GIST (geom);
CREATE INDEX IF NOT EXISTS idx_incidents_status_sev ON incidents (status, severity);

-- ─── Relief Shelters ───
CREATE TABLE IF NOT EXISTS shelters (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    state TEXT NOT NULL,
    district TEXT NOT NULL,
    area TEXT NOT NULL,
    geom GEOGRAPHY(Point, 4326) NOT NULL,
    capacity INTEGER NOT NULL CHECK (capacity >= 0),
    occupancy INTEGER NOT NULL DEFAULT 0 CHECK (occupancy >= 0),
    food_stock TEXT NOT NULL DEFAULT 'adequate',
    water_stock TEXT NOT NULL DEFAULT 'adequate',
    medical_support BOOLEAN NOT NULL DEFAULT FALSE,
    accessibility_score NUMERIC(4, 2) NOT NULL DEFAULT 0.80,
    status TEXT NOT NULL CHECK (status IN ('active', 'full', 'closed', 'standby')),
    contact_number TEXT,
    in_charge_officer TEXT,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_shelters_geom ON shelters USING GIST (geom);

-- ─── Hospitals & Medical Facilities ───
CREATE TABLE IF NOT EXISTS hospitals (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    state TEXT NOT NULL,
    district TEXT NOT NULL,
    geom GEOGRAPHY(Point, 4326) NOT NULL,
    total_beds INTEGER NOT NULL DEFAULT 0,
    available_beds INTEGER NOT NULL DEFAULT 0,
    icu_beds_available INTEGER NOT NULL DEFAULT 0,
    trauma_level TEXT NOT NULL DEFAULT 'level_2',
    oxygen_status TEXT NOT NULL DEFAULT 'adequate',
    status TEXT NOT NULL DEFAULT 'operational',
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_hospitals_geom ON hospitals USING GIST (geom);

-- ─── Emergency Resources ───
CREATE TABLE IF NOT EXISTS resources (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    category TEXT NOT NULL,
    quantity INTEGER NOT NULL CHECK (quantity >= 0),
    available INTEGER NOT NULL CHECK (available >= 0),
    allocated INTEGER NOT NULL DEFAULT 0 CHECK (allocated >= 0),
    status TEXT NOT NULL,
    location_name TEXT NOT NULL,
    state TEXT NOT NULL,
    geom GEOGRAPHY(Point, 4326),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_resources_geom ON resources USING GIST (geom);

-- ─── Road Closures & Geofences ───
CREATE TABLE IF NOT EXISTS road_closures (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    road_name TEXT NOT NULL,
    state TEXT NOT NULL,
    district TEXT NOT NULL,
    reason TEXT NOT NULL,
    severity TEXT NOT NULL CHECK (severity IN ('critical', 'high', 'medium', 'low')),
    verified BOOLEAN NOT NULL DEFAULT FALSE,
    geom GEOGRAPHY(Geometry, 4326) NOT NULL,
    reported_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    cleared_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_road_closures_geom ON road_closures USING GIST (geom);

CREATE TABLE IF NOT EXISTS geofences (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL,
    hazard_type TEXT NOT NULL,
    severity TEXT NOT NULL CHECK (severity IN ('critical', 'high', 'medium', 'low')),
    area_geom GEOGRAPHY(Polygon, 4326) NOT NULL,
    active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    expires_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_geofences_geom ON geofences USING GIST (area_geom);

-- ─── External Official Data Observations ───
CREATE TABLE IF NOT EXISTS external_observations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    source TEXT NOT NULL CHECK (
        source IN ('IMD', 'CWC', 'INCOIS', 'NASA_FIRMS', 'USGS', 'ISRO_BHUVAN', 'OPEN_METEO', 'OSM')
    ),
    feed_status TEXT NOT NULL CHECK (feed_status IN ('LIVE', 'CACHED', 'SIMULATED', 'STALE', 'OFFLINE')),
    hazard_type TEXT NOT NULL,
    observed_at TIMESTAMPTZ NOT NULL,
    ingested_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    expires_at TIMESTAMPTZ,
    confidence_score NUMERIC(5, 2) NOT NULL DEFAULT 0.0,
    geom GEOGRAPHY(Point, 4326),
    payload JSONB NOT NULL,
    validation_errors JSONB NOT NULL DEFAULT '[]'::jsonb
);
CREATE INDEX IF NOT EXISTS idx_ext_obs_source_time ON external_observations (source, observed_at DESC);
CREATE INDEX IF NOT EXISTS idx_ext_obs_geom ON external_observations USING GIST (geom);

-- ─── OASIS Common Alerting Protocol (CAP) 1.2 Alerts ───
CREATE TABLE IF NOT EXISTS cap_alerts (
    identifier TEXT PRIMARY KEY,
    sender TEXT NOT NULL,
    sent TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    status TEXT NOT NULL CHECK (status IN ('Actual', 'Exercise', 'System', 'Test', 'Draft')),
    msg_type TEXT NOT NULL CHECK (msg_type IN ('Alert', 'Update', 'Cancel', 'Ack', 'Error')),
    scope TEXT NOT NULL CHECK (scope IN ('Public', 'Restricted', 'Private')),
    is_official BOOLEAN NOT NULL DEFAULT FALSE,
    source_type TEXT NOT NULL CHECK (source_type IN ('official_cap', 'platform_analytical')),
    category TEXT NOT NULL,
    event TEXT NOT NULL,
    urgency TEXT NOT NULL CHECK (urgency IN ('Immediate', 'Expected', 'Future', 'Past', 'Unknown')),
    severity TEXT NOT NULL CHECK (severity IN ('Extreme', 'Severe', 'Moderate', 'Minor', 'Unknown')),
    certainty TEXT NOT NULL CHECK (certainty IN ('Observed', 'Likely', 'Possible', 'Unlikely', 'Unknown')),
    headline TEXT NOT NULL,
    description TEXT NOT NULL,
    instruction TEXT,
    area_desc TEXT NOT NULL,
    area_polygon GEOGRAPHY(Polygon, 4326),
    dedup_hash TEXT UNIQUE NOT NULL,
    expires TIMESTAMPTZ NOT NULL,
    issued_by_user_id UUID REFERENCES users(id),
    verified_by TEXT,
    acknowledged_by JSONB NOT NULL DEFAULT '[]'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_cap_alerts_sent ON cap_alerts (sent DESC);
CREATE INDEX IF NOT EXISTS idx_cap_alerts_polygon ON cap_alerts USING GIST (area_polygon);

-- ─── Explainable Risk Assessments ───
CREATE TABLE IF NOT EXISTS risk_assessments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    region_code TEXT NOT NULL,
    region_name TEXT NOT NULL,
    geom GEOGRAPHY(Point, 4326) NOT NULL,
    overall_score NUMERIC(5, 2) NOT NULL,
    risk_level TEXT NOT NULL CHECK (risk_level IN ('critical', 'high', 'medium', 'low', 'unknown')),
    confidence_score NUMERIC(5, 2) NOT NULL,
    data_freshness_status TEXT NOT NULL CHECK (data_freshness_status IN ('LIVE', 'CACHED', 'SIMULATED', 'STALE', 'OFFLINE')),
    factor_breakdown JSONB NOT NULL,
    missing_inputs JSONB NOT NULL DEFAULT '[]'::jsonb,
    model_version TEXT NOT NULL,
    computed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_risk_region_time ON risk_assessments (region_code, computed_at DESC);

