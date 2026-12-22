import React, { useMemo, useState } from 'react';
import useSWR from 'swr';
import {
  Waves,
  RefreshCw,
  Info,
  Radio,
  ShieldAlert,
  CloudRain,
  Users,
  ExternalLink,
  BookOpen,
  TrendingUp,
} from 'lucide-react';
import type { FloodOverviewResponse } from '../types/flood';
import { fetchFloodOverviewApi } from '../utils/api';
import { Button } from '../components/ui/Button';
import { FloodStatusChip } from '../components/flood/FloodBadges';
import { formatIndianCompact, formatIstDateTime } from '../components/flood/floodUtils';
import { FloodMap } from '../components/flood/FloodMap';
import { FloodStationRegister, type FloodLevelFilter } from '../components/flood/FloodStationRegister';
import { FloodStationDetail } from '../components/flood/FloodStationDetail';
import { FloodRiskBreakdown } from '../components/flood/FloodRiskBreakdown';
import { FloodCharts } from '../components/flood/FloodCharts';
import { FloodExposureCard, FloodHistoricalCard } from '../components/flood/FloodInsights';
import { FloodWhatIfPanel } from '../components/flood/FloodWhatIfPanel';

const FACTOR_LABELS: Record<string, string> = {
  rainfall: 'Rainfall accumulation',
  riverDischarge: 'River discharge anomaly',
  terrain: 'Terrain elevation',
  population: 'Population exposure density',
  drainage: 'Drainage capacity',
};

