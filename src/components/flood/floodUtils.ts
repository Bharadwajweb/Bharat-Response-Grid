import type { FloodConfidenceLabel, FloodDataStatus, FloodRiskLevel } from '../../types/flood';

export const RISK_STYLES: Record<FloodRiskLevel, { text: string; bg: string; border: string; hex: string; label: string }> = {
  critical: { text: 'text-red-400', bg: 'bg-red-500/15', border: 'border-red-500/30', hex: '#EF4444', label: 'CRITICAL' },
  high: { text: 'text-orange-400', bg: 'bg-orange-500/15', border: 'border-orange-500/30', hex: '#F97316', label: 'HIGH' },
  moderate: { text: 'text-amber-300', bg: 'bg-amber-400/15', border: 'border-amber-400/30', hex: '#FBBF24', label: 'MODERATE' },
  low: { text: 'text-emerald-400', bg: 'bg-emerald-500/15', border: 'border-emerald-500/30', hex: '#22C55E', label: 'LOW' },
  unknown: { text: 'text-slate-400', bg: 'bg-slate-500/15', border: 'border-slate-500/30', hex: '#64748B', label: 'UNKNOWN' },
};

export const STATUS_STYLES: Record<FloodDataStatus, string> = {
  LIVE: 'bg-green-500/15 text-green-400 border-green-500/30',
  CACHED: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30',
  STALE: 'bg-amber-500/15 text-amber-400 border-amber-500/30',
  OFFLINE: 'bg-red-500/15 text-red-400 border-red-500/30',
};

export const CONFIDENCE_TEXT: Record<FloodConfidenceLabel, string> = {
  High: 'text-emerald-400',
  Moderate: 'text-cyan-300',
  Low: 'text-amber-400',
  'Very low': 'text-red-400',
};

export function formatIndianCompact(value: number): string {
  if (value >= 1_00_00_000) return `${(value / 1_00_00_000).toLocaleString('en-IN', { maximumFractionDigits: 2 })} crore`;
  if (value >= 1_00_000) return `${(value / 1_00_000).toLocaleString('en-IN', { maximumFractionDigits: 2 })} lakh`;
  return value.toLocaleString('en-IN');
}

export function formatIstTime(iso: string | null): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (!Number.isFinite(date.getTime())) return '—';
  return date.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Kolkata' });
}

export function formatIstDateTime(iso: string | null): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (!Number.isFinite(date.getTime())) return '—';
  return `${date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' })}, ${date.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Kolkata' })} IST`;
}

export function formatIstHour(iso: string): string {
  return new Date(iso).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Kolkata' });
}

export function formatIstDay(dateKey: string): string {
  return new Date(`${dateKey}T00:00:00+05:30`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' });
}
