// ─── BRG Flood Intelligence Engine ───
// Pure, deterministic analytical functions for rainfall accumulation, river discharge,
// explainable flood-risk scoring, population exposure, historical comparison and data confidence.
// All models are transparent planning heuristics — not calibrated probabilities of flooding.

import type {
  FloodConfidenceComponent,
  FloodConfidenceInput,
  FloodConfidenceLabel,
  FloodDataConfidence,
  FloodDataStatus,
  FloodDischargeAnalysis,
  FloodExposureEstimate,
  FloodHistoricalComparison,
  FloodHistoricalEventComparison,
  FloodRainfallAnalysis,
  FloodRiskAssessment,
  FloodRiskFactor,
  FloodRiskInput,
  FloodRiskLevel,
  FloodScenarioComputationInput,
  FloodStation,
} from '../../types/flood';

export type FloodRainfallMetrics = Omit<FloodRainfallAnalysis, 'status' | 'dataTime'>;
export type FloodDischargeMetrics = Omit<FloodDischargeAnalysis, 'status' | 'dataTime'>;

export const FLOOD_RISK_WEIGHTS: Record<FloodRiskFactor['key'], number> = {
  rainfall: 0.32,
  riverDischarge: 0.26,
  terrain: 0.16,
  population: 0.16,
  drainage: 0.1,
};

export const FLOOD_RISK_THRESHOLDS = { critical: 75, high: 55, moderate: 35 } as const;

export const EXPOSURE_CURVE: ReadonlyArray<{ score: number; fraction: number }> = [
  { score: 0, fraction: 0.03 },
  { score: 20, fraction: 0.08 },
  { score: 40, fraction: 0.18 },
  { score: 60, fraction: 0.35 },
  { score: 80, fraction: 0.58 },
  { score: 100, fraction: 0.85 },
];

export const CONFIDENCE_WEIGHTS: Record<FloodConfidenceComponent['key'], number> = {
  rainfallFreshness: 0.28,
  dischargeFreshness: 0.24,
  elevation: 0.1,
  completeness: 0.22,
  sourceReliability: 0.16,
};

const HOUR_MS = 60 * 60 * 1000;
const IST_OFFSET_MS = 5.5 * HOUR_MS;

const IMD_EXTREMELY_HEAVY_MM = 204.4;
const PLANNING_72H_MM = 300;
const IMD_HEAVY_MM = 115.5;
const POPULATION_DENSITY_NORM = 15000;
const TERRAIN_DECAY_M = 400;

export const FLOOD_FACTOR_LABELS: Record<FloodRiskFactor['key'], string> = {
  rainfall: 'Rainfall accumulation',
  riverDischarge: 'River discharge anomaly',
  terrain: 'Terrain elevation',
  population: 'Population exposure density',
  drainage: 'Drainage capacity',
};

