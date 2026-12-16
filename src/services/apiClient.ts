import type { Incident, User } from '../types';

export interface AuthSession {
  accessToken: string;
  refreshToken: string;
  user: User;
}

export interface CapAlertPayload {
  identifier: string;
  sender: string;
  sent: string;
  status: 'Actual' | 'Exercise' | 'System' | 'Test' | 'Draft';
  msgType: 'Alert' | 'Update' | 'Cancel' | 'Ack' | 'Error';
  scope: 'Public' | 'Restricted' | 'Private';
  isOfficial: boolean;
  sourceType: 'official_cap' | 'platform_analytical';
  category: string;
  event: string;
  urgency: string;
  severity: string;
  certainty: string;
  headline: string;
  description: string;
  instruction?: string;
  areaDesc: string;
  expires: string;
  verifiedBy?: string;
  acknowledgedBy: { userId: string; userName: string; acknowledgedAt: string }[];
}

export interface RoadClosureItem {
  id: string;
  roadName: string;
  state: string;
  district: string;
  reason: string;
  severity: 'critical' | 'high' | 'medium' | 'low';
  verified: boolean;
  lat: number;
  lng: number;
  radiusKm: number;
  reportedAt: string;
}

export interface GeofenceItem {
  id: string;
  name: string;
  hazardType: string;
  severity: 'critical' | 'high' | 'medium' | 'low';
  polygon: [number, number][];
  active: boolean;
  createdAt: string;
}

export interface EvacuationRouteResponse {
  engine: string;
  route_verification_status: 'VERIFIED_SAFE' | 'UNVERIFIED';
  warning: string | null;
  distance_km: number | null;
  duration_min: number | null;
  coordinates: [number, number][];
  hazard_conflicts: string[];
  road_conditions_verified: boolean;
}

export interface ShelterAllocationResponse {
  evacuee_demand: number;
  total_available_capacity: number;
  capacity_deficit: number;
  sufficient_capacity: boolean;
  ranked_shelters: {
    shelter_id: string;
    name: string;
    mcda_score: number;
    remaining_capacity: number;
    capacity: number;
    occupancy: number;
    distance_km: number;
    estimated_travel_min: number;
    nearest_hospital: { id: string; name: string; distance_km: number; available_beds: number } | null;
    hazard_notes: string[];
    criteria_breakdown: Record<string, number>;
    coordinates: { lat: number; lng: number };
  }[];
  allocation_plan: {
    shelter_id: string;
    shelter_name: string;
    assigned_evacuees: number;
    mcda_score: number;
    distance_km: number;
  }[];
  rejected_shelters: { id: string; name: string; reason: string }[];
  methodology: string;
}

export interface HospitalItem {
  id: string;
  name: string;
  state: string;
  district: string;
  coordinates: { lat: number; lng: number };
  totalBeds: number;
  availableBeds: number;
  icuBedsAvailable: number;
  traumaLevel: string;
  oxygenStatus: 'adequate' | 'low' | 'critical';
  status: string;
}

export interface ExplainableRiskResponse {
  region_code: string;
  region_name: string;
  hazard_type: string;
  overall_score: number;
  risk_level: 'critical' | 'high' | 'medium' | 'low' | 'unknown';
  confidence_score: number;
  uncertainty_margin: number;
  data_freshness_status: 'LIVE' | 'CACHED' | 'SIMULATED' | 'STALE' | 'OFFLINE';
  factor_breakdown: {
    factor: string;
    raw_value: number | string | null;
    normalized_score: number;
    weight: number;
    weighted_contribution: number;
    rationale: string;
  }[];
  missing_inputs: string[];
  model_disclaimer: string;
  model_version: string;
  computed_at: string;
}

export interface AuditLogItem {
  id: string;
  actorId: string;
  actorEmail: string;
  actorRole: string;
  action: string;
  resourceType: string;
  resourceId?: string;
  severity: 'info' | 'warning' | 'critical';
  details: Record<string, unknown>;
  createdAt: string;
}

