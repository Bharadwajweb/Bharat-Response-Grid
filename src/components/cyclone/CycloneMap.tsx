import React, { useEffect, useMemo } from 'react';
import { MapContainer, TileLayer, CircleMarker, Polygon, Polyline, Tooltip, useMap } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Layers } from 'lucide-react';
import type { CycloneEventDetail } from '../../types/cyclone';
import { CYCLONE_RISK_STYLES, CYCLONE_STATUS_STYLES, WIND_SWATH_COLORS } from './cycloneUtils';

const FitToEvent: React.FC<{ detail: CycloneEventDetail }> = ({ detail }) => {
  const map = useMap();
  const { event, track, swaths, cone, assessments } = detail;

  useEffect(() => {
    const points: [number, number][] = [];
    for (const point of track) points.push([point.lat, point.lng]);
    for (const swath of swaths) points.push(...swath.ring);
    if (cone) points.push(...cone);
    for (const item of assessments) if (item.inScope) points.push([item.hub.lat, item.hub.lng]);
    if (points.length < 2) return;
    map.fitBounds(L.latLngBounds(points), { padding: [28, 28], maxZoom: 7 });
  }, [event.id, track, swaths, cone, assessments, map]);

  return null;
};

interface CycloneMapProps {
  detail: CycloneEventDetail;
  selectedHubId: string | null;
  onSelectHub: (id: string) => void;
}

const SWATH_THRESHOLDS = [60, 90, 120];

export const CycloneMap: React.FC<CycloneMapProps> = ({ detail, selectedHubId, onSelectHub }) => {
  const swaths = useMemo(
    () => [...detail.swaths].sort((a, b) => a.thresholdKmh - b.thresholdKmh || Number(a.forecast) - Number(b.forecast)),
    [detail.swaths]
  );
  const hubs = useMemo(
    () => [...detail.assessments].sort((a, b) => Number(a.inScope) - Number(b.inScope)),
    [detail.assessments]
  );
  const trackPositions: [number, number][] = detail.track.map((point) => [point.lat, point.lng]);
  const latestTrackPoint = detail.track.length ? detail.track[detail.track.length - 1] : null;

  return (
    <section className="bg-[#0D1828] border border-white/8 rounded-xl overflow-hidden flex flex-col" aria-label="Cyclone track, wind swaths and coastal hub exposure map">
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-white/6">
        <div className="flex items-center gap-2 min-w-0">
          <Layers size={14} className="text-cyan-400 flex-shrink-0" />
          <h2 className="text-sm font-semibold text-slate-200 truncate">Track, wind swaths &amp; coastal exposure</h2>
        </div>
        <span className={`inline-flex items-center rounded border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${CYCLONE_STATUS_STYLES[detail.event.geometryStatus]}`}>
          Geometry {detail.event.geometryStatus}
        </span>
      </div>

      <div className="relative">
        <MapContainer
          center={[18, 82]}
          zoom={5}
          minZoom={3}
          maxZoom={11}
          scrollWheelZoom={false}
          className="h-[380px] sm:h-[460px] w-full"
          style={{ background: '#060D17' }}
        >
          {/* Stylized dark canvas basemap — satellite imagery stays exclusive to the India GIS page. */}
          <TileLayer
            attribution='Tiles &copy; Esri &mdash; Esri, DeLorme, NAVTEQ'
            url="https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}"
            maxZoom={11}
          />
          <TileLayer
            url="https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}"
            maxZoom={11}
          />

          <FitToEvent detail={detail} />

          {detail.cone && (
            <Polygon
              positions={detail.cone}
              pathOptions={{ color: '#38BDF8', weight: 1.5, fillColor: '#38BDF8', fillOpacity: 0.06, dashArray: '6 6' }}
            />
          )}

          {swaths.map((swath, index) => (
            <Polygon
              key={`${swath.thresholdKmh}-${swath.time ?? index}-${index}`}
              positions={swath.ring}
              pathOptions={{
                color: WIND_SWATH_COLORS[swath.thresholdKmh] ?? '#94A3B8',
                weight: 1.2,
                fillColor: WIND_SWATH_COLORS[swath.thresholdKmh] ?? '#94A3B8',
                fillOpacity: swath.forecast ? 0.07 : 0.15,
                dashArray: swath.forecast ? '4 4' : undefined,
              }}
            />
          ))}

          {trackPositions.length > 1 && (
            <Polyline positions={trackPositions} pathOptions={{ color: '#F8FAFC', weight: 2, opacity: 0.9 }} />
          )}

          {detail.track.map((point) => (
            <CircleMarker
              key={point.time}
              center={[point.lat, point.lng]}
              radius={2.5}
              pathOptions={{ color: '#0F172A', fillColor: '#F8FAFC', fillOpacity: 0.95, weight: 1 }}
              interactive={false}
            />
          ))}

          {latestTrackPoint && (
            <CircleMarker
              center={[latestTrackPoint.lat, latestTrackPoint.lng]}
              radius={7}
              pathOptions={{ color: '#FFFFFF', fillColor: '#EF4444', fillOpacity: 0.95, weight: 2 }}
            >
              <Tooltip direction="top" offset={[0, -8]} opacity={1}>
                <span className="font-semibold text-slate-900">{detail.event.name}</span>
                <br />
                <span className="text-slate-700">Latest observed position</span>
              </Tooltip>
            </CircleMarker>
          )}

          {hubs.map((item) => {
            const isSelected = item.hub.id === selectedHubId;
            const style = CYCLONE_RISK_STYLES[item.risk.level];
            return (
              <CircleMarker
                key={item.hub.id}
                center={[item.hub.lat, item.hub.lng]}
                radius={isSelected ? 9 : item.inScope ? 6.5 : 4}
                pathOptions={{
                  color: isSelected ? '#FFFFFF' : style.hex,
                  fillColor: style.hex,
                  fillOpacity: item.inScope ? 0.88 : 0.35,
                  weight: isSelected ? 2.5 : 1.2,
                }}
                eventHandlers={{ click: () => onSelectHub(item.hub.id) }}
              >
                <Tooltip direction="top" offset={[0, -6]} opacity={1}>
                  <span className="font-semibold text-slate-900">{item.hub.name}</span>
                  <br />
                  <span className="text-slate-700">
                    {item.risk.score !== null ? `Exposure ${item.risk.score}/100 · ${item.risk.label}` : 'Not assessed for this system'}
                  </span>
                  {item.windExposureKmh !== null && (
                    <>
                      <br />
                      <span className="text-slate-700">
                        Inside {item.windExposureKmh} km/h swath{item.windSwathForecast ? ' (forecast)' : ''}
                      </span>
                    </>
                  )}
                </Tooltip>
              </CircleMarker>
            );
          })}
        </MapContainer>
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 px-4 py-2.5 border-t border-white/6 text-[11px] text-slate-400">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-5 h-0.5 bg-slate-100 rounded" aria-hidden /> Observed track
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-5 border-t border-dashed border-sky-400" aria-hidden /> Forecast cone
        </span>
        {SWATH_THRESHOLDS.map((threshold) => (
          <span key={threshold} className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm" style={{ backgroundColor: WIND_SWATH_COLORS[threshold] }} aria-hidden />
            {threshold} km/h swath
          </span>
        ))}
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full border border-white/60 bg-slate-500" aria-hidden /> Hub exposure colour
        </span>
        <span className="ml-auto text-slate-500 hidden md:inline">Solid swaths observed · dashed swaths forecast</span>
      </div>
    </section>
  );
};
