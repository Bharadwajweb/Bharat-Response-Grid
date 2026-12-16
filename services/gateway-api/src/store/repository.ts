import crypto from 'node:crypto';
import { Pool } from 'pg';
import { config } from '../config.js';
import { hashPassword } from '../security/crypto.js';
import { persistAuditLogPg, persistCapAlertPg, persistIncidentPg } from './pgQueries.js';
import type {
  AuditLogRecord,
  CapAlertRecord,
  GeofenceRecord,
  HospitalRecord,
  IncidentRecord,
  PublicUser,
  RefreshTokenRecord,
  ResourceRecord,
  RoadClosureRecord,
  ShelterRecord,
  UserRecord,
} from '../types.js';

export function toPublicUser(u: UserRecord): PublicUser {
  const { passwordHash: _pw, ...pub } = u;
  return pub;
}

class OperationalRepository {
  private pool: Pool | null = null;
  private users = new Map<string, UserRecord>();
  private refreshTokens = new Map<string, RefreshTokenRecord>();
  private incidents = new Map<string, IncidentRecord>();
  private shelters = new Map<string, ShelterRecord>();
  private hospitals = new Map<string, HospitalRecord>();
  private resources = new Map<string, ResourceRecord>();
  private capAlerts = new Map<string, CapAlertRecord>();
  private auditLogs: AuditLogRecord[] = [];
  private roadClosures = new Map<string, RoadClosureRecord>();
  private geofences = new Map<string, GeofenceRecord>();

  constructor() {
    if (config.databaseUrl) {
      this.pool = new Pool({ connectionString: config.databaseUrl, max: 10 });
    }
    this.seedInitialOperationalData();
  }

