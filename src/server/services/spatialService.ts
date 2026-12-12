import type { Incident, Road, Shelter } from '../../types';

export type Coordinate = [number, number];

export interface NearbyFeature<T> {
  feature: T;
  distanceKm: number;
}

export interface SpatialDatasets {
  incidents: Incident[];
  shelters: Shelter[];
  roads: Road[];
  hazards: Array<{
    id: string;
    latitude: number;
    longitude: number;
    impactRadiusKm: number;
  }>;
}

export function isValidCoordinate(value: unknown): value is Coordinate {
  return Array.isArray(value) &&
    value.length === 2 &&
    Number.isFinite(value[0]) &&
    Number.isFinite(value[1]) &&
    value[0] >= -90 &&
    value[0] <= 90 &&
    value[1] >= -180 &&
    value[1] <= 180;
}

export function haversineDistanceKm(from: Coordinate, to: Coordinate): number {
  const radians = (degrees: number) => degrees * Math.PI / 180;
  const dLat = radians(to[0] - from[0]);
  const dLng = radians(to[1] - from[1]);
  const a = Math.sin(dLat / 2) ** 2 +
    Math.cos(radians(from[0])) * Math.cos(radians(to[0])) * Math.sin(dLng / 2) ** 2;
  const clampedA = Math.min(1, Math.max(0, a));
  return 6371 * 2 * Math.atan2(Math.sqrt(clampedA), Math.sqrt(1 - clampedA));
}

function distanceToSegmentKm(point: Coordinate, start: Coordinate, end: Coordinate): number {
  const latitudeScale = 111.32;
  const longitudeScale = latitudeScale * Math.cos(point[0] * Math.PI / 180);
  const project = ([lat, lng]: Coordinate): [number, number] => [
    (lng - point[1]) * longitudeScale,
    (lat - point[0]) * latitudeScale,
  ];
  const [ax, ay] = project(start);
  const [bx, by] = project(end);
  const dx = bx - ax;
  const dy = by - ay;
  const denominator = dx * dx + dy * dy;
  const fraction = denominator === 0 ? 0 : Math.max(0, Math.min(1, -(ax * dx + ay * dy) / denominator));
  return Math.hypot(ax + fraction * dx, ay + fraction * dy);
}

export function distanceToPolylineKm(point: Coordinate, path: Coordinate[]): number {
  if (!path.length) return Number.POSITIVE_INFINITY;
  if (path.length === 1) return haversineDistanceKm(point, path[0]);
  let minimum = Number.POSITIVE_INFINITY;
  for (let index = 1; index < path.length; index += 1) {
    minimum = Math.min(minimum, distanceToSegmentKm(point, path[index - 1], path[index]));
  }
  return minimum;
}

export function queryNearbyFeatures(
  center: Coordinate,
  radiusKm: number,
  datasets: SpatialDatasets,
): {
  incidents: NearbyFeature<Incident>[];
  shelters: NearbyFeature<Shelter>[];
  roads: NearbyFeature<Road>[];
  hazards: NearbyFeature<SpatialDatasets['hazards'][number]>[];
} {
  const withinRange = <T>(features: T[], getDistance: (feature: T) => number) =>
    features
      .map((feature) => ({ feature, distanceKm: getDistance(feature) }))
      .filter(({ distanceKm }) => distanceKm <= radiusKm)
      .sort((left, right) => left.distanceKm - right.distanceKm)
      .slice(0, 50)
      .map(({ feature, distanceKm }) => ({ feature, distanceKm: Math.round(distanceKm * 100) / 100 }));

  return {
    incidents: withinRange(datasets.incidents, (incident) =>
      haversineDistanceKm(center, [incident.location.coordinates.lat, incident.location.coordinates.lng])),
    shelters: withinRange(datasets.shelters, (shelter) =>
      haversineDistanceKm(center, [shelter.location.coordinates.lat, shelter.location.coordinates.lng])),
    roads: withinRange(datasets.roads, (road) => distanceToPolylineKm(center, road.path)),
    hazards: withinRange(datasets.hazards, (hazard) =>
      Math.max(0, haversineDistanceKm(center, [hazard.latitude, hazard.longitude]) - hazard.impactRadiusKm)),
  };
}
