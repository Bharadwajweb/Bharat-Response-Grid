import React, { useCallback, useEffect, useState } from 'react';
import { Activity, RefreshCw, ShieldCheck, AlertTriangle, Radio } from 'lucide-react';
import { apiClient, type ObservationEnvelope } from '../services/apiClient';
import { useAppStore } from '../store/appStore';
import { Button } from '../components/ui/Button';
import type { FeedStatus } from '../types';

const OFFICIAL_SOURCES = [
  { id: 'OPEN_METEO', label: 'Open-Meteo Weather', ref: 'https://open-meteo.com/' },
  { id: 'USGS', label: 'USGS Earthquake Feed', ref: 'https://earthquake.usgs.gov/' },
  { id: 'IMD', label: 'India Meteorological Dept (IMD)', ref: 'https://api.imd.gov.in/' },
  { id: 'CWC', label: 'Central Water Commission (CWC)', ref: 'https://cwc.gov.in/' },
  { id: 'INCOIS', label: 'INCOIS Tsunami & Ocean', ref: 'https://incois.gov.in/' },
  { id: 'NASA_FIRMS', label: 'NASA FIRMS Active Fire', ref: 'https://firms.modaps.eosdis.nasa.gov/' },
  { id: 'ISRO_BHUVAN', label: 'ISRO Bhuvan Geospatial', ref: 'https://bhuvan.nrsc.gov.in/' },
  { id: 'OSM', label: 'OpenStreetMap / Overpass', ref: 'https://www.openstreetmap.org/' },
] as const;

const STATUS_BADGE: Record<FeedStatus, string> = {
  LIVE: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  CACHED: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30',
  SIMULATED: 'bg-purple-500/15 text-purple-300 border-purple-500/30',
  STALE: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  OFFLINE: 'bg-red-500/15 text-red-300 border-red-500/30',
};