  private seedInitialOperationalData(): void {
    // Only seed non-production operator accounts when explicitly allowed outside production
    if (config.seedDevUsers) {
      const devPwHash = hashPassword(config.devSeedPassword);
      const devUsers: UserRecord[] = [
        {
          id: 'USR-NDMA-01',
          name: 'Adv. Priya Menon',
          email: 'director@ndma.gov.in',
          passwordHash: devPwHash,
          role: 'national_admin',
          commandLevel: 'national',
          avatarInitials: 'PM',
          status: 'active',
          lastActiveAt: new Date().toISOString(),
        },
        {
          id: 'USR-AP-01',
          name: 'Dr. Sunitha Rao',
          email: 'officer@apsdma.ap.gov.in',
          passwordHash: devPwHash,
          role: 'state_officer',
          commandLevel: 'state',
          stateAssigned: 'Andhra Pradesh',
          avatarInitials: 'SR',
          status: 'active',
          lastActiveAt: new Date().toISOString(),
        },
        {
          id: 'USR-VIZ-01',
          name: 'District Collector V. Kumar',
          email: 'collector@vizag.ap.gov.in',
          passwordHash: devPwHash,
          role: 'district_officer',
          commandLevel: 'district',
          stateAssigned: 'Andhra Pradesh',
          districtAssigned: 'Visakhapatnam',
          avatarInitials: 'VK',
          status: 'active',
          lastActiveAt: new Date().toISOString(),
        },
        {
          id: 'USR-NDRF-01',
          name: 'Col. D. Venkatesh',
          email: 'commandant@ndrf.gov.in',
          passwordHash: devPwHash,
          role: 'responder',
          commandLevel: 'state',
          stateAssigned: 'Andhra Pradesh',
          avatarInitials: 'DV',
          status: 'active',
          lastActiveAt: new Date().toISOString(),
        },
        {
          id: 'USR-MED-01',
          name: 'Dr. R. Narayanan',
          email: 'medical@ndma.gov.in',
          passwordHash: devPwHash,
          role: 'medical_coordinator',
          commandLevel: 'national',
          avatarInitials: 'RN',
          status: 'active',
          lastActiveAt: new Date().toISOString(),
        },
        {
          id: 'USR-RES-01',
          name: 'K. Subramanian',
          email: 'logistics@ndma.gov.in',
          passwordHash: devPwHash,
          role: 'resource_manager',
          commandLevel: 'national',
          avatarInitials: 'KS',
          status: 'active',
          lastActiveAt: new Date().toISOString(),
        },
      ];
      for (const u of devUsers) {
        this.users.set(u.id, u);
      }
    }

    // Seed baseline operational incidents, shelters, hospitals, resources
    const baseIncidents: IncidentRecord[] = [
      {
        id: 'INC-2026-001',
        title: 'Adyar River Basin Flood Watch',
        type: 'flood',
        severity: 'critical',
        status: 'responding',
        location: {
          state: 'Tamil Nadu',
          district: 'Chennai',
          area: 'Adyar, Saidapet',
          coordinates: { lat: 13.0067, lng: 80.2206 },
        },
        description: 'Elevated discharge in Adyar basin; coastal low-lying evacuation active.',
        affectedPopulation: 45000,
        casualties: 0,
        assignedTeams: ['TEAM-001', 'TEAM-003'],
        reportedAt: new Date(Date.now() - 3600_000 * 3).toISOString(),
        updatedAt: new Date().toISOString(),
        timeline: [
          {
            id: 'TL-1',
            status: 'reported',
            label: 'Initial telemetry threshold crossed',
            timestamp: new Date(Date.now() - 3600_000 * 3).toISOString(),
            actor: 'Chennai DEOC',
          },
          {
            id: 'TL-2',
            status: 'responding',
            label: 'NDRF & SDRF teams dispatched',
            timestamp: new Date(Date.now() - 3600_000 * 2).toISOString(),
            actor: 'Tamil Nadu SEOC',
          },
        ],
      },
      {
        id: 'INC-2026-002',
        title: 'Bay of Bengal Cyclonic Depression Monitoring',
        type: 'cyclone',
        severity: 'high',
        status: 'verified',
        location: {
          state: 'Andhra Pradesh',
          district: 'Bapatla',
          area: 'Nizampatnam Coastal Sector',
          coordinates: { lat: 15.9062, lng: 80.4518 },
        },
        description: 'Coastal storm preparedness and shelter staging active.',
        affectedPopulation: 120000,
        casualties: 0,
        assignedTeams: ['TEAM-002', 'TEAM-010'],
        reportedAt: new Date(Date.now() - 3600_000 * 5).toISOString(),
        updatedAt: new Date().toISOString(),
        timeline: [],
      },
    ];
    for (const inc of baseIncidents) this.incidents.set(inc.id, inc);

    const baseShelters: ShelterRecord[] = [
      {
        id: 'SH-001',
        name: 'GRK Govt School — Adyar Relief Camp',
        location: { state: 'Tamil Nadu', district: 'Chennai', area: 'Adyar', coordinates: { lat: 13.0012, lng: 80.256 } },
        capacity: 800,
        occupancy: 612,
        foodStock: 'adequate',
        waterStock: 'adequate',
        medicalSupport: true,
        accessibilityScore: 0.9,
        status: 'active',
        contactNumber: '+91-44-24567891',
        inChargeOfficer: 'Dr. S. Ramasamy',
      },
      {
        id: 'SH-003',
        name: 'Nizampatnam Cyclone Shelter',
        location: { state: 'Andhra Pradesh', district: 'Bapatla', area: 'Nizampatnam', coordinates: { lat: 15.8944, lng: 80.6517 } },
        capacity: 2000,
        occupancy: 1456,
        foodStock: 'adequate',
        waterStock: 'adequate',
        medicalSupport: true,
        accessibilityScore: 0.85,
        status: 'active',
        contactNumber: '+91-8643-234567',
        inChargeOfficer: 'IAS D. Rao',
      },
    ];
    for (const sh of baseShelters) this.shelters.set(sh.id, sh);

    const baseHospitals: HospitalRecord[] = [
      {
        id: 'HOSP-001',
        name: 'King George Hospital — Visakhapatnam',
        state: 'Andhra Pradesh',
        district: 'Visakhapatnam',
        coordinates: { lat: 17.7072, lng: 83.3059 },
        totalBeds: 1200,
        availableBeds: 210,
        icuBedsAvailable: 24,
        traumaLevel: 'level_1',
        oxygenStatus: 'adequate',
        status: 'operational',
      },
      {
        id: 'HOSP-002',
        name: 'Rajiv Gandhi Government General Hospital',
        state: 'Tamil Nadu',
        district: 'Chennai',
        coordinates: { lat: 13.0815, lng: 80.2775 },
        totalBeds: 1800,
        availableBeds: 310,
        icuBedsAvailable: 32,
        traumaLevel: 'level_1',
        oxygenStatus: 'adequate',
        status: 'operational',
      },
    ];
    for (const h of baseHospitals) this.hospitals.set(h.id, h);

    const baseResources: ResourceRecord[] = [
      {
        id: 'RES-001',
        name: 'Life Jackets',
        category: 'equipment',
        quantity: 500,
        available: 180,
        allocated: 320,
        status: 'allocated',
        location: 'Chennai Warehouse',
        state: 'Tamil Nadu',
        coordinates: { lat: 13.0827, lng: 80.2707 },
      },
      {
        id: 'RES-002',
        name: 'Rescue Boats (Inflatable)',
        category: 'vehicle',
        quantity: 45,
        available: 12,
        allocated: 33,
        status: 'deployed',
        location: 'Chennai Warehouse',
        state: 'Tamil Nadu',
        coordinates: { lat: 13.045, lng: 80.24 },
      },
    ];
    for (const r of baseResources) this.resources.set(r.id, r);

    const baseClosures: RoadClosureRecord[] = [
      {
        id: 'RC-001',
        roadName: 'NH-166 Pandoh — Kullu Valley Corridor',
        state: 'Himachal Pradesh',
        district: 'Kullu',
        reason: 'Slope failure landslide debris blocking both carriageways',
        severity: 'high',
        verified: true,
        lat: 31.6378,
        lng: 77.0652,
        radiusKm: 3.5,
        reportedAt: new Date(Date.now() - 3600_000 * 4).toISOString(),
      },
      {
        id: 'RC-002',
        roadName: 'Adyar Causeway Coastal Approach',
        state: 'Tamil Nadu',
        district: 'Chennai',
        reason: 'River waterlogging > 1.2m',
        severity: 'critical',
        verified: true,
        lat: 13.012,
        lng: 80.245,
        radiusKm: 1.5,
        reportedAt: new Date(Date.now() - 3600_000 * 2).toISOString(),
      },
    ];
    for (const c of baseClosures) this.roadClosures.set(c.id, c);

    const baseGeofences: GeofenceRecord[] = [
      {
        id: 'GF-001',
        name: 'Adyar Basin High-Inundation Perimeter',
        hazardType: 'flood',
        severity: 'critical',
        polygon: [
          [12.985, 80.2],
          [13.03, 80.2],
          [13.03, 80.265],
          [12.985, 80.265],
        ],
        active: true,
        createdAt: new Date(Date.now() - 3600_000 * 3).toISOString(),
      },
      {
        id: 'GF-002',
        name: 'Bapatla Coastal Cyclone Exclusion Zone',
        hazardType: 'cyclone',
        severity: 'critical',
        polygon: [
          [15.75, 80.35],
          [16.05, 80.35],
          [16.05, 80.72],
          [15.75, 80.72],
        ],
        active: true,
        createdAt: new Date(Date.now() - 3600_000 * 5).toISOString(),
      },
    ];
    for (const g of baseGeofences) this.geofences.set(g.id, g);
  }

