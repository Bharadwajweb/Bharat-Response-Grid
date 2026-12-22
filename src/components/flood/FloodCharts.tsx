import React from 'react';
import { CloudRain, Waves, TrendingUp, TrendingDown, Minus } from 'lucide-react';
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarElement,
  LineElement,
  PointElement,
  Tooltip,
  Legend,
  Filler,
  type ChartData,
  type ChartOptions,
} from 'chart.js';
import { Bar, Line } from 'react-chartjs-2';
import type { FloodDischargeAnalysis, FloodRainfallAnalysis } from '../../types/flood';
import { formatIstDay, formatIstHour } from './floodUtils';

ChartJS.register(CategoryScale, LinearScale, BarElement, LineElement, PointElement, Tooltip, Legend, Filler);

const TOOLTIP_STYLE = {
  backgroundColor: '#132238',
  borderColor: 'rgba(255,255,255,0.12)',
  borderWidth: 1,
  titleColor: '#F1F5F9',
  bodyColor: '#94A3B8',
  padding: 10,
};

const RAIN_OPTIONS: ChartOptions<'bar'> = {
  responsive: true,
  maintainAspectRatio: false,
  plugins: { legend: { display: false }, tooltip: TOOLTIP_STYLE },
  scales: {
    x: {
      grid: { display: false },
      ticks: { color: '#64748B', font: { size: 10 }, maxTicksLimit: 12, maxRotation: 0, autoSkip: true },
    },
    y: {
      beginAtZero: true,
      grid: { color: 'rgba(255,255,255,0.06)' },
      ticks: { color: '#64748B', font: { size: 10 }, precision: 1 },
      title: { display: true, text: 'mm / hour', color: '#64748B', font: { size: 10 } },
    },
  },
};

const DISCHARGE_OPTIONS: ChartOptions<'line'> = {
  responsive: true,
  maintainAspectRatio: false,
  plugins: {
    legend: { display: true, labels: { color: '#94A3B8', font: { size: 10 }, boxWidth: 10, boxHeight: 2, usePointStyle: false } },
    tooltip: TOOLTIP_STYLE,
  },
  interaction: { mode: 'index', intersect: false },
  scales: {
    x: {
      grid: { display: false },
      ticks: { color: '#64748B', font: { size: 10 }, maxRotation: 0, autoSkip: true, maxTicksLimit: 8 },
    },
    y: {
      beginAtZero: false,
      grid: { color: 'rgba(255,255,255,0.06)' },
      ticks: { color: '#64748B', font: { size: 10 } },
      title: { display: true, text: 'm³/s (GloFAS modelled)', color: '#64748B', font: { size: 10 } },
    },
  },
};

const Metric: React.FC<{ label: string; value: string; tone?: string }> = ({ label, value, tone = 'text-slate-100' }) => (
  <div className="rounded-lg bg-[#132238] border border-white/6 px-3 py-2">
    <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500">{label}</span>
    <span className={`block text-sm font-bold font-mono mt-0.5 ${tone}`}>{value}</span>
  </div>
);

const CardShell: React.FC<{ icon: React.ReactNode; title: string; subtitle: string; children: React.ReactNode }> = ({ icon, title, subtitle, children }) => (
  <section className="bg-[#0D1828] border border-white/8 rounded-xl overflow-hidden flex flex-col">
    <div className="flex items-start justify-between gap-3 px-4 py-3 border-b border-white/6">
      <div className="flex items-center gap-2">
        <span className="text-cyan-400">{icon}</span>
        <div>
          <h3 className="text-sm font-semibold text-slate-200">{title}</h3>
          <p className="text-[11px] text-slate-500 mt-0.5">{subtitle}</p>
        </div>
      </div>
    </div>
    <div className="p-4 space-y-4 flex-1 flex flex-col">{children}</div>
  </section>
);

interface FloodChartsProps {
  rainfall: FloodRainfallAnalysis | null;
  discharge: FloodDischargeAnalysis | null;
}

