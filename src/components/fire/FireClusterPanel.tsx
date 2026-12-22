import React from 'react';
import { Flame, MapPin, ShieldAlert, Users, Gauge, Clock } from 'lucide-react';
import type { FireCluster } from '../../types/fire';
import { CYCLONE_RISK_STYLES } from '../cyclone/cycloneUtils';
import { formatIndianCompact, formatIstDateTime } from '../flood/floodUtils';

interface FireClusterPanelProps {
  cluster: FireCluster;
}

export const FireClusterPanel: React.FC<FireClusterPanelProps> = ({ cluster }) => {
  const style = CYCLONE_RISK_STYLES[cluster.risk.level];

  return (
    <section className="bg-[#0D1828] border border-white/8 rounded-xl overflow-hidden" aria-label="Selected fire hotspot cluster">
      <div className="px-4 py-3.5 border-b border-white/6">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-widest text-orange-400 font-bold">
              <Flame size={11} aria-hidden /> Selected hotspot cluster
            </div>
            <h2 className="text-base font-bold text-white mt-1 font-mono">
              {cluster.centroid[0].toFixed(2)}°N, {cluster.centroid[1].toFixed(2)}°E
            </h2>
            <p className="text-[11px] text-slate-400 mt-0.5">
              {cluster.hotspotCount} detection{cluster.hotspotCount === 1 ? '' : 's'} · ~{Math.round(cluster.radiusKm)} km radius
            </p>
          </div>
          <span
            className={`inline-flex flex-col items-center rounded-lg border px-2.5 py-1.5 flex-shrink-0 ${style.bg} ${style.text} ${style.border}`}
            aria-label={`Fire cluster risk ${cluster.risk.label}${cluster.risk.score !== null ? `, score ${cluster.risk.score} of 100` : ''}`}
          >
            <span className="text-[10px] font-bold uppercase tracking-wider leading-none">{cluster.risk.label}</span>
            <span className="font-mono text-lg font-extrabold leading-tight mt-0.5">{cluster.risk.score !== null ? cluster.risk.score : '—'}</span>
          </span>
        </div>
        <p className="text-[11px] text-slate-400 leading-relaxed mt-2.5">{cluster.risk.summary}</p>
      </div>

      <div className="grid grid-cols-2 gap-px bg-white/6">
        <div className="bg-[#0D1828] px-4 py-3">
          <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-slate-500">
            <Gauge size={11} aria-hidden /> Peak fire radiative power
          </div>
          <p className="text-sm font-semibold text-orange-300 mt-1 font-mono">{cluster.maxFrp > 0 ? `${cluster.maxFrp} MW` : '—'}</p>
          <p className="text-[11px] text-slate-500 mt-0.5">Total {cluster.totalFrp > 0 ? `${cluster.totalFrp} MW` : '—'}</p>
        </div>

        <div className="bg-[#0D1828] px-4 py-3">
          <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-slate-500">
            <MapPin size={11} aria-hidden /> Nearest settlement
          </div>
          <p className="text-sm font-semibold text-slate-100 mt-1 truncate">
            {cluster.nearestSettlement ? cluster.nearestSettlement.name : '—'}
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5 font-mono">
            {cluster.nearestSettlement ? `${Math.round(cluster.nearestSettlement.distanceKm)} km · ${cluster.nearestSettlement.state}` : 'Unavailable'}
          </p>
        </div>

        <div className="bg-[#0D1828] px-4 py-3">
          <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-slate-500">
            <Users size={11} aria-hidden /> Settlement population
          </div>
          <p className="text-sm font-semibold text-slate-100 mt-1 font-mono">
            {cluster.nearestSettlement ? formatIndianCompact(cluster.nearestSettlement.population) : '—'}
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">Census 2011 planning reference</p>
        </div>

        <div className="bg-[#0D1828] px-4 py-3">
          <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-slate-500">
            <Clock size={11} aria-hidden /> Detection window
          </div>
          <p className="text-xs font-semibold text-slate-100 mt-1.5">{formatIstDateTime(cluster.earliestAt)}</p>
          <p className="text-[11px] text-slate-500 mt-0.5">to {formatIstDateTime(cluster.latestAt)} · {cluster.nightCount} night</p>
        </div>
      </div>

      <div className="px-4 py-3 border-t border-white/6">
        <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-slate-500">
          <ShieldAlert size={11} aria-hidden /> Detection confidence mix
        </div>
        <p className="text-xs text-slate-300 mt-1.5">
          <span className="font-mono text-yellow-300">{cluster.highConfidenceCount}</span> high ·{' '}
          <span className="font-mono text-orange-300">{cluster.nominalConfidenceCount}</span> nominal ·{' '}
          <span className="font-mono text-slate-400">{cluster.lowConfidenceCount}</span> low
        </p>
        <p className="text-[11px] text-slate-500 leading-relaxed mt-1.5">
          FIRMS confidence reflects how strongly the satellite pixel looks like fire; agricultural burning and bright industrial surfaces
          can also register as nominal or low-confidence detections.
        </p>
      </div>

      {cluster.risk.factors.length > 0 && (
        <div className="px-4 py-3 border-t border-white/6">
          <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-slate-500 mb-2.5">
            <ShieldAlert size={11} aria-hidden /> Why this score
            {cluster.risk.weightsNormalised && <span className="ml-auto text-amber-400 normal-case tracking-normal">weights re-normalised</span>}
          </div>
          <ul className="divide-y divide-white/5">
            {cluster.risk.factors.map((factor) => (
              <li key={factor.key} className="py-2.5 first:pt-0 last:pb-0">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="text-slate-200 font-medium">{factor.label}</span>
                  <span className="font-mono text-slate-400 text-[11px]">
                    {factor.rawScore !== null ? `${Math.round(factor.rawScore)}/100` : 'missing'} · weight {Math.round((factor.effectiveWeight ?? factor.weight) * 100)}%
                  </span>
                </div>
                <div className="h-1.5 rounded-full bg-white/6 overflow-hidden mt-1.5" aria-hidden>
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-orange-500 to-amber-400"
                    style={{ width: `${factor.rawScore !== null ? Math.max(2, Math.min(100, factor.rawScore)) : 0}%` }}
                  />
                </div>
                <p className="text-[11px] text-slate-500 leading-relaxed mt-1.5">{factor.explanation}</p>
              </li>
            ))}
          </ul>
          {cluster.risk.missingInputs.length > 0 && (
            <p className="text-[11px] text-amber-300/90 mt-2.5">
              Missing inputs: {cluster.risk.missingInputs.join(', ')}. Their weights were removed and the remaining factors re-normalised.
            </p>
          )}
        </div>
      )}
    </section>
  );
};
