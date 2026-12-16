import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Waves, Wind, Activity, Flame, Info } from 'lucide-react';
import { Button } from '../components/ui/Button';

type HazardTab = 'flood' | 'cyclone' | 'earthquake' | 'fire';

export const HazardIntelligencePage: React.FC = () => {
  const { hazardType } = useParams<{ hazardType?: string }>();
  const navigate = useNavigate();
  const activeTab: HazardTab =
    hazardType === 'cyclone' || hazardType === 'earthquake' || hazardType === 'fire'
      ? hazardType
      : 'flood';

  // Flood inputs
  const [rainMm, setRainMm] = useState(145);
  const [riverLevel, setRiverLevel] = useState(14.2);
  const [dangerMark, setDangerMark] = useState(13.0);
  const [elevationM, setElevationM] = useState(8);

  // Cyclone inputs
  const [windKmh, setWindKmh] = useState(135);
  const [trackDistKm, setTrackDistKm] = useState(40);
  const [coastDistKm, setCoastDistKm] = useState(12);

  // Earthquake live USGS feed (NO earthquake prediction)
  const [quakes, setQuakes] = useState<{ id: string; mag: number; depth: number; place: string; time: string }[]>([]);
  const [usgsStatus, setUsgsStatus] = useState<'LIVE' | 'OFFLINE'>('OFFLINE');

  useEffect(() => {
    let active = true;
    fetch('https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/all_day.geojson')
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error('USGS error'))))
      .then((gj: { features?: { id: string; properties: { mag: number; place: string; time: number }; geometry: { coordinates: [number, number, number] } }[] }) => {
        if (!active) return;
        const rows = (gj.features || [])
          .filter((f) => {
            const [lng, lat] = f.geometry.coordinates;
            return lat >= 5 && lat <= 38.5 && lng >= 65 && lng <= 99;
          })
          .map((f) => ({
            id: f.id,
            mag: f.properties.mag ?? 0,
            depth: f.geometry.coordinates[2] ?? 0,
            place: f.properties.place || 'India Region',
            time: new Date(f.properties.time).toISOString(),
          }));
        setQuakes(rows);
        setUsgsStatus('LIVE');
      })
      .catch(() => {
        if (active) setUsgsStatus('OFFLINE');
      });
    return () => {
      active = false;
    };
  }, []);

  const floodIndex = Math.round(
    0.45 * Math.min(100, (rainMm / 204.5) * 100) +
      0.35 * Math.max(0, Math.min(100, 60 + (riverLevel - dangerMark) * 20)) +
      0.2 * Math.max(10, Math.min(100, 100 - elevationM * 1.5)),
  );

  const cycloneIndex = Math.round(
    0.45 * Math.min(100, (windKmh / 220) * 100) +
      0.35 * (Math.exp(-trackDistKm / 90) * 100) +
      0.2 * (Math.exp(-coastDistKm / 40) * 100),
  );

  const TABS: { id: HazardTab; label: string; icon: React.ReactNode }[] = [
    { id: 'flood', label: 'Flood Intelligence', icon: <Waves size={14} /> },
    { id: 'cyclone', label: 'Cyclone Intelligence', icon: <Wind size={14} /> },
    { id: 'earthquake', label: 'Earthquake Monitoring', icon: <Activity size={14} /> },
    { id: 'fire', label: 'Fire Intelligence', icon: <Flame size={14} /> },
  ];

  return (
    <div className="p-6 max-w-screen-2xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-white/8 pb-4">
        <div>
          <h1 className="text-xl font-bold text-slate-100">Domain Hazard Intelligence Engines</h1>
          <p className="text-xs text-slate-400 mt-0.5">
            Independent analytical modules for Flood, Cyclone, Earthquake (monitoring only), and Active Fire
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {TABS.map((tab) => (
            <Button
              key={tab.id}
              size="xs"
              variant={activeTab === tab.id ? 'primary' : 'secondary'}
              icon={tab.icon}
              onClick={() => navigate(`/hazards/${tab.id}`)}
            >
              {tab.label}
            </Button>
          ))}
        </div>
      </div>

      {activeTab === 'flood' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="bg-[#0D1828] border border-white/10 rounded-xl p-5 space-y-4">
            <h2 className="text-sm font-bold text-slate-100">Flood Exposure & River-Gauge Analyzer</h2>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <label className="text-slate-400 block mb-1">24h Rainfall (mm)</label>
                <input type="number" value={rainMm} onChange={(e) => setRainMm(Number(e.target.value))} className="w-full bg-[#07111F] border border-white/15 rounded-lg px-3 py-2 text-slate-100" />
              </div>
              <div>
                <label className="text-slate-400 block mb-1">Terrain Elevation (m)</label>
                <input type="number" value={elevationM} onChange={(e) => setElevationM(Number(e.target.value))} className="w-full bg-[#07111F] border border-white/15 rounded-lg px-3 py-2 text-slate-100" />
              </div>
              <div>
                <label className="text-slate-400 block mb-1">River Level (m)</label>
                <input type="number" step="0.1" value={riverLevel} onChange={(e) => setRiverLevel(Number(e.target.value))} className="w-full bg-[#07111F] border border-white/15 rounded-lg px-3 py-2 text-slate-100" />
              </div>
              <div>
                <label className="text-slate-400 block mb-1">CWC Danger Mark (m)</label>
                <input type="number" step="0.1" value={dangerMark} onChange={(e) => setDangerMark(Number(e.target.value))} className="w-full bg-[#07111F] border border-white/15 rounded-lg px-3 py-2 text-slate-100" />
              </div>
            </div>
          </div>
          <div className="bg-[#0D1828] border border-white/10 rounded-xl p-5 space-y-3">
            <span className="text-xs uppercase tracking-wider text-slate-400 font-bold">Heuristic Flood Exposure Index</span>
            <p className="text-4xl font-extrabold text-cyan-400 font-mono">{floodIndex}/100</p>
            <p className="text-xs text-slate-300">
              River Margin: <strong>{(riverLevel - dangerMark).toFixed(2)} m</strong> vs CWC Danger Mark · IMD Category:{' '}
              <strong>{rainMm >= 204.5 ? 'Extremely Heavy' : rainMm >= 115.6 ? 'Very Heavy' : rainMm >= 64.5 ? 'Heavy' : 'Moderate/Light'}</strong>
            </p>
            <p className="text-[11px] text-slate-500">
              Heuristic decision-support index based on IMD rainfall thresholds and CWC gauge offset; not a 2D hydrodynamic flood simulation.
            </p>
          </div>
        </div>
      )}

      {activeTab === 'cyclone' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="bg-[#0D1828] border border-white/10 rounded-xl p-5 space-y-4">
            <h2 className="text-sm font-bold text-slate-100">Cyclone Wind & Coastal Track Exposure</h2>
            <div className="grid grid-cols-3 gap-3 text-xs">
              <div>
                <label className="text-slate-400 block mb-1">Wind Speed (km/h)</label>
                <input type="number" value={windKmh} onChange={(e) => setWindKmh(Number(e.target.value))} className="w-full bg-[#07111F] border border-white/15 rounded-lg px-3 py-2 text-slate-100" />
              </div>
              <div>
                <label className="text-slate-400 block mb-1">Track Dist (km)</label>
                <input type="number" value={trackDistKm} onChange={(e) => setTrackDistKm(Number(e.target.value))} className="w-full bg-[#07111F] border border-white/15 rounded-lg px-3 py-2 text-slate-100" />
              </div>
              <div>
                <label className="text-slate-400 block mb-1">Coast Dist (km)</label>
                <input type="number" value={coastDistKm} onChange={(e) => setCoastDistKm(Number(e.target.value))} className="w-full bg-[#07111F] border border-white/15 rounded-lg px-3 py-2 text-slate-100" />
              </div>
            </div>
          </div>
          <div className="bg-[#0D1828] border border-white/10 rounded-xl p-5 space-y-3">
            <span className="text-xs uppercase tracking-wider text-slate-400 font-bold">Cyclone Exposure Index</span>
            <p className="text-4xl font-extrabold text-amber-400 font-mono">{cycloneIndex}/100</p>
            <p className="text-xs text-slate-300">
              IMD Classification:{' '}
              <strong>
                {windKmh >= 166 ? 'Extremely Severe Cyclonic Storm' : windKmh >= 118 ? 'Very Severe Cyclonic Storm' : windKmh >= 89 ? 'Severe Cyclonic Storm' : 'Cyclonic Storm'}
              </strong>
            </p>
          </div>
        </div>
      )}

      {activeTab === 'earthquake' && (
        <div className="space-y-4">
          <div className="p-3.5 rounded-xl bg-blue-500/10 border border-blue-500/30 text-xs text-blue-200 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Info size={16} className="text-blue-400 flex-shrink-0" />
              <span>
                <strong>Post-Event Seismic Monitoring Only:</strong> Earthquake prediction is scientifically impossible and deliberately omitted. Showing real USGS India-region events.
              </span>
            </div>
            <span className={`px-2 py-0.5 rounded font-bold text-[10px] border ${usgsStatus === 'LIVE' ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30' : 'bg-red-500/15 text-red-300 border-red-500/30'}`}>
              USGS {usgsStatus}
            </span>
          </div>

          <div className="bg-[#0D1828] border border-white/10 rounded-xl overflow-hidden">
            <table className="w-full text-xs text-left">
              <thead className="bg-[#07111F] text-slate-400 uppercase text-[11px]">
                <tr>
                  <th className="px-4 py-3">Magnitude</th>
                  <th className="px-4 py-3">Depth (km)</th>
                  <th className="px-4 py-3">Location</th>
                  <th className="px-4 py-3">Timestamp (UTC)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5 text-slate-200">
                {quakes.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-4 py-6 text-center text-slate-400">
                      {usgsStatus === 'LIVE' ? 'No M>=0 events recorded in the India bounding box over the last 24 hours.' : 'USGS feed OFFLINE.'}
                    </td>
                  </tr>
                ) : (
                  quakes.map((q) => (
                    <tr key={q.id}>
                      <td className="px-4 py-3 font-mono font-bold text-purple-300">M {q.mag.toFixed(1)}</td>
                      <td className="px-4 py-3 font-mono">{q.depth.toFixed(1)} km</td>
                      <td className="px-4 py-3">{q.place}</td>
                      <td className="px-4 py-3 font-mono text-slate-400">{q.time}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'fire' && (
        <div className="bg-[#0D1828] border border-white/10 rounded-xl p-5 space-y-3 text-xs">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-100">NASA FIRMS Thermal Hotspot Intelligence</h2>
            <span className="px-2 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30 text-[10px] font-bold">
              KEY-GATED (BACKEND ADAPTER)
            </span>
          </div>
          <p className="text-slate-300 leading-relaxed">
            Active VIIRS/MODIS fire hotspot ingestion requires a server-side <code className="text-cyan-300">NASA_FIRMS_MAP_KEY</code> configured in <code className="text-cyan-300">services/intelligence-api</code>. Never store FIRMS keys in frontend code. When enabled, spatial clustering groups thermal detections within 10 km radii and computes Fire Radiative Power (FRP) severity.
          </p>
        </div>
      )}
    </div>
  );
};