export const FLOOD_LEVEL_LABELS: Record<FloodRiskLevel, string> = {
  critical: 'CRITICAL',
  high: 'HIGH',
  moderate: 'MODERATE',
  low: 'LOW',
  unknown: 'UNKNOWN',
};

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function roundDischarge(value: number): number {
  return value >= 10 ? round1(value) : round2(value);
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function mean(values: number[]): number | null {
  return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null;
}

function istDateKey(ms: number): string {
  return new Date(ms + IST_OFFSET_MS).toISOString().slice(0, 10);
}

export function imdRainfallCategory(mm24h: number): string {
  if (mm24h < 0.1) return 'No rain';
  if (mm24h < 15.6) return 'Light rain';
  if (mm24h < 64.5) return 'Moderate rain';
  if (mm24h < 115.6) return 'Heavy rain';
  if (mm24h < 204.5) return 'Very heavy rain';
  return 'Extremely heavy rain';
}

export function computeRainfallAnalysis(
  series: { time: string[]; precipitation: (number | null)[] },
  now: Date = new Date()
): FloodRainfallMetrics {
  if (series.time.length !== series.precipitation.length || series.time.length === 0) throw new Error('Rainfall series is empty or misaligned');
  const points = series.time.map((time, index) => {
    const ts = Date.parse(time);
    const mm = series.precipitation[index];
    if (!Number.isFinite(ts) || mm === null || !Number.isFinite(mm)) throw new Error('Invalid rainfall series values');
    return { ts, time, mm: Math.max(0, mm) };
  });
  for (let i = 1; i < points.length; i++) {
    if (points[i].ts <= points[i - 1].ts) throw new Error('Rainfall timestamps are not ascending');
  }
  let cursor = -1;
  for (let i = 0; i < points.length; i++) {
    if (points[i].ts <= now.getTime()) cursor = i;
  }
  if (cursor < 0) throw new Error('No observed rainfall window found');
  // Completed hours are observed; the current hour onward is treated as forecast.
  const observed = points.slice(0, cursor);
  const forecast = points.slice(cursor);
  if (observed.length < 24) throw new Error('At least 24 completed hours of rainfall are required');
  if (forecast.length < 1) throw new Error('Forecast rainfall window is missing');

  const last24 = observed.slice(-24);
  const last72 = observed.slice(-72);
  const last7d = observed.slice(-168);
  const forecast24 = forecast.slice(0, 24);

  const sum = (items: { mm: number }[]) => items.reduce((total, item) => total + item.mm, 0);
  const last24hMm = round1(sum(last24));
  const last72hMm = round1(sum(last72));
  const last7dMm = round1(sum(last7d));
  const forecast24hMm = round1(sum(forecast24));
  const peakHourlyMm = round1(last24.reduce((peak, item) => Math.max(peak, item.mm), 0));
  const wetHours = last24.filter((item) => item.mm >= 0.1).length;

  const todayKey = istDateKey(now.getTime());
  const dailyMap = new Map<string, { totalMm: number; forecast: boolean }>();
  const addToDay = (point: { ts: number; mm: number }, isForecast: boolean) => {
    const key = istDateKey(point.ts);
    const entry = dailyMap.get(key) ?? { totalMm: 0, forecast: isForecast };
    entry.totalMm += point.mm;
    if (isForecast) entry.forecast = true;
    dailyMap.set(key, entry);
  };
  last7d.forEach((point) => addToDay(point, false));
  forecast.slice(0, 72).forEach((point) => addToDay(point, true));
  const daily = [...dailyMap.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, entry]) => ({ date, totalMm: round1(entry.totalMm), forecast: entry.forecast || date >= todayKey }));

  const hourly = [
    ...observed.slice(-48).map((point) => ({ time: point.time, mm: round1(point.mm), forecast: false })),
    ...forecast.slice(0, 24).map((point) => ({ time: point.time, mm: round1(point.mm), forecast: true })),
  ];

  return {
    last24hMm,
    last72hMm,
    last7dMm,
    forecast24hMm,
    peakHourlyMm,
    wetHours,
    imdCategory: imdRainfallCategory(last24hMm),
    daily,
    hourly,
  };
}

