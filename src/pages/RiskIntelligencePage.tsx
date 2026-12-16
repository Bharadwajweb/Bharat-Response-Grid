import React, { useState } from 'react';
import { Brain, AlertTriangle, GitBranch, Info } from 'lucide-react';
import { apiClient, type ExplainableRiskResponse } from '../services/apiClient';
import { Button } from '../components/ui/Button';

export const RiskIntelligencePage: React.FC = () => {
  const [regionName, setRegionName] = useState('Chennai Adyar Basin');
  const [hazardIntensity, setHazardIntensity] = useState(82);
  const [exposure, setExposure] = useState(76);
  const [vulnerability, setVulnerability] = useState(68);
  const [infraResilience, setInfraResilience] = useState(42);
  const [popDensity, setPopDensity] = useState(24000);
  const [feedOnline, setFeedOnline] = useState(true);
  const [result, setResult] = useState<ExplainableRiskResponse | null>(null);

  const [graphData, setGraphData] = useState<{
    node_count: number;
    edge_count: number;
    nodes: { id: string; type: string; label: string; status?: string; severity?: string }[];
    edges: { from: string; to: string; relation: string; distance_km: number }[];
    cascading_impacts: { node_id: string; node_type: string; impact: string; severity: string }[];
  } | null>(null);

  const computeLocalExplainableRisk = (): ExplainableRiskResponse => {
    const popNorm = Math.min(100, (Math.log10(popDensity + 1) / Math.log10(30001)) * 100);
    const infraGap = 100 - infraResilience;
    const hVal = feedOnline ? hazardIntensity : 50;
    const missing = feedOnline ? [] : ['hazard_intensity'];

    const factors = [
      { factor: 'hazard_intensity', raw_value: feedOnline ? hazardIntensity : null, normalized_score: hVal, weight: 0.32, weighted_contribution: Number((hVal * 0.32).toFixed(2)), rationale: feedOnline ? `Observed intensity ${hazardIntensity}/100.` : 'Feed OFFLINE — conservative midpoint (50) applied instead of zero.' },
      { factor: 'exposure', raw_value: exposure, normalized_score: exposure, weight: 0.22, weighted_contribution: Number((exposure * 0.22).toFixed(2)), rationale: `Spatial exposure index ${exposure}/100.` },
      { factor: 'vulnerability', raw_value: vulnerability, normalized_score: vulnerability, weight: 0.18, weighted_contribution: Number((vulnerability * 0.18).toFixed(2)), rationale: `Socio-structural vulnerability ${vulnerability}/100.` },
      { factor: 'infrastructure_gap', raw_value: infraResilience, normalized_score: infraGap, weight: 0.14, weighted_contribution: Number((infraGap * 0.14).toFixed(2)), rationale: `Derived coping gap from resilience ${infraResilience}/100.` },
      { factor: 'population_density', raw_value: popDensity, normalized_score: Number(popNorm.toFixed(1)), weight: 0.14, weighted_contribution: Number((popNorm * 0.14).toFixed(2)), rationale: `Log-normalized density (${popDensity}/km²).` },
    ];
    const overall = Number(factors.reduce((s, f) => s + f.weighted_contribution, 0).toFixed(2));
    const confidence = feedOnline ? 86 : 32;
    const riskLevel = !feedOnline ? 'unknown' : overall >= 75 ? 'critical' : overall >= 55 ? 'high' : overall >= 30 ? 'medium' : 'low';

    return {
      region_code: 'REG-EVAL',
      region_name: regionName,
      hazard_type: 'multi_hazard',
      overall_score: overall,
      risk_level: riskLevel,
      confidence_score: confidence,
      uncertainty_margin: feedOnline ? 6.5 : 34.0,
      data_freshness_status: feedOnline ? 'LIVE' : 'OFFLINE',
      factor_breakdown: factors,
      missing_inputs: missing,
      model_disclaimer: 'Heuristic multi-criteria decision-support score inspired by UN Sendai risk dimensions. Not a scientifically validated probability forecast.',
      model_version: 'brg-heuristic-mcda-v2.0',
      computed_at: new Date().toISOString(),
    };
  };

  const handleAssess = async () => {
    try {
      const res = await apiClient.assessRisk({
        region_code: 'REG-01',
        region_name: regionName,
        lat: 13.0067,
        lng: 80.2206,
        hazard_type: 'multi_hazard',
        hazard_intensity: feedOnline ? hazardIntensity : null,
        exposure_index: exposure,
        vulnerability_index: vulnerability,
        infrastructure_resilience: infraResilience,
        population_density_per_km2: popDensity,
        data_freshness_status: feedOnline ? 'LIVE' : 'OFFLINE',
      });
      setResult(res);
    } catch {
      setResult(computeLocalExplainableRisk());
    }
  };

  const handleLoadImpactGraph = async () => {
    try {
      const g = await apiClient.fetchImpactGraph();
      setGraphData(g);
    } catch {
      setGraphData({
        node_count: 5,
        edge_count: 3,
        nodes: [
          { id: 'INC-2026-001', type: 'hazard', label: 'Adyar Flood', severity: 'critical' },
          { id: 'RC-002', type: 'road_closure', label: 'Adyar Causeway Blocked', severity: 'critical' },
          { id: 'SH-001', type: 'shelter', label: 'Adyar Relief Camp', status: 'at_risk' },
          { id: 'HOSP-002', type: 'hospital', label: 'RGGGH Chennai', status: 'operational' },
          { id: 'RES-002', type: 'resource_depot', label: 'Rescue Boats (12)', status: 'deployed' },
        ],
        edges: [
          { from: 'INC-2026-001', to: 'SH-001', relation: 'threatens_shelter', distance_km: 3.8 },
          { from: 'SH-001', to: 'HOSP-002', relation: 'medical_referral_blocked', distance_km: 9.2 },
          { from: 'RES-002', to: 'INC-2026-001', relation: 'supports_response', distance_km: 4.5 },
        ],
        cascading_impacts: [
          { node_id: 'SH-001', node_type: 'shelter', impact: 'Shelter within active flood buffer; monitor evacuation overflow.', severity: 'critical' },
          { node_id: 'SH-001->HOSP-002', node_type: 'corridor', impact: 'Adyar Causeway road closure affects primary hospital referral path.', severity: 'high' },
        ],
      });
    }
  };

  const activeResult = result || computeLocalExplainableRisk();

  return (
    <div className="p-6 max-w-screen-2xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-white/8 pb-4">
        <div>
          <h1 className="text-xl font-bold text-slate-100 flex items-center gap-2">
            <Brain size={20} className="text-cyan-400" />
            Explainable AI Risk Engine & Disaster Impact Graph
          </h1>
          <p className="text-xs text-slate-400 mt-0.5">
            UN Sendai-inspired multi-factor risk scoring with uncertainty bounds and cascading infrastructure dependency mapping
          </p>
        </div>
        <div className="flex gap-2">
          <Button size="sm" variant="secondary" icon={<GitBranch size={14} />} onClick={handleLoadImpactGraph}>
            Compute Impact Graph
          </Button>
          <Button size="sm" variant="primary" onClick={handleAssess}>
            Evaluate Risk Breakdown
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Controls */}
        <div className="bg-[#0D1828] border border-white/10 rounded-xl p-5 space-y-3 text-xs">
          <h2 className="text-sm font-bold text-slate-100">Configurable Risk Parameters</h2>
          <div>
            <label className="text-slate-400 block mb-1">Region Name</label>
            <input type="text" value={regionName} onChange={(e) => setRegionName(e.target.value)} className="w-full bg-[#07111F] border border-white/15 rounded-lg px-3 py-2 text-slate-100" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-slate-400 block mb-1">Hazard Intensity ({hazardIntensity})</label>
              <input type="range" min={0} max={100} value={hazardIntensity} onChange={(e) => setHazardIntensity(Number(e.target.value))} className="w-full accent-cyan-400" />
            </div>
            <div>
              <label className="text-slate-400 block mb-1">Exposure Index ({exposure})</label>
              <input type="range" min={0} max={100} value={exposure} onChange={(e) => setExposure(Number(e.target.value))} className="w-full accent-cyan-400" />
            </div>
            <div>
              <label className="text-slate-400 block mb-1">Vulnerability ({vulnerability})</label>
              <input type="range" min={0} max={100} value={vulnerability} onChange={(e) => setVulnerability(Number(e.target.value))} className="w-full accent-cyan-400" />
            </div>
            <div>
              <label className="text-slate-400 block mb-1">Infra Resilience ({infraResilience})</label>
              <input type="range" min={0} max={100} value={infraResilience} onChange={(e) => setInfraResilience(Number(e.target.value))} className="w-full accent-cyan-400" />
            </div>
          </div>
          <div className="flex items-center justify-between pt-2">
            <div>
              <label className="text-slate-400 block mb-1">Pop Density (/km²)</label>
              <input type="number" value={popDensity} onChange={(e) => setPopDensity(Number(e.target.value))} className="bg-[#07111F] border border-white/15 rounded-lg px-3 py-1.5 text-slate-100" />
            </div>
            <label className="flex items-center gap-2 text-slate-300 cursor-pointer">
              <input type="checkbox" checked={feedOnline} onChange={(e) => setFeedOnline(e.target.checked)} />
              <span>Telemetry Feed Online</span>
            </label>
          </div>
        </div>

        {/* Explainable Result */}
        <div className="bg-[#0D1828] border border-white/10 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <span className="text-xs text-slate-400 uppercase font-bold">{activeResult.region_name}</span>
              <div className="flex items-baseline gap-3 mt-1">
                <span className="text-3xl font-extrabold text-slate-100 font-mono">{activeResult.overall_score}/100</span>
                <span className="text-xs font-bold uppercase px-2 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30">
                  {activeResult.risk_level}
                </span>
              </div>
            </div>
            <div className="text-right text-xs">
              <p className="text-slate-400">Confidence: <strong className="text-cyan-300">{activeResult.confidence_score}%</strong></p>
              <p className="text-slate-400">Uncertainty: <strong className="text-amber-300">±{activeResult.uncertainty_margin}</strong></p>
            </div>
          </div>

          <div className="space-y-2">
            {activeResult.factor_breakdown.map((f) => (
              <div key={f.factor} className="p-2.5 rounded-lg bg-[#07111F] border border-white/8 text-xs">
                <div className="flex justify-between font-semibold text-slate-200">
                  <span className="capitalize">{f.factor.replace('_', ' ')} (w={f.weight})</span>
                  <span className="font-mono text-cyan-300">+{f.weighted_contribution}</span>
                </div>
                <p className="text-[11px] text-slate-400 mt-0.5">{f.rationale}</p>
              </div>
            ))}
          </div>

          <p className="text-[11px] text-slate-400 flex items-start gap-1.5">
            <Info size={13} className="text-blue-400 flex-shrink-0 mt-0.5" />
            {activeResult.model_disclaimer}
          </p>
        </div>
      </div>

      {/* Disaster Impact Graph */}
      {graphData && (
        <div className="bg-[#0D1828] border border-white/10 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-100">
              Disaster Impact Graph ({graphData.node_count} Nodes · {graphData.edge_count} Dependency Edges)
            </h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div className="space-y-2">
              <p className="font-bold uppercase text-slate-400 text-[11px]">Cascading Dependency Edges</p>
              {graphData.edges.map((e, idx) => (
                <div key={idx} className="p-2.5 rounded-lg bg-[#07111F] border border-white/8 flex items-center justify-between">
                  <span className="font-mono text-slate-200">{e.from} → {e.to}</span>
                  <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${e.relation.includes('blocked') || e.relation.includes('threatens') ? 'bg-red-500/15 text-red-300' : 'bg-cyan-500/15 text-cyan-300'}`}>
                    {e.relation} ({e.distance_km} km)
                  </span>
                </div>
              ))}
            </div>
            <div className="space-y-2">
              <p className="font-bold uppercase text-slate-400 text-[11px]">Detected Cascading Disruptions</p>
              {graphData.cascading_impacts.map((c, idx) => (
                <div key={idx} className="p-2.5 rounded-lg bg-red-500/10 border border-red-500/25 text-red-200 flex items-start gap-2">
                  <AlertTriangle size={14} className="text-red-400 flex-shrink-0 mt-0.5" />
                  <div>
                    <p className="font-bold">{c.node_id} ({c.node_type})</p>
                    <p className="opacity-90">{c.impact}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

