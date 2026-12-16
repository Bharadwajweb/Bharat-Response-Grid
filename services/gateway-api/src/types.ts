export type UserRole =
  | 'national_admin'
  | 'state_officer'
  | 'district_officer'
  | 'responder'
  | 'medical_coordinator'
  | 'resource_manager'
  | 'citizen';

export type CommandLevel = 'national' | 'state' | 'district' | 'public';

export type Severity = 'critical' | 'high' | 'medium' | 'low';
export type IncidentStatus = 'reported' | 'verified' | 'responding' | 'contained' | 'resolved';
export type FeedStatus = 'LIVE' | 'CACHED' | 'SIMULATED' | 'STALE' | 'OFFLINE';

export interface UserRecord {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  role: UserRole;
  commandLevel: CommandLevel;
  stateAssigned?: string;
  districtAssigned?: string;
  avatarInitials: string;
  status: 'active' | 'suspended';
  lastActiveAt: string;
}

export interface PublicUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  commandLevel: CommandLevel;
  stateAssigned?: string;
  districtAssigned?: string;
  avatarInitials: string;
  status: 'active' | 'suspended';
  lastActiveAt: string;
}

export interface RefreshTokenRecord {
  id: string;
  userId: string;
  tokenHash: string;
  expiresAt: string;
  revokedAt?: string;
}

export interface IncidentRecord {
  id: string;
  title: string;
  type: string;
  severity: Severity;
  status: IncidentStatus;
  location: {
    state: string;
    district: string;
    area: string;
    coordinates: { lat: number; lng: number };
  };
  description: string;
  affectedPopulation: number;
  casualties: number;
  assignedTeams: string[];
  reportedBy?: string;
  reportedAt: string;
  updatedAt: string;
  timeline: { id: string; status: IncidentStatus; label: string; timestamp: string; actor: string }[];
}

export interface ShelterRecord {
  id: string;
  name: string;
  location: {
    state: string;
    district: string;
    area: string;
    coordinates: { lat: number; lng: number };
  };
  capacity: number;
  occupancy: number;
  foodStock: 'adequate' | 'low' | 'critical' | 'none';
  waterStock: 'adequate' | 'low' | 'critical' | 'none';
  medicalSupport: boolean;
  accessibilityScore: number;
  status: 'active' | 'full' | 'closed' | 'standby';
  contactNumber: string;
  inChargeOfficer: string;
}

export interface HospitalRecord {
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
  status: 'operational' | 'overloaded' | 'offline';
}

export interface ResourceRecord {
  id: string;
  name: string;
  category: 'medical' | 'vehicle' | 'equipment' | 'personnel' | 'supply';
  quantity: number;
  available: number;
  allocated: number;
  status: 'available' | 'allocated' | 'in-transit' | 'deployed' | 'maintenance';
  location: string;
  state: string;
  coordinates?: { lat: number; lng: number };
}

export interface CapAlertRecord {
  identifier: string;
  sender: string;
  sent: string;
  status: 'Actual' | 'Exercise' | 'System' | 'Test' | 'Draft';
  msgType: 'Alert' | 'Update' | 'Cancel' | 'Ack' | 'Error';
  scope: 'Public' | 'Restricted' | 'Private';
  isOfficial: boolean;
  sourceType: 'official_cap' | 'platform_analytical';
  category: 'Geo' | 'Met' | 'Safety' | 'Rescue' | 'Fire' | 'Health' | 'Env' | 'Infra' | 'Other';
  event: string;
  urgency: 'Immediate' | 'Expected' | 'Future' | 'Past' | 'Unknown';
  severity: 'Extreme' | 'Severe' | 'Moderate' | 'Minor' | 'Unknown';
  certainty: 'Observed' | 'Likely' | 'Possible' | 'Unlikely' | 'Unknown';
  headline: string;
  description: string;
  instruction?: string;
  areaDesc: string;
  polygon?: [number, number][];
  dedupHash: string;
  expires: string;
  issuedByUserId: string;
  verifiedBy?: string;
  acknowledgedBy: { userId: string; userName: string; acknowledgedAt: string }[];
}

export interface AuditLogRecord {
  id: string;
  actorId: string;
  actorEmail: string;
  actorRole: string;
  action: string;
  resourceType: string;
  resourceId?: string;
  severity: 'info' | 'warning' | 'critical';
  details: Record<string, unknown>;
  ipAddress?: string;
  createdAt: string;
}

export interface RoadClosureRecord {
  id: string;
  roadName: string;
  state: string;
  district: string;
  reason: string;
  severity: Severity;
  verified: boolean;
  lat: number;
  lng: number;
  radiusKm: number;
  reportedAt: string;
  clearedAt?: string;
}

export interface GeofenceRecord {
  id: string;
  name: string;
  hazardType: string;
  severity: Severity;
  polygon: [number, number][];
  active: boolean;
  createdAt: string;
  expiresAt?: string;
}