export const LiveIntelligencePage: React.FC = () => {
  const { setFeedStatus } = useAppStore();
  const [envelopes, setEnvelopes] = useState<Record<string, ObservationEnvelope>>({});
  const [loading, setLoading] = useState(false);

  // Anomaly detector input
  const [baselineSeries, setBaselineSeries] = useState('2.1, 2.2, 2.0, 2.3, 2.1, 2.2');
  const [latestReading, setLatestReading] = useState('5.8');
  const [anomalyOutput, setAnomalyOutput] = useState<{ zScore: number; severity: string; explanation: string } | null>(null);

  const pollFeeds = useCallback(async () => {
    setLoading(true);
    const next: Record<string, ObservationEnvelope> = {};

    await Promise.all(
      OFFICIAL_SOURCES.map(async (src) => {
        try {
          const env = await apiClient.fetchOfficialFeed(src.id, 17.6868, 83.2185);
          next[src.id] = env;
          setFeedStatus(src.id, env.feed_status);
        } catch (err) {
          // Direct public fallback for Open-Meteo & USGS if Gateway is offline — still honest status!
          if (src.id === 'OPEN_METEO') {
            try {
              const r = await fetch(
                'https://api.open-meteo.com/v1/forecast?latitude=17.6868&longitude=83.2185&current=temperature_2m,wind_speed_10m,rain&timezone=UTC',
              );
              if (r.ok) {
                const json = (await r.json()) as { current?: Record<string, unknown> };
                next[src.id] = {
                  source: src.id,
                  feed_status: 'LIVE',
                  observed_at: new Date().toISOString(),
                  ingested_at: new Date().toISOString(),
                  age_seconds: 0,
                  confidence_score: 88,
                  source_url: src.ref,
                  license_note: 'Direct Open-Meteo CC BY 4.0 fallback',
                  is_available: true,
                  error: null,
                  validation_errors: [],
                  records: json.current ? [json.current] : [],
                };
                setFeedStatus(src.id, 'LIVE');
                return;
              }
            } catch {
              // fall through to OFFLINE
            }
          }
          if (src.id === 'USGS') {
            try {
              const r = await fetch('https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/all_day.geojson');
              if (r.ok) {
                const gj = (await r.json()) as { features?: unknown[] };
                next[src.id] = {
                  source: src.id,
                  feed_status: 'LIVE',
                  observed_at: new Date().toISOString(),
                  ingested_at: new Date().toISOString(),
                  age_seconds: 0,
                  confidence_score: 95,
                  source_url: src.ref,
                  license_note: 'USGS Public Domain direct feed',
                  is_available: true,
                  error: null,
                  validation_errors: [],
                  records: (gj.features || []).slice(0, 5) as Record<string, unknown>[],
                };
                setFeedStatus(src.id, 'LIVE');
                return;
              }
            } catch {
              // fall through to OFFLINE
            }
          }

          next[src.id] = {
            source: src.id,
            feed_status: 'OFFLINE',
            observed_at: null,
            ingested_at: new Date().toISOString(),
            age_seconds: null,
            confidence_score: 0,
            source_url: src.ref,
            license_note: 'Backend adapter unreachable or institutional key not configured',
            is_available: false,
            error: err instanceof Error ? err.message : 'Feed offline',
            validation_errors: [],
            records: [],
          };
          setFeedStatus(src.id, 'OFFLINE');
        }
      }),
    );

    setEnvelopes(next);
    setLoading(false);
  }, [setFeedStatus]);

  useEffect(() => {
    void pollFeeds();
  }, [pollFeeds]);

  const runAnomalyCheck = () => {
    const nums = baselineSeries
      .split(',')
      .map((s) => parseFloat(s.trim()))
      .filter((n) => !Number.isNaN(n));
    const latest = parseFloat(latestReading);
    if (nums.length < 3 || Number.isNaN(latest)) return;
    const mean = nums.reduce((a, b) => a + b, 0) / nums.length;
    const variance = nums.reduce((a, b) => a + (b - mean) ** 2, 0) / Math.max(1, nums.length - 1);
    const std = Math.sqrt(variance);
    const z = std < 1e-6 ? (latest === mean ? 0 : 10) : (latest - mean) / std;
    const sev = Math.abs(z) >= 3.5 ? 'severe_anomaly' : Math.abs(z) >= 2.2 ? 'moderate_anomaly' : 'normal';
    setAnomalyOutput({
      zScore: Number(z.toFixed(2)),
      severity: sev,
      explanation: `Latest reading ${latest} vs baseline mean ${mean.toFixed(2)} (SD ${std.toFixed(2)}) yields z=${z.toFixed(2)}.`,
    });
  };

  return (
    <div className="p-6 max-w-screen-2xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-white/8 pb-4">
        <div>
          <h1 className="text-xl font-bold text-slate-100 flex items-center gap-2">
            <Radio size={20} className="text-cyan-400" />
            Live Disaster Intelligence & Official Data Adapters
          </h1>
          <p className="text-xs text-slate-400 mt-0.5">
            Real-time telemetry status, Data Confidence scoring, and anomaly detection across 8 official sources
          </p>
        </div>
        <Button size="sm" variant="primary" loading={loading} onClick={pollFeeds} icon={<RefreshCw size={14} />}>
          Poll Official Feeds
        </Button>
      </div>

      {/* Adapter Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
        {OFFICIAL_SOURCES.map((src) => {
          const env = envelopes[src.id];
          const status: FeedStatus = env?.feed_status || 'OFFLINE';
          return (
            <div key={src.id} className="bg-[#0D1828] border border-white/10 rounded-xl p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-200">{src.label}</span>
                <span className={`text-[10px] font-bold px-2 py-0.5 rounded border ${STATUS_BADGE[status]}`}>
                  {status}
                </span>
              </div>
              <div className="text-[11px] text-slate-400 space-y-1">
                <p>
                  Confidence:{' '}
                  <strong className="text-slate-200 font-mono">
                    {env ? `${env.confidence_score}/100` : '0/100'}
                  </strong>
                </p>
                <p>
                  Records: <strong className="text-slate-200 font-mono">{env?.records.length ?? 0}</strong>
                </p>
                <p className="truncate text-[10px] text-slate-500">
                  {env?.observed_at ? `Observed: ${new Date(env.observed_at).toLocaleTimeString('en-IN')}` : 'No verified timestamp'}
                </p>
              </div>
              {env?.error && (
                <p className="text-[11px] text-amber-300/90 bg-amber-500/8 border border-amber-500/20 rounded p-2">
                  {env.error}
                </p>
              )}
            </div>
          );
        })}
      </div>

      {/* Anomaly Detection Console */}
      <div className="bg-[#0D1828] border border-white/10 rounded-xl p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-sm font-bold text-slate-100 flex items-center gap-2">
              <Activity size={16} className="text-amber-400" />
              Telemetry Anomaly Detection (Z-Score)
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Detect sudden river-level spikes, pressure drops, or sensor faults against historical baselines
            </p>
          </div>
          <Button size="sm" variant="secondary" onClick={runAnomalyCheck}>
            Analyze Reading
          </Button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="md:col-span-2">
            <label className="text-xs text-slate-400 block mb-1">Historical Baseline Series (comma-separated)</label>
            <input
              type="text"
              value={baselineSeries}
              onChange={(e) => setBaselineSeries(e.target.value)}
              className="w-full bg-[#07111F] border border-white/12 rounded-lg px-3 py-2 text-xs text-slate-100 font-mono"
            />
          </div>
          <div>
            <label className="text-xs text-slate-400 block mb-1">Latest Observation</label>
            <input
              type="number"
              step="0.1"
              value={latestReading}
              onChange={(e) => setLatestReading(e.target.value)}
              className="w-full bg-[#07111F] border border-white/12 rounded-lg px-3 py-2 text-xs text-slate-100 font-mono"
            />
          </div>
        </div>

        {anomalyOutput && (
          <div
            className={`p-3.5 rounded-lg border text-xs flex items-start gap-2.5 ${
              anomalyOutput.severity === 'normal'
                ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-200'
                : 'bg-red-500/10 border-red-500/30 text-red-200'
            }`}
          >
            {anomalyOutput.severity === 'normal' ? (
              <ShieldCheck size={16} className="text-emerald-400 flex-shrink-0" />
            ) : (
              <AlertTriangle size={16} className="text-red-400 flex-shrink-0" />
            )}
            <div>
              <p className="font-bold uppercase tracking-wider">
                {anomalyOutput.severity.replace('_', ' ')} (z = {anomalyOutput.zScore})
              </p>
              <p className="mt-0.5 opacity-90">{anomalyOutput.explanation}</p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