  async checkDbHealth(): Promise<'connected' | 'not_configured' | 'error'> {
    if (!this.pool) return 'not_configured';
    try {
      await this.pool.query('SELECT 1');
      return 'connected';
    } catch {
      return 'error';
    }
  }

  // ─── Users ───
  findUserByEmail(email: string): UserRecord | undefined {
    const lower = email.toLowerCase();
    for (const u of this.users.values()) {
      if (u.email.toLowerCase() === lower) return u;
    }
    return undefined;
  }

  findUserById(id: string): UserRecord | undefined {
    return this.users.get(id);
  }

  listUsers(): PublicUser[] {
    return Array.from(this.users.values()).map(toPublicUser);
  }

  createUser(user: UserRecord): PublicUser {
    this.users.set(user.id, user);
    return toPublicUser(user);
  }

  updateUserStatus(id: string, status: 'active' | 'suspended'): PublicUser | undefined {
    const user = this.users.get(id);
    if (!user) return undefined;
    user.status = status;
    return toPublicUser(user);
  }

  // ─── Refresh Tokens ───
  saveRefreshToken(rec: RefreshTokenRecord): void {
    this.refreshTokens.set(rec.tokenHash, rec);
  }

  findRefreshToken(tokenHash: string): RefreshTokenRecord | undefined {
    return this.refreshTokens.get(tokenHash);
  }

  revokeRefreshToken(tokenHash: string): void {
    const rec = this.refreshTokens.get(tokenHash);
    if (rec) rec.revokedAt = new Date().toISOString();
  }

