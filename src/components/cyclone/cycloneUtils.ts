import type { CycloneDataStatus, CycloneRiskLevel } from '../../types/cyclone';

export const CYCLONE_RISK_STYLES: Record<CycloneRiskLevel, { text: string; bg: string; border: string; hex: string; label: string }> = {
  critical: { text: 'text-red-400', bg: 'bg-red-500/15', border: 'border-red-500/30', hex: '#EF4444', label: 'CRITICAL' },
  high: { text: 'text-orange-400', bg: 'bg-orange-500/15', border: 'border-orange-500/30', hex: '#F97316', label: 'HIGH' },
  moderate: { text: 'text-amber-300', bg: 'bg-amber-400/15', border: 'border-amber-400/30', hex: '#FBBF24', label: 'MODERATE' },
  low: { text: 'text-emerald-400', bg: 'bg-emerald-500/15', border: 'border-emerald-500/30', hex: '#22C55E', label: 'LOW' },
  unknown: { text: 'text-slate-400', bg: 'bg-slate-500/15', border: 'border-slate-500/30', hex: '#64748B', label: 'NOT ASSESSED' },
};

export const CYCLONE_STATUS_STYLES: Record<CycloneDataStatus, string> = {
  LIVE: 'bg-green-500/15 text-green-400 border-green-500/30',
  CACHED: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30',
  STALE: 'bg-amber-500/15 text-amber-400 border-amber-500/30',
  OFFLINE: 'bg-red-500/15 text-red-400 border-red-500/30',
};

export const WIND_SWATH_COLORS: Record<number, string> = {
  60: '#FDE047',
  90: '#F97316',
  120: '#EF4444',
};

export function alertLevelStyle(level: string): string {
  switch (level.toLowerCase()) {
    case 'red':
      return 'bg-red-500/15 text-red-300 border-red-500/35';
    case 'orange':
      return 'bg-orange-500/15 text-orange-300 border-orange-500/35';
    case 'green':
      return 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35';
    default:
      return 'bg-slate-500/15 text-slate-300 border-slate-500/35';
  }
}

export function formatIstDate(iso: string | null): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (!Number.isFinite(date.getTime())) return '—';
  return date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' });
}
