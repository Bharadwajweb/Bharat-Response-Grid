import { useState, useEffect, useCallback } from 'react';

// ─── Types ───
export interface LiveWeatherData {
  city: string;
  lat: number;
  lon: number;
  temp: number;
  feelsLike: number;
  humidity: number;
  windSpeed: number;
  windDir: number;
  pressure: number;
  visibility: number; // km
  rainLast1h: number; // mm
  uvIndex: number;
  weatherCode: number;
  conditionLabel: string;
  conditionIcon: string;
  isDay: boolean;
  hourlyForecast: HourlyPoint[];
  daily: DailyForecast[];
  lastUpdated: Date;
}

export interface HourlyPoint {
  time: string; // ISO
  temp: number;
  rain: number;
  weatherCode: number;
  windSpeed: number;
}

export interface DailyForecast {
  date: string;
  tempMax: number;
  tempMin: number;
  rainSum: number;
  windMax: number;
  weatherCode: number;
  conditionLabel: string;
}

// ─── WMO Weather Codes → label + emoji ───
export function decodeWMO(code: number, isDay = true): { label: string; icon: string } {
  if (code === 0)               return { label: 'Clear Sky',           icon: isDay ? '☀️' : '🌙' };
  if (code <= 2)                return { label: 'Partly Cloudy',       icon: '⛅' };
  if (code === 3)               return { label: 'Overcast',            icon: '☁️' };
  if (code <= 49)               return { label: 'Foggy',               icon: '🌫️' };
  if (code <= 57)               return { label: 'Drizzle',             icon: '🌦️' };
  if (code <= 67)               return { label: 'Rain',                icon: '🌧️' };
  if (code <= 77)               return { label: 'Snow',                icon: '❄️' };
  if (code <= 82)               return { label: 'Rain Showers',        icon: '🌦️' };
  if (code === 85 || code===86) return { label: 'Snow Showers',        icon: '🌨️' };
  if (code === 95)              return { label: 'Thunderstorm',        icon: '⛈️' };
  if (code >= 96)               return { label: 'Thunderstorm + Hail', icon: '⛈️' };
  return { label: 'Unknown', icon: '🌡️' };
}

// ─── Key Indian Disaster-Prone Cities ───
export const INDIAN_CITIES = [
  { name: 'Visakhapatnam',  state: 'Andhra Pradesh', lat: 17.6868, lon: 83.2185, zone: 'Coastal AP — Cyclone Belt' },
  { name: 'Vijayawada',     state: 'Andhra Pradesh', lat: 16.5062, lon: 80.6480, zone: 'AP Interior' },
  { name: 'Mumbai',         state: 'Maharashtra',    lat: 19.0760, lon: 72.8777, zone: 'Konkan Coast' },
  { name: 'Chennai',        state: 'Tamil Nadu',     lat: 13.0827, lon: 80.2707, zone: 'Coromandel Coast' },
  { name: 'Kolkata',        state: 'West Bengal',    lat: 22.5726, lon: 88.3639, zone: 'Bay of Bengal Delta' },
  { name: 'Bhubaneswar',    state: 'Odisha',         lat: 20.2961, lon: 85.8245, zone: 'Odisha Coast — High Risk' },
  { name: 'Patna',          state: 'Bihar',          lat: 25.5941, lon: 85.1376, zone: 'Ganga Flood Plains' },
  { name: 'Guwahati',       state: 'Assam',          lat: 26.1445, lon: 91.7362, zone: 'Brahmaputra Basin' },
  { name: 'Bengaluru',      state: 'Karnataka',      lat: 12.9716, lon: 77.5946, zone: 'Deccan Plateau' },
  { name: 'Hyderabad',      state: 'Telangana',      lat: 17.3850, lon: 78.4867, zone: 'Deccan Interior' },
  { name: 'Thiruvananthapuram', state: 'Kerala',     lat: 8.5241,  lon: 76.9366, zone: 'Kerala Coast — Landslide Risk' },
  { name: 'Delhi',          state: 'Delhi NCT',      lat: 28.6139, lon: 77.2090, zone: 'North India Plain' },
] as const;

export type CityKey = typeof INDIAN_CITIES[number]['name'];

