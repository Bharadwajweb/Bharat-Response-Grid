import React from 'react';
import { MapContainer, TileLayer, CircleMarker, Tooltip } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import { Layers } from 'lucide-react';
import type { FireCluster, FireEventSummary, FireHotspot } from '../../types/fire';
import { CYCLONE_RISK_STYLES, CYCLONE_STATUS_STYLES } from '../cyclone/cycloneUtils';

interface FireMapProps {
  hotspots: FireHotspot[];
  clusters: FireCluster[];
  events: FireEventSummary[];
  hotspotStatus: 'LIVE' | 'CACHED' | 'STALE' | 'OFFLINE';
  selectedClusterId: string | null;
  onSelectCluster: (id: string) => void;
}

const CONFIDENCE_COLOR: Record<FireHotspot['confidence'], string> = {
  high: '#FDE047',
  nominal: '#FB923C',
  low: '#94A3B8',
  unknown: '#64748B',
};

function eventColor(level: string): string {
  const text = level.toLowerCase();
  if (text === 'red') return '#EF4444';
  if (text === 'orange') return '#F97316';
  return '#22C55E';
}

export const FireMap: React.FC<FireMapProps> = ({ hotspots, clusters, events, hotspotStatus, selectedClusterId, onSelectCluster }) => {
  return (
    <section className="bg-[#0D1828] border border-white/8 rounded-xl overflow-hidden flex flex-col" aria-label="Fire detections, hotspot clusters and wildfire events map">
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-white/6">
        <div className="flex items-center gap-2 min-w-0">
          <Layers size={14} className="text-orange-400 flex-shrink-0" />
          <h2 className="text-sm font-semibold text-slate-200 truncate">FIRMS detections, hotspot clusters &amp; wildfire events</h2>
        </div>
        <span className={`inline-flex items-center rounded border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${CYCLONE_STATUS_STYLES[hotspotStatus]}`}>
          FIRMS {hotspotStatus}
        </span>
      </div>

      <div className="relative">
        <MapContainer
          center={[22.5, 82]}
          zoom={5}
          minZoom={3}
          maxZoom={11}
          scrollWheelZoom={false}
          preferCanvas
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

          {hotspots.map((hotspot, index) => (
            <CircleMarker
              key={`${hotspot.acquiredAt}-${hotspot.lat}-${hotspot.lng}-${index}`}
              center={[hotspot.lat, hotspot.lng]}
              radius={2.2}
              pathOptions={{ color: CONFIDENCE_COLOR[hotspot.confidence], fillColor: CONFIDENCE_COLOR[hotspot.confidence], fillOpacity: 0.75, weight: 0 }}
              interactive={false}
            />
          ))}

          {events.map((event) => (
            <CircleMarker
              key={event.id}
              center={event.centroid}
              radius={10}
              pathOptions={{ color: eventColor(event.alertLevel), fillColor: eventColor(event.alertLevel), fillOpacity: 0.2, weight: 2, dashArray: '4 3' }}
            >
              <Tooltip direction="top" offset={[0, -8]} opacity={1}>
                <span className="font-semibold text-slate-900">{event.name}</span>
                <br />
                <span className="text-slate-700">
                  GDACS {event.alertLevel}
                  {event.areaHectares !== null ? ` · ${event.areaHectares.toLocaleString('en-IN')} ha` : ''}
                </span>
              </Tooltip>
            </CircleMarker>
          ))}

          {clusters.map((cluster) => {
            const isSelected = cluster.id === selectedClusterId;
            const style = CYCLONE_RISK_STYLES[cluster.risk.level];
            return (
              <CircleMarker
                key={cluster.id}
                center={cluster.centroid}
                radius={isSelected ? 15 : Math.min(13, 5 + Math.sqrt(cluster.hotspotCount) * 1.4)}
                pathOptions={{
                  color: isSelected ? '#FFFFFF' : style.hex,
                  fillColor: style.hex,
                  fillOpacity: isSelected ? 0.9 : 0.5,
                  weight: isSelected ? 2.5 : 1.2,
                }}
                eventHandlers={{ click: () => onSelectCluster(cluster.id) }}
              >
                <Tooltip direction="top" offset={[0, -8]} opacity={1}>
                  <span className="font-semibold text-slate-900">
                    {cluster.hotspotCount} detections · {cluster.risk.label}
                  </span>
                  <br />
                  <span className="text-slate-700">
                    Peak FRP {cluster.maxFrp} MW
                    {cluster.nearestSettlement ? ` · ${cluster.nearestSettlement.name} ${Math.round(cluster.nearestSettlement.distanceKm)} km` : ''}
                  </span>
                </Tooltip>
              </CircleMarker>
            );
          })}
        </MapContainer>
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 px-4 py-2.5 border-t border-white/6 text-[11px] text-slate-400">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: CONFIDENCE_COLOR.high }} aria-hidden /> High confidence detection
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: CONFIDENCE_COLOR.nominal }} aria-hidden /> Nominal confidence
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3.5 h-3.5 rounded-full border-2 border-orange-500 bg-orange-500/20" aria-hidden /> Cluster bubble (size = detections, colour = risk)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3.5 h-3.5 rounded-full border-2 border-dashed border-red-500" aria-hidden /> GDACS wildfire event
        </span>
      </div>
    </section>
  );
};
