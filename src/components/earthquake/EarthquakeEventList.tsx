import React from 'react';
import { Activity } from 'lucide-react';
import type { EarthquakeDataStatus, EarthquakeEventAssessment } from '../../types/earthquake';
import { formatIstDateTime } from '../flood/floodUtils';
import { EARTHQUAKE_IMPACT_STYLES, EARTHQUAKE_STATUS_STYLES } from './earthquakeUtils';

interface EarthquakeEventListProps {
  events: EarthquakeEventAssessment[];
  totalGlobal: number;
  feedStatus: EarthquakeDataStatus;
  selectedEventId: string | null;
  onSelectEvent: (id: string) => void;
}

function magnitudeBadgeClass(magnitude: number): string {
  if (magnitude >= 6) return 'text-red-400 bg-red-500/15 border-red-500/30';
  if (magnitude >= 5) return 'text-orange-400 bg-orange-500/15 border-orange-500/30';
  if (magnitude >= 4) return 'text-amber-300 bg-amber-400/15 border-amber-400/30';
  return 'text-sky-300 bg-sky-500/15 border-sky-500/30';
}

export const EarthquakeEventList: React.FC<EarthquakeEventListProps> = ({
  events,
  totalGlobal,
  feedStatus,
  selectedEventId,
  onSelectEvent,
}) => {
  return (
    <section className="bg-[#0D1828] border border-white/8 rounded-xl overflow-hidden" aria-label="Observed earthquakes in the India region, past 24 hours">
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-white/6">
        <div className="flex items-center gap-2">
          <Activity size={14} className="text-amber-400" />
          <h2 className="text-sm font-semibold text-slate-200">Observed events · India region · past 24 hours</h2>
        </div>
        <div className="flex items-center gap-2 text-[11px] text-slate-500">
          <span>{totalGlobal.toLocaleString('en-IN')} events globally in feed</span>
          <span
            className={`inline-flex items-center rounded border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${EARTHQUAKE_STATUS_STYLES[feedStatus]}`}
          >
            {feedStatus}
          </span>
        </div>
      </div>

      {events.length === 0 ? (
        <p className="px-4 py-6 text-xs text-slate-400 leading-relaxed">
          {feedStatus === 'OFFLINE'
            ? 'The USGS past-day feed is unavailable, so no recent events can be listed. Check the source status below before relying on the 30-day catalog.'
            : feedStatus === 'STALE'
              ? 'The USGS past-day feed is stale or its cached snapshot is out of date. No M2.5+ event is listed from the cached snapshot; see the 30-day catalog below.'
              : 'No M2.5+ earthquake was reported inside the India-region box (6–38°N, 68–98°E) in the past 24 hours. Smaller events below the feed threshold are not shown.'}
        </p>
      ) : (
        <ul className="divide-y divide-white/5 max-h-[420px] overflow-y-auto">
          {events.map((event) => {
            const isSelected = event.id === selectedEventId;
            const impactStyle = EARTHQUAKE_IMPACT_STYLES[event.impact.level];
            return (
              <li key={event.id}>
                <button
                  type="button"
                  onClick={() => onSelectEvent(event.id)}
                  aria-pressed={isSelected}
                  className={`w-full text-left px-4 py-3 flex items-center justify-between gap-3 transition-colors hover:bg-white/[0.03] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-amber-400/70 ${
                    isSelected ? 'bg-amber-500/[0.08] border-l-2 border-amber-400' : ''
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-14 h-11 rounded-lg flex flex-col items-center justify-center font-mono border flex-shrink-0 ${magnitudeBadgeClass(
                        event.magnitude
                      )}`}
                    >
                      <span className="text-[9px] uppercase tracking-wider opacity-70 leading-none">M</span>
                      <span className="text-sm font-extrabold leading-tight">{event.magnitude.toFixed(1)}</span>
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-white truncate">{event.place}</p>
                      <p className="text-[11px] text-slate-400 mt-0.5 truncate">
                        {Math.round(event.depthKm)} km {event.depth.label.toLowerCase()} ·{' '}
                        {event.nearestSettlement
                          ? `nearest ref. city ${event.nearestSettlement.name} (${Math.round(event.nearestSettlement.distanceKm)} km)`
                          : 'no reference city nearby'}
                      </p>
                      <p className="text-[10px] text-slate-500 mt-0.5">{formatIstDateTime(new Date(event.time).toISOString())}</p>
                    </div>
                  </div>
                  <div className="text-right flex-shrink-0">
                    <span className={`inline-flex items-center rounded border px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider ${impactStyle.bg} ${impactStyle.text} ${impactStyle.border}`}>
                      {event.impact.score !== null ? `${event.impact.score}/100 · ${event.impact.label}` : 'Not assessed'}
                    </span>
                    <p className="text-[10px] text-slate-500 mt-1">
                      {event.maxIntensity !== null ? `Peak ~MMI ${event.maxIntensity.toFixed(1)}` : 'No exposure estimate'}
                    </p>
                  </div>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
};
