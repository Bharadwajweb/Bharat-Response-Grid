import React from 'react';
import { AlertTriangle, Wind } from 'lucide-react';
import type { CycloneEventSummary } from '../../types/cyclone';
import { alertLevelStyle, formatIstDate } from './cycloneUtils';
import { formatIndianCompact } from '../flood/floodUtils';

interface CycloneEventListProps {
  events: CycloneEventSummary[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  loadingId?: string | null;
}

export const CycloneEventList: React.FC<CycloneEventListProps> = ({ events, selectedId, onSelect, loadingId }) => {
  return (
    <section className="bg-[#0D1828] border border-white/8 rounded-xl overflow-hidden" aria-label="Cyclones in India's basins">
      <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-white/6">
        <div className="flex items-center gap-2">
          <Wind size={14} className="text-cyan-400" />
          <h2 className="text-sm font-semibold text-slate-200">Systems in India&apos;s basins</h2>
        </div>
        <span className="text-[11px] font-mono text-slate-500">{events.length} recent</span>
      </div>

      {events.length === 0 ? (
        <div className="px-4 py-6 flex items-start gap-2.5 text-xs text-slate-400">
          <AlertTriangle size={15} className="text-amber-400 flex-shrink-0 mt-0.5" />
          <p>
            No tropical cyclones in the North Indian Ocean or affecting India are present in the current GDACS feed. Nothing is
            simulated to fill the list.
          </p>
        </div>
      ) : (
        <ul className="divide-y divide-white/5 max-h-[420px] overflow-y-auto scrollbar-thin scrollbar-thumb-slate-800">
          {events.map((event) => {
            const isSelected = event.id === selectedId;
            const isLoading = event.id === loadingId;
            return (
              <li key={event.id}>
                <button
                  type="button"
                  onClick={() => onSelect(event.id)}
                  aria-pressed={isSelected}
                  className={`w-full text-left px-4 py-3 transition-colors ${
                    isSelected ? 'bg-cyan-500/10 border-l-2 border-l-cyan-400' : 'hover:bg-white/5 border-l-2 border-l-transparent'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-100 truncate">{event.name}</p>
                      <p className="text-[11px] text-slate-500 mt-0.5 truncate">
                        {event.basin} · {event.source} · {formatIstDate(event.fromDate)} – {formatIstDate(event.toDate)}
                      </p>
                    </div>
                    <span className={`inline-flex items-center rounded border px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider flex-shrink-0 ${alertLevelStyle(event.alertLevel)}`}>
                      {event.alertLevel}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-2 text-[11px] text-slate-400">
                    <span className="font-mono text-cyan-300">{event.maxWindKmh !== null ? `${Math.round(event.maxWindKmh)} km/h` : 'Wind n/a'}</span>
                    <span>{event.affectedHubs} hub{event.affectedHubs === 1 ? '' : 's'} in scope</span>
                    {event.peakHubRiskScore !== null && <span className="text-orange-300">Peak hub {event.peakHubRiskScore}/100</span>}
                    {event.exposedPopulation > 0 && <span>{formatIndianCompact(event.exposedPopulation)} exposed</span>}
                    {event.isCurrent && <span className="text-red-300 font-semibold">ACTIVE</span>}
                    {isLoading && <span className="text-slate-500">Loading geometry…</span>}
                  </div>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
};