export interface HistoricalDisasterItem {
  id: string;
  year: number;
  name: string;
  type: string;
  state: string;
  peakWindKmh?: number;
  peakRain24hMm?: number;
  affectedPopulation: number;
  sheltersActivated: number;
  economicLossCrores: number;
}

export interface ObservationEnvelope {
  source: string;
  feed_status: 'LIVE' | 'CACHED' | 'SIMULATED' | 'STALE' | 'OFFLINE';
  observed_at: string | null;
  ingested_at: string;
  age_seconds: number | null;
  confidence_score: number;
  source_url: string;
  license_note: string;
  is_available: boolean;
  error: string | null;
  validation_errors: string[];
  records: Record<string, unknown>[];
}

export function getGatewayBaseUrl(): string {
  const env = (import.meta as unknown as { env?: Record<string, string | boolean | undefined> }).env;
  const configured = env?.VITE_GATEWAY_API_URL as string | undefined;
  if (configured && configured.trim()) return configured.replace(/\/+$/, '');
  if (env?.DEV) return 'http://localhost:4000';
  // On separate static hosting (e.g. Vercel), require explicit VITE_GATEWAY_API_URL
  return '';
}

export function getGatewayWsUrl(): string {
  const env = (import.meta as unknown as { env?: Record<string, string | boolean | undefined> }).env;
  const configuredWs = env?.VITE_GATEWAY_WS_URL as string | undefined;
  if (configuredWs && configuredWs.trim()) return configuredWs.replace(/\/+$/, '');
  const apiUrl = getGatewayBaseUrl();
  if (!apiUrl) return '';
  return `${apiUrl.replace(/^http/i, 'ws')}/ws`;
}

class ApiClient {
  private accessToken: string | null = null;
  private refreshToken: string | null = null;

  setTokens(accessToken: string | null, refreshToken: string | null): void {
    this.accessToken = accessToken;
    this.refreshToken = refreshToken;
  }

  private async request<T>(path: string, init: RequestInit = {}, retryOn401 = true): Promise<T> {
    const baseUrl = getGatewayBaseUrl();
    if (!baseUrl) {
      throw new Error('VITE_GATEWAY_API_URL is not configured for this deployment.');
    }

    const headers = new Headers(init.headers);
    if (!headers.has('Content-Type') && init.body) {
      headers.set('Content-Type', 'application/json');
    }
    if (this.accessToken) {
      headers.set('Authorization', `Bearer ${this.accessToken}`);
    }

    const response = await fetch(`${baseUrl}${path}`, { ...init, headers });

    if (response.status === 401 && retryOn401 && this.refreshToken) {
      const refreshed = await this.tryRefresh();
      if (refreshed) {
        return this.request<T>(path, init, false);
      }
    }

    if (!response.ok) {
      const errBody = await response.json().catch(() => ({}));
      throw new Error((errBody as { error?: string }).error || `Request failed (${response.status})`);
    }
    return response.json() as Promise<T>;
  }