// ─── Fetch live data from Open-Meteo (free, no key needed) ───
export async function fetchLiveWeather(lat: number, lon: number): Promise<LiveWeatherData | null> {
  const url = `https://api.open-meteo.com/v1/forecast?` +
    `latitude=${lat}&longitude=${lon}` +
    `&current=temperature_2m,apparent_temperature,relative_humidity_2m,wind_speed_10m,wind_direction_10m,surface_pressure,visibility,rain,weathercode,is_day,uv_index` +
    `&hourly=temperature_2m,rain,weathercode,wind_speed_10m&forecast_days=1` +
    `&daily=temperature_2m_max,temperature_2m_min,rain_sum,wind_speed_10m_max,weathercode` +
    `&timezone=Asia%2FKolkata&wind_speed_unit=kmh&timeformat=iso8601`;

  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const d = await res.json();
    const c = d.current;
    const isDay = c.is_day === 1;
    const wmo = decodeWMO(c.weathercode, isDay);

    const hourlyForecast: HourlyPoint[] = (d.hourly?.time || []).map((t: string, i: number) => ({
      time:        t,
      temp:        d.hourly.temperature_2m?.[i] ?? 0,
      rain:        d.hourly.rain?.[i] ?? 0,
      weatherCode: d.hourly.weathercode?.[i] ?? 0,
      windSpeed:   d.hourly.wind_speed_10m?.[i] ?? 0,
    }));

    const daily: DailyForecast[] = (d.daily?.time || []).map((t: string, i: number) => {
      const dWmo = decodeWMO(d.daily.weathercode?.[i] ?? 0);
      return {
        date:          t,
        tempMax:       d.daily.temperature_2m_max?.[i] ?? 0,
        tempMin:       d.daily.temperature_2m_min?.[i] ?? 0,
        rainSum:       d.daily.rain_sum?.[i] ?? 0,
        windMax:       d.daily.wind_speed_10m_max?.[i] ?? 0,
        weatherCode:   d.daily.weathercode?.[i] ?? 0,
        conditionLabel: dWmo.label,
      };
    });

    return {
      city:           '',
      lat, lon,
      temp:           c.temperature_2m,
      feelsLike:      c.apparent_temperature,
      humidity:       c.relative_humidity_2m,
      windSpeed:      c.wind_speed_10m,
      windDir:        c.wind_direction_10m,
      pressure:       c.surface_pressure,
      visibility:     (c.visibility ?? 10000) / 1000,
      rainLast1h:     c.rain ?? 0,
      uvIndex:        c.uv_index ?? 0,
      weatherCode:    c.weathercode,
      conditionLabel: wmo.label,
      conditionIcon:  wmo.icon,
      isDay,
      hourlyForecast,
      daily,
      lastUpdated:    new Date(),
    };
  } catch {
    return null;
  }
}

// ─── React Hook: useLiveWeather ───
export function useLiveWeather(lat: number, lon: number, cityName: string, autoRefreshMs = 300_000) {
  const [data, setData] = useState<LiveWeatherData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetch_ = useCallback(async () => {
    setLoading(true);
    setError(null);
    const result = await fetchLiveWeather(lat, lon);
    if (result) {
      result.city = cityName;
      setData(result);
    } else {
      setError('Unable to fetch live weather. Check network connection.');
    }
    setLoading(false);
  }, [lat, lon, cityName]);

  // Initial fetch + auto-refresh
  useEffect(() => {
    let active = true;
    const run = async () => {
      if (active) await fetch_();
    };
    void run();
    const interval = setInterval(() => void run(), autoRefreshMs);
    return () => {
      active = false;
      clearInterval(interval);
    };
  }, [fetch_, autoRefreshMs]);

  return { data, loading, error, refetch: fetch_ };
}

// ─── Wind direction label ───
export function windDirLabel(deg: number): string {
  const dirs = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
  return dirs[Math.round(deg / 22.5) % 16];
}

// ─── Temp → color ───
export function tempColor(t: number): string {
  if (t >= 42) return 'text-red-400';
  if (t >= 36) return 'text-orange-400';
  if (t >= 28) return 'text-amber-400';
  if (t >= 20) return 'text-green-400';
  if (t >= 10) return 'text-cyan-400';
  return 'text-blue-400';
}

// ─── Rain severity ───
export function rainSeverity(mm: number): { label: string; color: string } {
  if (mm >= 115) return { label: 'Extremely Heavy', color: 'text-red-400' };
  if (mm >= 64)  return { label: 'Very Heavy',      color: 'text-orange-400' };
  if (mm >= 15)  return { label: 'Heavy',           color: 'text-amber-400' };
  if (mm >= 2.5) return { label: 'Moderate',        color: 'text-blue-400' };
  if (mm > 0)    return { label: 'Light',           color: 'text-cyan-400' };
  return           { label: 'Nil',             color: 'text-slate-500' };
}
