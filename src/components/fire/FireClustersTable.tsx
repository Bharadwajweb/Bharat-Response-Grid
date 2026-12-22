import React from 'react';
import { Flame } from 'lucide-react';
import type { FireCluster } from '../../types/fire';
import { CYCLONE_RISK_STYLES } from '../cyclone/cycloneUtils';

interface FireClustersTableProps {
  clusters: FireCluster[];
  totalClusters: number;
  hotspotStatus: 'LIVE' | 'CACHED' | 'STALE' | 'OFFLINE';
  selectedClusterId: string | null;
  onSelectCluster: (id: string) => void;
}

export const FireClustersTable: React.FC<FireClustersTableProps> = ({ clusters, totalClusters, hotspotStatus, selectedClusterId, onSelectCluster }) => {
  return (
    <section className="bg-[#0D1828] border border-white/8 rounded-xl overflow-hidden" aria-label="Highest-risk fire hotspot clusters">
      <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-white/6">
        <div className="flex items-center gap-2">
          <Flame size={14} className="text-orange-400" />
          <h2 className="text-sm font-semibold text-slate-200">Highest-risk hotspot clusters</h2>
        </div>
        <span className="text-[11px] text-slate-500">
          {clusters.length} of {totalClusters} clusters scored
        </span>
      </div>

      {clusters.length === 0 ? (
        <p className="px-4 py-6 text-xs text-slate-400">
          {hotspotStatus === 'OFFLINE'
            ? 'NASA FIRMS detections are offline, so no hotspot clusters can be derived. No detections are simulated.'
            : 'No satellite detections were returned for the India bounding box in the current FIRMS 24-hour snapshot.'}
        </p>
      ) : (
        <div className="overflow-x-auto max-h-[420px] overflow-y-auto scrollbar-thin scrollbar-thumb-slate-800">
          <table className="w-full text-left text-xs">
            <caption className="sr-only">
              Top fire hotspot clusters in the India bounding box, sorted by exposure score
            </caption>
            <thead className="sticky top-0 bg-[#0D1828] z-10">
              <tr className="text-[10px] uppercase tracking-wider text-slate-500 border-b border-white/6">
                <th scope="col" className="px-4 py-2.5 font-semibold">Cluster</th>
                <th scope="col" className="px-3 py-2.5 font-semibold">Nearest settlement</th>
                <th scope="col" className="px-3 py-2.5 font-semibold">Detections</th>
                <th scope="col" className="px-3 py-2.5 font-semibold">Peak FRP</th>
                <th scope="col" className="px-4 py-2.5 font-semibold">Risk</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {clusters.map((cluster, index) => {
                const isSelected = cluster.id === selectedClusterId;
                const style = CYCLONE_RISK_STYLES[cluster.risk.level];
                return (
                  <tr
                    key={cluster.id}
                    onClick={() => onSelectCluster(cluster.id)}
                    className={`cursor-pointer transition-colors ${isSelected ? 'bg-orange-500/10' : 'hover:bg-white/5'}`}
                  >
                    <td className="px-4 py-2.5">
                      <button
                        type="button"
                        onClick={(event) => {
                          event.stopPropagation();
                          onSelectCluster(cluster.id);
                        }}
                        className="text-left font-semibold text-slate-100 hover:text-orange-300 transition-colors"
                      >
                        #{index + 1} · {cluster.centroid[0].toFixed(2)}°N, {cluster.centroid[1].toFixed(2)}°E
                      </button>
                      <p className="text-[11px] text-slate-500">~{Math.round(cluster.radiusKm)} km radius</p>
                    </td>
                    <td className="px-3 py-2.5 text-slate-300 whitespace-nowrap">
                      {cluster.nearestSettlement ? (
                        <>
                          {cluster.nearestSettlement.name}
                          <span className="block text-[11px] text-slate-500 font-mono">{Math.round(cluster.nearestSettlement.distanceKm)} km</span>
                        </>
                      ) : (
                        <span className="text-slate-500">—</span>
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-slate-300 whitespace-nowrap font-mono">
                      {cluster.hotspotCount}
                      {cluster.highConfidenceCount > 0 && <span className="block text-[11px] text-yellow-300">{cluster.highConfidenceCount} high conf.</span>}
                    </td>
                    <td className="px-3 py-2.5 text-slate-300 whitespace-nowrap font-mono">{cluster.maxFrp > 0 ? `${cluster.maxFrp} MW` : '—'}</td>
                    <td className="px-4 py-2.5 whitespace-nowrap">
                      <span className={`inline-flex items-center gap-1.5 rounded border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${style.bg} ${style.text} ${style.border}`}>
                        {cluster.risk.label}
                        {cluster.risk.score !== null && <span className="font-mono">{cluster.risk.score}</span>}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <p className="px-4 py-2.5 border-t border-white/6 text-[11px] text-slate-500 leading-relaxed">
        Clusters group VIIRS detections by 0.25° grid cell (~28 km). Risk combines fire radiative power, detection count, detection confidence,
        straight-line proximity to a reference settlement and settlement population. Satellite thermal anomalies are not confirmed wildfires.
      </p>
    </section>
  );
};
