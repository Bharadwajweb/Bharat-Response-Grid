import React, { useMemo } from 'react';
import { ListChecks } from 'lucide-react';
import type { CycloneHubAssessment } from '../../types/cyclone';
import { CYCLONE_RISK_STYLES } from './cycloneUtils';
import { formatIndianCompact } from '../flood/floodUtils';

interface CycloneExposureTableProps {
  assessments: CycloneHubAssessment[];
  selectedHubId: string | null;
  onSelectHub: (id: string) => void;
  totalHubs: number;
}

export const CycloneExposureTable: React.FC<CycloneExposureTableProps> = ({ assessments, selectedHubId, onSelectHub, totalHubs }) => {
  const inScope = useMemo(() => assessments.filter((item) => item.inScope), [assessments]);

  return (
    <section className="bg-[#0D1828] border border-white/8 rounded-xl overflow-hidden" aria-label="Coastal hubs assessed for this cyclone">
      <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-white/6">
        <div className="flex items-center gap-2">
          <ListChecks size={14} className="text-cyan-400" />
          <h2 className="text-sm font-semibold text-slate-200">Coastal hubs in scope</h2>
        </div>
        <span className="text-[11px] text-slate-500">
          {inScope.length} of {totalHubs} hubs
        </span>
      </div>

      {inScope.length === 0 ? (
        <p className="px-4 py-6 text-xs text-slate-400">
          No curated coastal hub lies inside a wind swath or within 600 km of this system&apos;s track or forecast cone.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <caption className="sr-only">
              Coastal hubs inside the cyclone&apos;s wind swaths or within 600 km of its track, sorted by exposure score
            </caption>
            <thead>
              <tr className="text-[10px] uppercase tracking-wider text-slate-500 border-b border-white/6">
                <th scope="col" className="px-4 py-2.5 font-semibold">Coastal hub</th>
                <th scope="col" className="px-3 py-2.5 font-semibold">Wind swath</th>
                <th scope="col" className="px-3 py-2.5 font-semibold">Nearest track</th>
                <th scope="col" className="px-3 py-2.5 font-semibold">Exposure</th>
                <th scope="col" className="px-4 py-2.5 font-semibold text-right">Est. exposed</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {inScope.map((item) => {
                const isSelected = item.hub.id === selectedHubId;
                const style = CYCLONE_RISK_STYLES[item.risk.level];
                return (
                  <tr
                    key={item.hub.id}
                    onClick={() => onSelectHub(item.hub.id)}
                    className={`cursor-pointer transition-colors ${isSelected ? 'bg-cyan-500/10' : 'hover:bg-white/5'}`}
                  >
                    <td className="px-4 py-2.5">
                      <button
                        type="button"
                        onClick={(event) => {
                          event.stopPropagation();
                          onSelectHub(item.hub.id);
                        }}
                        className="text-left font-semibold text-slate-100 hover:text-cyan-300 transition-colors"
                      >
                        {item.hub.name}
                      </button>
                      <p className="text-[11px] text-slate-500">
                        {item.hub.stateOrUT} · {item.hub.kind}
                      </p>
                    </td>
                    <td className="px-3 py-2.5 text-slate-300 whitespace-nowrap">
                      {item.windExposureKmh !== null ? (
                        <>
                          <span className="font-mono">{item.windExposureKmh} km/h</span>
                          <span className={`ml-1.5 text-[10px] ${item.windSwathForecast ? 'text-sky-300' : 'text-slate-500'}`}>
                            {item.windSwathForecast ? 'forecast' : 'observed'}
                          </span>
                        </>
                      ) : (
                        <span className="text-slate-500">Outside swaths</span>
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-slate-300 whitespace-nowrap font-mono">
                      {item.distanceToTrackKm !== null ? `${Math.round(item.distanceToTrackKm)} km` : '—'}
                    </td>
                    <td className="px-3 py-2.5 whitespace-nowrap">
                      <span className={`inline-flex items-center gap-1.5 rounded border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${style.bg} ${style.text} ${style.border}`}>
                        {item.risk.label}
                        {item.risk.score !== null && <span className="font-mono">{item.risk.score}</span>}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono text-slate-300 whitespace-nowrap">
                      {item.exposedPopulation > 0 ? formatIndianCompact(item.exposedPopulation) : '—'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <p className="px-4 py-2.5 border-t border-white/6 text-[11px] text-slate-500 leading-relaxed">
        Exposure scores combine wind swath position, distance to the observed track or forecast cone, coastal vulnerability, district
        population and system severity. Hubs outside every swath and beyond 600 km are not assessed. Exposed population is a planning
        heuristic on Census 2011 district populations.
      </p>
    </section>
  );
};
