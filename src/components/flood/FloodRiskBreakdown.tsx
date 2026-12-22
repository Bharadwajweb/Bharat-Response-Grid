import React from 'react';
import { Gauge, AlertCircle } from 'lucide-react';
import type { FloodRiskAssessment } from '../../types/flood';
import { FloodRiskBadge } from './FloodBadges';

function rawScoreColor(raw: number): string {
  if (raw >= 75) return 'bg-red-500';
  if (raw >= 55) return 'bg-orange-500';
  if (raw >= 35) return 'bg-amber-400';
  return 'bg-cyan-400';
}

interface FloodRiskBreakdownProps {
  risk: FloodRiskAssessment;
  embedded?: boolean;
}

export const FloodRiskBreakdown: React.FC<FloodRiskBreakdownProps> = ({ risk, embedded = false }) => {
  const body = (
    <div className="space-y-3">
      {!embedded && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Gauge size={15} className="text-cyan-400" />
            <h3 className="text-sm font-semibold text-slate-200">Explainable risk breakdown</h3>
          </div>
          <FloodRiskBadge level={risk.level} score={risk.score} />
        </div>
      )}

      <p className="text-xs text-slate-300 leading-relaxed">{risk.summary}</p>

      {risk.missingInputs.length > 0 && (
        <div className="flex items-start gap-2 rounded-lg border border-amber-500/25 bg-amber-500/8 px-3 py-2 text-[11px] text-amber-200">
          <AlertCircle size={13} className="mt-0.5 flex-shrink-0" />
          <span>
            Missing information: {risk.missingInputs.join(', ')}.{' '}
            {risk.weightsNormalised ? 'Remaining factor weights were re-normalised.' : 'No score is issued without a hazard input.'}
          </span>
        </div>
      )}

      <ul className="space-y-3">
        {risk.factors.map((factor) => (
          <li key={factor.key} className={`rounded-lg border px-3 py-2.5 ${factor.missing ? 'border-dashed border-white/10 bg-white/[0.02]' : 'border-white/6 bg-[#132238]'}`}>
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-200">{factor.label}</span>
              <span className="flex items-center gap-1.5 text-[10px] font-mono text-slate-400">
                <span className="px-1.5 py-0.5 rounded bg-white/5 border border-white/8">
                  weight {Math.round(factor.weight * 100)}%
                  {risk.weightsNormalised && factor.effectiveWeight !== null && factor.effectiveWeight !== factor.weight
                    ? ` → ${Math.round(factor.effectiveWeight * 100)}%`
                    : ''}
                </span>
                {factor.missing ? (
                  <span className="text-amber-300 font-bold uppercase tracking-wider">missing</span>
                ) : (
                  <span className="text-slate-200 font-bold">
                    {factor.weightedScore} pts <span className="text-slate-500 font-normal">({factor.rawScore}/100)</span>
                  </span>
                )}
              </span>
            </div>
            {!factor.missing && factor.rawScore !== null && (
              <div className="mt-2 h-1.5 rounded-full bg-white/6 overflow-hidden" role="img" aria-label={`${factor.label} raw factor score ${factor.rawScore} of 100`}>
                <div className={`h-full rounded-full ${rawScoreColor(factor.rawScore)}`} style={{ width: `${Math.max(2, Math.min(100, factor.rawScore))}%` }} />
              </div>
            )}
            <p className="text-[11px] leading-relaxed text-slate-400 mt-1.5">{factor.explanation}</p>
          </li>
        ))}
      </ul>

      {!embedded && (
        <p className="text-[10px] text-slate-500 leading-relaxed">
          Weighted points sum to the risk score. Factors measure hazard and vulnerability drivers, not the probability of flooding.
        </p>
      )}
    </div>
  );

  if (embedded) return body;
  return (
    <section className="bg-[#0D1828] border border-white/8 rounded-xl p-4" aria-label="Explainable risk breakdown">
      {body}
    </section>
  );
};
