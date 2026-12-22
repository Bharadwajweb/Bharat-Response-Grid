import { createFeed, fetchSource } from './cache';

const LIST_BASE = 'https://www.gdacs.org/gdacsapi/api/events/geteventlist/SEARCH';

export type GdacsEventType = 'TC' | 'WF';

export interface GdacsEventRecord {
  eventtype: string;
  eventid: number;
  episodeid: number;
  eventname: string | null;
  name: string;
  glide: string | null;
  alertlevel: string;
  alertscore: number | null;
  episodealertlevel: string | null;
  iscurrent: boolean;
  country: string | null;
  affectedCountries: string[];
  fromdate: string;
  todate: string;
  datemodified: string | null;
  source: string;
  reportUrl: string;
  /** [lng, lat] as supplied by GDACS GeoJSON. */
  coordinates: [number, number];
  /** Raw severity block (wind speed in km/h for cyclones, burnt area in ha for wildfires). */
  severityValue: number | null;
  severityText: string | null;
  severityUnit: string | null;
}

interface RawGdacsFeature {
  geometry?: { type?: string; coordinates?: unknown };
  properties?: Record<string, unknown>;
}

function asString(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value : null;
}

function asNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function parseFeature(feature: RawGdacsFeature, eventType: GdacsEventType): GdacsEventRecord | null {
  const props = feature?.properties;
  const coordinates = feature?.geometry?.coordinates;
  if (!props || !Array.isArray(coordinates) || coordinates.length < 2) return null;

  const eventid = asNumber(props.eventid);
  const episodeid = asNumber(props.episodeid);
  const lng = asNumber(coordinates[0]);
  const lat = asNumber(coordinates[1]);
  const fromdate = asString(props.fromdate);
  const todate = asString(props.todate);
  const name = asString(props.name) ?? asString(props.description);
  if (eventid === null || episodeid === null || lng === null || lat === null || !fromdate || !todate || !name) return null;

  const severity = (props.severitydata ?? null) as Record<string, unknown> | null;
  const affectedRaw = Array.isArray(props.affectedcountries) ? (props.affectedcountries as Record<string, unknown>[]) : [];
  const affectedCountries = affectedRaw
    .map((entry) => asString(entry?.iso3))
    .filter((code): code is string => Boolean(code));
  const url = (props.url ?? null) as Record<string, unknown> | null;

  return {
    eventtype: asString(props.eventtype) ?? eventType,
    eventid,
    episodeid,
    eventname: asString(props.eventname),
    name,
    glide: asString(props.glide),
    alertlevel: asString(props.alertlevel) ?? asString(props.episodealertlevel) ?? 'Unknown',
    alertscore: asNumber(props.alertscore),
    episodealertlevel: asString(props.episodealertlevel),
    iscurrent: props.iscurrent === true || props.iscurrent === 'true',
    country: asString(props.country),
    affectedCountries,
    fromdate,
    todate,
    datemodified: asString(props.datemodified),
    source: asString(props.source) ?? 'GDACS',
    reportUrl: asString(url?.report) ?? `https://www.gdacs.org/report.aspx?eventtype=${eventType}&eventid=${eventid}&episodeid=${episodeid}`,
    coordinates: [lng, lat],
    severityValue: asNumber(severity?.severity),
    severityText: asString(severity?.severitytext),
    severityUnit: asString(severity?.severityunit),
  };
}

function parseEventList(text: string, eventType: GdacsEventType): { data: GdacsEventRecord[]; dataTime: string | null } {
  const payload = JSON.parse(text) as { type?: string; features?: RawGdacsFeature[] };
  if (payload?.type !== 'FeatureCollection' || !Array.isArray(payload.features)) throw new Error('Invalid GDACS event list');
  const records = payload.features
    .map((feature) => parseFeature(feature, eventType))
    .filter((record): record is GdacsEventRecord => record !== null);
  // The list feed has no single observation time; freshness follows retrieval time and delivery state.
  return { data: records, dataTime: null };
}

export const GDACS_CYCLONE_LIST_URL = `${LIST_BASE}?eventlist=TC&limit=50`;
export const GDACS_FIRE_LIST_URL = `${LIST_BASE}?eventlist=WF&limit=50`;

const fetchCycloneList = createFeed<GdacsEventRecord[]>({
  provider: 'GDACS',
  product: 'Tropical cyclone event list (global, JTWC/RSMC-sourced)',
  sourceUrl: GDACS_CYCLONE_LIST_URL,
  ttlMs: 10 * 60_000,
  maxDataAgeMs: 36 * 60 * 60_000,
  async load() {
    return parseEventList(await fetchSource(GDACS_CYCLONE_LIST_URL), 'TC');
  },
});

const fetchFireList = createFeed<GdacsEventRecord[]>({
  provider: 'GDACS',
  product: 'Wildfire event list (GWIS-sourced)',
  sourceUrl: GDACS_FIRE_LIST_URL,
  ttlMs: 15 * 60_000,
  maxDataAgeMs: 48 * 60 * 60_000,
  async load() {
    return parseEventList(await fetchSource(GDACS_FIRE_LIST_URL), 'WF');
  },
});

export function fetchGdacsCyclones() {
  return fetchCycloneList();
}

export function fetchGdacsFires() {
  return fetchFireList();
}

const geometryFeeds = new Map<string, ReturnType<typeof createFeed<unknown>>>();
const GEOMETRY_CACHE_LIMIT = 80;

export function gdacsGeometryUrl(eventType: GdacsEventType, eventId: number, episodeId: number): string {
  return `https://www.gdacs.org/gdacsapi/api/polygons/getgeometry?eventtype=${eventType}&eventid=${eventId}&episodeid=${episodeId}`;
}

/** Per-event geometry feed (track, wind swaths, forecast cone) with a bounded cache. */
export function fetchGdacsGeometry(eventType: GdacsEventType, eventId: number, episodeId: number) {
  const key = `${eventType}:${eventId}:${episodeId}`;
  const existing = geometryFeeds.get(key);
  if (existing) return existing();

  const url = gdacsGeometryUrl(eventType, eventId, episodeId);
  const feed = createFeed<unknown>({
    provider: 'GDACS',
    product: `${eventType === 'TC' ? 'Tropical cyclone' : 'Wildfire'} geometry (track, swaths, forecast cone)`,
    sourceUrl: url,
    ttlMs: 10 * 60_000,
    maxDataAgeMs: 72 * 60 * 60_000,
    async load() {
      const payload = JSON.parse(await fetchSource(url)) as { type?: string; features?: unknown[] };
      if (payload?.type !== 'FeatureCollection' || !Array.isArray(payload.features)) throw new Error('Invalid GDACS geometry');
      return { data: payload, dataTime: null };
    },
  });

  if (geometryFeeds.size >= GEOMETRY_CACHE_LIMIT) {
    const oldestKey = geometryFeeds.keys().next().value;
    if (oldestKey) geometryFeeds.delete(oldestKey);
  }
  geometryFeeds.set(key, feed);
  return feed();
}
