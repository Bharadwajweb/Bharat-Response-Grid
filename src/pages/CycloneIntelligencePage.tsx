import React, { useMemo, useState } from 'react';
import useSWR from 'swr';
import {
  Wind,
  RefreshCw,
  Info,
  Radio,
  ShieldAlert,
  Users,
  ExternalLink,
  BookOpen,
  TrendingUp,
} from 'lucide-react';
import type { CycloneEventDetail, CycloneOverviewResponse } from '../types/cyclone';
import { fetchCycloneEventApi, fetchCycloneOverviewApi } from '../utils/api';
import { Button } from '../components/ui/Button';
import { formatIndianCompact, formatIstDateTime } from '../components/flood/floodUtils';
import { CycloneMap } from '../components/cyclone/CycloneMap';
import { CycloneEventList } from '../components/cyclone/CycloneEventList';
import { CycloneExposureTable } from '../components/cyclone/CycloneExposureTable';
import { CycloneHubPanel } from '../components/cyclone/CycloneHubPanel';
import { CYCLONE_STATUS_STYLES } from '../components/cyclone/cycloneUtils';

const FACTOR_LABELS: Record<string, string> = {
  windExposure: 'Wind swath exposure',
  trackProximity: 'Track / forecast-cone proximity',
  coastalVulnerability: 'Coastal vulnerability',
  populationExposure: 'Population exposure',
  eventSeverity: 'System severity',
};

