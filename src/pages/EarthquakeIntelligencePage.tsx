import React, { useMemo, useState } from 'react';
import useSWR from 'swr';
import {
  Activity,
  BookOpen,
  ExternalLink,
  Gauge,
  Info,
  Radio,
  RefreshCw,
  ShieldAlert,
  TrendingUp,
} from 'lucide-react';
import type { EarthquakeOverviewResponse } from '../types/earthquake';
import { fetchEarthquakeOverviewApi } from '../utils/api';
import { Button } from '../components/ui/Button';
import { formatIstDateTime } from '../components/flood/floodUtils';
import { EARTHQUAKE_STATUS_STYLES } from '../components/earthquake/earthquakeUtils';
import { EarthquakeMap } from '../components/earthquake/EarthquakeMap';
import { EarthquakeEventList } from '../components/earthquake/EarthquakeEventList';
import { EarthquakeEventPanel } from '../components/earthquake/EarthquakeEventPanel';
import { EarthquakeHistoryPanel } from '../components/earthquake/EarthquakeHistoryPanel';

const FACTOR_LABELS: Record<string, string> = {
  magnitude: 'Magnitude',
  depth: 'Focal depth',
  populationExposure: 'Population exposure',
  seismicZone: 'Seismic zone vulnerability',
};

const LoadingSkeleton: React.FC = () => (
  <div className="space-y-5" role="status" aria-live="polite">
    <span className="sr-only">Loading earthquake intelligence from USGS observed feeds…</span>
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
      {[0, 1, 2, 3].map((item) => (
        <div key={item} className="skeleton h-24 rounded-xl" />
      ))}
    </div>
    <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_400px] gap-5">
      <div className="space-y-5">
        <div className="skeleton h-[480px] rounded-xl" />
        <div className="skeleton h-64 rounded-xl" />
      </div>
      <div className="skeleton h-[560px] rounded-xl" />
    </div>
  </div>
);

