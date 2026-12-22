import type {
  FloodDataStatus,
  FloodElevationSource,
  FloodMethodology,
  FloodOverviewResponse,
  FloodOverviewSummary,
  FloodRiskLevel,
  FloodScenarioInput,
  FloodScenarioResult,
  FloodSourceProvenance,
  FloodSourceStatus,
  FloodStation,
  FloodStationAssessment,
} from '../../types/flood';
import { FLOOD_DISCLAIMER, FLOOD_STATIONS, getFloodStation } from '../../data/floodStations';
import type { FeedProvenance } from './feeds/cache';
import { fetchFloodDischarge, fetchFloodElevation, fetchFloodRainfall } from './feeds/flood';
import { fetchCwc } from './feeds/cwc';
import { fetchImd } from './feeds/imd';
import { fetchBhuvan } from './feeds/bhuvan';
import {
  EXPOSURE_CURVE,
  FLOOD_RISK_THRESHOLDS,
  FLOOD_RISK_WEIGHTS,
  compareHistoricalEvents,
  computeDataConfidence,
  computeDischargeAnalysis,
  computeRainfallAnalysis,
  estimateFloodExposure,
  scoreFloodRisk,
  scoreFloodScenario,
} from './floodEngine';

const STATION_CONCURRENCY = 6;

export const FLOOD_METHODOLOGY: FloodMethodology = {
  weights: { ...FLOOD_RISK_WEIGHTS },
  riskThresholds: { ...FLOOD_RISK_THRESHOLDS },
  exposureCurve: EXPOSURE_CURVE.map((point) => ({ ...point })),
  notes: [
    'Risk score (0–100) is a weighted mean of five transparent factors: rainfall accumulation 32%, river discharge anomaly 26%, terrain elevation 16%, population exposure density 16% and drainage capacity 10%.',
    'If an input is missing, its factor is omitted and the remaining weights are re-normalised. If neither rainfall nor river discharge is available, no score is issued instead of reporting zero risk.',
    'Rainfall is normalised against IMD extremely-heavy rain (204.4 mm/24h), a 300 mm/72h planning threshold and IMD heavy rain (115.5 mm/24h) for the forecast.',
    'River discharge compares the current GloFAS modelled value with its 7-day mean; a doubling above the mean normalises to 100.',
    'Terrain vulnerability decays exponentially with elevation (400 m scale); population density normalises at 15,000 people/km²; drainage capacity is inverted.',
    'Classification thresholds: Critical ≥ 75, High ≥ 55, Moderate ≥ 35, otherwise Low.',
  ],
};

function statusFrom(provenance: FeedProvenance, hasData: boolean): FloodDataStatus {
  if (!hasData) return 'OFFLINE';
  if (provenance.freshness === 'stale') return 'STALE';
  return provenance.delivery === 'live' ? 'LIVE' : 'CACHED';
}

function toSourceProvenance(provenance: FeedProvenance): FloodSourceProvenance {
  return {
    provider: provenance.provider,
    product: provenance.product,
    sourceUrl: provenance.sourceUrl,
    retrievedAt: provenance.retrievedAt,
    dataTime: provenance.dataTime,
    freshness: provenance.freshness,
    delivery: provenance.delivery,
    ...(provenance.note ? { note: provenance.note } : {}),
  };
}

