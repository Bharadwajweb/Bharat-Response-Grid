import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  MapContainer,
  TileLayer,
  Marker,
  Popup,
  Polyline,
  Polygon,
  Circle,
  useMap,
} from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  Route,
  AlertTriangle,
  ShieldAlert,
  Home,
  Building2,
  Navigation,
  Users,
  CheckCircle2,
  Info,
} from 'lucide-react';
import { useIncidentStore } from '../store/incidentStore';
import { MOCK_SHELTERS } from '../data/mockData';
import {
  apiClient,
  type EvacuationRouteResponse,
  type GeofenceItem,
  type HospitalItem,
  type RoadClosureItem,
  type ShelterAllocationResponse,
} from '../services/apiClient';
import { rankSheltersLocally } from '../utils/gisMath';
import { Button } from '../components/ui/Button';
import { ProgressBar } from '../components/ui/Card';

const FALLBACK_HOSPITALS: HospitalItem[] = [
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

const ORIGIN_ICON = L.divIcon({
  className: 'brg-origin-icon',
  html: `<div style="width:26px;height:26px;border-radius:50%;background:#EF4444;border:2px solid #fff;display:flex;align-items:center;justify-content:center;color:#fff;font-size:11px;font-weight:800;box-shadow:0 2px 8px rgba(0,0,0,0.5);">!</div>`,
  iconSize: [26, 26],
  iconAnchor: [13, 13],
});

const SHELTER_PIN = L.divIcon({
  className: 'brg-shelter-pin',
  html: `<div style="width:24px;height:24px;border-radius:50%;background:#16A34A;border:2px solid #fff;display:flex;align-items:center;justify-content:center;color:#fff;font-size:11px;font-weight:700;box-shadow:0 2px 6px rgba(0,0,0,0.4);">S</div>`,
  iconSize: [24, 24],
  iconAnchor: [12, 12],
});

const HOSP_PIN = L.divIcon({
  className: 'brg-hosp-pin',
  html: `<div style="width:24px;height:24px;border-radius:6px;background:#0284C7;border:2px solid #fff;display:flex;align-items:center;justify-content:center;color:#fff;font-size:12px;font-weight:800;box-shadow:0 2px 6px rgba(0,0,0,0.4);">+</div>`,
  iconSize: [24, 24],
  iconAnchor: [12, 12],
});

const FitBoundsController: React.FC<{ lat: number; lng: number }> = ({ lat, lng }) => {
  const map = useMap();
  useEffect(() => {
    map.flyTo([lat, lng], 11, { duration: 0.8 });
  }, [lat, lng, map]);
  return null;
};

export const EvacuationPlannerPage: React.FC = () => {
  const { incidents } = useIncidentStore();
  const [searchParams] = useSearchParams();
  const initialIncId = searchParams.get('incidentId') || incidents[0]?.id || '';

  const [selectedIncidentId, setSelectedIncidentId] = useState(initialIncId);
  const selectedIncident = useMemo(
    () => incidents.find((i) => i.id === selectedIncidentId) || incidents[0],
    [incidents, selectedIncidentId],
  );

  const [originLat, setOriginLat] = useState(selectedIncident?.location.coordinates.lat ?? 13.0067);
  const [originLng, setOriginLng] = useState(selectedIncident?.location.coordinates.lng ?? 80.2206);
  const [evacueeDemand, setEvacueeDemand] = useState(selectedIncident?.affectedPopulation ? Math.min(5000, selectedIncident.affectedPopulation) : 800);

  const [roadClosures, setRoadClosures] = useState<RoadClosureItem[]>([]);
  const [geofences, setGeofences] = useState<GeofenceItem[]>([]);
  const [hospitals, setHospitals] = useState<HospitalItem[]>(FALLBACK_HOSPITALS);

  const [allocation, setAllocation] = useState<ShelterAllocationResponse | null>(null);
  const [allocationSource, setAllocationSource] = useState<'backend_mcda' | 'local_mcda_fallback'>('local_mcda_fallback');
  const [routeResult, setRouteResult] = useState<EvacuationRouteResponse | null>(null);
  const [selectedShelterId, setSelectedShelterId] = useState<string | null>(null);
  const [loadingRoute, setLoadingRoute] = useState(false);

  // Sync origin when user selects a different incident
  const handleSelectIncident = (incId: string) => {
    setSelectedIncidentId(incId);
    const inc = incidents.find((i) => i.id === incId);
    if (inc) {
      setOriginLat(inc.location.coordinates.lat);
      setOriginLng(inc.location.coordinates.lng);
      setEvacueeDemand(Math.max(100, Math.min(10000, inc.affectedPopulation || 600)));
      setRouteResult(null);
    }
  };

  useEffect(() => {
    let active = true;
    const loadGisContext = async () => {
      try {
        const [rcRes, gfRes, hospRes] = await Promise.all([
          apiClient.fetchRoadClosures(),
          apiClient.fetchGeofences(),
          apiClient.fetchHospitals(),
        ]);
        if (!active) return;
        setRoadClosures(rcRes.roadClosures);
        setGeofences(gfRes.geofences);
        if (hospRes.hospitals.length > 0) setHospitals(hospRes.hospitals);
      } catch {
        // Offline / unconfigured gateway — retain local hospitals and empty closure warning
      }
    };
    void loadGisContext();
    return () => {
      active = false;
    };
  }, []);

  const localMcda = useMemo(
    () => rankSheltersLocally(originLat, originLng, evacueeDemand, MOCK_SHELTERS),
    [originLat, originLng, evacueeDemand],
  );

  const handleRunAllocation = async () => {
    try {
      const res = await apiClient.allocateShelters({
        originLat,
        originLng,
        evacueeDemand,
      });
      setAllocation(res);
      setAllocationSource('backend_mcda');
      if (res.ranked_shelters[0]) {
        setSelectedShelterId(res.ranked_shelters[0].shelter_id);
      }
    } catch {
      // Transparent local MCDA fallback
      setAllocation(null);
      setAllocationSource('local_mcda_fallback');
      if (localMcda[0]) {
        setSelectedShelterId(localMcda[0].shelter.id);
      }
    }
  };

  const handleComputeRoute = async (destLat: number, destLng: number, shelterId: string) => {
    setSelectedShelterId(shelterId);
    setLoadingRoute(true);
    try {
      const res = await apiClient.computeEvacuationRoute({
        originLat,
        originLng,
        destLat,
        destLng,
        roadConditionsVerified: false,
      });
      setRouteResult(res);
    } catch {
      // Direct OSRM query if Gateway/FastAPI is offline — MUST explicitly label UNVERIFIED
      try {
        const osrmUrl = `https://router.project-osrm.org/route/v1/driving/${originLng},${originLat};${destLng},${destLat}?overview=full&geometries=geojson`;
        const r = await fetch(osrmUrl);
        if (!r.ok) throw new Error('OSRM error');
        const json = (await r.json()) as {
          routes?: { distance: number; duration: number; geometry: { coordinates: [number, number][] } }[];
        };
        const best = json.routes?.[0];
        if (!best) throw new Error('No OSRM route');
        setRouteResult({
          engine: 'osrm_direct_unverified',
          route_verification_status: 'UNVERIFIED',
          road_conditions_verified: false,
          warning:
            'UNVERIFIED ROUTE: Road geometry retrieved from public OSRM, but backend road-closure & hazard-avoidance verification is OFFLINE. Do not treat as a safe evacuation route.',
          distance_km: Number((best.distance / 1000).toFixed(2)),
          duration_min: Number((best.duration / 60).toFixed(1)),
          coordinates: best.geometry.coordinates.map(([lng, lat]) => [lat, lng]),
          hazard_conflicts: [],
        });
      } catch {
        setRouteResult({
          engine: 'unavailable',
          route_verification_status: 'UNVERIFIED',
          road_conditions_verified: false,
          warning:
            'UNVERIFIED / ROUTE UNAVAILABLE: Both backend routing engine and OSRM are unreachable. Showing straight-line reference only — NOT a drivable or safe route.',
          distance_km: null,
          duration_min: null,
          coordinates: [
            [originLat, originLng],
            [destLat, destLng],
          ],
          hazard_conflicts: ['Routing telemetry offline'],
        });
      }
    } finally {
      setLoadingRoute(false);
    }
  };

  const displayShelters = allocation
    ? allocation.ranked_shelters.map((r) => ({
        id: r.shelter_id,
        name: r.name,
        score: r.mcda_score,
        remaining: r.remaining_capacity,
        capacity: r.capacity,
        occupancy: r.occupancy,
        distanceKm: r.distance_km,
        travelMin: r.estimated_travel_min,
        nearestHospital: r.nearest_hospital,
        hazardNotes: r.hazard_notes,
        lat: r.coordinates.lat,
        lng: r.coordinates.lng,
        breakdown: r.criteria_breakdown,
      }))
    : localMcda.map((l) => ({
        id: l.shelter.id,
        name: l.shelter.name,
        score: l.mcdaScore,
        remaining: l.remainingCapacity,
        capacity: l.shelter.capacity,
        occupancy: l.shelter.occupancy,
        distanceKm: l.distanceKm,
        travelMin: l.estimatedTravelMin,
        nearestHospital: null,
        hazardNotes: [] as string[],
        lat: l.shelter.location.coordinates.lat,
        lng: l.shelter.location.coordinates.lng,
        breakdown: l.breakdown,
      }));

  return (
    <div className="flex flex-col min-h-full">
      {/* Header */}
      <div className="px-6 py-4 border-b border-white/8 bg-[#07111F] flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-100 flex items-center gap-2">
            <Route size={20} className="text-cyan-400" />
            Evacuation Planning & MCDA Shelter Allocation
          </h1>
          <p className="text-xs text-slate-400 mt-0.5">
            Multi-criteria shelter ranking, hospital proximity, road-closure avoidance, and road-network routing
          </p>
        </div>

        <div className="flex items-center gap-2">
          <span
            className={`px-2.5 py-1 rounded-md text-xs font-semibold border ${
              allocationSource === 'backend_mcda'
                ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/25'
                : 'bg-amber-500/10 text-amber-300 border-amber-500/25'
            }`}
          >
            {allocationSource === 'backend_mcda' ? 'Backend MCDA Engine' : 'Local MCDA Fallback (Backend Offline)'}
          </span>
          <Button variant="primary" size="sm" onClick={handleRunAllocation} icon={<Navigation size={14} />}>
            Optimize Shelter Allocation
          </Button>
        </div>
      </div>

      {/* Main Split Grid */}
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-[380px_1fr] min-h-[600px]">
        {/* Left Panel: Parameters + Ranked Shelters */}
        <div className="border-r border-white/8 bg-[#07111F] p-4 space-y-4 overflow-y-auto max-h-[calc(100vh-120px)]">
          <div className="bg-[#0D1828] border border-white/10 rounded-xl p-3.5 space-y-3">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-300">Evacuation Demand Origin</h2>
            <div>
              <label className="text-[11px] text-slate-400 block mb-1">Active Incident Reference</label>
              <select
                value={selectedIncidentId}
                onChange={(e) => handleSelectIncident(e.target.value)}
                className="w-full bg-[#07111F] border border-white/15 rounded-lg text-xs text-slate-100 px-3 py-2"
              >
                {incidents.map((inc) => (
                  <option key={inc.id} value={inc.id}>
                    {inc.id} — {inc.location.district} ({inc.type})
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-[11px] text-slate-400 block mb-1">Origin Lat</label>
                <input
                  type="number"
                  step="0.001"
                  value={originLat}
                  onChange={(e) => setOriginLat(parseFloat(e.target.value) || originLat)}
                  className="w-full bg-[#07111F] border border-white/15 rounded-lg text-xs text-slate-100 px-2.5 py-1.5"
                />
              </div>
              <div>
                <label className="text-[11px] text-slate-400 block mb-1">Origin Lng</label>
                <input
                  type="number"
                  step="0.001"
                  value={originLng}
                  onChange={(e) => setOriginLng(parseFloat(e.target.value) || originLng)}
                  className="w-full bg-[#07111F] border border-white/15 rounded-lg text-xs text-slate-100 px-2.5 py-1.5"
                />
              </div>
            </div>
            <div>
              <label className="text-[11px] text-slate-400 block mb-1">
                Estimated Evacuee Demand: <strong className="text-slate-200">{evacueeDemand.toLocaleString()}</strong>
              </label>
              <input
                type="range"
                min={100}
                max={10000}
                step={100}
                value={evacueeDemand}
                onChange={(e) => setEvacueeDemand(parseInt(e.target.value, 10))}
                className="w-full accent-cyan-400"
              />
            </div>
          </div>

          {allocation && !allocation.sufficient_capacity && (
            <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 flex items-start gap-2">
              <ShieldAlert size={16} className="text-red-400 flex-shrink-0 mt-0.5" />
              <div className="text-xs text-red-200">
                <p className="font-bold">Insufficient Shelter Capacity</p>
                <p className="text-red-300/90 mt-0.5">
                  Capacity deficit of {allocation.capacity_deficit.toLocaleString()} persons. Activate standby shelters.
                </p>
              </div>
            </div>
          )}

          {/* Ranked Shelters */}
          <div className="space-y-2.5">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center justify-between">
              <span>MCDA Ranked Shelters ({displayShelters.length})</span>
              <span className="text-[11px] font-normal text-slate-500">Click route to inspect</span>
            </h3>

            {displayShelters.map((sh, idx) => {
              const isSelected = selectedShelterId === sh.id;
              return (
                <div
                  key={sh.id}
                  className={`p-3.5 rounded-xl border transition-colors ${
                    isSelected
                      ? 'bg-cyan-500/10 border-cyan-500/40'
                      : 'bg-[#0D1828] border-white/10 hover:border-white/20'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="text-[10px] font-bold uppercase tracking-wider text-cyan-400">
                        Rank #{idx + 1} · MCDA {sh.score}/100
                      </span>
                      <h4 className="text-xs font-bold text-slate-100 mt-0.5">{sh.name}</h4>
                    </div>
                    <Button
                      size="xs"
                      variant="secondary"
                      loading={loadingRoute && isSelected}
                      onClick={() => handleComputeRoute(sh.lat, sh.lng, sh.id)}
                    >
                      Route
                    </Button>
                  </div>

                  <div className="grid grid-cols-3 gap-2 mt-2.5 text-[11px] text-slate-300">
                    <div className="flex items-center gap-1">
                      <Home size={11} className="text-emerald-400" />
                      <span>{sh.remaining} free</span>
                    </div>
                    <div className="flex items-center gap-1">
                      <Navigation size={11} className="text-blue-400" />
                      <span>{sh.distanceKm} km</span>
                    </div>
                    <div className="flex items-center gap-1">
                      <Users size={11} className="text-amber-400" />
                      <span>~{sh.travelMin}m</span>
                    </div>
                  </div>

                  <div className="mt-2">
                    <ProgressBar
                      value={(sh.occupancy / Math.max(1, sh.capacity)) * 100}
                      color={sh.remaining < 100 ? 'amber' : 'green'}
                    />
                  </div>

                  {sh.nearestHospital && (
                    <p className="text-[11px] text-slate-400 mt-2 flex items-center gap-1">
                      <Building2 size={11} className="text-sky-400" />
                      Nearest Hospital: {sh.nearestHospital.name} ({sh.nearestHospital.distance_km} km,{' '}
                      {sh.nearestHospital.available_beds} beds)
                    </p>
                  )}

                  {sh.hazardNotes.length > 0 && (
                    <p className="text-[11px] text-red-300 mt-1.5 flex items-center gap-1">
                      <AlertTriangle size={11} className="text-red-400" />
                      {sh.hazardNotes.join('; ')}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Right Panel: Map & Route Verification Banner */}
        <div className="relative flex flex-col">
          {/* Safety Route Verification Banner */}
          {routeResult && (
            <div
              className={`px-4 py-3 border-b flex items-start justify-between gap-3 ${
                routeResult.route_verification_status === 'VERIFIED_SAFE'
                  ? 'bg-emerald-950/60 border-emerald-500/30 text-emerald-200'
                  : 'bg-amber-950/70 border-amber-500/40 text-amber-200'
              }`}
            >
              <div className="flex items-start gap-2.5 text-xs">
                {routeResult.route_verification_status === 'VERIFIED_SAFE' ? (
                  <CheckCircle2 size={16} className="text-emerald-400 flex-shrink-0 mt-0.5" />
                ) : (
                  <AlertTriangle size={16} className="text-amber-400 flex-shrink-0 mt-0.5" />
                )}
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-bold uppercase tracking-wider">
                      Status: {routeResult.route_verification_status}
                    </span>
                    <span className="text-[11px] opacity-80">Engine: {routeResult.engine}</span>
                    {routeResult.distance_km !== null && (
                      <span className="font-mono text-[11px]">
                        {routeResult.distance_km} km · ~{routeResult.duration_min} min
                      </span>
                    )}
                  </div>
                  {routeResult.warning && <p className="mt-0.5 opacity-90">{routeResult.warning}</p>}
                </div>
              </div>
            </div>
          )}

          {!routeResult && (
            <div className="px-4 py-2.5 bg-[#0D1828] border-b border-white/8 text-xs text-slate-400 flex items-center gap-2">
              <Info size={14} className="text-cyan-400" />
              Select a ranked shelter and click <strong>Route</strong> to compute road-network routing. Routes remain labeled UNVERIFIED until road conditions and hazards are verified.
            </div>
          )}

          <div className="flex-1 min-h-[480px]">
            <MapContainer
              center={[originLat, originLng]}
              zoom={11}
              style={{ height: '100%', width: '100%', background: '#07111F' }}
            >
              <FitBoundsController lat={originLat} lng={originLng} />
              <TileLayer
                attribution="&copy; OpenStreetMap contributors &copy; CARTO"
                url="https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png"
              />

              {/* Origin */}
              <Marker position={[originLat, originLng]} icon={ORIGIN_ICON}>
                <Popup>
                  <div className="text-xs">
                    <strong>Evacuation Origin</strong>
                    <p>Demand: {evacueeDemand.toLocaleString()} persons</p>
                  </div>
                </Popup>
              </Marker>

              {/* Shelters */}
              {displayShelters.map((sh) => (
                <Marker key={sh.id} position={[sh.lat, sh.lng]} icon={SHELTER_PIN}>
                  <Popup>
                    <div className="text-xs">
                      <strong>{sh.name}</strong>
                      <p>MCDA Score: {sh.score}/100</p>
                      <p>Available: {sh.remaining} / {sh.capacity}</p>
                    </div>
                  </Popup>
                </Marker>
              ))}

              {/* Hospitals */}
              {hospitals.map((h) => (
                <Marker key={h.id} position={[h.coordinates.lat, h.coordinates.lng]} icon={HOSP_PIN}>
                  <Popup>
                    <div className="text-xs">
                      <strong>{h.name}</strong>
                      <p>Beds Available: {h.availableBeds} (ICU: {h.icuBedsAvailable})</p>
                    </div>
                  </Popup>
                </Marker>
              ))}

              {/* Active Geofences */}
              {geofences.map((gf) => (
                <Polygon
                  key={gf.id}
                  positions={gf.polygon}
                  pathOptions={{ color: '#EF4444', fillColor: '#EF4444', fillOpacity: 0.14, weight: 1.5, dashArray: '4 6' }}
                >
                  <Popup>
                    <div className="text-xs">
                      <strong>{gf.name}</strong>
                      <p>{gf.hazardType} ({gf.severity})</p>
                    </div>
                  </Popup>
                </Polygon>
              ))}

              {/* Road Closures */}
              {roadClosures.map((rc) => (
                <Circle
                  key={rc.id}
                  center={[rc.lat, rc.lng]}
                  radius={rc.radiusKm * 1000}
                  pathOptions={{ color: '#F59E0B', fillColor: '#F59E0B', fillOpacity: 0.2, weight: 2 }}
                >
                  <Popup>
                    <div className="text-xs">
                      <strong>Road Closure: {rc.roadName}</strong>
                      <p>{rc.reason}</p>
                    </div>
                  </Popup>
                </Circle>
              ))}

              {/* Evacuation Route Polyline */}
              {routeResult && routeResult.coordinates.length >= 2 && (
                <Polyline
                  positions={routeResult.coordinates}
                  pathOptions={{
                    color: routeResult.route_verification_status === 'VERIFIED_SAFE' ? '#22C55E' : '#F59E0B',
                    weight: 4,
                    dashArray: routeResult.route_verification_status === 'VERIFIED_SAFE' ? undefined : '8 6',
                  }}
                />
              )}
            </MapContainer>
          </div>
        </div>
      </div>
    </div>
  );
};
