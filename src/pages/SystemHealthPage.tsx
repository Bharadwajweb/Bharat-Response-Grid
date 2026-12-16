import React, { useEffect, useState } from 'react';
import { Server, Download, HardDrive, RefreshCw } from 'lucide-react';
import { apiClient, type CapAlertPayload, type HospitalItem, type RoadClosureItem } from '../services/apiClient';
import { useAppStore } from '../store/appStore';
import { useIncidentStore } from '../store/incidentStore';
import { MOCK_SHELTERS } from '../data/mockData';
import {
  exportSnapshotAsJson,
  loadOperationalSnapshot,
  saveOperationalSnapshot,
  type OfflineOperationalSnapshot,
} from '../utils/offlineStore';
import { Button } from '../components/ui/Button';

export const SystemHealthPage: React.FC = () => {
  const { connectionStatus, feedStatuses } = useAppStore();
  const { incidents } = useIncidentStore();
  const [health, setHealth] = useState<{ status: string; database: string; wsClients: number; timestamp: string } | null>(null);
  const [snapshot, setSnapshot] = useState<OfflineOperationalSnapshot | null>(() => loadOperationalSnapshot());

  const refreshHealth = async () => {
    try {
      const res = await apiClient.fetchHealth();
      setHealth(res);
    } catch {
      setHealth(null);
    }
  };

  useEffect(() => {
    void refreshHealth();
  }, []);

  const handleSaveOfflineSnapshot = async () => {
    let hospitals: HospitalItem[] = [];
    let roadClosures: RoadClosureItem[] = [];
    let capAlerts: CapAlertPayload[] = [];
    try {
      const [h, rc, a] = await Promise.all([
        apiClient.fetchHospitals(),
        apiClient.fetchRoadClosures(),
        apiClient.fetchAlerts(),
      ]);
      hospitals = h.hospitals;
      roadClosures = rc.roadClosures;
      capAlerts = a.alerts;
    } catch {
      // Cache current client operational view even when offline
    }
    const saved = saveOperationalSnapshot({
      incidents,
      shelters: MOCK_SHELTERS,
      hospitals,
      roadClosures,
      capAlerts,
    });
    setSnapshot(saved);
  };

  return (
    <div className="p-6 max-w-screen-2xl mx-auto space-y-6">
      <div className="flex items-center justify-between border-b border-white/8 pb-4">
        <div>
          <h1 className="text-xl font-bold text-slate-100 flex items-center gap-2">
            <Server size={20} className="text-cyan-400" />
            System Health, Monitoring & Offline Emergency Operations
          </h1>
          <p className="text-xs text-slate-400 mt-0.5">
            Gateway, database, WebSocket telemetry, and local offline emergency operational snapshots
          </p>
        </div>
        <Button size="sm" variant="secondary" icon={<RefreshCw size={14} />} onClick={refreshHealth}>
          Probe Gateway Health
        </Button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
        <div className="bg-[#0D1828] border border-white/10 rounded-xl p-4 space-y-1">
          <p className="text-slate-400 uppercase font-bold text-[11px]">Gateway API</p>
          <p className={`text-lg font-bold ${health ? 'text-emerald-400' : 'text-amber-400'}`}>
            {health ? 'ONLINE' : 'OFFLINE / UNREACHABLE'}
          </p>
          <p className="text-slate-500">Database: {health?.database ?? 'unknown'}</p>
        </div>
        <div className="bg-[#0D1828] border border-white/10 rounded-xl p-4 space-y-1">
          <p className="text-slate-400 uppercase font-bold text-[11px]">WebSocket Real-Time Bus</p>
          <p className="text-lg font-bold text-slate-100 uppercase">{connectionStatus}</p>
          <p className="text-slate-500">Active Gateway WS Clients: {health?.wsClients ?? 0}</p>
        </div>
        <div className="bg-[#0D1828] border border-white/10 rounded-xl p-4 space-y-1">
          <p className="text-slate-400 uppercase font-bold text-[11px]">Feed Adapters Tracked</p>
          <p className="text-lg font-bold text-cyan-300">{Object.keys(feedStatuses).length} Sources</p>
          <p className="text-slate-500">
            Live: {Object.values(feedStatuses).filter((s) => s === 'LIVE').length} · Offline:{' '}
            {Object.values(feedStatuses).filter((s) => s === 'OFFLINE').length}
          </p>
        </div>
      </div>

      {/* Offline Emergency Operations Snapshot Manager */}
      <div className="bg-[#0D1828] border border-white/10 rounded-xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-slate-100 flex items-center gap-2">
              <HardDrive size={16} className="text-amber-400" />
              Offline Emergency Operations Snapshot
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Cache critical incidents, shelters, hospitals, road closures, and CAP alerts locally for disconnected EOC operation
            </p>
          </div>
          <div className="flex gap-2">
            <Button size="sm" variant="primary" onClick={handleSaveOfflineSnapshot}>
              Cache Snapshot Locally
            </Button>
            {snapshot && (
              <Button size="sm" variant="outline" icon={<Download size={14} />} onClick={() => exportSnapshotAsJson(snapshot)}>
                Export JSON Bundle
              </Button>
            )}
          </div>
        </div>

        {snapshot ? (
          <div className="p-3.5 rounded-lg bg-[#07111F] border border-white/8 text-xs text-slate-300 flex flex-wrap gap-6">
            <span>Last Cached: <strong className="text-cyan-300">{new Date(snapshot.savedAt).toLocaleString('en-IN')}</strong></span>
            <span>Incidents: <strong>{snapshot.incidents.length}</strong></span>
            <span>Shelters: <strong>{snapshot.shelters.length}</strong></span>
            <span>Hospitals: <strong>{snapshot.hospitals.length}</strong></span>
            <span>Road Closures: <strong>{snapshot.roadClosures.length}</strong></span>
          </div>
        ) : (
          <p className="text-xs text-slate-500">No offline operational snapshot cached yet.</p>
        )}
      </div>
    </div>
  );
};
