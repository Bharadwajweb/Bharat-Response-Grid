import React, { useMemo, useState } from 'react';
import useSWR from 'swr';
import {
  Flame,
  RefreshCw,
  Info,
  Radio,
  ShieldAlert,
  ExternalLink,
  BookOpen,
  TrendingUp,
  Gauge,
  CalendarDays,
  AlertTriangle,
} from 'lucide-react';
import type { FireOverviewResponse } from '../types/fire';
import { fetchFireOverviewApi } from '../utils/api';
import { Button } from '../components/ui/Button';
import { formatIstDateTime } from '../components/flood/floodUtils';
import { CYCLONE_STATUS_STYLES, alertLevelStyle, formatIstDate } from '../components/cyclone/cycloneUtils';
import { FireMap } from '../components/fire/FireMap';
import { FireClustersTable } from '../components/fire/FireClustersTable';
import { FireClusterPanel } from '../components/fire/FireClusterPanel';

const FACTOR_LABELS: Record<string, string> = {
  fireIntensity: 'Fire radiative power',
  clusterSize: 'Cluster detection count',
  detectionConfidence: 'Detection confidence',
  settlementProximity: 'Proximity to settlement',
  populationExposure: 'Settlement population exposure',
};

const LoadingSkeleton: React.FC = () => (
  <div className="space-y-5" role="status" aria-live="polite">
    <span className="sr-only">Loading fire intelligence from NASA FIRMS detections and GDACS wildfire events…</span>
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

export const FireIntelligencePage: React.FC = () => {
  const { data, error, isLoading, isValidating, mutate } = useSWR<FireOverviewResponse>('/api/fire/overview', fetchFireOverviewApi, {
    refreshInterval: 5 * 60_000,
    revalidateOnFocus: false,
  });

  const [selectedClusterId, setSelectedClusterId] = useState<string | null>(null);

  const effectiveClusterId = useMemo(() => {
    if (!data) return null;
    if (selectedClusterId && data.clusters.some((cluster) => cluster.id === selectedClusterId)) return selectedClusterId;
    return data.clusters[0]?.id ?? null;
  }, [data, selectedClusterId]);

  const selectedCluster = data ? data.clusters.find((cluster) => cluster.id === effectiveClusterId) ?? null : null;
  const topCluster = data?.clusters[0] ?? null;
  const temporalMax = data ? Math.max(1, ...data.temporal.map((day) => day.detections)) : 1;

  return (
    <div className="flex flex-col min-h-full bg-[#07111F] text-slate-100">
      <div className="w-full max-w-[1500px] mx-auto px-4 sm:px-6 py-5 space-y-5">
        {/* Header */}
        <header className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-white/8 pb-5">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-orange-500/15 border border-orange-500/35 flex items-center justify-center text-orange-300 flex-shrink-0">
              <Flame size={20} />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl font-bold tracking-tight text-white">Fire Intelligence</h1>
                <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded border border-orange-500/30 bg-orange-500/10 text-[10px] font-bold uppercase tracking-wider text-orange-300">
                  <Radio size={10} aria-hidden /> NASA FIRMS · VIIRS 24h
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-1 max-w-2xl">
                Satellite active-fire detections across India, grouped into local hotspot clusters, scored by intensity, confidence,
                settlement proximity and population exposure, alongside GDACS significant wildfire events.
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
            <p className="text-xs text-red-200">Fire intelligence could not be loaded. The FIRMS snapshot or GDACS feed may be temporarily unavailable.</p>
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
                <strong className="text-blue-300 font-semibold">Planning-grade screening: </strong>
                {data.disclaimer}
              </p>
            </div>

            {/* KPI strip */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
              <div className="bg-[#0D1828] border border-white/8 rounded-xl p-4">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] text-slate-400 uppercase tracking-wider">Active detections (24h)</span>
                  <span className={`inline-flex items-center rounded border px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider ${CYCLONE_STATUS_STYLES[data.hotspots.status]}`}>
                    {data.hotspots.status}
                  </span>
                </div>
                {data.hotspots.status === 'OFFLINE' ? (
                  <>
                    <div className="text-2xl font-bold text-slate-500 font-mono mt-1.5">—</div>
                    <span className="text-[11px] text-slate-500 mt-0.5 block">FIRMS detections offline</span>
                  </>
                ) : (
                  <>
                    <div className="text-2xl font-bold text-white font-mono mt-1.5">{data.hotspots.filtered.toLocaleString('en-IN')}</div>
                    <span className="text-[11px] text-slate-500 mt-0.5 block">
                      {data.hotspots.highConfidence} high confidence · {data.hotspots.nightDetections} night-time
                    </span>
                  </>
                )}
              </div>

              <div className="bg-[#0D1828] border border-white/8 rounded-xl p-4">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] text-slate-400 uppercase tracking-wider">Hotspot clusters</span>
                  <Flame size={15} className="text-orange-400" />
                </div>
                <div className="text-2xl font-bold text-white font-mono mt-1.5">{data.clusterSummary.total.toLocaleString('en-IN')}</div>
                <span className="text-[11px] text-slate-500 mt-0.5 block">{data.clusterSummary.returned} highest-risk clusters scored</span>
              </div>

              <div className="bg-[#0D1828] border border-white/8 rounded-xl p-4">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] text-slate-400 uppercase tracking-wider">Peak radiative power</span>
                  <Gauge size={15} className="text-orange-400" />
                </div>
                {data.hotspots.peakFrp !== null ? (
                  <>
                    <div className="text-2xl font-bold text-orange-300 font-mono mt-1.5">
                      {data.hotspots.peakFrp}
                      <span className="text-sm text-slate-500 font-semibold"> MW</span>
                    </div>
                    <span className="text-[11px] text-slate-500 mt-0.5 block">Across India-bounding detections</span>
                  </>
                ) : (
                  <>
                    <div className="text-2xl font-bold text-slate-500 font-mono mt-1.5">—</div>
                    <span className="text-[11px] text-slate-500 mt-0.5 block">No FRP values available</span>
                  </>
                )}
              </div>

              <div className="bg-[#0D1828] border border-white/8 rounded-xl p-4">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] text-slate-400 uppercase tracking-wider">Highest-risk cluster</span>
                  <ShieldAlert size={15} className="text-orange-400" />
                </div>
                {topCluster ? (
                  <>
                    <div className="text-2xl font-bold text-orange-300 font-mono mt-1.5">
                      {topCluster.risk.score}
                      <span className="text-sm text-slate-500 font-semibold"> /100</span>
                    </div>
                    <span className="text-[11px] text-slate-500 mt-0.5 block truncate">
                      {topCluster.risk.label}
                      {topCluster.nearestSettlement
                        ? ` · ${topCluster.nearestSettlement.name}, ${Math.round(topCluster.nearestSettlement.distanceKm)} km`
                        : ''}
                    </span>
                  </>
                ) : (
                  <>
                    <div className="text-2xl font-bold text-slate-500 font-mono mt-1.5">—</div>
                    <span className="text-[11px] text-slate-500 mt-0.5 block">No clusters to score</span>
                  </>
                )}
              </div>
            </div>

            {/* Map + table + panels */}
            <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_400px] gap-5 items-start">
              <div className="space-y-5 min-w-0">
                <FireMap
                  hotspots={data.hotspotPoints}
                  clusters={data.clusters}
                  events={data.events}
                  hotspotStatus={data.hotspots.status}
                  selectedClusterId={effectiveClusterId}
                  onSelectCluster={setSelectedClusterId}
                />
                <FireClustersTable
                  clusters={data.clusters}
                  totalClusters={data.clusterSummary.total}
                  hotspotStatus={data.hotspots.status}
                  selectedClusterId={effectiveClusterId}
                  onSelectCluster={setSelectedClusterId}
                />
              </div>

              <div className="space-y-5 min-w-0">
                {selectedCluster && <FireClusterPanel cluster={selectedCluster} />}

                {/* Temporal analysis */}
                <section className="bg-[#0D1828] border border-white/8 rounded-xl overflow-hidden" aria-label="Temporal hotspot analysis">
                  <div className="flex items-center gap-2 px-4 py-3 border-b border-white/6">
                    <CalendarDays size={14} className="text-orange-400" />
                    <h2 className="text-sm font-semibold text-slate-200">Temporal hotspot analysis</h2>
                  </div>
                  <div className="p-4">
                    {data.temporal.length === 0 ? (
                      <p className="text-xs text-slate-400">No dated detections are available to analyse.</p>
                    ) : (
                      <ul className="space-y-3">
                        {data.temporal.map((day) => (
                          <li key={day.date}>
                            <div className="flex items-center justify-between text-[11px] mb-1">
                              <span className="text-slate-300 font-medium">{formatIstDate(`${day.date}T00:00:00Z`)}</span>
                              <span className="font-mono text-slate-400">
                                {day.detections.toLocaleString('en-IN')} det. · {day.totalFrp.toLocaleString('en-IN')} MW
                              </span>
                            </div>
                            <div className="h-2 rounded-full bg-white/6 overflow-hidden" aria-hidden>
                              <div className="h-full rounded-full bg-gradient-to-r from-orange-500 to-amber-400" style={{ width: `${Math.max(3, (day.detections / temporalMax) * 100)}%` }} />
                            </div>
                            <p className="text-[10px] text-slate-500 mt-1">
                              {day.highConfidence} high confidence · {day.night} night-time
                            </p>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </section>

                {/* GDACS significant wildfire events */}
                <section className="bg-[#0D1828] border border-white/8 rounded-xl overflow-hidden" aria-label="GDACS significant wildfire events">
                  <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-white/6">
                    <div className="flex items-center gap-2">
                      <AlertTriangle size={14} className="text-orange-400" />
                      <h2 className="text-sm font-semibold text-slate-200">Significant wildfire events (GDACS)</h2>
                    </div>
                    <span className={`inline-flex items-center rounded border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${CYCLONE_STATUS_STYLES[data.eventStatus]}`}>
                      {data.eventStatus}
                    </span>
                  </div>
                  {data.events.length === 0 ? (
                    <p className="px-4 py-5 text-xs text-slate-400">
                      No significant (Orange/Red) wildfire events affecting India appear in the current GDACS feed. Local fires may still be
                      burning — see the FIRMS clusters above.
                    </p>
                  ) : (
                    <ul className="divide-y divide-white/5">
                      {data.events.slice(0, 8).map((event) => (
                        <li key={event.id} className="px-4 py-3">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <a
                                href={event.reportUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-xs font-semibold text-slate-100 hover:text-orange-300 transition-colors"
                              >
                                <span className="truncate">{event.name}</span>
                                <ExternalLink size={11} aria-hidden className="flex-shrink-0" />
                              </a>
                              <p className="text-[11px] text-slate-500 mt-0.5">
                                {formatIstDate(event.fromDate)} – {formatIstDate(event.toDate)} · {event.source}
                              </p>
                              <p className="text-[11px] text-slate-400 mt-1">
                                {event.areaHectares !== null ? `${event.areaHectares.toLocaleString('en-IN')} ha burned · ` : ''}
                                {event.nearestSettlement
                                  ? `${event.nearestSettlement.name}, ${emitDistance(event.nearestSettlement.distanceKm)}`
                                  : 'No nearby reference settlement'}
                              </p>
                            </div>
                            <span className={`inline-flex items-center rounded border px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider flex-shrink-0 ${alertLevelStyle(event.alertLevel)}`}>
                              {event.alertLevel}
                            </span>
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              </div>
            </div>

            {/* Confidence + sources + methodology */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
              <section className="bg-[#0D1828] border border-white/8 rounded-xl overflow-hidden" aria-label="Data confidence">
                <div className="flex items-center gap-2 px-4 py-3 border-b border-white/6">
                  <ShieldAlert size={15} className="text-orange-400" />
                  <div>
                    <h2 className="text-sm font-semibold text-slate-200">Data confidence</h2>
                    <p className="text-[11px] text-slate-500 mt-0.5">What the assessment is built on</p>
                  </div>
                  <span className="ml-auto font-mono text-sm font-bold text-orange-300">{data.confidence.score}/100</span>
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
                  {data.hotspots.dataTime && (
                    <div className="rounded-lg border border-white/6 bg-[#132238] px-3 py-2 text-[10px] text-slate-500 leading-relaxed">
                      Latest detection in snapshot: {formatIstDateTime(data.hotspots.dataTime)} · {data.hotspots.total.toLocaleString('en-IN')} rows
                      parsed ({data.hotspots.filtered.toLocaleString('en-IN')} inside the India bounding box).
                    </div>
                  )}
                </div>
              </section>

              <section className="bg-[#0D1828] border border-white/8 rounded-xl overflow-hidden" aria-label="Data sources and provenance">
                <div className="flex items-center gap-2 px-4 py-3 border-b border-white/6">
                  <TrendingUp size={15} className="text-orange-400" />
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
                          className="inline-flex items-center gap-1 text-xs font-semibold text-slate-200 hover:text-orange-300 transition-colors"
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
                  <BookOpen size={15} className="text-orange-400" />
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
                          <div className="h-full rounded-full bg-orange-400" style={{ width: `${weight * 100}%` }} />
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
                    Reference settlement locations and Census 2011 populations are planning references. Verify fire incidents with state forest
                    departments and district authorities before operational use.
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

function emitDistance(km: number): string {
  return `${Math.round(km)} km away`;
}