export function computeDischargeAnalysis(
  series: { time: string[]; discharge: (number | null)[] },
  now: Date = new Date()
): FloodDischargeMetrics {
  if (series.time.length !== series.discharge.length || series.time.length === 0) throw new Error('Discharge series is empty or misaligned');
  const points = series.time.map((date, index) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(Date.parse(`${date}T00:00:00Z`))) throw new Error('Invalid discharge date');
    const value = series.discharge[index];
    if (value !== null && (!Number.isFinite(value) || value < 0)) throw new Error('Invalid discharge value');
    return { date, value };
  });
  for (let i = 1; i < points.length; i++) {
    if (points[i].date <= points[i - 1].date) throw new Error('Discharge dates are not ascending');
  }
  const todayKey = istDateKey(now.getTime());
  const pastFinite = points.filter((point) => point.date < todayKey && point.value !== null) as { date: string; value: number }[];
  const currentPoint =
    points.find((point) => point.date === todayKey && point.value !== null) ??
    (pastFinite.length ? pastFinite[pastFinite.length - 1] : undefined);
  const rawCurrent = currentPoint && currentPoint.value !== null ? currentPoint.value : null;
  const currentM3s = rawCurrent === null ? null : roundDischarge(rawCurrent);

  const baselineWindow = pastFinite.slice(-7);
  const mean7d = mean(baselineWindow.map((point) => point.value));
  const max7d = baselineWindow.length ? Math.max(...baselineWindow.map((point) => point.value)) : null;
  const mean7dM3s = mean7d === null ? null : roundDischarge(mean7d);
  const max7dM3s = max7d === null ? null : roundDischarge(max7d);
  const anomalyRatio = rawCurrent !== null && mean7d !== null && mean7d > 0 ? round2(rawCurrent / mean7d) : null;

  const upToToday = points.filter((point) => point.date <= todayKey && point.value !== null) as { date: string; value: number }[];
  const recent = upToToday.slice(-3);
  const previous = upToToday.slice(-6, -3);
  const recentMean = mean(recent.map((point) => point.value));
  const previousMean = mean(previous.map((point) => point.value));
  let trend: FloodDischargeAnalysis['trend'] = 'unknown';
  if (recentMean !== null && previousMean !== null && previousMean > 0) {
    const change = (recentMean - previousMean) / previousMean;
    trend = change > 0.1 ? 'rising' : change < -0.1 ? 'falling' : 'steady';
  }

  const forecastFinite = points.filter((point) => point.date >= todayKey && point.value !== null) as { date: string; value: number }[];
  let forecastPeak: { date: string; value: number } | null = null;
  for (const point of forecastFinite) {
    if (!forecastPeak || point.value > forecastPeak.value) forecastPeak = point;
  }
  const forecastPeakRatio = forecastPeak && mean7d !== null && mean7d > 0 ? round2(forecastPeak.value / mean7d) : null;

  const seriesOut = points.map((point) => ({
    date: point.date,
    dischargeM3s: point.value === null ? null : roundDischarge(point.value),
    forecast: point.date >= todayKey,
  }));

  return {
    currentM3s,
    mean7dM3s,
    max7dM3s,
    anomalyRatio,
    trend,
    forecastPeakM3s: forecastPeak ? roundDischarge(forecastPeak.value) : null,
    forecastPeakTime: forecastPeak?.date ?? null,
    forecastPeakRatio,
    series: seriesOut,
  };
}

interface RawFactor {
  key: FloodRiskFactor['key'];
  raw: number | null;
  explanation: string;
}

function rainfallFactor(rainfall: FloodRiskInput['rainfall']): RawFactor {
  if (!rainfall) {
    return { key: 'rainfall', raw: null, explanation: 'No rainfall input available; factor omitted and remaining weights are re-normalised.' };
  }
  const r24 = clamp((rainfall.last24hMm / IMD_EXTREMELY_HEAVY_MM) * 100, 0, 100);
  const r72 = clamp((rainfall.last72hMm / PLANNING_72H_MM) * 100, 0, 100);
  const rfc = clamp((rainfall.forecast24hMm / IMD_HEAVY_MM) * 100, 0, 100);
  const raw = 0.45 * r24 + 0.35 * r72 + 0.2 * rfc;
  return {
    key: 'rainfall',
    raw: round1(raw),
    explanation: `${rainfall.last24hMm} mm in 24h (${rainfall.imdCategory}), ${rainfall.last72hMm} mm in 72h and ${rainfall.forecast24hMm} mm forecast for the next 24h. Normalised against IMD extremely-heavy rain (${IMD_EXTREMELY_HEAVY_MM} mm/24h), a ${PLANNING_72H_MM} mm/72h planning threshold and IMD heavy rain (${IMD_HEAVY_MM} mm/24h) for the forecast.`,
  };
}

function dischargeFactor(discharge: FloodRiskInput['discharge']): RawFactor {
  if (!discharge || (discharge.anomalyRatio === null && discharge.forecastPeakRatio === null)) {
    return { key: 'riverDischarge', raw: null, explanation: 'No modelled river discharge baseline available; factor omitted and remaining weights are re-normalised.' };
  }
  const anomaly = discharge.anomalyRatio !== null ? clamp((discharge.anomalyRatio - 1) * 100, 0, 100) : 0;
  const forecastRatio = discharge.forecastPeakRatio !== null ? clamp((discharge.forecastPeakRatio - 1) * 100, 0, 100) : 0;
  const raw = discharge.anomalyRatio !== null && discharge.forecastPeakRatio !== null
    ? 0.5 * anomaly + 0.5 * forecastRatio
    : discharge.anomalyRatio !== null
      ? anomaly
      : forecastRatio;
  let explanation: string;
  if (discharge.currentM3s != null && discharge.mean7dM3s != null) {
    const peak = discharge.forecastPeakM3s != null
      ? `; forecast peak ${discharge.forecastPeakM3s} m³/s${discharge.forecastPeakTime ? ` on ${discharge.forecastPeakTime}` : ''}${discharge.forecastPeakRatio != null ? ` (${discharge.forecastPeakRatio}× the 7-day mean)` : ''}`
      : '';
    explanation = `Modelled discharge ${discharge.currentM3s} m³/s vs 7-day mean ${discharge.mean7dM3s} m³/s (${discharge.anomalyRatio ?? 'n/a'}×)${peak}. A doubling of discharge above the 7-day mean normalises to 100.`;
  } else if (discharge.anomalyRatio !== null) {
    explanation = `Discharge anomaly ${discharge.anomalyRatio}× the 7-day mean (scenario input). A doubling of discharge above the 7-day mean normalises to 100.`;
  } else {
    explanation = `Forecast river discharge peak ${discharge.forecastPeakRatio}× the 7-day mean. A doubling above the 7-day mean normalises to 100.`;
  }
  return { key: 'riverDischarge', raw: round1(raw), explanation };
}

