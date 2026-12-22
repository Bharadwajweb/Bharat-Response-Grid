import React, { useState } from 'react';
import { FlaskConical, Play, RotateCcw, AlertTriangle } from 'lucide-react';
import type { FloodScenarioResult, FloodStationAssessment } from '../../types/flood';
import { assessFloodScenarioApi } from '../../utils/api';
import { Button } from '../ui/Button';
import { FloodRiskBadge } from './FloodBadges';
import { formatIndianCompact } from './floodUtils';
import { FloodRiskBreakdown } from './FloodRiskBreakdown';

interface ScenarioForm {
  rainfall24hMm: number;
  rainfall72hMm: number;
  forecast24hMm: number;
  dischargeAnomalyRatio: number;
  elevationM: number;
  drainageCapacity: number;
}

const SLIDERS: { key: keyof ScenarioForm; label: string; min: number; max: number; step: number; unit: string }[] = [
  { key: 'rainfall24hMm', label: '24h rainfall', min: 0, max: 400, step: 5, unit: 'mm' },
  { key: 'rainfall72hMm', label: '72h rainfall', min: 0, max: 900, step: 10, unit: 'mm' },
  { key: 'forecast24hMm', label: 'Next 24h forecast rain', min: 0, max: 300, step: 5, unit: 'mm' },
  { key: 'dischargeAnomalyRatio', label: 'Discharge vs 7-day mean', min: 0.3, max: 3.5, step: 0.1, unit: '×' },
  { key: 'elevationM', label: 'Terrain elevation', min: 0, max: 2500, step: 10, unit: 'm' },
  { key: 'drainageCapacity', label: 'Drainage capacity rating', min: 0, max: 1, step: 0.05, unit: '/ 1.00' },
];

function formFromBaseline(baseline: FloodStationAssessment): ScenarioForm {
  return {
    rainfall24hMm: baseline.rainfall?.last24hMm ?? 0,
    rainfall72hMm: baseline.rainfall?.last72hMm ?? 0,
    forecast24hMm: baseline.rainfall?.forecast24hMm ?? 0,
    dischargeAnomalyRatio: baseline.discharge?.anomalyRatio ?? 1,
    elevationM: baseline.elevationM ?? baseline.station.referenceElevationM,
    drainageCapacity: baseline.station.drainageCapacity,
  };
}

export const FloodWhatIfPanel: React.FC<{ baseline: FloodStationAssessment }> = ({ baseline }) => {
  const [form, setForm] = useState<ScenarioForm>(() => formFromBaseline(baseline));
  const [result, setResult] = useState<FloodScenarioResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const updateField = (key: keyof ScenarioForm, value: number) => {
    setForm((current) => ({ ...current, [key]: value }));
  };

  const applyCloudburstPreset = () => {
    setForm((current) => ({
      ...current,
      rainfall24hMm: 250,
      rainfall72hMm: 450,
      forecast24hMm: 150,
      dischargeAnomalyRatio: 2.2,
    }));
    setResult(null);
  };

  const resetToBaseline = () => {
    setForm(formFromBaseline(baseline));
    setResult(null);
    setError(null);
  };

  const handleRun = async (event: React.FormEvent) => {
    event.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const response = await assessFloodScenarioApi({ stationId: baseline.station.id, ...form });
      setResult(response.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Scenario assessment failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className="bg-[#0D1828] border border-white/8 rounded-xl overflow-hidden" aria-label="What-if flood scenario simulator">
      <div className="flex flex-wrap items-start justify-between gap-3 px-4 py-3.5 border-b border-white/6">
        <div className="flex items-start gap-2.5">
          <FlaskConical size={16} className="text-amber-400 mt-0.5" />
          <div>
            <h2 className="text-sm font-semibold text-slate-200">What-if scenario simulator</h2>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Simulate a hypothetical event on the {baseline.station.name} baseline. Scenario results are never merged into live observations.
            </p>
          </div>
        </div>
        <span className="sim-badge" aria-label="Simulated scenario">Simulated</span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 p-4">
        <form onSubmit={handleRun} className="space-y-4">
          <div className="space-y-3.5">
            {SLIDERS.map((slider) => {
              const id = `flood-scenario-${slider.key}`;
              const value = form[slider.key];
              const display = slider.key === 'drainageCapacity' ? value.toFixed(2) : slider.step < 1 ? value.toFixed(1) : Math.round(value).toString();
              return (
                <div key={slider.key}>
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <label htmlFor={id} className="text-xs font-medium text-slate-300">
                      {slider.label}
                    </label>
                    <output htmlFor={id} className="text-xs font-mono font-bold text-cyan-300">
                      {display} <span className="text-slate-500 font-normal">{slider.unit}</span>
                    </output>
                  </div>
                  <input
                    id={id}
                    type="range"
                    min={slider.min}
                    max={slider.max}
                    step={slider.step}
                    value={value}
                    onChange={(event) => updateField(slider.key, Number(event.target.value))}
                    className="w-full h-1.5 accent-cyan-400 cursor-pointer"
                  />
                </div>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <Button type="submit" variant="primary" size="sm" loading={loading} icon={<Play size={13} />} className="bg-cyan-600 hover:bg-cyan-500 border-cyan-500/50">
              Run scenario
            </Button>
            <Button type="button" variant="secondary" size="sm" onClick={applyCloudburstPreset} className="text-xs">
              Cloudburst preset
            </Button>
            <Button type="button" variant="ghost" size="sm" onClick={resetToBaseline} icon={<RotateCcw size={12} />} className="text-xs">
              Reset to baseline
            </Button>
          </div>

          {error && (
            <div role="alert" className="flex items-start gap-2 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300">
              <AlertTriangle size={14} className="mt-0.5 flex-shrink-0" />
              <span>{error}</span>
            </div>
          )}
        </form>

        <div className="rounded-xl border border-amber-500/25 bg-amber-500/[0.04] p-4 min-h-[260px]">
          {result ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-widest text-amber-300">Simulated result — not observed</span>
                  <div className="flex items-center gap-2 mt-1">
                    <span className="text-2xl font-black font-mono text-slate-100 leading-none">
                      {result.risk.score !== null ? result.risk.score : '—'}
                      <span className="text-xs text-slate-500 font-semibold">/100</span>
                    </span>
                    <FloodRiskBadge level={result.risk.level} size="md" />
                  </div>
                </div>
                {result.exposure && (
                  <div className="text-right">
                    <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500">Estimated exposed</span>
                    <span className="block text-lg font-bold font-mono text-orange-300 leading-tight">{formatIndianCompact(result.exposure.exposedPopulation)}</span>
                    <span className="block text-[10px] text-slate-500">{Math.round(result.exposure.exposureFraction * 100)}% of floodplain population</span>
                  </div>
                )}
              </div>
              <FloodRiskBreakdown risk={result.risk} embedded />
              <p className="text-[10px] text-slate-500 leading-relaxed">{result.note}</p>
            </div>
          ) : (
            <div className="h-full min-h-[220px] grid place-items-center text-center px-6">
              <div className="space-y-2">
                <FlaskConical size={22} className="text-amber-400/70 mx-auto" />
                <p className="text-xs font-semibold text-slate-300">No scenario run yet</p>
                <p className="text-[11px] text-slate-500 leading-relaxed max-w-xs mx-auto">
                  Adjust the rainfall, discharge, terrain and drainage inputs, then run the scenario to see an explainable simulated risk score for {baseline.station.name}.
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
