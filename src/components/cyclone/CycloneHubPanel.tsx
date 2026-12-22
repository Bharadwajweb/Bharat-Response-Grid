import React from 'react';
import { Building2, MapPin, ShieldAlert, Waves, Wind, Users } from 'lucide-react';
import type { CycloneHubAssessment } from '../../types/cyclone';
import { CYCLONE_RISK_STYLES } from './cycloneUtils';
import { formatIndianCompact, formatIstDateTime } from '../flood/floodUtils';

interface CycloneHubPanelProps {
  assessment: CycloneHubAssessment;
}

const FactorRow: React.FC<{ label: string; weight: number; rawScore: number | null; explanation: string }> = ({
  label,
  weight,
  rawScore,
  explanation,
}) => (
  <li className="py-2.5 first:pt-0 last:pb-0">
    <div className="flex items-center justify-between gap-2 text-xs">
      <span className="text-slate-200 font-medium">{label}</span>
      <span className="font-mono text-slate-400 text-[11px]">
        {rawScore !== null ? `${Math.round(rawScore)}/100` : 'missing'} · weight {Math.round(weight * 100)}%
      </span>
    </div>
    <div className="h-1.5 rounded-full bg-white/6 overflow-hidden mt-1.5" aria-hidden>
      <div
        className="h-full rounded-full bg-gradient-to-r from-cyan-500 to-blue-500"
        style={{ width: `${rawScore !== null ? Math.max(2, Math.min(100, rawScore)) : 0}%` }}
      />
    </div>
    <p className="text-[11px] text-slate-500 leading-relaxed mt-1.5">{explanation}</p>
  </li>
);

export const CycloneHubPanel: React.FC<CycloneHubPanelProps> = ({ assessment }) => {
  const { hub, risk } = assessment;
  const style = CYCLONE_RISK_STYLES[risk.level];

  return (
    <section className="bg-[#0D1828] border border-white/8 rounded-xl overflow-hidden" aria-label={`Coastal hub exposure: ${hub.name}`}>
      <div className="px-4 py-3.5 border-b border-white/6">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-widest text-cyan-400 font-bold">
              <MapPin size={11} aria-hidden /> Selected coastal hub
            </div>
            <h2 className="text-base font-bold text-white truncate mt-1">{hub.name}</h2>
            <p className="text-[11px] text-slate-400 mt-0.5">
              {hub.district} district · {hub.stateOrUT} · {hub.kind}
            </p>
          </div>
          <span
            className={`inline-flex flex-col items-center rounded-lg border px-2.5 py-1.5 flex-shrink-0 ${style.bg} ${style.text} ${style.border}`}
            aria-label={`Cyclone exposure ${risk.label}${risk.score !== null ? `, score ${risk.score} of 100` : ''}`}
          >
            <span className="text-[10px] font-bold uppercase tracking-wider leading-none">{risk.label}</span>
            <span className="font-mono text-lg font-extrabold leading-tight mt-0.5">{risk.score !== null ? risk.score : '—'}</span>
          </span>
        </div>
        <p className="text-[11px] text-slate-400 leading-relaxed mt-2.5">{risk.summary}</p>
      </div>

      <div className="grid grid-cols-2 gap-px bg-white/6">
        <div className="bg-[#0D1828] px-4 py-3">
          <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-slate-500">
            <Wind size={11} aria-hidden /> Wind swath
          </div>
          <p className="text-sm font-semibold text-slate-100 mt-1 font-mono">
            {assessment.windExposureKmh !== null ? `${assessment.windExposureKmh} km/h` : 'Outside'}
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">
            {assessment.windExposureKmh !== null ? (assessment.windSwathForecast ? 'Forecast swath' : 'Observed swath') : 'No swath covers hub'}
          </p>
        </div>

        <div className="bg-[#0D1828] px-4 py-3">
          <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-slate-500">
            <MapPin size={11} aria-hidden /> Nearest observed track
          </div>
          <p className="text-sm font-semibold text-slate-100 mt-1 font-mono">
            {assessment.distanceToTrackKm !== null ? `${Math.round(assessment.distanceToTrackKm)} km` : '—'}
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">
            {assessment.nearestTrackTime ? formatIstDateTime(assessment.nearestTrackTime) : 'Track unavailable'}
          </p>
        </div>

        <div className="bg-[#0D1828] px-4 py-3">
          <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-slate-500">
            <Waves size={11} aria-hidden /> Forecast cone distance
          </div>
          <p className="text-sm font-semibold text-slate-100 mt-1 font-mono">
            {assessment.distanceToConeKm !== null ? `${Math.round(assessment.distanceToConeKm)} km` : '—'}
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">
            {assessment.distanceToConeKm === 0 ? 'Hub is inside the forecast cone' : assessment.distanceToConeKm === null ? 'No cone provided' : 'Outside the cone'}
          </p>
        </div>

        <div className="bg-[#0D1828] px-4 py-3">
          <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-slate-500">
            <Users size={11} aria-hidden /> Exposed population
          </div>
          <p className="text-sm font-semibold text-orange-300 mt-1 font-mono">{formatIndianCompact(assessment.exposedPopulation)}</p>
          <p className="text-[11px] text-slate-500 mt-0.5">of {formatIndianCompact(hub.districtPopulation)} in district</p>
        </div>
      </div>

      <div className="px-4 py-3 border-t border-white/6">
        <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-slate-500">
          <Building2 size={11} aria-hidden /> Coastal vulnerability &amp; population reference
        </div>
        <p className="text-xs text-slate-300 mt-1.5">
          <span className="font-mono text-cyan-300">{hub.coastalVulnerability.toFixed(2)}</span> · {hub.vulnerabilityNote}
        </p>
        <p className="text-[11px] text-slate-500 leading-relaxed mt-1.5">
          District population {hub.districtPopulation.toLocaleString('en-IN')} (Census 2011 planning reference for {hub.district}
          {hub.lowLying ? '; deltaic / low-lying shoreline' : ''}).
        </p>
      </div>

      {risk.factors.length > 0 ? (
        <div className="px-4 py-3 border-t border-white/6">
          <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-slate-500 mb-2.5">
            <ShieldAlert size={11} aria-hidden /> Why this score
            {risk.weightsNormalised && <span className="ml-auto text-amber-400 normal-case tracking-normal">weights re-normalised</span>}
          </div>
          <ul className="divide-y divide-white/5">
            {risk.factors.map((factor) => (
              <FactorRow
                key={factor.key}
                label={factor.label}
                weight={factor.effectiveWeight ?? factor.weight}
                rawScore={factor.rawScore}
                explanation={factor.explanation}
              />
            ))}
          </ul>
          {risk.missingInputs.length > 0 && (
            <p className="text-[11px] text-amber-300/90 mt-2.5">
              Missing inputs: {risk.missingInputs.join(', ')}. Their weights were removed and the remaining factors re-normalised.
            </p>
          )}
        </div>
      ) : (
        <div className="px-4 py-3 border-t border-white/6 text-[11px] text-slate-500 leading-relaxed">
          This hub is not scored against the selected system. Its baseline vulnerability ({hub.coastalVulnerability.toFixed(2)}) and
          district population are shown for context only.
        </div>
      )}
    </section>
  );
};