function terrainFactor(elevationM: number | null): RawFactor {
  if (elevationM === null || !Number.isFinite(elevationM)) {
    return { key: 'terrain', raw: null, explanation: 'Terrain elevation unavailable; factor omitted and remaining weights are re-normalised.' };
  }
  const raw = clamp(100 * Math.exp(-Math.max(0, elevationM) / TERRAIN_DECAY_M), 0, 100);
  return {
    key: 'terrain',
    raw: round1(raw),
    explanation: `Terrain elevation ${elevationM} m. Low-lying ground is more flood-prone; exposure decays exponentially with a ${TERRAIN_DECAY_M} m scale.`,
  };
}

function populationFactor(density: number | null): RawFactor {
  if (density === null || !Number.isFinite(density)) {
    return { key: 'population', raw: null, explanation: 'Population exposure density unavailable; factor omitted and remaining weights are re-normalised.' };
  }
  const raw = clamp((density / POPULATION_DENSITY_NORM) * 100, 0, 100);
  return {
    key: 'population',
    raw: round1(raw),
    explanation: `Flood-prone zone density ${Math.round(density).toLocaleString('en-IN')} people/km² (district Census 2011 population scaled to the floodplain). ${POPULATION_DENSITY_NORM.toLocaleString('en-IN')} people/km² normalises to 100.`,
  };
}

function drainageFactor(drainageCapacity: number | null): RawFactor {
  if (drainageCapacity === null || !Number.isFinite(drainageCapacity)) {
    return { key: 'drainage', raw: null, explanation: 'Drainage capacity rating unavailable; factor omitted and remaining weights are re-normalised.' };
  }
  const raw = clamp((1 - clamp(drainageCapacity, 0, 1)) * 100, 0, 100);
  return {
    key: 'drainage',
    raw: round1(raw),
    explanation: `Drainage capacity rating ${clamp(drainageCapacity, 0, 1).toFixed(2)} of 1.00 (planning heuristic). Lower drainage capacity raises vulnerability.`,
  };
}

export function levelForScore(score: number): FloodRiskLevel {
  if (score >= FLOOD_RISK_THRESHOLDS.critical) return 'critical';
  if (score >= FLOOD_RISK_THRESHOLDS.high) return 'high';
  if (score >= FLOOD_RISK_THRESHOLDS.moderate) return 'moderate';
  return 'low';
}