export const EarthquakeIntelligencePage: React.FC = () => {
  const { data, error, isLoading, isValidating, mutate } = useSWR<EarthquakeOverviewResponse>(
    '/api/earthquake/overview',
    fetchEarthquakeOverviewApi,
    { refreshInterval: 5 * 60_000, revalidateOnFocus: false }
  );

  const [selectedEventId, setSelectedEventId] = useState<string | null>(null);

  const effectiveEventId = useMemo(() => {
    if (!data) return null;
    if (selectedEventId && data.events.some((event) => event.id === selectedEventId)) return selectedEventId;
    return data.events[0]?.id ?? null;
  }, [data, selectedEventId]);

  const selectedEvent = data ? data.events.find((event) => event.id === effectiveEventId) ?? null : null;
  const topEvent = data?.events[0] ?? null;
  const displayEvent = selectedEvent ?? data?.history.largest ?? null;
  const strongestEvent = useMemo(() => {
    if (!data || data.events.length === 0) return null;
    return data.events.reduce((best, event) => (event.magnitude > best.magnitude ? event : best), data.events[0]);
  }, [data]);

  return (
    <div className="flex flex-col min-h-full bg-[#07111F] text-slate-100">
      <div className="w-full max-w-[1500px] mx-auto px-4 sm:px-6 py-5 space-y-5">
        {/* Header */}
        <header className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-white/8 pb-5">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-500/35 flex items-center justify-center text-amber-300 flex-shrink-0">
              <Activity size={20} />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl font-bold tracking-tight text-white">Earthquake Intelligence</h1>
                <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded border border-amber-500/30 bg-amber-500/10 text-[10px] font-bold uppercase tracking-wider text-amber-300">
                  <Radio size={10} aria-hidden /> USGS · M2.5+ 24h · India region
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-1 max-w-2xl">
                Observed USGS earthquake solutions inside the India-region box (6–38°N, 68–98°E), with depth and energy analysis,
                reference-city shaking exposure, explainable impact screening and 30-day seismicity analytics. No prediction is made.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 flex-shrink-0">
            {data && (
              <span className="text-[11px] text-slate-400 hidden sm:block text-right">
                Assessment generated
                <br />
                <span className="font-mono text-slate-300">{formatIstDateTime(data.generatedAt)}</span>
              </span>
            )}
            <Button
              variant="outline"
              size="sm"
              onClick={() => mutate()}
              loading={isValidating}
              icon={<RefreshCw size={13} />}
              className="border-white/12 text-xs hover:bg-white/5"
            >
              Refresh
            </Button>
          </div>
        </header>

        {error && !data && (
          <div role="alert" className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-xs text-red-200">
              Earthquake intelligence could not be loaded. The USGS feed may be temporarily unavailable — retry shortly and rely on IMD/NDMA
              bulletins for operational decisions.
            </p>
            <Button variant="secondary" size="sm" onClick={() => mutate()} icon={<RefreshCw size={13} />} className="text-xs w-fit">
              Retry
            </Button>
          </div>
        )}

        {isLoading && !data && <LoadingSkeleton />}

        {data && (
          <>
            {/* Disclaimer */}
            <div className="p-3.5 bg-blue-950/25 border border-blue-500/25 rounded-xl flex items-start gap-3">
              <Info size={17} className="text-blue-400 flex-shrink-0 mt-0.5" />
              <p className="text-xs text-slate-300 leading-relaxed">
                <strong className="text-blue-300 font-semibold">Planning-grade screening — no earthquake prediction: </strong>
                {data.disclaimer}
              </p>
            </div>

            {/* KPI strip */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
              <div className="bg-[#0D1828] border border-white/8 rounded-xl p-4">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] text-slate-400 uppercase tracking-wider">In-region events (24h)</span>
                  <span className={`inline-flex items-center rounded border px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider ${EARTHQUAKE_STATUS_STYLES[data.feed.status]}`}>
                    {data.feed.status}
                  </span>
                </div>
                {data.feed.status === 'OFFLINE' ? (
                  <>
                    <div className="text-2xl font-bold text-slate-500 font-mono mt-1.5">—</div>
                    <span className="text-[11px] text-slate-500 mt-0.5 block">USGS past-day feed offline</span>
                  </>
                ) : (
                  <>
                    <div className="text-2xl font-bold text-white font-mono mt-1.5">{data.feed.inRegion}</div>
                    <span className="text-[11px] text-slate-500 mt-0.5 block">
                      of {data.feed.totalGlobal} global events in feed
                    </span>
                  </>
                )}
              </div>

              <div className="bg-[#0D1828] border border-white/8 rounded-xl p-4">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] text-slate-400 uppercase tracking-wider">Strongest in region</span>
                  <Activity size={15} className="text-amber-400" />
                </div>
                {strongestEvent ? (
                  <>
                    <div className="text-2xl font-bold text-amber-300 font-mono mt-1.5">M {strongestEvent.magnitude.toFixed(1)}</div>
                    <span className="text-[11px] text-slate-500 mt-0.5 block truncate">
                      {strongestEvent.place} · {Math.round(strongestEvent.depthKm)} km deep
                    </span>
                  </>
                ) : (
                  <>
                    <div className="text-2xl font-bold text-slate-500 font-mono mt-1.5">—</div>
                    <span className="text-[11px] text-slate-500 mt-0.5 block">No M2.5+ event in region</span>
                  </>
                )}
              </div>

              <div className="bg-[#0D1828] border border-white/8 rounded-xl p-4">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] text-slate-400 uppercase tracking-wider">Highest impact score</span>
                  <ShieldAlert size={15} className="text-amber-400" />
                </div>
                {topEvent ? (
                  <>
                    <div className="text-2xl font-bold text-orange-300 font-mono mt-1.5">
                      {topEvent.impact.score ?? '—'}
                      <span className="text-sm text-slate-500 font-semibold"> /100</span>
                    </div>
                    <span className="text-[11px] text-slate-500 mt-0.5 block truncate">
                      {topEvent.impact.label}
                      {topEvent.nearestSettlement ? ` · ${topEvent.nearestSettlement.name}` : ''}
                    </span>
                  </>
                ) : (
                  <>
                    <div className="text-2xl font-bold text-slate-500 font-mono mt-1.5">—</div>
                    <span className="text-[11px] text-slate-500 mt-0.5 block">No recent event to score</span>
                  </>
                )}
              </div>

              <div className="bg-[#0D1828] border border-white/8 rounded-xl p-4">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] text-slate-400 uppercase tracking-wider">
                    {data.history.windowDays}-day M{data.history.minimumMagnitude.toFixed(1)}+ catalog
                  </span>
                  <span className={`inline-flex items-center rounded border px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider ${EARTHQUAKE_STATUS_STYLES[data.history.status]}`}>
                    {data.history.status}
                  </span>
                </div>
                {data.history.status === 'OFFLINE' ? (
                  <>
                    <div className="text-2xl font-bold text-slate-500 font-mono mt-1.5">—</div>
                    <span className="text-[11px] text-slate-500 mt-0.5 block">Regional catalog offline</span>
                  </>
                ) : (
                  <>
                    <div className="text-2xl font-bold text-white font-mono mt-1.5">{data.history.total}</div>
                    <span className="text-[11px] text-slate-500 mt-0.5 block">
                      {data.history.dailyAverage.toFixed(1)}/day avg · {data.history.todayCount} today
                    </span>
                  </>
                )}
              </div>
            </div>

            {/* Map + lists + panels */}
            <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_400px] gap-5 items-start">
              <div className="space-y-5 min-w-0">
                <EarthquakeMap
                  events={data.events}
                  historyEvents={data.history.topEvents}
                  selectedEvent={displayEvent}
                  feedStatus={data.feed.status}
                  historyStatus={data.history.status}
                  onSelectEvent={setSelectedEventId}
                />
                <EarthquakeEventList
                  events={data.events}
                  totalGlobal={data.feed.totalGlobal}
                  feedStatus={data.feed.status}
                  selectedEventId={effectiveEventId}
                  onSelectEvent={setSelectedEventId}
                />
              </div>

              <div className="space-y-5 min-w-0">
                {selectedEvent ? (
                  <EarthquakeEventPanel event={selectedEvent} />
                ) : (
                  <>
                    <section className="bg-[#0D1828] border border-white/8 rounded-xl p-5" aria-label="No recent event selected">
                      <div className="flex items-center gap-2 mb-2">
                        <Gauge size={14} className="text-amber-400" />
                        <h2 className="text-sm font-semibold text-slate-200">No in-region event in the past 24 hours</h2>
                      </div>
                      <p className="text-xs text-slate-400 leading-relaxed">
                        {data.feed.status === 'OFFLINE'
                          ? 'The USGS past-day feed is temporarily unavailable. '
                          : 'No M2.5+ earthquake was reported inside the India-region box in the past 24 hours. '}
                        {data.history.largest
                          ? 'The analysis panel below shows the largest event from the 30-day regional catalog instead.'
                          : 'No 30-day catalog event is available to analyse either.'}
                      </p>
                    </section>
                    {displayEvent && <EarthquakeEventPanel event={displayEvent} />}
                  </>
                )}
                <EarthquakeHistoryPanel history={data.history} />
              </div>
            </div>

            {/* Confidence + sources + methodology */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
              <section className="bg-[#0D1828] border border-white/8 rounded-xl overflow-hidden" aria-label="Data confidence">
                <div className="flex items-center gap-2 px-4 py-3 border-b border-white/6">
                  <ShieldAlert size={15} className="text-amber-400" />
                  <div>
                    <h2 className="text-sm font-semibold text-slate-200">Data confidence</h2>
                    <p className="text-[11px] text-slate-500 mt-0.5">What the assessment is built on</p>
                  </div>
                  <span className="ml-auto font-mono text-sm font-bold text-amber-300">{data.confidence.score}/100</span>
                </div>
                <div className="p-4 space-y-2.5">
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] uppercase tracking-wider text-slate-500">Level</span>
                    <span className="text-xs font-semibold text-slate-200">{data.confidence.label}</span>
                  </div>
                  <ul className="space-y-1.5 text-[11px] text-slate-400 leading-relaxed list-disc pl-4">
                    {data.confidence.notes.map((note) => (
                      <li key={note}>{note}</li>
                    ))}
                  </ul>
                  {data.feed.dataTime && (
                    <div className="rounded-lg border border-white/6 bg-[#132238] px-3 py-2 text-[10px] text-slate-500 leading-relaxed">
                      USGS past-day snapshot generated {formatIstDateTime(data.feed.dataTime)}
                      {data.feed.retrievedAt ? ` · retrieved ${formatIstDateTime(data.feed.retrievedAt)}` : ''}.
                    </div>
                  )}
                </div>
              </section>

              <section className="bg-[#0D1828] border border-white/8 rounded-xl overflow-hidden" aria-label="Data sources and provenance">
                <div className="flex items-center gap-2 px-4 py-3 border-b border-white/6">
                  <TrendingUp size={15} className="text-amber-400" />
                  <div>
                    <h2 className="text-sm font-semibold text-slate-200">Data sources &amp; provenance</h2>
                    <p className="text-[11px] text-slate-500 mt-0.5">Offline sources are reported as offline — never simulated</p>
                  </div>
                </div>
                <ul className="divide-y divide-white/5">
                  {data.sources.map((source) => (
                    <li key={source.name} className="px-4 py-3 flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <a
                          href={source.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-semibold text-slate-200 hover:text-amber-300 transition-colors"
                        >
                          {source.name}
                          <ExternalLink size={11} aria-hidden />
                        </a>
                        <p className="text-[11px] text-slate-400 mt-0.5">{source.product}</p>
                        <p className="text-[11px] text-slate-500 mt-0.5 leading-relaxed">{source.note}</p>
                      </div>
                      <span className={`inline-flex items-center rounded border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider flex-shrink-0 ${EARTHQUAKE_STATUS_STYLES[source.status]}`}>
                        {source.status}
                      </span>
                    </li>
                  ))}
                </ul>
              </section>

              <section className="bg-[#0D1828] border border-white/8 rounded-xl overflow-hidden" aria-label="Methodology">
                <div className="flex items-center gap-2 px-4 py-3 border-b border-white/6">
                  <BookOpen size={15} className="text-amber-400" />
                  <div>
                    <h2 className="text-sm font-semibold text-slate-200">Methodology &amp; weights</h2>
                    <p className="text-[11px] text-slate-500 mt-0.5">Transparent, configurable model — no hidden scoring</p>
                  </div>
                </div>
                <div className="p-4 space-y-4">
                  <div className="space-y-2">
                    {Object.entries(data.methodology.weights).map(([key, weight]) => (
                      <div key={key}>
                        <div className="flex items-center justify-between text-[11px] mb-1">
                          <span className="text-slate-300">{FACTOR_LABELS[key] ?? key}</span>
                          <span className="font-mono text-slate-400">{Math.round(weight * 100)}%</span>
                        </div>
                        <div className="h-1.5 rounded-full bg-white/6 overflow-hidden" aria-hidden>
                          <div className="h-full rounded-full bg-amber-400" style={{ width: `${weight * 100}%` }} />
                        </div>
                      </div>
                    ))}
                  </div>

                  <ul className="space-y-1.5 text-[11px] text-slate-400 leading-relaxed list-disc pl-4">
                    {data.methodology.notes.map((note) => (
                      <li key={note}>{note}</li>
                    ))}
                  </ul>

                  <div className="rounded-lg border border-white/6 bg-[#132238] px-3 py-2.5 text-[10px] text-slate-500 leading-relaxed space-y-1">
                    <p>
                      <span className="text-slate-400 font-semibold">Intensity:</span> {data.methodology.model.intensity}
                    </p>
                    <p>
                      <span className="text-slate-400 font-semibold">Energy:</span> {data.methodology.model.energy}
                    </p>
                  </div>
                </div>
              </section>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
