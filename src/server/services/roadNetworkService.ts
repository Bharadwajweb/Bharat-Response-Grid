import type { Hazard, Road } from '../database/db';
import type { RouteOption } from './routingEngine';
import { distanceToPolylineKm, haversineDistanceKm, type Coordinate } from './spatialService';

const DEFAULT_OSRM_BASE_URL = 'https://router.project-osrm.org';
const INDIA_BOUNDS = { minLat: 5, maxLat: 38.8, minLng: 67, maxLng: 98.5 };

interface OsrmRouteResponse {
  code?: string;
  routes?: Array<{
    distance?: number;
    duration?: number;
    geometry?: { type?: string; coordinates?: unknown };
  }>;
}

export interface RoadRouteResult {
  routes: RouteOption[];
  provider: string;
  status: 'validated' | 'partial' | 'unavailable';
}

function isIndiaCoordinate(value: unknown): value is [number, number] {
  return Array.isArray(value) &&
    value.length === 2 &&
    Number.isFinite(value[0]) &&
    Number.isFinite(value[1]) &&
    value[0] >= INDIA_BOUNDS.minLng &&
    value[0] <= INDIA_BOUNDS.maxLng &&
    value[1] >= INDIA_BOUNDS.minLat &&
    value[1] <= INDIA_BOUNDS.maxLat;
}

function validateRouteGeometry(
  geometry: { type?: string; coordinates?: unknown } | undefined,
  expectedStart: Coordinate,
  expectedEnd: Coordinate,
  reportedDistanceMeters: number,
): Coordinate[] | null {
  if (geometry?.type !== 'LineString' || !Array.isArray(geometry.coordinates) || geometry.coordinates.length < 2) return null;
  if (!geometry.coordinates.every(isIndiaCoordinate)) return null;
  const points = geometry.coordinates.map(([lng, lat]) => [lat, lng] as Coordinate);
  const routeDistanceKm = points.slice(1).reduce((total, point, index) => total + haversineDistanceKm(points[index], point), 0);
  const reportedDistanceKm = reportedDistanceMeters / 1000;
  if (!Number.isFinite(routeDistanceKm) || routeDistanceKm > 2500 ||
    !Number.isFinite(reportedDistanceKm) || reportedDistanceKm <= 0 ||
    routeDistanceKm < reportedDistanceKm * 0.6 || routeDistanceKm > reportedDistanceKm * 1.6) return null;
  if (haversineDistanceKm(points[0], expectedStart) > 1 || haversineDistanceKm(points.at(-1)!, expectedEnd) > 1) return null;
  return points;
}

function routeWarnings(route: Coordinate[], hazards: Hazard[], roads: Road[]): string[] {
  const warnings: string[] = [];
  const blockedRoad = roads.find((road) =>
    (road.status === 'blocked' || road.status === 'inundated') &&
    road.path.length > 0 &&
    (route.some((point) => distanceToPolylineKm(point, road.path) <= 0.15) ||
      road.path.some((point) => distanceToPolylineKm(point, route) <= 0.15)));
  if (blockedRoad) warnings.push(`Route intersects reported ${blockedRoad.status} road: ${blockedRoad.roadName}.`);

  const intersectingHazard = hazards.find((hazard) =>
    distanceToPolylineKm([hazard.latitude, hazard.longitude], route) <= hazard.impactRadiusKm);
  if (intersectingHazard) warnings.push(`Route enters the mapped impact buffer for ${intersectingHazard.title}.`);
  return warnings;
}

export async function routeOptionsOnRoadNetwork(
  routes: RouteOption[],
  hazards: Hazard[],
  roads: Road[],
  fetcher: typeof fetch = fetch,
  baseUrl = process.env.OSRM_BASE_URL || DEFAULT_OSRM_BASE_URL,
): Promise<RoadRouteResult> {
  let validatedCount = 0;
  const resolvedRoutes = await Promise.all(routes.map(async (route) => {
    const origin = route.waypoints[0];
    const destination = route.waypoints.at(-1);
    if (route.mode !== 'VEHICULAR') {
      return {
        ...route,
        networkValidated: false,
        networkProvider: 'OSRM / OpenStreetMap',
        networkWarning: `This provider validates driving routes only; the ${route.mode.toLowerCase()} route remains model-estimated.`,
      };
    }
    if (!origin || !destination) {
      return { ...route, networkValidated: false, networkWarning: 'No route endpoints are available for road-network validation.' };
    }

    try {
      const url = new URL(`/route/v1/driving/${origin[1]},${origin[0]};${destination[1]},${destination[0]}`, baseUrl);
      url.searchParams.set('overview', 'full');
      url.searchParams.set('geometries', 'geojson');
      url.searchParams.set('steps', 'false');
      const response = await fetcher(url, { signal: AbortSignal.timeout(12_000) });
      if (!response.ok) throw new Error(`routing provider returned HTTP ${response.status}`);
      const payload = await response.json() as OsrmRouteResponse;
      const networkRoute = payload.code === 'Ok' ? payload.routes?.[0] : undefined;
      if (!networkRoute) throw new Error('routing provider did not find a drivable route');
      const waypoints = validateRouteGeometry(networkRoute.geometry, origin, destination, networkRoute.distance ?? 0);
      if (!waypoints || !Number.isFinite(networkRoute.distance) || !Number.isFinite(networkRoute.duration) ||
        networkRoute.distance! <= 0 || networkRoute.duration! <= 0) {
        throw new Error('routing provider returned invalid geometry or route measurements');
      }

      validatedCount += 1;
      const warnings = routeWarnings(waypoints, hazards, roads);
      return {
        ...route,
        waypoints,
        distanceKm: Math.round(networkRoute.distance! / 100) / 10,
        estimatedTravelTimeMin: Math.max(1, Math.round(networkRoute.duration! / 60)),
        warnings: [...route.warnings, ...warnings],
        networkValidated: true,
        networkProvider: 'OSRM / OpenStreetMap',
        networkWarning: warnings.length ? warnings.join(' ') : undefined,
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : 'unknown routing provider error';
      return {
        ...route,
        networkValidated: false,
        networkProvider: 'OSRM / OpenStreetMap',
        networkWarning: `Road-network route unavailable; showing the model-estimated route instead (${message}).`,
      };
    }
  }));
  return {
    routes: resolvedRoutes,
    provider: 'OSRM / OpenStreetMap',
    status: validatedCount === routes.length ? 'validated' : validatedCount > 0 ? 'partial' : 'unavailable',
  };
}