export async function assessFloodStation(station: FloodStation, now: Date = new Date()): Promise<FloodStationAssessment> {
  const [rainResult, dischargeResult, elevationResult] = await Promise.all([
    fetchFloodRainfall(station.lat, station.lng),
    fetchFloodDischarge(station.lat, station.lng),
    fetchFloodElevation(station.lat, station.lng),
  ]);

  let rainfall: FloodStationAssessment['rainfall'] = null;
  if (rainResult.data) {
    try {
      const metrics = computeRainfallAnalysis(rainResult.data, now);
      rainfall = { ...metrics, status: statusFrom(rainResult.provenance, true), dataTime: rainResult.provenance.dataTime };
    } catch {
      rainfall = null;
    }
  }

  let discharge: FloodStationAssessment['discharge'] = null;
  if (dischargeResult.data) {
    try {
      const metrics = computeDischargeAnalysis(dischargeResult.data, now);
      discharge = { ...metrics, status: statusFrom(dischargeResult.provenance, true), dataTime: dischargeResult.provenance.dataTime };
    } catch {
      discharge = null;
    }
  }

  let elevationM: number | null;
  let elevationSource: FloodElevationSource;
  if (elevationResult.data) {
    elevationM = elevationResult.data.elevationM;
    elevationSource = 'open-meteo';
  } else {
    elevationM = station.referenceElevationM;
    elevationSource = 'reference';
  }

  const populationDensityPerSqKm = Math.round((station.districtPopulation * station.floodplainShare) / station.floodProneAreaSqKm);

  const risk = scoreFloodRisk({
    rainfall,
    discharge,
    elevationM,
    populationDensityPerSqKm,
    drainageCapacity: station.drainageCapacity,
  });

  const imdConfigured = Boolean(process.env.IMD_API_KEY && process.env.IMD_ACCESS_TOKEN && process.env.IMD_DISTRICT_ID);
  const confidence = computeDataConfidence({
    rainfallStatus: rainfall?.status ?? 'OFFLINE',
    dischargeStatus: discharge?.status ?? 'OFFLINE',
    elevationSource,
    hasRainfall: Boolean(rainfall),
    hasDischarge: Boolean(discharge),
    hasElevation: elevationM !== null,
    hasPopulation: true,
    hasDrainage: true,
    cwcConfigured: false,
    imdConfigured,
  });

  const exposure = estimateFloodExposure(station, risk.score, confidence.label);
  const historical = compareHistoricalEvents(station, risk.score);

  return {
    station,
    generatedAt: now.toISOString(),
    rainfall,
    discharge,
    elevationM,
    elevationSource,
    risk,
    exposure,
    historical,
    confidence,
    provenance: {
      rainfall: toSourceProvenance(rainResult.provenance),
      discharge: toSourceProvenance(dischargeResult.provenance),
      elevation: toSourceProvenance(elevationResult.provenance),
    },
  };
}

function aggregateStatus(statuses: FloodDataStatus[]): FloodDataStatus {
  if (!statuses.length) return 'OFFLINE';
  if (statuses.includes('LIVE')) return 'LIVE';
  if (statuses.includes('CACHED')) return 'CACHED';
  if (statuses.includes('STALE')) return 'STALE';
  return 'OFFLINE';
}

export async function getFloodSources(assessments?: FloodStationAssessment[]): Promise<FloodSourceStatus[]> {
  const [cwc, imd, bhuvan] = await Promise.all([fetchCwc(), fetchImd(), fetchBhuvan()]);

  let rainfallStatus: FloodDataStatus;
  let dischargeStatus: FloodDataStatus;
  let elevationStatus: FloodDataStatus;
  if (assessments) {
    rainfallStatus = aggregateStatus(assessments.map((item) => item.rainfall?.status ?? 'OFFLINE'));
    dischargeStatus = aggregateStatus(assessments.map((item) => item.discharge?.status ?? 'OFFLINE'));
    elevationStatus = aggregateStatus(assessments.map((item) => (item.elevationSource === 'open-meteo' ? 'LIVE' : 'OFFLINE')));
  } else {
    const probeStation = FLOOD_STATIONS[0];
    const [rainResult, dischargeResult, elevationResult] = await Promise.all([
      fetchFloodRainfall(probeStation.lat, probeStation.lng),
      fetchFloodDischarge(probeStation.lat, probeStation.lng),
      fetchFloodElevation(probeStation.lat, probeStation.lng),
    ]);
    rainfallStatus = statusFrom(rainResult.provenance, Boolean(rainResult.data));
    dischargeStatus = statusFrom(dischargeResult.provenance, Boolean(dischargeResult.data));
    elevationStatus = statusFrom(elevationResult.provenance, Boolean(elevationResult.data));
  }

  return [
    {
      name: 'Open-Meteo Forecast API',
      product: 'Hourly precipitation analysis & forecast',
      status: rainfallStatus,
      url: 'https://open-meteo.com/en/docs',
      note: 'Modelled gridded rainfall. Not official rain-gauge observations.',
    },
    {
      name: 'Open-Meteo Flood API (GloFAS)',
      product: 'Modelled daily river discharge',
      status: dischargeStatus,
      url: 'https://open-meteo.com/en/docs/flood-api',
      note: 'GloFAS modelled discharge at the grid cell nearest each river-corridor station. Not a CWC gauge reading.',
    },
    {
      name: 'Open-Meteo Elevation API',
      product: 'Terrain elevation (Copernicus DEM 90 m)',
      status: elevationStatus,
      url: 'https://open-meteo.com/en/docs/elevation-api',
      note: 'Station-point terrain elevation; planning reference value used when unavailable.',
    },
    {
      name: 'Central Water Commission (CWC)',
      product: 'River gauge forecasts',
      status: statusFrom(cwc.provenance, Boolean(cwc.data)),
      url: 'https://cwc.gov.in/',
      note: cwc.provenance.note ?? 'No verified authorised CWC flood forecast feed configured.',
    },
    {
      name: 'India Meteorological Department (IMD)',
      product: 'District weather warnings',
      status: statusFrom(imd.provenance, Boolean(imd.data)),
      url: 'https://mausam.imd.gov.in/',
      note: imd.provenance.note ?? 'IMD district warning feed is configured.',
    },
    {
      name: 'ISRO Bhuvan',
      product: 'Flood inundation layers',
      status: statusFrom(bhuvan.provenance, Boolean(bhuvan.data)),
      url: 'https://bhuvan-app1.nrsc.gov.in/',
      note: bhuvan.provenance.note ?? 'No authorised Bhuvan flood-layer API access configured.',
    },
  ];
}