export function scoreFloodRisk(input: FloodRiskInput): FloodRiskAssessment {
  const rawFactors: RawFactor[] = [
    rainfallFactor(input.rainfall),
    dischargeFactor(input.discharge),
    terrainFactor(input.elevationM),
    populationFactor(input.populationDensityPerSqKm),
    drainageFactor(input.drainageCapacity),
  ];

  const hazardAvailable = rawFactors[0].raw !== null || rawFactors[1].raw !== null;

  if (!hazardAvailable) {
    const factors: FloodRiskFactor[] = rawFactors.map((factor) => ({
      key: factor.key,
      label: FLOOD_FACTOR_LABELS[factor.key],
      weight: FLOOD_RISK_WEIGHTS[factor.key],
      rawScore: factor.raw,
      effectiveWeight: null,
      weightedScore: null,
      explanation: factor.explanation,
      missing: factor.raw === null,
    }));
    return {
      score: null,
      level: 'unknown',
      label: FLOOD_LEVEL_LABELS.unknown,
      factors,
      missingInputs: factors.filter((factor) => factor.missing).map((factor) => factor.label),
      weightsNormalised: false,
      summary: 'Insufficient hazard data: neither rainfall nor river discharge is available. No risk score is issued rather than reporting zero risk.',
    };
  }

  const totalWeight = rawFactors.reduce((sum, factor) => sum + (factor.raw !== null ? FLOOD_RISK_WEIGHTS[factor.key] : 0), 0);
  const weightsNormalised = Math.abs(totalWeight - 1) > 1e-9;
  let total = 0;
  const factors: FloodRiskFactor[] = rawFactors.map((factor) => {
    const present = factor.raw !== null;
    const effectiveWeight = present ? FLOOD_RISK_WEIGHTS[factor.key] / totalWeight : null;
    const weightedScore = present && factor.raw !== null && effectiveWeight !== null ? factor.raw * effectiveWeight : null;
    if (weightedScore !== null) total += weightedScore;
    return {
      key: factor.key,
      label: FLOOD_FACTOR_LABELS[factor.key],
      weight: FLOOD_RISK_WEIGHTS[factor.key],
      rawScore: factor.raw,
      effectiveWeight: effectiveWeight === null ? null : round2(effectiveWeight),
      weightedScore: weightedScore === null ? null : round1(weightedScore),
      explanation: factor.explanation,
      missing: !present,
    };
  });

  const score = round1(total);
  const level = levelForScore(score);
  const missingInputs = factors.filter((factor) => factor.missing).map((factor) => factor.label);
  const driver = factors
    .filter((factor) => factor.weightedScore !== null)
    .sort((a, b) => (b.weightedScore ?? 0) - (a.weightedScore ?? 0))[0];

  const summary = [
    `${FLOOD_LEVEL_LABELS[level]} (${score}/100)`,
    driver ? `driven mainly by ${driver.label.toLowerCase()}` : null,
    missingInputs.length ? `${missingInputs.length} input${missingInputs.length > 1 ? 's' : ''} missing (${missingInputs.join(', ')}); remaining weights re-normalised` : null,
  ].filter(Boolean).join(' — ') + '.';

  return {
    score,
    level,
    label: FLOOD_LEVEL_LABELS[level],
    factors,
    missingInputs,
    weightsNormalised,
    summary,
  };
}

export function exposureFractionForScore(score: number): number {
  const clamped = clamp(score, 0, 100);
  for (let i = 1; i < EXPOSURE_CURVE.length; i++) {
    const lower = EXPOSURE_CURVE[i - 1];
    const upper = EXPOSURE_CURVE[i];
    if (clamped <= upper.score) {
      const ratio = (clamped - lower.score) / (upper.score - lower.score);
      return lower.fraction + ratio * (upper.fraction - lower.fraction);
    }
  }
  return EXPOSURE_CURVE[EXPOSURE_CURVE.length - 1].fraction;
}

export function estimateFloodExposure(
  station: Pick<FloodStation, 'districtPopulation' | 'floodplainShare' | 'floodProneAreaSqKm'>,
  score: number | null,
  confidence: FloodConfidenceLabel
): FloodExposureEstimate {
  const floodplainPopulation = Math.round(station.districtPopulation * station.floodplainShare);
  const fraction = score === null ? 0 : exposureFractionForScore(score);
  return {
    floodplainPopulation,
    exposureFraction: round2(fraction),
    exposedPopulation: Math.round(floodplainPopulation * fraction),
    exposedAreaSqKm: round1(station.floodProneAreaSqKm * fraction),
    confidence: score === null ? 'Very low' : confidence,
    method: 'Floodplain population = district population (Census 2011) × floodplain share (planning estimate). Exposed share follows a fixed piecewise-linear curve from 3% at risk score 0 to 85% at score 100. Indicative planning range, not a survey count.',
  };
}