const LoadingSkeleton: React.FC = () => (
  <div className="space-y-5" role="status" aria-live="polite">
    <span className="sr-only">Loading flood intelligence from modelled rainfall and river-discharge feeds…</span>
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

export const FloodIntelligencePage: React.FC = () => {
  const { data, error, isLoading, isValidating, mutate } = useSWR<FloodOverviewResponse>(
    '/api/flood/overview',
    fetchFloodOverviewApi,
    { refreshInterval: 5 * 60_000, revalidateOnFocus: false }
  );

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [levelFilter, setLevelFilter] = useState<FloodLevelFilter>('all');

  const filteredStations = useMemo(() => {
    if (!data) return [];
    const query = search.trim().toLowerCase();
    return data.stations.filter((item) => {
      if (levelFilter !== 'all' && item.risk.level !== levelFilter) return false;
      if (!query) return true;
      const { name, corridor, river, district, state } = item.station;
      return `${name} ${corridor} ${river} ${district} ${state}`.toLowerCase().includes(query);
    });
  }, [data, search, levelFilter]);

  const effectiveSelectedId = data
    ? (selectedId && data.stations.some((item) => item.station.id === selectedId)
        ? selectedId
        : data.summary.highestRisk?.stationId ?? data.stations[0]?.station.id ?? null)
    : null;
  const selected = data ? data.stations.find((item) => item.station.id === effectiveSelectedId) ?? data.stations[0] ?? null : null;
  const summary = data?.summary;

  return (
    <div className="flex flex-col min-h-full bg-[#07111F] text-slate-100">
      <div className="w-full max-w-[1500px] mx-auto px-4 sm:px-6 py-5 space-y-5">
        {/* Header */}
        <header className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-white/8 pb-5">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-cyan-500/15 border border-cyan-500/35 flex items-center justify-center text-cyan-300 flex-shrink-0">
              <Waves size={20} />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl font-bold tracking-tight text-white">Flood Intelligence</h1>
                <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded border border-cyan-500/30 bg-cyan-500/10 text-[10px] font-bold uppercase tracking-wider text-cyan-300">
                  <Radio size={10} aria-hidden /> Modelled feeds
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-1 max-w-2xl">
                Explainable flood-risk analysis across Indian river corridors — rainfall accumulation, GloFAS river discharge, terrain, population exposure and historical comparison.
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
            <p className="text-xs text-red-200">Flood intelligence could not be loaded. The analysis feeds may be temporarily unavailable.</p>
            <Button variant="secondary" size="sm" onClick={() => mutate()} icon={<RefreshCw size={13} />} className="text-xs w-fit">
              Retry
            </Button>
          </div>
        )}

        {isLoading && !data && <LoadingSkeleton />}

        {data && summary && (
          <>
            {/* Disclaimer */}
            <div className="p-3.5 bg-blue-950/25 border border-blue-500/25 rounded-xl flex items-start gap-3">
              <Info size={17} className="text-blue-400 flex-shrink-0 mt-0.5" />
              <p className="text-xs text-slate-300 leading-relaxed">
                <strong className="text-blue-300 font-semibold">Planning-grade analysis: </strong>
                {data.disclaimer}
              </p>
            </div>

            {/* KPI strip */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
              <div className="bg-[#0D1828] border border-white/8 rounded-xl p-4">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] text-slate-400 uppercase tracking-wider">Corridors online</span>
                  <Radio size={15} className="text-cyan-400" />
                </div>
                <div className="text-2xl font-bold text-white font-mono mt-1.5">
                  {summary.stationsOnline}
                  <span className="text-sm text-slate-500 font-semibold"> / {summary.stationsMonitored}</span>
                </div>
                <span className="text-[11px] text-slate-500 mt-0.5 block">
                  {summary.criticalCount} critical · {summary.highCount} high · {summary.moderateCount} moderate
                </span>
              </div>

              <div className="bg-[#0D1828] border border-white/8 rounded-xl p-4">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] text-slate-400 uppercase tracking-wider">Highest risk corridor</span>
                  <ShieldAlert size={15} className="text-orange-400" />
                </div>
                {summary.highestRisk ? (
                  <>
                    <div className="text-2xl font-bold text-orange-300 font-mono mt-1.5">
                      {summary.highestRisk.score}
                      <span className="text-sm text-slate-500 font-semibold"> /100</span>
                    </div>
                    <span className="text-[11px] text-slate-500 mt-0.5 block truncate">
                      {summary.highestRisk.stationName}, {summary.highestRisk.state} · {summary.highestRisk.level}
                    </span>
                  </>
                ) : (
                  <>
                    <div className="text-2xl font-bold text-slate-500 font-mono mt-1.5">—</div>
                    <span className="text-[11px] text-slate-500 mt-0.5 block">No hazard inputs available</span>
                  </>
                )}
              </div>

              <div className="bg-[#0D1828] border border-white/8 rounded-xl p-4">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] text-slate-400 uppercase tracking-wider">Peak 24h rainfall</span>
                  <CloudRain size={15} className="text-cyan-400" />
                </div>
                {summary.peakRainfall24h ? (
                  <>
                    <div className="text-2xl font-bold text-cyan-300 font-mono mt-1.5">
                      {summary.peakRainfall24h.mm}
                      <span className="text-sm text-slate-500 font-semibold"> mm</span>
                    </div>
                    <span className="text-[11px] text-slate-500 mt-0.5 block truncate">
                      {summary.peakRainfall24h.stationName}, {summary.peakRainfall24h.state}
                    </span>
                  </>
                ) : (
                  <>
                    <div className="text-2xl font-bold text-slate-500 font-mono mt-1.5">—</div>
                    <span className="text-[11px] text-slate-500 mt-0.5 block">Rainfall feeds offline</span>
                  </>
                )}
              </div>

              <div className="bg-[#0D1828] border border-white/8 rounded-xl p-4">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] text-slate-400 uppercase tracking-wider">Est. exposed population</span>
                  <Users size={15} className="text-orange-400" />
                </div>
                <div className="text-2xl font-bold text-orange-300 font-mono mt-1.5">{formatIndianCompact(summary.totalExposedPopulation)}</div>
                <span className="text-[11px] text-slate-500 mt-0.5 block">
                  Across monitored floodplains · avg confidence {summary.averageConfidenceScore}/100
                </span>
              </div>
            </div>

            {/* Main map + register + selected station */}
            <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_400px] gap-5 items-start">
              <div className="space-y-5 min-w-0">
                <FloodMap
                  stations={data.stations}
                  selectedId={selected?.station.id ?? null}
                  onSelect={setSelectedId}
                />
                <FloodStationRegister
                  all={data.stations}
                  filtered={filteredStations}
                  selectedId={selected?.station.id ?? null}
                  onSelect={setSelectedId}
                  search={search}
                  onSearchChange={setSearch}
                  levelFilter={levelFilter}
                  onLevelFilterChange={setLevelFilter}
                />
              </div>

              {selected && (
                <div className="space-y-5 min-w-0">
                  <FloodStationDetail assessment={selected} />
                  <FloodRiskBreakdown risk={selected.risk} />
                </div>
              )}
            </div>

            {selected && (
              <>
                <FloodCharts rainfall={selected.rainfall} discharge={selected.discharge} />

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                  <FloodExposureCard exposure={selected.exposure} station={selected.station} />
                  <FloodHistoricalCard historical={selected.historical} />
                </div>

                <FloodWhatIfPanel key={`${selected.station.id}:${data.generatedAt}`} baseline={selected} />
              </>
            )}

            {/* Sources & methodology */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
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
                      <FloodStatusChip status={source.status} />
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
                    Station metadata, historical event figures and drainage ratings are planning references compiled from public sources (district populations: Census 2011). Verify with state water-resources departments before operational use.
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
