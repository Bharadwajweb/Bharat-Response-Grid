import React from 'react';
import { Circle, CircleMarker, MapContainer, TileLayer, Tooltip } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import { Layers } from 'lucide-react';
import type {
  EarthquakeDataStatus,
  EarthquakeEventAssessment,
} from '../../types/earthquake';
import {
  EARTHQUAKE_IMPACT_STYLES,
  EARTHQUAKE_STATUS_STYLES,
  formatPopulation,
  magnitudeMarkerRadius,
} from './earthquakeUtils';

interface EarthquakeMapProps {
  events: EarthquakeEventAssessment[];
  historyEvents: EarthquakeEventAssessment[];
  selectedEvent: EarthquakeEventAssessment | null;
  feedStatus: EarthquakeDataStatus;
  historyStatus: EarthquakeDataStatus;
  onSelectEvent: (id: string) => void;
}

function tooltipTime(time: number): string {
  return new Date(time).toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: 'Asia/Kolkata',
  });
}

export const EarthquakeMap: React.FC<EarthquakeMapProps> = ({
  events,
  historyEvents,
  selectedEvent,
  feedStatus,
  historyStatus,
  onSelectEvent,
}) => {
  const dailyIds = new Set(events.map((event) => event.id));
  const historyDots = historyEvents.filter((event) => !dailyIds.has(event.id));

  return (
    <section
      className="bg-[#0D1828] border border-white/8 rounded-xl overflow-hidden flex flex-col"
      aria-label="Map of observed earthquakes in and around India with estimated shaking footprints"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-white/6">
        <div className="flex items-center gap-2 min-w-0">
          <Layers size={14} className="text-amber-400 flex-shrink-0" />
          <h2 className="text-sm font-semibold text-slate-200 truncate">
            Observed epicentres &amp; estimated shaking footprints
          </h2>
        </div>
        <div className="flex items-center gap-1.5">
          <span
            className={`inline-flex items-center rounded border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${EARTHQUAKE_STATUS_STYLES[feedStatus]}`}
          >
            USGS 24h {feedStatus}
          </span>
          <span
            className={`inline-flex items-center rounded border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${EARTHQUAKE_STATUS_STYLES[historyStatus]}`}
          >
            30D {historyStatus}
          </span>
        </div>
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
            attribution="Tiles &copy; Esri &mdash; Esri, DeLorme, NAVTEQ"
            url="https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}"
            maxZoom={11}
          />
          <TileLayer
            url="https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}"
            maxZoom={11}
          />

          {selectedEvent && selectedEvent.moderateShakingRadiusKm > 0 && (
            <Circle
              center={[selectedEvent.latitude, selectedEvent.longitude]}
              radius={selectedEvent.moderateShakingRadiusKm * 1000}
              pathOptions={{ color: '#FDE047', fillColor: '#FDE047', fillOpacity: 0.05, weight: 1.2, dashArray: '5 5' }}
              interactive={false}
            />
          )}
          {selectedEvent && selectedEvent.strongShakingRadiusKm > 0 && (
            <Circle
              center={[selectedEvent.latitude, selectedEvent.longitude]}
              radius={selectedEvent.strongShakingRadiusKm * 1000}
              pathOptions={{ color: '#F97316', fillColor: '#F97316', fillOpacity: 0.08, weight: 1.6 }}
              interactive={false}
            />
          )}

          {historyDots.map((event) => (
            <CircleMarker
              key={`history-${event.id}`}
              center={[event.latitude, event.longitude]}
              radius={3.5}
              pathOptions={{ color: '#64748B', fillColor: '#94A3B8', fillOpacity: 0.45, weight: 1, dashArray: '2 2' }}
            >
              <Tooltip direction="top" offset={[0, -6]} opacity={1}>
                <span className="font-semibold text-slate-900">M{event.magnitude.toFixed(1)} · 30-day catalog</span>
                <br />
                <span className="text-slate-700">{event.place}</span>
              </Tooltip>
            </CircleMarker>
          ))}

          {events.map((event) => {
            const isSelected = event.id === selectedEvent?.id;
            const style = EARTHQUAKE_IMPACT_STYLES[event.impact.level];
            return (
              <CircleMarker
                key={event.id}
                center={[event.latitude, event.longitude]}
                radius={magnitudeMarkerRadius(event.magnitude)}
                pathOptions={{
                  color: isSelected ? '#FFFFFF' : style.hex,
                  fillColor: style.hex,
                  fillOpacity: isSelected ? 0.85 : 0.55,
                  weight: isSelected ? 2.5 : 1.4,
                }}
                eventHandlers={{ click: () => onSelectEvent(event.id) }}
              >
                <Tooltip direction="top" offset={[0, -8]} opacity={1}>
                  <span className="font-semibold text-slate-900">
                    M{event.magnitude.toFixed(1)} · {event.depth.label} · {event.place}
                  </span>
                  <br />
                  <span className="text-slate-700">
                    {tooltipTime(event.time)} IST
                    {event.nearestSettlement
                      ? ` · ${event.nearestSettlement.name} ${Math.round(event.nearestSettlement.distanceKm)} km`
                      : ''}
                  </span>
                </Tooltip>
              </CircleMarker>
            );
          })}
        </MapContainer>
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 px-4 py-2.5 border-t border-white/6 text-[11px] text-slate-400">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-slate-400" aria-hidden /> 30-day catalog event
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-sky-400" aria-hidden /> Low impact
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-amber-400" aria-hidden /> Moderate
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-orange-500" aria-hidden /> High
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-red-500" aria-hidden /> Critical
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3.5 h-3.5 rounded-full border-2 border-orange-500 bg-orange-500/10" aria-hidden /> Estimated MMI VI+ footprint (selected)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3.5 h-3.5 rounded-full border border-dashed border-amber-300" aria-hidden /> Estimated MMI V footprint (selected)
        </span>
      </div>
      {selectedEvent && selectedEvent.exposedPlaces.length > 0 && (
        <p className="px-4 pb-3 text-[11px] text-slate-500 leading-relaxed">
          Selected event footprint: {Math.round(selectedEvent.strongShakingRadiusKm)} km estimated MMI VI+ radius ·{' '}
          {Math.round(selectedEvent.moderateShakingRadiusKm)} km estimated MMI V+ radius ·{' '}
          {formatPopulation(selectedEvent.exposedPopulation)} reference-city residents modelled at MMI V+ (bubble size scales with magnitude).
        </p>
      )}
    </section>
  );
};
