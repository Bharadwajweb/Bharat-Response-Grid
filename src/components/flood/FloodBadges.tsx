import React from 'react';
import type { FloodConfidenceLabel, FloodDataStatus, FloodRiskLevel } from '../../types/flood';
import { CONFIDENCE_TEXT, RISK_STYLES, STATUS_STYLES } from './floodUtils';

interface FloodRiskBadgeProps {
  level: FloodRiskLevel;
  score?: number | null;
  size?: 'sm' | 'md';
}

export const FloodRiskBadge: React.FC<FloodRiskBadgeProps> = ({ level, score, size = 'sm' }) => {
  const style = RISK_STYLES[level];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded font-bold uppercase tracking-wider border ${style.bg} ${style.text} ${style.border} ${
        size === 'sm' ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-1 text-xs'
      }`}
      aria-label={`Flood risk level ${style.label}${score != null ? `, score ${score} of 100` : ''}`}
    >
      <span className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${style.text.replace('text-', 'bg-')}`} aria-hidden />
      {style.label}
      {score != null && <span className="font-mono font-extrabold normal-case tracking-normal">{score}</span>}
    </span>
  );
};

export const FloodStatusChip: React.FC<{ status: FloodDataStatus; label?: string }> = ({ status, label }) => (
  <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[10px] font-bold uppercase tracking-wider ${STATUS_STYLES[status]}`}>
    <span className={`w-1.5 h-1.5 rounded-full ${status === 'OFFLINE' ? 'bg-red-400' : status === 'STALE' ? 'bg-amber-400' : status === 'CACHED' ? 'bg-cyan-300' : 'bg-green-400'}`} aria-hidden />
    {label ?? status}
  </span>
);

export const FloodConfidenceBadge: React.FC<{ label: FloodConfidenceLabel; score: number }> = ({ label, score }) => (
  <span className={`text-xs font-semibold ${CONFIDENCE_TEXT[label]}`}>
    {label} confidence <span className="font-mono text-slate-400">({score}/100)</span>
  </span>
);
