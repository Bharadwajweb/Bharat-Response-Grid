import React from 'react';
import { Users, History, ArrowUpRight, ArrowDownRight, Minus } from 'lucide-react';
import type { FloodExposureEstimate, FloodHistoricalComparison, FloodStation } from '../../types/flood';
import { CONFIDENCE_TEXT, formatIndianCompact } from './floodUtils';

export const FloodExposureCard: React.FC<{ exposure: FloodExposureEstimate; station: Pick<FloodStation, 'districtPopulation' | 'floodplainShare' | 'floodProneAreaSqKm'> }> = ({ exposure, station }) => (
  <section className="bg-[#0D1828] border border-white/8 rounded-xl overflow-hidden flex flex-col" aria-label="Population exposure estimate">
    <div className="flex items-center gap-2 px-4 py-3 border-b border-white/6">
      <Users size={15} className="text-orange-400" />
      <div>
        <h3 className="text-sm font-semibold text-slate-200">Population exposure estimate</h3>
        <p className="text-[11px] text-slate-500 mt-0.5">Indicative planning range from risk score and floodplain population</p>
      </div>
    </div>
    <div className="p-4 space-y-4 flex-1">
      <div className="flex items-end justify-between gap-3">
        <div>
          <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">Estimated exposed population</span>
          <div className="text-3xl font-black text-orange-300 font-mono leading-tight mt-0.5">{formatIndianCompact(exposure.exposedPopulation)}</div>
          <span className="text-[11px] text-slate-500">out of {formatIndianCompact(exposure.floodplainPopulation)} floodplain residents</span>
        </div>
        <span className={`text-xs font-semibold ${CONFIDENCE_TEXT[exposure.confidence]}`}>{exposure.confidence} confidence</span>
      </div>

      <div className="h-2 rounded-full bg-white/6 overflow-hidden" role="img" aria-label={`Exposure fraction ${Math.round(exposure.exposureFraction * 100)} percent of the floodplain population`}>
        <div className="h-full rounded-full bg-orange-400" style={{ width: `${Math.max(2, Math.min(100, exposure.exposureFraction * 100))}%` }} />
      </div>

      <div className="grid grid-cols-3 gap-2 text-center">
        <div className="rounded-lg bg-[#132238] border border-white/6 px-2 py-2">
          <span className="block text-[10px] uppercase tracking-wider text-slate-500">Exposure share</span>
          <span className="block text-sm font-bold font-mono text-slate-100">{Math.round(exposure.exposureFraction * 100)}%</span>
        </div>
        <div className="rounded-lg bg-[#132238] border border-white/6 px-2 py-2">
          <span className="block text-[10px] uppercase tracking-wider text-slate-500">Area exposed</span>
          <span className="block text-sm font-bold font-mono text-slate-100">{exposure.exposedAreaSqKm.toLocaleString('en-IN')} km²</span>
        </div>
        <div className="rounded-lg bg-[#132238] border border-white/6 px-2 py-2">
          <span className="block text-[10px] uppercase tracking-wider text-slate-500">Floodplain share</span>
          <span className="block text-sm font-bold font-mono text-slate-100">{Math.round(station.floodplainShare * 100)}%</span>
        </div>
      </div>

      <p className="text-[10px] text-slate-500 leading-relaxed">{exposure.method}</p>
    </div>
  </section>
);

function DeltaIcon({ difference, currentScore, severityIndex }: { difference?: number; currentScore: number | null; severityIndex: number | null }) {
  if (currentScore === null || severityIndex === null) return <Minus size={12} className="text-slate-500" />;
  const delta = difference ?? Math.abs(currentScore - severityIndex);
  const sign = currentScore - severityIndex;
  if (Math.abs(sign) <= 8) return <Minus size={12} className="text-slate-400" />;
  return sign > 0
    ? <ArrowUpRight size={13} className="text-amber-300" aria-label={`Current score is ${delta} points above this event`} />
    : <ArrowDownRight size={13} className="text-emerald-400" aria-label={`Current score is ${delta} points below this event`} />;
}

export const FloodHistoricalCard: React.FC<{ historical: FloodHistoricalComparison }> = ({ historical }) => (
  <section className="bg-[#0D1828] border border-white/8 rounded-xl overflow-hidden flex flex-col" aria-label="Historical flood comparison">
    <div className="flex items-center gap-2 px-4 py-3 border-b border-white/6">
      <History size={15} className="text-cyan-400" />
      <div>
        <h3 className="text-sm font-semibold text-slate-200">Historical event comparison</h3>
        <p className="text-[11px] text-slate-500 mt-0.5">Heuristic severity index compared with the current score</p>
      </div>
    </div>
    <div className="p-4 space-y-3 flex-1">
      {historical.closestAnalog ? (
        <div className="rounded-lg border border-cyan-500/25 bg-cyan-500/8 px-3 py-2.5">
          <span className="text-[10px] font-bold uppercase tracking-wider text-cyan-300">Closest analog</span>
          <p className="text-xs font-semibold text-slate-100 mt-0.5">
            {historical.closestAnalog.year} — {historical.closestAnalog.label}
          </p>
          <p className="text-[11px] text-slate-400 mt-0.5 font-mono">
            Historical index {historical.closestAnalog.severityIndex} · current {historical.currentSeverityIndex ?? '—'} · Δ {historical.closestAnalog.difference} points
          </p>
        </div>
      ) : (
        <p className="text-[11px] text-slate-500">No comparable historical analog for the current score.</p>
      )}

      <ul className="space-y-2.5">
        {historical.events.map((event) => (
          <li key={`${event.year}-${event.label}`} className="rounded-lg border border-white/6 bg-[#132238] px-3 py-2.5">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <span className="text-xs font-bold font-mono text-cyan-300">{event.year}</span>
                <p className="text-xs text-slate-200 leading-snug">{event.label}</p>
              </div>
              <div className="flex items-center gap-1.5 flex-shrink-0">
                <DeltaIcon currentScore={historical.currentSeverityIndex} severityIndex={event.severityIndex} />
                <span className="text-[11px] font-mono font-bold text-slate-200">
                  {event.severityIndex !== null ? `${event.severityIndex}/100` : 'n/a'}
                </span>
              </div>
            </div>
            <p className="text-[11px] text-slate-400 leading-relaxed mt-1.5">{event.comparison}</p>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 mt-1.5 text-[10px] text-slate-500">
              {event.rainfall24hMm != null && <span>24h rain {event.rainfall24hMm} mm</span>}
              {event.fatalities != null && <span>Fatalities ≈ {event.fatalities.toLocaleString('en-IN')}</span>}
              {event.affected != null && <span>Affected ≈ {formatIndianCompact(event.affected)}</span>}
              <span className="ml-auto italic">{event.source}</span>
            </div>
          </li>
        ))}
      </ul>

      <p className="text-[10px] text-slate-500 leading-relaxed">{historical.note}</p>
    </div>
  </section>
);
