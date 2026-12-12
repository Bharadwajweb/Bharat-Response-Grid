import { z } from 'zod';
import { PRESET_BENCHMARK_SCENARIOS } from '../services/researchService';
import { DEFAULT_RISK_WEIGHTS } from '../services/riskEngine';

const disasterType = z.enum(['flood', 'cyclone', 'earthquake', 'fire', 'landslide', 'drought', 'heatwave', 'tsunami', 'industrial', 'other']);
const severity = z.enum(['critical', 'high', 'medium', 'low']);
const coordinate = z.tuple([z.number().min(-90).max(90), z.number().min(-180).max(180)]);
const windSpeed = z.number().min(0).max(1000);
const rainfall = z.number().min(0).max(10000);
const bearing = z.number().min(0).max(360);
const radius = z.number().gt(0).max(20000);
const weight = z.number().min(0).max(1);

const weights = z.strictObject({
  hazardSeverity: weight.optional(),
  proximityToHazard: weight.optional(),
  populationExposure: weight.optional(),
  weatherAggravation: weight.optional(),
  infrastructureVulnerability: weight.optional(),
}).refine((values) => Object.values({ ...DEFAULT_RISK_WEIGHTS, ...values }).reduce((sum, value) => sum + value, 0) > 0);

const decision = z.strictObject({
  incidentId: z.string().min(1).max(128).optional(),
  hazardType: disasterType.optional(),
  hazardTitle: z.string().min(1).max(200).optional(),
  currentHazardCoord: coordinate.optional(),
  observedSeverity: severity.optional(),
  windSpeedKmh: windSpeed.optional(),
  windDirectionDeg: bearing.optional(),
  rainfallMm: rainfall.optional(),
  populationInVicinity: z.number().int().min(0).max(2_000_000_000).optional(),
  userLocation: coordinate.optional(),
});

const risk = z.strictObject({
  disasterType,
  hazardSeverity: severity,
  distanceKm: z.number().min(0).max(20000),
  hazardRadiusKm: radius,
  populationDensityPerSqKm: z.number().min(0).max(1_000_000),
  windSpeedKmh: windSpeed,
  rainfallMm: rainfall,
  terrainElevationMeters: z.number().min(0).max(9000).optional(),
  drainageCapacityRating: z.number().min(0).max(1).optional(),
  customWeights: weights.optional(),
});

const routes = z.strictObject({
  origin: coordinate.optional(),
  originLabel: z.string().min(1).max(200).optional(),
  hazardCenter: coordinate.optional(),
  hazardRadiusKm: radius.optional(),
  hazardTrajectoryBearingDeg: bearing.optional(),
});

const scenario = z.string().refine((id) => PRESET_BENCHMARK_SCENARIOS.some((item) => item.id === id));
const seed = z.number().int().min(1).max(2147483647);
const benchmark = z.strictObject({
  scenarioId: scenario.optional(),
  scenarioKey: scenario.optional(),
  seed: seed.optional(),
  randomSeed: seed.optional(),
  sampleSize: z.number().int().min(20).max(1000).optional(),
}).refine((value) => (value.scenarioId === undefined || value.scenarioKey === undefined || value.scenarioId === value.scenarioKey)
  && (value.seed === undefined || value.randomSeed === undefined || value.seed === value.randomSeed));

export const analysisSchemas: Record<string, z.ZodType> = {
  '/decision/analyze': decision,
  '/risk/analyze': risk,
  '/routes/recommend': routes,
  '/research/run': benchmark,
  '/research/benchmark': benchmark,
};
