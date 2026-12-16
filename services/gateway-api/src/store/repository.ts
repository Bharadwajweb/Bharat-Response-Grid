import crypto from 'node:crypto';
import { Pool } from 'pg';
import { config } from '../config.js';
import { hashPassword } from '../security/crypto.js';
import type {
  AuditLogRecord,
  CapAlertRecord,
  HospitalRecord,
  IncidentRecord,
  PublicUser,
  RefreshTokenRecord,
  ResourceRecord,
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
    return inc;
  }

  // ─── Shelters / Hospitals / Resources ───
  listShelters(): ShelterRecord[] {
    return Array.from(this.shelters.values());
  }

  listHospitals(): HospitalRecord[] {
    return Array.from(this.hospitals.values());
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
    return log;
  }

  listAuditLogs(limit = 100): AuditLogRecord[] {
    return this.auditLogs.slice(0, limit);
  }
}

export const repo = new OperationalRepository();