export const FloodCharts: React.FC<FloodChartsProps> = ({ rainfall, discharge }) => {
  const rainData: ChartData<'bar'> | null = rainfall
    ? {
        labels: rainfall.hourly.map((point) => formatIstHour(point.time)),
        datasets: [
          {
            label: 'Hourly rainfall (mm)',
            data: rainfall.hourly.map((point) => point.mm),
            backgroundColor: rainfall.hourly.map((point) => (point.forecast ? 'rgba(56,189,248,0.3)' : 'rgba(56,189,248,0.9)')),
            borderColor: rainfall.hourly.map((point) => (point.forecast ? 'rgba(56,189,248,0.55)' : '#38BDF8')),
            borderWidth: 1,
            borderRadius: 2,
            barPercentage: 0.92,
            categoryPercentage: 0.95,
          },
        ],
      }
    : null;

  let dischargeData: ChartData<'line'> | null = null;
  if (discharge) {
    const lastObservedIndex = discharge.series.reduce((last, point, index) => (point.forecast ? last : index), -1);
    dischargeData = {
      labels: discharge.series.map((point) => formatIstDay(point.date)),
      datasets: [
        {
          label: 'Observed / analysed',
          data: discharge.series.map((point) => (point.forecast ? null : point.dischargeM3s)),
          borderColor: '#22D3EE',
          backgroundColor: 'rgba(34,211,238,0.12)',
          fill: true,
          tension: 0.3,
          pointRadius: 3,
          pointBackgroundColor: '#22D3EE',
          spanGaps: true,
        },
        {
          label: 'Forecast',
          data: discharge.series.map((point, index) => (point.forecast || index === lastObservedIndex ? point.dischargeM3s : null)),
          borderColor: '#F59E0B',
          backgroundColor: 'transparent',
          borderDash: [5, 4],
          fill: false,
          tension: 0.3,
          pointRadius: 3,
          pointBackgroundColor: '#F59E0B',
          spanGaps: true,
        },
      ],
    };
  }

  const trend = discharge?.trend ?? 'unknown';
  const TrendIcon = trend === 'rising' ? TrendingUp : trend === 'falling' ? TrendingDown : Minus;
  const trendTone = trend === 'rising' ? 'text-amber-300' : trend === 'falling' ? 'text-emerald-400' : 'text-slate-400';

  return (
    <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
      <CardShell
        icon={<CloudRain size={16} />}
        title="Rainfall accumulation"
        subtitle="Observed hourly analysis (solid) and Open-Meteo forecast (faded), IST"
      >
        {rainData && rainfall ? (
          <>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <Metric label="Last 24h" value={`${rainfall.last24hMm} mm`} tone="text-cyan-300" />
              <Metric label="Last 72h" value={`${rainfall.last72hMm} mm`} />
              <Metric label="Last 7 days" value={`${rainfall.last7dMm} mm`} />
              <Metric label="Next 24h fcst" value={`${rainfall.forecast24hMm} mm`} tone="text-amber-300" />
            </div>
            <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
              <span className="px-2 py-0.5 rounded border border-cyan-500/25 bg-cyan-500/10 text-cyan-200 font-semibold">{rainfall.imdCategory}</span>
              <span>Peak hour {rainfall.peakHourlyMm} mm</span>
              <span aria-hidden>·</span>
              <span>{rainfall.wetHours} wet hours in last 24h</span>
            </div>
            <div className="relative h-56">
              <Bar
                data={rainData}
                options={RAIN_OPTIONS}
                aria-label={`Hourly rainfall chart: ${rainfall.last24hMm} mm in last 24 hours, ${rainfall.forecast24hMm} mm forecast for next 24 hours`}
              />
            </div>
            {rainfall.daily.length > 0 && (
              <div className="flex flex-wrap gap-1.5" aria-label="Daily rainfall totals">
                {rainfall.daily.map((day) => (
                  <span
                    key={day.date}
                    className={`inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-mono border ${
                      day.forecast
                        ? 'bg-amber-500/10 border-amber-500/25 text-amber-200'
                        : 'bg-[#132238] border-white/8 text-slate-300'
                    }`}
                    title={day.forecast ? 'Includes forecast rainfall' : 'Observed daily total'}
                  >
                    {formatIstDay(day.date)}
                    <span className="font-bold">{day.totalMm}</span>
                    <span className="text-slate-500">mm</span>
                  </span>
                ))}
              </div>
            )}
          </>
        ) : (
          <div className="flex-1 grid place-items-center text-xs text-slate-500 py-16">
            Rainfall feed unavailable for this station. Risk excludes the rainfall factor until data returns.
          </div>
        )}
      </CardShell>

      <CardShell
        icon={<Waves size={16} />}
        title="River discharge (GloFAS)"
        subtitle="Modelled daily discharge against its 7-day mean — not a CWC gauge reading"
      >
        {dischargeData && discharge ? (
          <>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <Metric label="Current" value={discharge.currentM3s != null ? `${discharge.currentM3s} m³/s` : '—'} tone="text-cyan-300" />
              <Metric label="7-day mean" value={discharge.mean7dM3s != null ? `${discharge.mean7dM3s} m³/s` : '—'} />
              <Metric label="Anomaly" value={discharge.anomalyRatio != null ? `${discharge.anomalyRatio}×` : '—'} tone="text-amber-300" />
              <Metric
                label="Forecast peak"
                value={discharge.forecastPeakM3s != null ? `${discharge.forecastPeakM3s} m³/s` : '—'}
                tone="text-amber-300"
              />
            </div>
            <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
              <span className={`inline-flex items-center gap-1 font-semibold ${trendTone}`}>
                <TrendIcon size={12} /> {trend === 'unknown' ? 'Trend unavailable' : `${trend.charAt(0).toUpperCase()}${trend.slice(1)} trend`}
              </span>
              {discharge.forecastPeakTime && (
                <>
                  <span aria-hidden>·</span>
                  <span>Peak expected {formatIstDay(discharge.forecastPeakTime)}</span>
                </>
              )}
              {discharge.forecastPeakRatio != null && (
                <>
                  <span aria-hidden>·</span>
                  <span>{discharge.forecastPeakRatio}× the 7-day mean</span>
                </>
              )}
            </div>
            <div className="relative h-56">
              <Line
                data={dischargeData}
                options={DISCHARGE_OPTIONS}
                aria-label={`River discharge chart: current ${discharge.currentM3s ?? 'unavailable'} cubic metres per second, forecast peak ${discharge.forecastPeakM3s ?? 'unavailable'}`}
              />
            </div>
            {discharge.anomalyRatio == null && (
              <p className="text-[11px] text-amber-200/80 leading-relaxed rounded-lg border border-amber-500/20 bg-amber-500/5 px-3 py-2">
                GloFAS shows no baseline flow at this grid cell (coarse ~5 km model, small or urban channel), so the discharge anomaly cannot be computed. The discharge factor is omitted and the remaining weights are re-normalised.
              </p>
            )}
          </>
        ) : (
          <div className="flex-1 grid place-items-center text-xs text-slate-500 py-16">
            River discharge model unavailable for this station. Risk excludes the discharge factor until data returns.
          </div>
        )}
      </CardShell>
    </div>
  );
};
