import React, { useEffect, useRef, useState } from 'react';
import { MapContainer, TileLayer, CircleMarker, Tooltip, useMap } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import { Layers } from 'lucide-react';
import type { FloodStationAssessment } from '../../types/flood';
import { RISK_STYLES, formatIstTime } from './floodUtils';

type MapLayer = 'risk' | 'rainfall' | 'discharge';

const LAYERS: { id: MapLayer; label: string; sizeHint: string }[] = [
  { id: 'risk', label: 'Risk score', sizeHint: 'Marker size and colour scale with the 0–100 flood-risk score.' },
  { id: 'rainfall', label: '24h rainfall', sizeHint: 'Marker size and colour scale with observed 24h rainfall (mm).' },
  { id: 'discharge', label: 'Discharge anomaly', sizeHint: 'Marker size and colour scale with modelled discharge as a multiple of the 7-day mean.' },
];

interface MarkerStyle {
  radius: number;
  color: string;
  fillOpacity: number;
}

function markerStyle(item: FloodStationAssessment, layer: MapLayer): MarkerStyle {
  if (layer === 'rainfall') {
    const mm = item.rainfall?.last24hMm ?? null;
    if (mm === null) return { radius: 6, color: '#64748B', fillOpacity: 0.4 };
    const color = mm >= 115.6 ? '#EF4444' : mm >= 64.5 ? '#F59E0B' : mm >= 15.6 ? '#22D3EE' : '#38BDF8';
    return { radius: Math.min(18, 6 + mm / 14), color, fillOpacity: 0.55 };
  }
  if (layer === 'discharge') {
    const ratio = item.discharge?.anomalyRatio ?? null;
    if (ratio === null) return { radius: 6, color: '#64748B', fillOpacity: 0.4 };
    const color = ratio >= 1.6 ? '#EF4444' : ratio >= 1.25 ? '#F59E0B' : ratio >= 1.0 ? '#FDE047' : '#22C55E';
    return { radius: Math.min(18, 6 + Math.max(0, ratio - 0.8) * 6), color, fillOpacity: 0.55 };
  }
  const radius = item.risk.score === null ? 6 : Math.min(15, 6 + item.risk.score / 12);
  return { radius, color: RISK_STYLES[item.risk.level].hex, fillOpacity: 0.55 };
}

function tooltipSummary(item: FloodStationAssessment, layer: MapLayer): string {
  if (layer === 'rainfall') {
    return item.rainfall ? `24h rain ${item.rainfall.last24hMm} mm · ${item.rainfall.imdCategory}` : 'Rainfall data offline';
  }
  if (layer === 'discharge') {
    return item.discharge?.anomalyRatio != null
      ? `Discharge ${item.discharge.anomalyRatio}× 7-day mean`
      : 'Discharge baseline unavailable';
  }
  return item.risk.score !== null ? `Risk ${item.risk.score}/100 · ${RISK_STYLES[item.risk.level].label}` : 'Insufficient hazard data';
}

const MapFocus: React.FC<{ id: string; lat: number; lng: number }> = ({ id, lat, lng }) => {
  const map = useMap();
  const lastId = useRef(id);
  useEffect(() => {
    if (lastId.current !== id) {
      lastId.current = id;
      map.flyTo([lat, lng], Math.max(map.getZoom(), 6), { duration: 0.7 });
    }
  }, [id, lat, lng, map]);
  return null;
};

interface FloodMapProps {
  stations: FloodStationAssessment[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}

const LEGENDS: Record<MapLayer, { color: string; label: string }[]> = {
  risk: Object.values(RISK_STYLES).map((style) => ({ color: style.hex, label: style.label })),
  rainfall: [
    { color: '#38BDF8', label: '< 15.6 mm' },
    { color: '#22D3EE', label: '15.6–64.4 mm' },
    { color: '#F59E0B', label: '64.5–115.5 mm' },
    { color: '#EF4444', label: '≥ 115.6 mm' },
  ],
  discharge: [
    { color: '#22C55E', label: '< 1.0× mean' },
    { color: '#FDE047', label: '1.0–1.25×' },
    { color: '#F59E0B', label: '1.25–1.6×' },
    { color: '#EF4444', label: '≥ 1.6×' },
    { color: '#64748B', label: 'Unavailable' },
  ],
};

export const FloodMap: React.FC<FloodMapProps> = ({ stations, selectedId, onSelect }) => {
  const [layer, setLayer] = useState<MapLayer>('risk');
  const selected = stations.find((item) => item.station.id === selectedId) ?? null;
  const activeLayer = LAYERS.find((item) => item.id === layer) ?? LAYERS[0];

  return (
    <section className="bg-[#0D1828] border border-white/8 rounded-xl overflow-hidden flex flex-col" aria-label="Flood corridor map">
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-white/6">
        <div className="flex items-center gap-2">
          <Layers size={14} className="text-cyan-400" />
          <h2 className="text-sm font-semibold text-slate-200">Flood corridor map</h2>
        </div>
        <div role="group" aria-label="Map layer" className="flex items-center gap-0.5 rounded-lg bg-[#132238] p-0.5 border border-white/6">
          {LAYERS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setLayer(item.id)}
              aria-pressed={layer === item.id}
              className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors ${
                layer === item.id
                  ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-500/30'
                  : 'text-slate-400 hover:text-slate-200 border border-transparent'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      <div className="relative">
        <MapContainer
          center={[22.2, 80]}
          zoom={5}
          minZoom={4}
          maxZoom={12}
          scrollWheelZoom={false}
          className="h-[360px] sm:h-[430px] w-full"
        >
          <TileLayer
            attribution='Tiles &copy; Esri &mdash; Esri, DeLorme, NAVTEQ'
            url="https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}"
            maxZoom={12}
          />
          <TileLayer
            url="https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}"
            maxZoom={12}
          />
          {selected && <MapFocus id={selected.station.id} lat={selected.station.lat} lng={selected.station.lng} />}
          {stations.map((item) => {
            const style = markerStyle(item, layer);
            const isSelected = item.station.id === selectedId;
            return (
              <React.Fragment key={item.station.id}>
                <CircleMarker
                  center={[item.station.lat, item.station.lng]}
                  radius={style.radius}
                  pathOptions={{
                    color: style.color,
                    fillColor: style.color,
                    fillOpacity: style.fillOpacity,
                    weight: isSelected ? 3 : 1.5,
                  }}
                  eventHandlers={{ click: () => onSelect(item.station.id) }}
                >
                  <Tooltip direction="top" offset={[0, -6]} opacity={1}>
                    <span className="text-slate-900 font-semibold">{item.station.name}</span>
                    <br />
                    <span className="text-slate-700">{tooltipSummary(item, layer)}</span>
                    <br />
                    <span className="text-slate-500">Rain updated {formatIstTime(item.provenance.rainfall.retrievedAt)} IST</span>
                  </Tooltip>
                </CircleMarker>
                {isSelected && (
                  <CircleMarker
                    center={[item.station.lat, item.station.lng]}
                    radius={style.radius + 6}
                    pathOptions={{ color: '#FFFFFF', weight: 1.5, fill: false, dashArray: '4 4' }}
                    interactive={false}
                  />
                )}
              </React.Fragment>
            );
          })}
        </MapContainer>
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 px-4 py-2.5 border-t border-white/6 text-[11px] text-slate-400">
        {LEGENDS[layer].map((entry) => (
          <span key={entry.label} className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: entry.color }} aria-hidden />
            {entry.label}
          </span>
        ))}
        <span className="ml-auto text-slate-500">{activeLayer.sizeHint}</span>
      </div>
    </section>
  );
};
