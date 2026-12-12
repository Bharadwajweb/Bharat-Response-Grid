import { createFeed, fetchSource } from './cache';
import type { WeatherData, WeatherCondition } from '../../../types';

export const MONITORED_REGIONS: Record<string, { name: string; state: string; lat: number; lng: number }> = {
  visakhapatnam: { name: 'Visakhapatnam', state: 'Andhra Pradesh', lat: 17.6868, lng: 83.2185 },
  chennai: { name: 'Chennai', state: 'Tamil Nadu', lat: 13.0827, lng: 80.2707 },
  mumbai: { name: 'Mumbai', state: 'Maharashtra', lat: 19.076, lng: 72.8777 },
  bhubaneswar: { name: 'Bhubaneswar', state: 'Odisha', lat: 20.2961, lng: 85.8245 },
  guwahati: { name: 'Guwahati', state: 'Assam', lat: 26.1445, lng: 91.7362 },
  delhi: { name: 'New Delhi', state: 'Delhi NCR', lat: 28.6139, lng: 77.209 },
  kochi: { name: 'Kochi', state: 'Kerala', lat: 9.9312, lng: 76.2673 },
  kolkata: { name: 'Kolkata', state: 'West Bengal', lat: 22.5726, lng: 88.3639 },
  chamoli: { name: 'Chamoli', state: 'Uttarakhand', lat: 30.556, lng: 79.567 },
};
function condition(code: number, wind: number): WeatherCondition {
  if (code >= 95 || wind > 60) return 'storm';
  if (code >= 80 || code === 65 || code === 67) return 'heavy-rain';
  if (code >= 51 && code <= 67) return 'rain';
  if (code >= 45 && code <= 48) return 'fog';
  return [1, 2, 3].includes(code) ? 'cloudy' : 'clear';
}
const adapters = new Map<string, ReturnType<typeof makeAdapter>>();
function makeAdapter(key: string) {
  const station = MONITORED_REGIONS[key];
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${station.lat}&longitude=${station.lng}&current=temperature_2m,relative_humidity_2m,weather_code,surface_pressure,wind_speed_10m,wind_gusts_10m&hourly=temperature_2m,precipitation,wind_speed_10m&daily=temperature_2m_max,temperature_2m_min,precipitation_sum&timezone=Asia%2FKolkata&past_days=1&forecast_days=7`;
  return createFeed({ provider: 'Open-Meteo', product: 'Modelled weather forecast', sourceUrl: url, ttlMs: 10 * 60_000, maxDataAgeMs: 90 * 60_000,
    async load() {
      const json = JSON.parse(await fetchSource(url));
      const c = json?.current, h = json?.hourly, d = json?.daily;
      if (!c || !['temperature_2m', 'relative_humidity_2m', 'weather_code', 'surface_pressure', 'wind_speed_10m', 'wind_gusts_10m'].every((name) => Number.isFinite(c[name])) || typeof c.time !== 'string' || !h || !d || !Array.isArray(h.time) || !Array.isArray(h.precipitation)) throw new Error('Invalid Open-Meteo response');
      const currentHour = `${c.time.slice(0, 13)}:00`;
      const index = h.time.indexOf(currentHour);
      if (index < 24 || h.precipitation.length < index + 24 || !h.precipitation.slice(index - 24, index + 24).every(Number.isFinite) || !['temperature_2m','wind_speed_10m'].every((name) => Array.isArray(h[name])) || !['time','temperature_2m_max','temperature_2m_min','precipitation_sum'].every((name) => Array.isArray(d[name]))) throw new Error('Incomplete Open-Meteo response');
      const timestamp = new Date(`${c.time}:00+05:30`);
      if (!Number.isFinite(timestamp.getTime())) throw new Error('Invalid weather timestamp');
      const current: WeatherData = { state: station.state, district: station.name, temperature: c.temperature_2m, humidity: c.relative_humidity_2m, windSpeed: c.wind_speed_10m, windGust: c.wind_gusts_10m, rainfall24h: Math.round(h.precipitation.slice(index - 24, index).reduce((a: number, b: number) => a + b, 0) * 10) / 10, pressure: c.surface_pressure, condition: condition(c.weather_code, c.wind_speed_10m), updatedAt: timestamp.toISOString() };
      return { data: { current, hourly: { time: h.time.slice(index, index + 24), temperature: h.temperature_2m.slice(index, index + 24), rainfall: h.precipitation.slice(index, index + 24), windSpeed: h.wind_speed_10m.slice(index, index + 24) }, daily: { time: d.time.slice(1), tempMax: d.temperature_2m_max.slice(1), tempMin: d.temperature_2m_min.slice(1), precipitationSum: d.precipitation_sum.slice(1) }, station }, dataTime: timestamp.toISOString() };
    } });
}
export function fetchOpenMeteo(regionKey = 'visakhapatnam') {
  const key = Object.hasOwn(MONITORED_REGIONS, regionKey.toLowerCase()) ? regionKey.toLowerCase() : 'visakhapatnam';
  if (!adapters.has(key)) adapters.set(key, makeAdapter(key));
  return adapters.get(key)!();
}
