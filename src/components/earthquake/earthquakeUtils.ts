import type { EarthquakeImpactLevel, EarthquakeShakingBand } from '../../types/earthquake';
import { CYCLONE_RISK_STYLES, CYCLONE_STATUS_STYLES } from '../cyclone/cycloneUtils';

export const EARTHQUAKE_IMPACT_STYLES: Record<EarthquakeImpactLevel, { text: string; bg: string; border: string; hex: string; label: string }> = {
  critical: CYCLONE_RISK_STYLES.critical,
  high: CYCLONE_RISK_STYLES.high,
  moderate: CYCLONE_RISK_STYLES.moderate,
  low: CYCLONE_RISK_STYLES.low,
  unknown: CYCLONE_RISK_STYLES.unknown,
};

export const EARTHQUAKE_STATUS_STYLES = CYCLONE_STATUS_STYLES;

export const SHAKING_BAND_STYLES: Record<EarthquakeShakingBand, string> = {
  strong: 'bg-red-500/15 text-red-300 border-red-500/35',
  moderate: 'bg-orange-500/15 text-orange-300 border-orange-500/35',
  weak: 'bg-sky-500/15 text-sky-300 border-sky-500/35',
  'not-felt': 'bg-slate-500/15 text-slate-300 border-slate-500/35',
};

/** Colour ramp for estimated Modified Mercalli Intensity (1–12). */
export function mmiHex(intensity: number | null): string {
  if (intensity === null) return '#64748B';
  if (intensity >= 8) return '#EF4444';
  if (intensity >= 7) return '#F97316';
  if (intensity >= 6) return '#FBBF24';
  if (intensity >= 5) return '#FDE047';
  if (intensity >= 4) return '#38BDF8';
  if (intensity >= 3) return '#60A5FA';
  return '#94A3B8';
}

const MMI_BANDS: { min: number; roman: string; label: string }[] = [
  { min: 10, roman: 'X+', label: 'Extreme' },
  { min: 9, roman: 'IX', label: 'Violent' },
  { min: 8, roman: 'VIII', label: 'Severe' },
  { min: 7, roman: 'VII', label: 'Very strong' },
  { min: 6, roman: 'VI', label: 'Strong' },
  { min: 5, roman: 'V', label: 'Moderate' },
  { min: 4, roman: 'IV', label: 'Light' },
  { min: 3, roman: 'III–II', label: 'Weak' },
  { min: 1, roman: 'I', label: 'Not felt' },
];

/** Short roman-numeral label for an estimated Modified Mercalli Intensity. */
export function mmiBandLabel(intensity: number | null): string {
  if (intensity === null) return 'No reference city in range';
  const band = MMI_BANDS.find((item) => intensity >= item.min) ?? MMI_BANDS[MMI_BANDS.length - 1];
  return `${band.roman} – ${band.label}`;
}

export function magnitudeMarkerRadius(magnitude: number): number {
  return Math.max(4, Math.min(24, 3 + (magnitude - 2.5) * 4));
}

export function formatTntEquivalent(tons: number): string {
  if (!Number.isFinite(tons) || tons <= 0) return '—';
  if (tons >= 1_000_000) return `${Number((tons / 1_000_000).toPrecision(3)).toLocaleString('en-IN')} Mt TNT`;
  if (tons >= 1_000) return `${Number((tons / 1_000).toPrecision(3)).toLocaleString('en-IN')} kt TNT`;
  return `${Number(tons.toPrecision(3)).toLocaleString('en-IN')} t TNT`;
}

export function formatPopulation(value: number): string {
  if (value >= 1_00_00_000) return `${(value / 1_00_00_000).toLocaleString('en-IN', { maximumFractionDigits: 2 })} crore`;
  if (value >= 1_00_000) return `${(value / 1_00_000).toLocaleString('en-IN', { maximumFractionDigits: 2 })} lakh`;
  return value.toLocaleString('en-IN');
}
