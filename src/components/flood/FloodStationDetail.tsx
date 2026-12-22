import React from 'react';
import { MapPin, Database, ChevronDown } from 'lucide-react';
import type { FloodStationAssessment } from '../../types/flood';
import { FloodConfidenceBadge, FloodRiskBadge, FloodStatusChip } from './FloodBadges';
import { RISK_STYLES, formatIndianCompact, formatIstDateTime } from './floodUtils';

interface FloodStationDetailProps {
  assessment: FloodStationAssessment;
}

const StatTile: React.FC<{ label: string; value: string; sub?: string; tone?: string }> = ({ label, value, sub, tone = 'text-slate-100' }) => (
  <div className="rounded-lg bg-[#132238] border border-white/6 px-3 py-2.5">
    <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500">{label}</span>
    <span className={`block text-sm font-bold font-mono mt-0.5 ${tone}`}>{value}</span>
    {sub && <span className="block text-[10px] text-slate-500 mt-0.5 truncate">{sub}</span>}
  </div>
);

export const FloodStationDetail: React.FC<FloodStationDetailProps> = ({ assessment }) => {
  const { station, rainfall, discharge, risk, exposure, confidence, elevationM, elevationSource, provenance } = assessment;
  const riskStyle = RISK_STYLES[risk.level];

  return (
    <section className="bg-[#0D1828] border border-white/8 rounded-xl overflow-hidden" aria-label={`${station.name} flood assessment`}>
      <div className="p-4 border-b border-white/6 space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <span className="text-[10px] font-bold uppercase tracking-widest text-cyan-400">{station.corridor} corridor</span>
            <h2 className="text-lg font-bold text-white leading-tight mt-0.5">{station.name}</h2>
            <p className="text-xs text-slate-400 mt-1 flex items-center gap-1.5">
              <MapPin size={12} className="text-slate-500 flex-shrink-0" />
              <span className="truncate">
                {station.river} river · {station.district}, {station.state}
              </span>
            </p>
          </div>
          <div className="text-right flex-shrink-0">
            <div className={`text-3xl font-black font-mono leading-none ${riskStyle.text}`}>
              {risk.score !== null ? risk.score : '—'}
              <span className="text-xs text-slate-500 font-semibold">/100</span>
            </div>
            <div className="mt-1.5">
              <FloodRiskBadge level={risk.level} />
            </div>
          </div>
        </div>
        <p className="text-xs text-slate-300 leading-relaxed">{risk.summary}</p>
        <p className="text-[11px] text-slate-500 leading-relaxed">{station.terrainNote}</p>
      </div>

      <div className="p-4 space-y-4">
        <div className="grid grid-cols-2 gap-2">
          <StatTile
            label="Rainfall last 24h"
            value={rainfall ? `${rainfall.last24hMm} mm` : '—'}
            sub={rainfall ? rainfall.imdCategory : 'feed offline'}
            tone="text-cyan-300"
          />
          <StatTile
            label="Forecast next 24h"
            value={rainfall ? `${rainfall.forecast24hMm} mm` : '—'}
            sub={rainfall ? `72h total ${rainfall.last72hMm} mm` : 'feed offline'}
            tone="text-amber-300"
          />
          <StatTile
            label="Discharge anomaly"
            value={discharge?.anomalyRatio != null ? `${discharge.anomalyRatio}× 7d mean` : '—'}
            sub={
              discharge
                ? discharge.anomalyRatio != null
                  ? `${discharge.currentM3s ?? '—'} m³/s · ${discharge.trend} trend`
                  : 'no modelled baseline flow in GloFAS cell'
                : 'modelled feed offline'
            }
            tone={discharge?.anomalyRatio != null && discharge.anomalyRatio >= 1.25 ? 'text-amber-300' : 'text-slate-100'}
          />
          <StatTile
            label="Terrain elevation"
            value={elevationM != null ? `${elevationM} m` : '—'}
            sub={elevationSource === 'open-meteo' ? 'Open-Meteo DEM (live)' : elevationSource === 'reference' ? 'planning reference value' : 'unavailable'}
          />
          <StatTile
            label="Estimated exposed"
            value={formatIndianCompact(exposure.exposedPopulation)}
            sub={`${Math.round(exposure.exposureFraction * 100)}% of ${formatIndianCompact(exposure.floodplainPopulation)} floodplain residents`}
            tone="text-orange-300"
          />
          <StatTile
            label="Floodplain area exposed"
            value={`${exposure.exposedAreaSqKm.toLocaleString('en-IN')} km²`}
            sub={`of ${station.floodProneAreaSqKm.toLocaleString('en-IN')} km² flood-prone area`}
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <FloodStatusChip status={rainfall?.status ?? 'OFFLINE'} label={`Rainfall ${rainfall?.status ?? 'OFFLINE'}`} />
          <FloodStatusChip status={discharge?.status ?? 'OFFLINE'} label={`Discharge ${discharge?.status ?? 'OFFLINE'}`} />
          <FloodStatusChip
            status={elevationSource === 'open-meteo' ? 'LIVE' : elevationSource === 'reference' ? 'STALE' : 'OFFLINE'}
            label={elevationSource === 'open-meteo' ? 'Elevation DEM' : elevationSource === 'reference' ? 'Elevation reference' : 'Elevation offline'}
          />
          <span className="ml-auto">
            <FloodConfidenceBadge label={confidence.label} score={confidence.score} />
          </span>
        </div>

        <details className="group rounded-lg border border-white/6 bg-[#132238] overflow-hidden">
          <summary className="flex cursor-pointer list-none items-center justify-between px-3 py-2.5 text-xs font-semibold text-slate-300 hover:text-white">
            <span className="flex items-center gap-2">
              <Database size={13} className="text-cyan-400" />
              Data confidence breakdown — {confidence.score}/100 ({confidence.label})
            </span>
            <ChevronDown size={14} className="text-slate-500 transition-transform group-open:rotate-180" />
          </summary>
          <div className="px-3 pb-3 space-y-2 border-t border-white/6 pt-2.5">
            {confidence.components.map((component) => (
              <div key={component.key}>
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-slate-300">{component.label}</span>
                  <span className="font-mono text-slate-400">
                    {Math.round(component.weight * 100)}% × {component.score} = {component.contribution} pts
                  </span>
                </div>
                <div className="mt-1 h-1 rounded-full bg-white/6 overflow-hidden" aria-hidden>
                  <div className="h-full rounded-full bg-cyan-400" style={{ width: `${Math.max(2, component.score)}%` }} />
                </div>
                <p className="text-[10px] text-slate-500 mt-1">{component.detail}</p>
              </div>
            ))}
            <p className="text-[10px] text-slate-500 leading-relaxed pt-1">{confidence.note}</p>
          </div>
        </details>

        <div className="text-[10px] text-slate-500 leading-relaxed space-y-0.5">
          <p>
            Rainfall retrieved {formatIstDateTime(provenance.rainfall.retrievedAt)} · discharge retrieved {formatIstDateTime(provenance.discharge.retrievedAt)}
          </p>
          <p>{exposure.method}</p>
        </div>
      </div>
    </section>
  );
};