async function mapWithConcurrency<T, R>(items: T[], limit: number, worker: (item: T) => Promise<R>): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  const runners = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const index = next;
      next += 1;
      results[index] = await worker(items[index]);
    }
  });
  await Promise.all(runners);
  return results;
}

function summarise(stations: FloodStationAssessment[]): FloodOverviewSummary {
  const counts: Record<FloodRiskLevel, number> = { critical: 0, high: 0, moderate: 0, low: 0, unknown: 0 };
  let highestRisk: FloodOverviewSummary['highestRisk'] = null;
  let peakRainfall24h: FloodOverviewSummary['peakRainfall24h'] = null;
  let totalExposedPopulation = 0;
  let confidenceTotal = 0;
  let stationsOnline = 0;

  for (const item of stations) {
    counts[item.risk.level] += 1;
    if (item.rainfall || item.discharge) stationsOnline += 1;
    totalExposedPopulation += item.exposure.exposedPopulation;
    confidenceTotal += item.confidence.score;
    if (item.risk.score !== null && (!highestRisk || item.risk.score > highestRisk.score)) {
      highestRisk = {
        stationId: item.station.id,
        stationName: item.station.name,
        state: item.station.state,
        score: item.risk.score,
        level: item.risk.level,
      };
    }
    if (item.rainfall && (!peakRainfall24h || item.rainfall.last24hMm > peakRainfall24h.mm)) {
      peakRainfall24h = {
        stationId: item.station.id,
        stationName: item.station.name,
        state: item.station.state,
        mm: item.rainfall.last24hMm,
      };
    }
  }

  return {
    stationsMonitored: stations.length,
    stationsOnline,
    stationsOffline: stations.length - stationsOnline,
    criticalCount: counts.critical,
    highCount: counts.high,
    moderateCount: counts.moderate,
    lowCount: counts.low,
    unknownCount: counts.unknown,
    highestRisk,
    peakRainfall24h,
    totalExposedPopulation,
    averageConfidenceScore: stations.length ? Math.round((confidenceTotal / stations.length) * 10) / 10 : 0,
  };
}

export async function getFloodOverview(now: Date = new Date()): Promise<FloodOverviewResponse> {
  const stations = await mapWithConcurrency(FLOOD_STATIONS, STATION_CONCURRENCY, (station) => assessFloodStation(station, now));
  const sources = await getFloodSources(stations);
  return {
    status: 'success',
    generatedAt: now.toISOString(),
    summary: summarise(stations),
    stations,
    sources,
    methodology: FLOOD_METHODOLOGY,
    disclaimer: FLOOD_DISCLAIMER,
  };
}

export async function getFloodStationAssessment(id: string): Promise<FloodStationAssessment | null> {
  const station = getFloodStation(id);
  if (!station) return null;
  return assessFloodStation(station);
}

export function assessFloodScenario(input: FloodScenarioInput): FloodScenarioResult | null {
  const station = input.stationId ? getFloodStation(input.stationId) : null;
  if (input.stationId && !station) return null;
  const { risk, exposure } = scoreFloodScenario({
    station,
    rainfall24hMm: input.rainfall24hMm ?? null,
    rainfall72hMm: input.rainfall72hMm ?? null,
    forecast24hMm: input.forecast24hMm ?? null,
    dischargeAnomalyRatio: input.dischargeAnomalyRatio ?? null,
    elevationM: input.elevationM ?? null,
    populationDensityPerSqKm: input.populationDensityPerSqKm ?? null,
    drainageCapacity: input.drainageCapacity ?? null,
  });
  return {
    simulated: true,
    input,
    baselineStationId: station?.id ?? null,
    risk,
    exposure,
    note: 'SIMULATED what-if scenario using operator-supplied inputs. This is not an observed flood assessment and is never merged into live station scores.',
  };
}