const LoadingSkeleton: React.FC = () => (
  <div className="space-y-5" role="status" aria-live="polite">
    <span className="sr-only">Loading cyclone intelligence from GDACS track and wind-swath feeds…</span>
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

export const CycloneIntelligencePage: React.FC = () => {
  const { data, error, isLoading, isValidating, mutate } = useSWR<CycloneOverviewResponse>(
    '/api/cyclone/overview',
    fetchCycloneOverviewApi,
    { refreshInterval: 5 * 60_000, revalidateOnFocus: false }
  );

  const [selectedEventId, setSelectedEventId] = useState<string | null>(null);
  const [selectedHubId, setSelectedHubId] = useState<string | null>(null);

  const focusEventId = data?.focusEventId ?? null;
  const effectiveEventId = selectedEventId ?? focusEventId;
  const needsDetail = Boolean(effectiveEventId && effectiveEventId !== focusEventId);

  const {
    data: detailResponse,
    error: detailError,
    isLoading: detailLoading,
    mutate: mutateDetail,
  } = useSWR<{ status: string; data: CycloneEventDetail }>(
    needsDetail ? `/api/cyclone/event/${effectiveEventId}` : null,
    () => fetchCycloneEventApi(effectiveEventId as string),
    { revalidateOnFocus: false }
  );

  const detail: CycloneEventDetail | null = needsDetail ? detailResponse?.data ?? null : data?.focusEvent ?? null;

  const effectiveHubId = useMemo(() => {
    if (!detail) return null;
    if (selectedHubId && detail.assessments.some((item) => item.hub.id === selectedHubId)) return selectedHubId;
    const inScope = detail.assessments.filter((item) => item.inScope);
    return (inScope[0] ?? detail.assessments[0])?.hub.id ?? null;
  }, [detail, selectedHubId]);

  const selectedAssessment = detail ? detail.assessments.find((item) => item.hub.id === effectiveHubId) ?? null : null;

  const events = data?.events ?? [];
  const activeCount = events.filter((event) => event.isCurrent).length;
  const peakWindEvent = events.reduce<CycloneOverviewResponse['events'][number] | null>(
    (best, event) => (event.maxWindKmh !== null && (!best || event.maxWindKmh > (best.maxWindKmh ?? 0)) ? event : best),
    null
  );

  const handleSelectEvent = (id: string) => {
    setSelectedEventId(id);
    setSelectedHubId(null);
  };

  return (
    <div className="flex flex-col min-h-full bg-[#07111F] text-slate-100">
      <div className="w-full max-w-[1500px] mx-auto px-4 sm:px-6 py-5 space-y-5">
        {/* Header */}
        <header className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-white/8 pb-5">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-cyan-500/15 border border-cyan-500/35 flex items-center justify-center text-cyan-300 flex-shrink-0">
              <Wind size={20} />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl font-bold tracking-tight text-white">Cyclone Intelligence</h1>
                <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded border border-cyan-500/30 bg-cyan-500/10 text-[10px] font-bold uppercase tracking-wider text-cyan-300">
                  <Radio size={10} aria-hidden /> GDACS geometry
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-1 max-w-2xl">
                Observed cyclone tracks, 60 / 90 / 120 km/h wind swaths and forecast cones for India&apos;s basins, screened against
                coastal hub vulnerability, district population and system severity.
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
              onClick={() => {
                mutate();
                if (needsDetail) mutateDetail();
              }}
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
            <p className="text-xs text-red-200">Cyclone intelligence could not be loaded. The GDACS feed may be temporarily unavailable.</p>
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
                <strong className="text-blue-300 font-semibold">Planning-grade exposure screening: </strong>
                {data.disclaimer}
              </p>
            </div>

            {/* KPI strip */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
              <div className="bg-[#0D1828] border border-white/8 rounded-xl p-4">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] text-slate-400 uppercase tracking-wider">Systems tracked</span>
                  <Radio size={15} className="text-cyan-400" />
                </div>
                <div className="text-2xl font-bold text-white font-mono mt-1.5">{events.length}</div>
                <span className="text-[11px] text-slate-500 mt-0.5 block">
                  {activeCount} active · {events.filter((event) => event.hasGeometry).length} with track geometry
                </span>
              </div>

              <div className="bg-[#0D1828] border border-white/8 rounded-xl p-4">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] text-slate-400 uppercase tracking-wider">Peak sustained wind</span>
                  <Wind size={15} className="text-orange-400" />
                </div>
                {peakWindEvent && peakWindEvent.maxWindKmh !== null ? (
                  <>
                    <div className="text-2xl font-bold text-orange-300 font-mono mt-1.5">
                      {Math.round(peakWindEvent.maxWindKmh)}
                      <span className="text-sm text-slate-500 font-semibold"> km/h</span>
                    </div>
                    <span className="text-[11px] text-slate-500 mt-0.5 block truncate">{peakWindEvent.name}</span>
                  </>
                ) : (
                  <>
                    <div className="text-2xl font-bold text-slate-500 font-mono mt-1.5">—</div>
                    <span className="text-[11px] text-slate-500 mt-0.5 block">No wind speed reported</span>
                  </>
                )}
              </div>

              <div className="bg-[#0D1828] border border-white/8 rounded-xl p-4">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] text-slate-400 uppercase tracking-wider">Coastal hubs in scope</span>
                  <ShieldAlert size={15} className="text-orange-400" />
                </div>
                <div className="text-2xl font-bold text-white font-mono mt-1.5">
                  {detail?.event.affectedHubs ?? '—'}
                  <span className="text-sm text-slate-500 font-semibold"> / 60</span>
                </div>
                <span className="text-[11px] text-slate-500 mt-0.5 block truncate">
                  {detail ? detail.event.name : 'Select a system to assess'}
                </span>
              </div>

              <div className="bg-[#0D1828] border border-white/8 rounded-xl p-4">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] text-slate-400 uppercase tracking-wider">Est. exposed population</span>
                  <Users size={15} className="text-orange-400" />
                </div>
                <div className="text-2xl font-bold text-orange-300 font-mono mt-1.5">
                  {detail ? formatIndianCompact(detail.event.exposedPopulation) : '—'}
                </div>
                <span className="text-[11px] text-slate-500 mt-0.5 block">
                  {detail?.event.peakHubRiskScore != null
                    ? `Peak hub score ${detail.event.peakHubRiskScore}/100`
                    : 'Planning estimate across in-scope hubs'}
                </span>
              </div>
            </div>

            {/* Map + event list + hub panel */}
            <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_400px] gap-5 items-start">
              <div className="space-y-5 min-w-0">
                {detailError && needsDetail && !detail && (
                  <div role="alert" className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 flex items-center justify-between gap-3">
                    <p className="text-xs text-red-200">Track geometry for this system could not be loaded from GDACS.</p>
                    <Button variant="secondary" size="sm" onClick={() => mutateDetail()} icon={<RefreshCw size={13} />} className="text-xs w-fit">
                      Retry
                    </Button>
                  </div>
                )}

                {!detail && needsDetail && detailLoading && (
                  <div className="skeleton h-[520px] rounded-xl" role="status" aria-live="polite">
                    <span className="sr-only">Loading cyclone track geometry…</span>
                  </div>
                )}

                {!detail && !needsDetail && (
                  <div className="bg-[#0D1828] border border-white/8 rounded-xl px-4 py-10 text-center text-xs text-slate-400">
                    No cyclone track geometry is available in the current GDACS feed. Nothing is simulated.
                  </div>
                )}

                {detail && (
                  <>
                    <CycloneMap detail={detail} selectedHubId={effectiveHubId} onSelectHub={setSelectedHubId} />
                    <CycloneExposureTable
                      assessments={detail.assessments}
                      selectedHubId={effectiveHubId}
                      onSelectHub={setSelectedHubId}
                      totalHubs={detail.assessments.length}
                    />
                  </>
                )}
              </div>

              <div className="space-y-5 min-w-0">
                <CycloneEventList
                  events={events}
                  selectedId={effectiveEventId}
                  onSelect={handleSelectEvent}
                  loadingId={needsDetail && detailLoading ? effectiveEventId : null}
                />
                {selectedAssessment && <CycloneHubPanel assessment={selectedAssessment} />}
              </div>
            </div>

            {/* Confidence + sources + methodology */}
            {detail && (
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                <section className="bg-[#0D1828] border border-white/8 rounded-xl overflow-hidden" aria-label="Data confidence">
                  <div className="flex items-center gap-2 px-4 py-3 border-b border-white/6">
                    <ShieldAlert size={15} className="text-cyan-400" />
                    <div>
                      <h2 className="text-sm font-semibold text-slate-200">Data confidence</h2>
                      <p className="text-[11px] text-slate-500 mt-0.5">What the assessment is built on</p>
                    </div>
                    <span className="ml-auto font-mono text-sm font-bold text-cyan-300">{detail.confidence.score}/100</span>
                  </div>
                  <div className="p-4 space-y-2.5">
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] uppercase tracking-wider text-slate-500">Level</span>
                      <span className="text-xs font-semibold text-slate-200">{detail.confidence.label}</span>
                    </div>
                    <ul className="space-y-1.5 text-[11px] text-slate-400 leading-relaxed list-disc pl-4">
                      {detail.confidence.notes.map((note) => (
                        <li key={note}>{note}</li>
                      ))}
                    </ul>
                    <div className="rounded-lg border border-white/6 bg-[#132238] px-3 py-2 text-[10px] text-slate-500 leading-relaxed">
                      Geometry retrieved {formatIstDateTime(detail.provenance.geometry.retrievedAt)} · served{' '}
                      {detail.provenance.geometry.delivery === 'live' ? 'live' : detail.provenance.geometry.delivery === 'cache' ? 'from cache' : 'unavailable'}.
                    </div>
                  </div>
                </section>

                <section className="bg-[#0D1828] border border-white/8 rounded-xl overflow-hidden" aria-label="Data sources and provenance">
                  <div className="flex items-center gap-2 px-4 py-3 border-b border-white/6">
                    <TrendingUp size={15} className="text-cyan-400" />
                    <div>
                      <h2 className="text-sm font-semibold text-slate-200">Data sources &amp; provenance</h2>
                      <p className="text-[11px] text-slate-500 mt-0.5">Unconfigured official feeds are reported offline — never simulated</p>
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
                            className="inline-flex items-center gap-1 text-xs font-semibold text-slate-200 hover:text-cyan-300 transition-colors"
                          >
                            {source.name}
                            <ExternalLink size={11} aria-hidden />
                          </a>
                          <p className="text-[11px] text-slate-400 mt-0.5">{source.product}</p>
                          <p className="text-[11px] text-slate-500 mt-0.5 leading-relaxed">{source.note}</p>
                        </div>
                        <span className={`inline-flex items-center rounded border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider flex-shrink-0 ${CYCLONE_STATUS_STYLES[source.status]}`}>
                          {source.status}
                        </span>
                      </li>
                    ))}
                  </ul>
                </section>

                <section className="bg-[#0D1828] border border-white/8 rounded-xl overflow-hidden" aria-label="Methodology">
                  <div className="flex items-center gap-2 px-4 py-3 border-b border-white/6">
                    <BookOpen size={15} className="text-cyan-400" />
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
                            <div className="h-full rounded-full bg-cyan-400" style={{ width: `${weight * 100}%` }} />
                          </div>
                        </div>
                      ))}
                    </div>

                    <ul className="space-y-1.5 text-[11px] text-slate-400 leading-relaxed list-disc pl-4">
                      {data.methodology.notes.map((note) => (
                        <li key={note}>{note}</li>
                      ))}
                    </ul>

                    <div className="rounded-lg border border-white/6 bg-[#132238] px-3 py-2.5 text-[10px] text-slate-500 leading-relaxed">
                      Coastal hub districts, Census 2011 populations and the vulnerability heuristic are planning references. Verify with IMD,
                      INCOIS and state disaster-management authorities before operational use.
                    </div>
                  </div>
                </section>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};
