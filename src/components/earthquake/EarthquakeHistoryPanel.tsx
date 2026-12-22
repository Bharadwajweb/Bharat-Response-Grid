import React from 'react';
import { CalendarDays, ExternalLink, History } from 'lucide-react';
import type { EarthquakeHistoryAnalytics } from '../../types/earthquake';
import { formatIstDateTime } from '../flood/floodUtils';
import { formatIstDate } from '../cyclone/cycloneUtils';
import { EARTHQUAKE_STATUS_STYLES } from './earthquakeUtils';

interface EarthquakeHistoryPanelProps {
  history: EarthquakeHistoryAnalytics;
}

const DEPTH_BAND_ROWS: { key: 'shallow' | 'intermediate' | 'deep'; label: string; hint: string }[] = [
  { key: 'shallow', label: 'Shallow', hint: '≤ 35 km' },
  { key: 'intermediate', label: 'Intermediate', hint: '35–70 km' },
  { key: 'deep', label: 'Deep', hint: '> 70 km' },
];

export const EarthquakeHistoryPanel: React.FC<EarthquakeHistoryPanelProps> = ({ history }) => {
  const maxDaily = Math.max(1, ...history.daily.map((day) => day.count));
  const maxBin = Math.max(1, ...history.magnitudeBins.map((bin) => bin.count));
  const maxRegion = Math.max(1, ...history.regionActivity.map((region) => region.count));
  const maxDepth = Math.max(1, ...DEPTH_BAND_ROWS.map((row) => history.depthCounts[row.key]));
  const firstDay = history.daily[0];
  const lastDay = history.daily[history.daily.length - 1];

  return (
    <section className="bg-[#0D1828] border border-white/8 rounded-xl overflow-hidden" aria-label="Thirty-day regional seismicity analytics">
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-white/6">
        <div className="flex items-center gap-2 min-w-0">
          <History size={14} className="text-sky-400 flex-shrink-0" />
          <h2 className="text-sm font-semibold text-slate-200 truncate">
            {history.windowDays}-day regional seismicity · M{history.minimumMagnitude.toFixed(1)}+
          </h2>
        </div>
        <span
          className={`inline-flex items-center rounded border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${EARTHQUAKE_STATUS_STYLES[history.status]}`}
        >
          {history.status}
        </span>
      </div>

      <div className="p-4 space-y-5">
        {history.status === 'OFFLINE' ? (
          <p className="text-xs text-slate-400 leading-relaxed">
            The USGS 30-day regional catalog is unavailable. No history analytics are shown rather than estimating seismicity from a single day&apos;s feed.
          </p>
        ) : (
          <>
            <dl className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
              <div className="rounded-lg border border-white/6 bg-[#132238] px-3 py-2">
                <dt className="text-[10px] uppercase tracking-wider text-slate-500">Catalog events</dt>
                <dd className="text-lg font-bold text-white font-mono mt-0.5">{history.total}</dd>
              </div>
              <div className="rounded-lg border border-white/6 bg-[#132238] px-3 py-2">
                <dt className="text-[10px] uppercase tracking-wider text-slate-500">Daily average</dt>
                <dd className="text-lg font-bold text-white font-mono mt-0.5">{history.dailyAverage.toFixed(1)}</dd>
              </div>
              <div className="rounded-lg border border-white/6 bg-[#132238] px-3 py-2">
                <dt className="text-[10px] uppercase tracking-wider text-slate-500">Today (UTC)</dt>
                <dd className="text-lg font-bold text-white font-mono mt-0.5">{history.todayCount}</dd>
              </div>
              <div className="rounded-lg border border-white/6 bg-[#132238] px-3 py-2">
                <dt className="text-[10px] uppercase tracking-wider text-slate-500">Today vs average</dt>
                <dd className="text-lg font-bold text-sky-300 font-mono mt-0.5">
                  {history.activityRatio !== null ? `${history.activityRatio.toFixed(2)}×` : '—'}
                </dd>
              </div>
            </dl>

            {/* Daily activity */}
            <div>
              <div className="flex items-center gap-2 mb-2">
                <CalendarDays size={13} className="text-sky-400" aria-hidden />
                <h3 className="text-[11px] font-semibold text-slate-300 uppercase tracking-wider">Daily observed events (UTC)</h3>
              </div>
              <ol
                className="flex items-end gap-[3px] h-24"
                aria-label={`Daily count of M${history.minimumMagnitude}+ earthquakes in the India region over the last ${history.windowDays} days`}
              >
                {history.daily.map((day) => (
                  <li
                    key={day.date}
                    className="flex-1 h-full flex flex-col justify-end"
                    title={`${day.date}: ${day.count} event${day.count === 1 ? '' : 's'}${day.maxMagnitude !== null ? `, max M${day.maxMagnitude.toFixed(1)}` : ''}`}
                  >
                    <span
                      className="w-full rounded-t bg-sky-400/70"
                      style={{ height: `${day.count === 0 ? 2 : Math.max(6, (day.count / maxDaily) * 100)}%` }}
                      aria-hidden
                    />
                    <span className="sr-only">
                      {day.date}: {day.count} event{day.count === 1 ? '' : 's'}
                      {day.maxMagnitude !== null ? `, maximum magnitude ${day.maxMagnitude.toFixed(1)}` : ''}
                    </span>
                  </li>
                ))}
              </ol>
              <div className="flex items-center justify-between text-[10px] text-slate-500 mt-1.5">
                <span>{firstDay ? formatIstDate(`${firstDay.date}T00:00:00Z`) : '—'}</span>
                <span>Peak day: {maxDaily} event{maxDaily === 1 ? '' : 's'}</span>
                <span>{lastDay ? formatIstDate(`${lastDay.date}T00:00:00Z`) : '—'}</span>
              </div>
            </div>

            {/* Magnitude + depth breakdown */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <h3 className="text-[11px] font-semibold text-slate-300 uppercase tracking-wider mb-2">Magnitude distribution</h3>
                <ul className="space-y-2">
                  {history.magnitudeBins.map((bin) => (
                    <li key={bin.label}>
                      <div className="flex items-center justify-between text-[11px] mb-1">
                        <span className="text-slate-300">{bin.label}</span>
                        <span className="font-mono text-slate-400">{bin.count}</span>
                      </div>
                      <div className="h-1.5 rounded-full bg-white/6 overflow-hidden" aria-hidden>
                        <div className="h-full rounded-full bg-sky-400" style={{ width: `${(bin.count / maxBin) * 100}%` }} />
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <h3 className="text-[11px] font-semibold text-slate-300 uppercase tracking-wider mb-2">Focal depth bands</h3>
                <ul className="space-y-2">
                  {DEPTH_BAND_ROWS.map((row) => (
                    <li key={row.key}>
                      <div className="flex items-center justify-between text-[11px] mb-1">
                        <span className="text-slate-300">
                          {row.label} <span className="text-slate-500">({row.hint})</span>
                        </span>
                        <span className="font-mono text-slate-400">{history.depthCounts[row.key]}</span>
                      </div>
                      <div className="h-1.5 rounded-full bg-white/6 overflow-hidden" aria-hidden>
                        <div className="h-full rounded-full bg-amber-400" style={{ width: `${(history.depthCounts[row.key] / maxDepth) * 100}%` }} />
                      </div>
                    </li>
                  ))}
                </ul>
                <p className="text-[10px] text-slate-500 mt-2">
                  Mean depth {history.meanDepthKm !== null ? `${history.meanDepthKm} km` : '—'} · median{' '}
                  {history.medianDepthKm !== null ? `${history.medianDepthKm} km` : '—'}
                </p>
              </div>
            </div>

            {/* Regional attribution */}
            <div>
              <h3 className="text-[11px] font-semibold text-slate-300 uppercase tracking-wider mb-2">
                Nearest reference city (events within 300 km)
              </h3>
              {history.regionActivity.length === 0 ? (
                <p className="text-[11px] text-slate-400">No catalog event in the window occurred within 300 km of a reference city.</p>
              ) : (
                <ul className="space-y-2">
                  {history.regionActivity.map((region) => (
                    <li key={`${region.name}-${region.state}`}>
                      <div className="flex items-center justify-between text-[11px] mb-1">
                        <span className="text-slate-300 truncate">
                          {region.name} <span className="text-slate-500">· {region.state}</span>
                        </span>
                        <span className="font-mono text-slate-400">{region.count}</span>
                      </div>
                      <div className="h-1.5 rounded-full bg-white/6 overflow-hidden" aria-hidden>
                        <div className="h-full rounded-full bg-cyan-400/80" style={{ width: `${(region.count / maxRegion) * 100}%` }} />
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* Top events */}
            {history.topEvents.length > 0 && (
              <div>
                <h3 className="text-[11px] font-semibold text-slate-300 uppercase tracking-wider mb-2">Largest events in the window</h3>
                <ul className="divide-y divide-white/5 rounded-lg border border-white/6 bg-[#132238] overflow-hidden">
                  {history.topEvents.map((event) => (
                    <li key={`top-${event.id}`} className="px-3 py-2 flex items-center justify-between gap-2 text-[11px]">
                      <div className="min-w-0">
                        <a
                          href={event.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-slate-200 hover:text-sky-300 transition-colors font-medium max-w-full"
                        >
                          <span className="truncate">{event.place}</span>
                          <ExternalLink size={10} aria-hidden className="flex-shrink-0" />
                        </a>
                        <p className="text-[10px] text-slate-500 mt-0.5">
                          {formatIstDateTime(new Date(event.time).toISOString())} · depth {Math.round(event.depthKm)} km ·{' '}
                          {event.nearestSettlement
                            ? `nearest ${event.nearestSettlement.name} (${Math.round(event.nearestSettlement.distanceKm)} km)`
                            : 'no reference city nearby'}
                        </p>
                      </div>
                      <span className="font-mono font-bold text-sky-300 flex-shrink-0">M{event.magnitude.toFixed(1)}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <p className="text-[10px] text-slate-500 leading-relaxed border-t border-white/6 pt-3">
              Catalog snapshot {history.dataTime ? formatIstDateTime(history.dataTime) : '—'} · up to the {history.eventLimit} most recent
              M{history.minimumMagnitude.toFixed(1)}+ solutions inside the India-region box. An active month is not an earthquake forecast.
            </p>
          </>
        )}
      </div>
    </section>
  );
};