  // ─── Incidents ───
  listIncidents(): IncidentRecord[] {
    return Array.from(this.incidents.values()).sort(
      (a, b) => new Date(b.reportedAt).getTime() - new Date(a.reportedAt).getTime(),
    );
  }

  getIncident(id: string): IncidentRecord | undefined {
    return this.incidents.get(id);
  }

  createIncident(inc: IncidentRecord): IncidentRecord {
    this.incidents.set(inc.id, inc);
    if (this.pool) void persistIncidentPg(this.pool, inc).catch(() => {});
    return inc;
  }

  updateIncidentStatus(id: string, status: IncidentRecord['status'], actor: string, note?: string): IncidentRecord | undefined {
    const inc = this.incidents.get(id);
    if (!inc) return undefined;
    const now = new Date().toISOString();
    inc.status = status;
    inc.updatedAt = now;
    inc.timeline.push({
      id: `TL-${Date.now()}`,
      status,
      label: note ? `${status.toUpperCase()}: ${note}` : `Status transitioned to ${status}`,
      timestamp: now,
      actor,
    });
    if (this.pool) void persistIncidentPg(this.pool, inc).catch(() => {});
    return inc;
  }

  // ─── Shelters / Hospitals / Resources ───
  listShelters(): ShelterRecord[] {
    return Array.from(this.shelters.values());
  }

  listHospitals(): HospitalRecord[] {
    return Array.from(this.hospitals.values());
  }

  updateHospital(
    id: string,
    patch: Partial<Pick<HospitalRecord, 'availableBeds' | 'icuBedsAvailable' | 'oxygenStatus' | 'status'>>,
  ): HospitalRecord | undefined {
    const h = this.hospitals.get(id);
    if (!h) return undefined;
    Object.assign(h, patch);
    return h;
  }

  updateShelterOccupancy(id: string, occupancy: number): { shelter?: ShelterRecord; error?: string } {
    const s = this.shelters.get(id);
    if (!s) return { error: 'Shelter not found' };
    if (occupancy < 0 || occupancy > s.capacity) {
      return { error: `Occupancy (${occupancy}) must be between 0 and capacity (${s.capacity})` };
    }
    s.occupancy = occupancy;
    s.status = occupancy >= s.capacity ? 'full' : 'active';
    return { shelter: s };
  }

  listHistoricalDisasters() {
    return [
      { id: 'HIST-2014-HUDHUD', year: 2014, name: 'Cyclone Hudhud', type: 'cyclone', state: 'Andhra Pradesh', peakWindKmh: 195, affectedPopulation: 920000, sheltersActivated: 230, economicLossCrores: 21908 },
      { id: 'HIST-2015-CHENNAI', year: 2015, name: 'Chennai Urban Floods', type: 'flood', state: 'Tamil Nadu', peakRain24hMm: 494, affectedPopulation: 1800000, sheltersActivated: 410, economicLossCrores: 20000 },
      { id: 'HIST-2018-KERALA', year: 2018, name: 'Kerala Monsoon Floods & Landslides', type: 'flood', state: 'Kerala', peakRain24hMm: 398, affectedPopulation: 5400000, sheltersActivated: 3274, economicLossCrores: 31000 },
      { id: 'HIST-2019-FANI', year: 2019, name: 'Extremely Severe Cyclone Fani', type: 'cyclone', state: 'Odisha', peakWindKmh: 215, affectedPopulation: 1400000, sheltersActivated: 4800, economicLossCrores: 24176 },
      { id: 'HIST-2023-MICHAUNG', year: 2023, name: 'Cyclone Michaung', type: 'cyclone', state: 'Andhra Pradesh / Tamil Nadu', peakWindKmh: 110, affectedPopulation: 650000, sheltersActivated: 310, economicLossCrores: 8500 },
      { id: 'HIST-2024-WAYANAD', year: 2024, name: 'Wayanad Landslide Sequence', type: 'landslide', state: 'Kerala', peakRain24hMm: 572, affectedPopulation: 18500, sheltersActivated: 93, economicLossCrores: 1200 },
    ];
  }

  listResources(): ResourceRecord[] {
    return Array.from(this.resources.values());
  }

