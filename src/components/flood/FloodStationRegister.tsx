import React from 'react';
import { Search, ListFilter } from 'lucide-react';
import type { FloodRiskLevel, FloodStationAssessment } from '../../types/flood';
import { FloodRiskBadge } from './FloodBadges';
import { RISK_STYLES } from './floodUtils';

export type FloodLevelFilter = 'all' | FloodRiskLevel;

const FILTER_OPTIONS: { id: FloodLevelFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'critical', label: 'Critical' },
  { id: 'high', label: 'High' },
  { id: 'moderate', label: 'Moderate' },
  { id: 'low', label: 'Low' },
  { id: 'unknown', label: 'Unknown' },
];

interface FloodStationRegisterProps {
  all: FloodStationAssessment[];
  filtered: FloodStationAssessment[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  search: string;
  onSearchChange: (value: string) => void;
  levelFilter: FloodLevelFilter;
  onLevelFilterChange: (value: FloodLevelFilter) => void;
}

export const FloodStationRegister: React.FC<FloodStationRegisterProps> = ({
  all,
  filtered,
  selectedId,
  onSelect,
  search,
  onSearchChange,
  levelFilter,
  onLevelFilterChange,
}) => {
  const countFor = (id: FloodLevelFilter) => (id === 'all' ? all.length : all.filter((item) => item.risk.level === id).length);

  return (
    <section className="bg-[#0D1828] border border-white/8 rounded-xl overflow-hidden flex flex-col" aria-label="Flood station register">
      <div className="px-4 py-3 border-b border-white/6 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ListFilter size={14} className="text-cyan-400" />
            <h2 className="text-sm font-semibold text-slate-200">River-corridor register</h2>
          </div>
          <span className="text-[11px] text-slate-500 font-mono">
            {filtered.length}/{all.length} stations
          </span>
        </div>

        <label className="relative block">
          <span className="sr-only">Search flood stations</span>
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(event) => onSearchChange(event.target.value)}
            placeholder="Search station, river, district or state"
            className="w-full rounded-lg bg-[#132238] border border-white/10 pl-9 pr-3 py-2 text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-cyan-500/40 focus:border-cyan-500/40"
          />
        </label>

        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter stations by risk level">
          {FILTER_OPTIONS.map((option) => {
            const active = levelFilter === option.id;
            const count = countFor(option.id);
            const dot = option.id === 'all' ? null : RISK_STYLES[option.id].hex;
            return (
              <button
                key={option.id}
                type="button"
                onClick={() => onLevelFilterChange(option.id)}
                aria-pressed={active}
                disabled={option.id !== 'all' && count === 0}
                className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-[11px] font-semibold transition-colors disabled:opacity-40 disabled:cursor-not-allowed ${
                  active
                    ? 'bg-cyan-500/15 border-cyan-500/35 text-cyan-200'
                    : 'bg-[#132238] border-white/8 text-slate-400 hover:text-slate-200 hover:border-white/15'
                }`}
              >
                {dot && <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: dot }} aria-hidden />}
                {option.label}
                <span className="font-mono text-[10px] text-slate-500">{count}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="max-h-[420px] overflow-y-auto divide-y divide-white/5">
        {filtered.length === 0 ? (
          <div className="px-4 py-10 text-center text-xs text-slate-500">No stations match the current search or filter.</div>
        ) : (
          filtered.map((item) => {
            const isSelected = item.station.id === selectedId;
            const rain = item.rainfall;
            return (
              <button
                key={item.station.id}
                type="button"
                onClick={() => onSelect(item.station.id)}
                aria-pressed={isSelected}
                className={`w-full text-left px-4 py-3 flex items-center gap-3 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-cyan-500/50 ${
                  isSelected ? 'bg-cyan-500/10 border-l-2 border-cyan-400' : 'hover:bg-white/[0.03] border-l-2 border-transparent'
                }`}
              >
                <span
                  className="w-8 h-8 rounded-lg flex items-center justify-center text-xs font-mono font-extrabold flex-shrink-0 border"
                  style={{
                    backgroundColor: `${RISK_STYLES[item.risk.level].hex}1f`,
                    borderColor: `${RISK_STYLES[item.risk.level].hex}55`,
                    color: RISK_STYLES[item.risk.level].hex,
                  }}
                  aria-hidden
                >
                  {item.risk.score ?? '—'}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-xs font-bold text-slate-100 truncate">{item.station.name}</span>
                  <span className="block text-[11px] text-slate-500 truncate">
                    {item.station.corridor} · {item.station.state}
                  </span>
                </span>
                <span className="text-right flex-shrink-0 space-y-1">
                  <span className="block">
                    <FloodRiskBadge level={item.risk.level} />
                  </span>
                  <span className="block text-[10px] font-mono text-slate-500">
                    {rain ? `${rain.last24hMm} mm / 24h` : 'rain —'}
                  </span>
                </span>
              </button>
            );
          })
        )}
      </div>
    </section>
  );
};
