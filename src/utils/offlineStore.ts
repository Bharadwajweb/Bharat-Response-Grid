import type { Incident, Shelter } from '../types';
import type { CapAlertPayload, HospitalItem, RoadClosureItem } from '../services/apiClient';

const STORAGE_KEY = 'brg_offline_operational_snapshot_v2';

export interface OfflineOperationalSnapshot {
  savedAt: string;
  incidents: Incident[];
  shelters: Shelter[];
  hospitals: HospitalItem[];
  roadClosures: RoadClosureItem[];
  capAlerts: CapAlertPayload[];
}

export function saveOperationalSnapshot(snapshot: Omit<OfflineOperationalSnapshot, 'savedAt'>): OfflineOperationalSnapshot {
  const full: OfflineOperationalSnapshot = {
    ...snapshot,
    savedAt: new Date().toISOString(),
  };
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(full));
    }
  } catch {
    // Storage quota exceeded or restricted
  }
  return full;
}

export function loadOperationalSnapshot(): OfflineOperationalSnapshot | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as OfflineOperationalSnapshot;
  } catch {
    return null;
  }
}

export function exportSnapshotAsJson(snapshot: OfflineOperationalSnapshot): void {
  const blob = new Blob([JSON.stringify(snapshot, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `brg-offline-ops-${snapshot.savedAt.slice(0, 19).replace(/:/g, '-')}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