  allocateResource(id: string, qty: number): { resource?: ResourceRecord; error?: string } {
    const res = this.resources.get(id);
    if (!res) return { error: 'Resource not found' };
    if (qty <= 0 || qty > res.available) {
      return { error: `Requested quantity (${qty}) exceeds available stock (${res.available})` };
    }
    res.available -= qty;
    res.allocated += qty;
    res.status = res.available === 0 ? 'deployed' : 'allocated';
    return { resource: res };
  }

  // ─── CAP 1.2 Alerts ───
  listCapAlerts(): CapAlertRecord[] {
    return Array.from(this.capAlerts.values()).sort(
      (a, b) => new Date(b.sent).getTime() - new Date(a.sent).getTime(),
    );
  }

  getCapAlert(identifier: string): CapAlertRecord | undefined {
    return this.capAlerts.get(identifier);
  }

  findCapAlertByDedupHash(hash: string): CapAlertRecord | undefined {
    for (const a of this.capAlerts.values()) {
      if (a.dedupHash === hash && new Date(a.expires).getTime() > Date.now()) {
        return a;
      }
    }
    return undefined;
  }

  saveCapAlert(alert: CapAlertRecord): CapAlertRecord {
    this.capAlerts.set(alert.identifier, alert);
    if (this.pool) void persistCapAlertPg(this.pool, alert).catch(() => {});
    return alert;
  }

  // ─── Audit Logs ───
  appendAuditLog(entry: Omit<AuditLogRecord, 'id' | 'createdAt'>): AuditLogRecord {
    const log: AuditLogRecord = {
      ...entry,
      id: `AUD-${crypto.randomUUID().slice(0, 8).toUpperCase()}`,
      createdAt: new Date().toISOString(),
    };
    this.auditLogs.unshift(log);
    if (this.auditLogs.length > 2000) this.auditLogs.pop();
    if (this.pool) void persistAuditLogPg(this.pool, log).catch(() => {});
    return log;
  }

  listAuditLogs(limit = 100): AuditLogRecord[] {
    return this.auditLogs.slice(0, limit);
  }

  // ─── Road Closures & Geofences ───
  listRoadClosures(activeOnly = true): RoadClosureRecord[] {
    const all = Array.from(this.roadClosures.values());
    return activeOnly ? all.filter((c) => !c.clearedAt) : all;
  }

  createRoadClosure(closure: RoadClosureRecord): RoadClosureRecord {
    this.roadClosures.set(closure.id, closure);
    return closure;
  }

  clearRoadClosure(id: string): RoadClosureRecord | undefined {
    const c = this.roadClosures.get(id);
    if (!c) return undefined;
    c.clearedAt = new Date().toISOString();
    return c;
  }

  listGeofences(activeOnly = true): GeofenceRecord[] {
    const all = Array.from(this.geofences.values());
    return activeOnly ? all.filter((g) => g.active) : all;
  }

  createGeofence(geofence: GeofenceRecord): GeofenceRecord {
    this.geofences.set(geofence.id, geofence);
    return geofence;
  }

  buildOperationalTimeline(): {
    id: string;
    category: 'incident' | 'cap_alert' | 'road_closure' | 'audit';
    title: string;
    severity: string;
    timestamp: string;
    details: string;
  }[] {
    const events: {
      id: string;
      category: 'incident' | 'cap_alert' | 'road_closure' | 'audit';
      title: string;
      severity: string;
      timestamp: string;
      details: string;
    }[] = [];

    for (const inc of this.incidents.values()) {
      events.push({
        id: inc.id,
        category: 'incident',
        title: inc.title,
        severity: inc.severity,
        timestamp: inc.reportedAt,
        details: `${inc.location.district}, ${inc.location.state} — Status: ${inc.status}`,
      });
    }
    for (const alert of this.capAlerts.values()) {
      events.push({
        id: alert.identifier,
        category: 'cap_alert',
        title: `[CAP ${alert.isOfficial ? 'OFFICIAL' : 'ANALYTICAL'}] ${alert.headline}`,
        severity: alert.severity.toLowerCase(),
        timestamp: alert.sent,
        details: alert.areaDesc,
      });
    }
    for (const rc of this.roadClosures.values()) {
      events.push({
        id: rc.id,
        category: 'road_closure',
        title: `Road Closure: ${rc.roadName}`,
        severity: rc.severity,
        timestamp: rc.reportedAt,
        details: rc.reason,
      });
    }
    return events.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
  }
}

export const repo = new OperationalRepository();