  private async tryRefresh(): Promise<boolean> {
    const baseUrl = getGatewayBaseUrl();
    if (!baseUrl || !this.refreshToken) return false;
    try {
      const res = await fetch(`${baseUrl}/api/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken: this.refreshToken }),
      });
      if (!res.ok) return false;
      const data = (await res.json()) as AuthSession;
      this.accessToken = data.accessToken;
      this.refreshToken = data.refreshToken;
      return true;
    } catch {
      return false;
    }
  }

  async login(email: string, password: string): Promise<AuthSession> {
    const session = await this.request<AuthSession>(
      '/api/auth/login',
      {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      },
      false,
    );
    this.setTokens(session.accessToken, session.refreshToken);
    return session;
  }

  async logout(): Promise<void> {
    const token = this.refreshToken;
    this.setTokens(null, null);
    if (token && getGatewayBaseUrl()) {
      await fetch(`${getGatewayBaseUrl()}/api/auth/logout`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken: token }),
      }).catch(() => {});
    }
  }

  async submitCitizenSos(payload: {
    type: 'flood' | 'cyclone' | 'earthquake' | 'fire' | 'landslide' | 'other';
    locationText: string;
    description: string;
    lat?: number;
    lng?: number;
  }): Promise<{ trackingId: string; incident: Incident }> {
    return this.request('/api/incidents/citizen-sos', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async fetchAlerts(): Promise<{ alerts: CapAlertPayload[] }> {
    return this.request('/api/alerts');
  }

  async fetchOfficialFeed(source: string, lat: number, lng: number): Promise<ObservationEnvelope> {
    return this.request(`/api/intelligence/feeds/${encodeURIComponent(source)}?lat=${lat}&lng=${lng}`);
  }

  async fetchRoadClosures(): Promise<{ roadClosures: RoadClosureItem[] }> {
    return this.request('/api/gis/road-closures');
  }

  async fetchGeofences(): Promise<{ geofences: GeofenceItem[] }> {
    return this.request('/api/gis/geofences');
  }

  async fetchHospitals(): Promise<{ hospitals: HospitalItem[] }> {
    return this.request('/api/ops/hospitals');
  }

  async computeEvacuationRoute(payload: {
    originLat: number;
    originLng: number;
    destLat: number;
    destLng: number;
    roadConditionsVerified?: boolean;
  }): Promise<EvacuationRouteResponse> {
    return this.request('/api/gis/evacuation/route', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async allocateShelters(payload: {
    originLat: number;
    originLng: number;
    evacueeDemand: number;
  }): Promise<ShelterAllocationResponse> {
    return this.request('/api/gis/evacuation/allocate', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async fetchOperationalTimeline(): Promise<{
    events: { id: string; category: string; title: string; severity: string; timestamp: string; details: string }[];
  }> {
    return this.request('/api/gis/timeline');
  }

  async issueCapAlert(payload: {
    sourceType: 'official_cap' | 'platform_analytical';
    category: string;
    event: string;
    urgency: string;
    severity: string;
    certainty: string;
    headline: string;
    description: string;
    instruction?: string;
    areaDesc: string;
    expiresInMinutes?: number;
  }): Promise<{ alert: CapAlertPayload }> {
    return this.request('/api/alerts', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async acknowledgeCapAlert(identifier: string): Promise<{ alert: CapAlertPayload }> {
    return this.request(`/api/alerts/${encodeURIComponent(identifier)}/acknowledge`, {
      method: 'POST',
    });
  }

  async assessRisk(payload: Record<string, unknown>): Promise<ExplainableRiskResponse> {
    return this.request('/api/intelligence/risk/assess', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async fetchImpactGraph(): Promise<{
    node_count: number;
    edge_count: number;
    nodes: { id: string; type: string; label: string; status?: string; severity?: string }[];
    edges: { from: string; to: string; relation: string; distance_km: number }[];
    cascading_impacts: { node_id: string; node_type: string; impact: string; severity: string }[];
  }> {
    return this.request('/api/intelligence/impact-graph', { method: 'POST', body: '{}' });
  }

  async fetchBottlenecks(): Promise<{
    bottleneck_count: number;
    critical_count: number;
    bottlenecks: { domain: string; id: string; name: string; state: string; severity: string; metric: string; recommendation: string }[];
  }> {
    return this.request('/api/intelligence/bottlenecks', { method: 'POST', body: '{}' });
  }

  async runDigitalTwin(payload: Record<string, unknown>): Promise<Record<string, unknown>> {
    return this.request('/api/intelligence/digital-twin', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async updateHospital(
    id: string,
    patch: { availableBeds?: number; icuBedsAvailable?: number; oxygenStatus?: 'adequate' | 'low' | 'critical'; status?: 'operational' | 'overloaded' | 'offline' },
  ): Promise<{ hospital: HospitalItem }> {
    return this.request(`/api/ops/hospitals/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
  }

  async fetchHistoricalDisasters(): Promise<{ events: HistoricalDisasterItem[] }> {
    return this.request('/api/ops/historical');
  }

  async fetchAuditLogs(): Promise<{ logs: AuditLogItem[] }> {
    return this.request('/api/ops/audit-logs');
  }

  async fetchHealth(): Promise<{ status: string; service: string; version: string; database: string; wsClients: number; timestamp: string }> {
    return this.request('/health');
  }
}

export const apiClient = new ApiClient();