export function compareHistoricalEvents(station: Pick<FloodStation, 'historicalEvents'>, currentScore: number | null): FloodHistoricalComparison {
  const events: FloodHistoricalEventComparison[] = station.historicalEvents
    .slice()
    .sort((a, b) => b.year - a.year)
    .map((event) => {
      const components: { value: number; weight: number }[] = [];
      if (event.rainfall24hMm != null) {
        components.push({ value: clamp((event.rainfall24hMm / IMD_EXTREMELY_HEAVY_MM) * 100, 0, 100), weight: 0.4 });
      }
      if (event.fatalities != null) {
        components.push({ value: clamp((Math.log10(1 + event.fatalities) / Math.log10(1 + 2000)) * 100, 0, 100), weight: 0.3 });
      }
      if (event.affected != null) {
        components.push({ value: clamp((Math.log10(1 + event.affected) / Math.log10(1 + 5_000_000)) * 100, 0, 100), weight: 0.3 });
      }
      if (!components.length) {
        return {
          year: event.year,
          label: event.label,
          severityIndex: null,
          comparable: false,
          comparison: 'No quantitative impact figure recorded; qualitative comparison only.',
          source: event.source,
          rainfall24hMm: event.rainfall24hMm ?? null,
          fatalities: event.fatalities ?? null,
          affected: event.affected ?? null,
        };
      }
      const componentWeight = components.reduce((sum, item) => sum + item.weight, 0);
      const severityIndex = round1(components.reduce((sum, item) => sum + item.value * item.weight, 0) / componentWeight);
      let comparison: string;
      if (currentScore === null) {
        comparison = 'Current risk score unavailable, so no comparison is drawn.';
      } else {
        const difference = currentScore - severityIndex;
        comparison = difference > 8
          ? `Current score ${currentScore} is above this event's heuristic severity index (${severityIndex}).`
          : difference < -8
            ? `Current score ${currentScore} is below this event's heuristic severity index (${severityIndex}).`
            : `Current score ${currentScore} is close to this event's heuristic severity index (${severityIndex}).`;
      }
      return {
        year: event.year,
        label: event.label,
        severityIndex,
        comparable: true,
        comparison,
        source: event.source,
        rainfall24hMm: event.rainfall24hMm ?? null,
        fatalities: event.fatalities ?? null,
        affected: event.affected ?? null,
      };
    });

  const comparable = events.filter((event) => event.comparable && event.severityIndex !== null);
  const closestAnalog = currentScore === null || comparable.length === 0
    ? null
    : (() => {
        const best = comparable.reduce((closest, event) =>
          Math.abs((event.severityIndex as number) - currentScore) < Math.abs((closest.severityIndex as number) - currentScore) ? event : closest
        );
        return {
          year: best.year,
          label: best.label,
          severityIndex: best.severityIndex as number,
          difference: round1(Math.abs((best.severityIndex as number) - currentScore)),
        };
      })();

  return {
    currentSeverityIndex: currentScore,
    closestAnalog,
    events,
    note: 'Historical severity indices are heuristic composites of recorded 24h rainfall, fatalities and affected population (log-scaled), max-normalised to planning reference values. They are indicative only and not statistically calibrated.',
  };
}

const STATUS_SCORES: Record<FloodDataStatus, number> = { LIVE: 100, CACHED: 85, STALE: 50, OFFLINE: 0 };

function confidenceLabel(score: number): FloodConfidenceLabel {
  if (score >= 80) return 'High';
  if (score >= 60) return 'Moderate';
  if (score >= 40) return 'Low';
  return 'Very low';
}

function statusScore(status: FloodDataStatus): number {
  return STATUS_SCORES[status] ?? 0;
}

