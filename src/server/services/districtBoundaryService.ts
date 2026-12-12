const GEOB_BOUNDARIES_METADATA_URL = 'https://www.geoboundaries.org/api/current/gbOpen/IND/ADM2/';
const INDIA_BOUNDS = { minLat: 5, maxLat: 38.8, minLng: 67, maxLng: 98.5 };
const MAX_BOUNDARY_BYTES = 60 * 1024 * 1024;
const boundaryCache = new Map<string, { expiresAt: number; feature: GeoJSON.Feature }>();
let datasetCache: { expiresAt: number; features: GeoJSON.Feature[]; source: string } | undefined;

type GeoJsonFeatureCollection = GeoJSON.FeatureCollection<GeoJSON.Geometry>;

const normalizeName = (value: string) => value
  .normalize('NFKD')
  .replace(/[\u0300-\u036f]/g, '')
  .toLowerCase()
  .replace(/[^a-z0-9]/g, '');

function isIndiaCoordinate(value: unknown): value is [number, number] {
  return Array.isArray(value) &&
    value.length >= 2 &&
    Number.isFinite(value[0]) &&
    Number.isFinite(value[1]) &&
    value[0] >= INDIA_BOUNDS.minLng &&
    value[0] <= INDIA_BOUNDS.maxLng &&
    value[1] >= INDIA_BOUNDS.minLat &&
    value[1] <= INDIA_BOUNDS.maxLat;
}

export function isValidIndiaGeometry(geometry: unknown): geometry is GeoJSON.Geometry {
  if (!geometry || typeof geometry !== 'object') return false;
  const candidate = geometry as { type?: unknown; coordinates?: unknown };
  if (!['Polygon', 'MultiPolygon'].includes(String(candidate.type))) return false;
  let coordinateCount = 0;
  const visit = (value: unknown): boolean => {
    if (!Array.isArray(value)) return false;
    if (value.length >= 2 && typeof value[0] === 'number' && typeof value[1] === 'number') {
      coordinateCount += 1;
      return coordinateCount <= 1_000_000 && isIndiaCoordinate(value);
    }
    return value.length > 0 && value.every(visit);
  };
  return visit(candidate.coordinates) && coordinateCount >= 4;
}

async function fetchJson(url: string, timeoutMs = 20_000): Promise<unknown> {
  const response = await fetch(url, { signal: AbortSignal.timeout(timeoutMs) });
  if (!response.ok) throw new Error(`Boundary provider returned HTTP ${response.status}`);
  const contentLength = Number(response.headers.get('content-length'));
  if (Number.isFinite(contentLength) && contentLength > MAX_BOUNDARY_BYTES) {
    throw new Error('Boundary dataset exceeds the configured size limit');
  }
  const text = await response.text();
  if (new TextEncoder().encode(text).byteLength > MAX_BOUNDARY_BYTES) {
    throw new Error('Boundary dataset exceeds the configured size limit');
  }
  return JSON.parse(text);
}

export async function fetchDistrictBoundary(state: string, district: string): Promise<{
  feature: GeoJSON.Feature;
  source: string;
}> {
  const key = `${normalizeName(state)}:${normalizeName(district)}`;
  const cached = boundaryCache.get(key);
  if (cached && cached.expiresAt > Date.now()) return { feature: cached.feature, source: 'geoBoundaries (cached)' };

  if (!datasetCache || datasetCache.expiresAt <= Date.now()) {
    const metadata = await fetchJson(GEOB_BOUNDARIES_METADATA_URL) as {
      gjDownloadURL?: unknown;
      boundaryID?: unknown;
    };
    let downloadUrl: URL;
    try {
      downloadUrl = new URL(String(metadata.gjDownloadURL));
    } catch {
      throw new Error('Boundary provider did not return a valid GeoJSON download URL');
    }
    const trustedHosts = ['geoboundaries.org', 'www.geoboundaries.org', 'github.com', 'raw.githubusercontent.com'];
    if (downloadUrl.protocol !== 'https:' || !trustedHosts.includes(downloadUrl.hostname)) {
      throw new Error('Boundary provider did not return a valid GeoJSON download URL');
    }

    const dataset = await fetchJson(downloadUrl.toString()) as Partial<GeoJsonFeatureCollection>;
    if (dataset.type !== 'FeatureCollection' || !Array.isArray(dataset.features)) {
      throw new Error('Boundary provider returned an invalid GeoJSON feature collection');
    }
    datasetCache = {
      features: dataset.features.filter((feature): feature is GeoJSON.Feature =>
        Boolean(feature && feature.type === 'Feature')),
      source: `geoBoundaries${metadata.boundaryID ? ` ${String(metadata.boundaryID)}` : ''}`,
      expiresAt: Date.now() + 12 * 60 * 60 * 1000,
    };
  }
  const requestedDistrict = normalizeName(district);
  const districtNames = new Set([
    requestedDistrict,
    ...[...district.matchAll(/\(([^)]+)\)/g)].map((match) => normalizeName(match[1])),
    normalizeName(district.split(' (')[0]),
  ]);
  const requestedState = normalizeName(state);
  const matches = datasetCache.features.filter((feature) => {
    const properties = feature.properties ?? {};
    const featureDistrict = normalizeName(String(properties.shapeName ?? properties.NAME_2 ?? properties.name ?? ''));
    const featureState = normalizeName(String(properties.shapeParent ?? properties.shapeParentName ?? properties.NAME_1 ?? properties.state ?? ''));
    return districtNames.has(featureDistrict) &&
      (!featureState || featureState === requestedState || featureState === 'india') &&
      isValidIndiaGeometry(feature.geometry);
  });
  if (matches.length !== 1) {
    throw new Error(matches.length ? 'Boundary name is ambiguous in the provider dataset' : 'No matching verified district boundary was found');
  }

  const feature = matches[0];
  boundaryCache.set(key, { feature, expiresAt: Date.now() + 12 * 60 * 60 * 1000 });
  return { feature, source: datasetCache.source };
}