export function computeDataConfidence(input: FloodConfidenceInput): FloodDataConfidence {
  const rainfallScore = statusScore(input.rainfallStatus);
  const dischargeScore = statusScore(input.dischargeStatus);
  const elevationScore = input.elevationSource === 'open-meteo' ? 100 : input.elevationSource === 'reference' ? 65 : 0;

  const presentKeys: string[] = [];
  const missingKeys: string[] = [];
  const check = (label: string, present: boolean) => (present ? presentKeys.push(label) : missingKeys.push(label));
  check('rainfall', input.hasRainfall);
  check('river discharge', input.hasDischarge);
  check('elevation', input.hasElevation);
  check('population exposure', input.hasPopulation);
  check('drainage rating', input.hasDrainage);
  const completenessScore = Math.round((presentKeys.length / 5) * 100);

  const reliabilitySources: { label: string; score: number }[] = [];
  if (input.hasRainfall && input.rainfallStatus !== 'OFFLINE') reliabilitySources.push({ label: 'Open-Meteo rainfall (80)', score: 80 });
  if (input.hasDischarge && input.dischargeStatus !== 'OFFLINE') reliabilitySources.push({ label: 'GloFAS discharge (70)', score: 70 });
  if (input.elevationSource === 'open-meteo') reliabilitySources.push({ label: 'Open-Meteo DEM (85)', score: 85 });
  if (input.cwcConfigured) reliabilitySources.push({ label: 'CWC gauge feed (95)', score: 95 });
  if (input.imdConfigured) reliabilitySources.push({ label: 'IMD warning feed (95)', score: 95 });
  const reliabilityScore = reliabilitySources.length
    ? Math.round(reliabilitySources.reduce((sum, source) => sum + source.score, 0) / reliabilitySources.length)
    : 0;

  const rows: { key: FloodConfidenceComponent['key']; label: string; score: number; detail: string }[] = [
    {
      key: 'rainfallFreshness',
      label: 'Rainfall freshness',
      score: rainfallScore,
      detail: `Rainfall feed status: ${input.rainfallStatus}.`,
    },
    {
      key: 'dischargeFreshness',
      label: 'Discharge freshness',
      score: dischargeScore,
      detail: `River discharge feed status: ${input.dischargeStatus}.`,
    },
    {
      key: 'elevation',
      label: 'Elevation source',
      score: elevationScore,
      detail: input.elevationSource === 'open-meteo'
        ? 'Elevation from Open-Meteo DEM feed.'
        : input.elevationSource === 'reference'
          ? 'Elevation feed unavailable; using planning reference terrain value.'
          : 'Elevation unavailable.',
    },
    {
      key: 'completeness',
      label: 'Input completeness',
      score: completenessScore,
      detail: `${presentKeys.length}/5 inputs present${missingKeys.length ? ` — missing: ${missingKeys.join(', ')}` : ''}.`,
    },
    {
      key: 'sourceReliability',
      label: 'Source reliability',
      score: reliabilityScore,
      detail: reliabilitySources.length
        ? `Mean reliability of available sources: ${reliabilitySources.map((source) => source.label).join(', ')}.`
        : 'No reliability-rated source is currently available.',
    },
  ];

  let scoreTotal = 0;
  const components: FloodConfidenceComponent[] = rows.map((row) => {
    const weight = CONFIDENCE_WEIGHTS[row.key];
    const contribution = row.score * weight;
    scoreTotal += contribution;
    return {
      key: row.key,
      label: row.label,
      weight,
      score: row.score,
      contribution: round1(contribution),
      detail: row.detail,
    };
  });

  const score = round1(scoreTotal);
  return {
    score,
    label: confidenceLabel(score),
    components,
    note: 'Confidence reflects source reliability, freshness and completeness of the inputs. It is not the probability of flooding.',
  };
}

export function scoreFloodScenario(input: FloodScenarioComputationInput): { risk: FloodRiskAssessment; exposure: FloodExposureEstimate | null } {
  const station = input.station;
  const hasRain = input.rainfall24hMm !== null || input.rainfall72hMm !== null || input.forecast24hMm !== null;
  const rainfall = hasRain
    ? {
        last24hMm: input.rainfall24hMm ?? 0,
        last72hMm: input.rainfall72hMm ?? 0,
        forecast24hMm: input.forecast24hMm ?? 0,
        imdCategory: imdRainfallCategory(input.rainfall24hMm ?? 0),
      }
    : null;
  const discharge = input.dischargeAnomalyRatio !== null
    ? { anomalyRatio: input.dischargeAnomalyRatio, forecastPeakRatio: null as number | null }
    : null;
  const elevationM = input.elevationM ?? station?.referenceElevationM ?? null;
  const populationDensityPerSqKm = input.populationDensityPerSqKm ?? (station ? Math.round((station.districtPopulation * station.floodplainShare) / station.floodProneAreaSqKm) : null);
  const drainageCapacity = input.drainageCapacity ?? station?.drainageCapacity ?? null;

  const risk = scoreFloodRisk({ rainfall, discharge, elevationM, populationDensityPerSqKm, drainageCapacity });
  const exposure = station ? estimateFloodExposure(station, risk.score, 'Low') : null;
  return { risk, exposure };
}
