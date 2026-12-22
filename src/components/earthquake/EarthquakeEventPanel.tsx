import React from 'react';
import { ExternalLink, Gauge, MapPin, Waves } from 'lucide-react';
import type { EarthquakeEventAssessment } from '../../types/earthquake';
import { formatIstDateTime } from '../flood/floodUtils';
import {
  EARTHQUAKE_IMPACT_STYLES,
  SHAKING_BAND_STYLES,
  formatPopulation,
  formatTntEquivalent,
  mmiBandLabel,
} from './earthquakeUtils';

interface EarthquakeEventPanelProps {
  event: EarthquakeEventAssessment;
}

export const EarthquakeEventPanel: React.FC<EarthquakeEventPanelProps> = ({ event }) => {
  const impactStyle = EARTHQUAKE_IMPACT_STYLES[event.impact.level];

  return (
    <section className="bg-[#0D1828] border border-white/8 rounded-xl overflow-hidden" aria-label="Selected earthquake analysis">
      <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-white/6">
        <div className="flex items-center gap-2 min-w-0">
          <Gauge size={14} className="text-amber-400 flex-shrink-0" />
          <h2 className="text-sm font-semibold text-slate-200 truncate">Selected event analysis</h2>
        </div>
        <span className="text-[10px] font-mono text-slate-500 flex-shrink-0">
          {event.window === 'daily' ? '24h feed' : '30-day catalog'}
        </span>
      </div>

      <div className="p-4 space-y-4">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <span className="inline-flex items-baseline gap-1 rounded-lg border border-amber-400/35 bg-amber-400/10 px-2.5 py-1 font-mono text-amber-200">
              <span className="text-[10px] font-bold uppercase">M</span>
              <span className="text-lg font-extrabold leading-none">{event.magnitude.toFixed(1)}</span>
            </span>
            <span className={`inline-flex items-center rounded border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${impactStyle.bg} ${impactStyle.text} ${impactStyle.border}`}>
              {event.impact.score !== null ? `Impact ${event.impact.score}/100 · ${event.impact.label}` : 'Impact not assessed'}
            </span>
            {event.tsunami === 1 && (
              <span className="inline-flex items-center gap-1 rounded border border-red-500/35 bg-red-500/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-red-300">
                <Waves size={11} aria-hidden /> USGS tsunami flag
              </span>
            )}
          </div>
          <h3 className="text-sm font-bold text-white mt-2 leading-snug">{event.place}</h3>
          <p className="text-[11px] text-slate-400 mt-1 flex items-center gap-1.5">
            <MapPin size={12} className="text-slate-500 flex-shrink-0" aria-hidden />
            <span className="font-mono">
              {event.latitude.toFixed(3)}°N, {event.longitude.toFixed(3)}°E
            </span>
            <span aria-hidden>·</span>
            <span>{formatIstDateTime(new Date(event.time).toISOString())}</span>
          </p>
        </div>

        <dl className="grid grid-cols-2 gap-3 text-xs">
          <div className="rounded-lg border border-white/6 bg-[#132238] px-3 py-2.5">
            <dt className="text-[10px] uppercase tracking-wider text-slate-500">Focal depth</dt>
            <dd className="text-sm font-bold text-white font-mono mt-0.5">
              {Math.round(event.depthKm)} km
              <span className="ml-1.5 text-[10px] font-semibold uppercase tracking-wider text-amber-300">{event.depth.label}</span>
            </dd>
          </div>
          <div className="rounded-lg border border-white/6 bg-[#132238] px-3 py-2.5">
            <dt className="text-[10px] uppercase tracking-wider text-slate-500">Energy estimate</dt>
            <dd className="text-sm font-bold text-white font-mono mt-0.5">{formatTntEquivalent(event.energy.tntTons)}</dd>
          </div>
          <div className="rounded-lg border border-white/6 bg-[#132238] px-3 py-2.5">
            <dt className="text-[10px] uppercase tracking-wider text-slate-500">Peak modelled intensity</dt>
            <dd className="text-sm font-bold text-white mt-0.5">
              {event.maxIntensity !== null ? `MMI ${event.maxIntensity.toFixed(1)}` : '—'}
              <span className="block text-[10px] font-medium text-slate-400 mt-0.5">{mmiBandLabel(event.maxIntensity)}</span>
            </dd>
          </div>
          <div className="rounded-lg border border-white/6 bg-[#132238] px-3 py-2.5">
            <dt className="text-[10px] uppercase tracking-wider text-slate-500">Nearest reference city</dt>
            <dd className="text-sm font-bold text-white mt-0.5 truncate">
              {event.nearestSettlement ? event.nearestSettlement.name : '—'}
            </dd>
            {event.nearestSettlement && (
              <span className="block text-[10px] font-medium text-slate-400 mt-0.5">
                {Math.round(event.nearestSettlement.distanceKm)} km · Zone {event.nearestSettlement.seismicZone}
              </span>
            )}
          </div>
        </dl>

        <p className="text-[11px] text-slate-400 leading-relaxed">{event.depth.note}</p>

        <div className="rounded-lg border border-white/6 bg-[#132238] px-3 py-2.5">
          <div className="flex items-center justify-between gap-2 text-[11px]">
            <span className="text-slate-400">Reference-city population at MMI V+</span>
            <span className="font-mono font-semibold text-amber-200">{formatPopulation(event.exposedPopulation)}</span>
          </div>
          <div className="flex items-center justify-between gap-2 text-[11px] mt-1.5">
            <span className="text-slate-400">Reference-city population at MMI VI+ (strong shaking)</span>
            <span className="font-mono font-semibold text-orange-300">{formatPopulation(event.strongShakingPopulation)}</span>
          </div>
          <p className="text-[10px] text-slate-500 mt-2 leading-relaxed">
            Estimated footprint radii: {Math.round(event.strongShakingRadiusKm)} km at MMI VI ·{' '}
            {Math.round(event.moderateShakingRadiusKm)} km at MMI V. Sums cover reference cities only, not census tracts.
          </p>
        </div>

        {/* Explainable impact factors */}
        <div>
          <div className="flex items-center justify-between gap-2 mb-2">
            <h4 className="text-[11px] font-semibold text-slate-300 uppercase tracking-wider">Why this impact score</h4>
            {event.impact.weightsNormalised && (
              <span className="text-[10px] text-amber-300/90">weights re-normalised for missing inputs</span>
            )}
          </div>
          <p className="text-[11px] text-slate-400 leading-relaxed mb-2.5">{event.impact.summary}</p>
          <ul className="space-y-2.5">
            {event.impact.factors.map((factor) => (
              <li key={factor.key}>
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="text-slate-300 font-medium">{factor.label}</span>
                  <span className="font-mono text-slate-400">
                    {factor.missing || factor.rawScore === null
                      ? 'Missing'
                      : `${Math.round(factor.rawScore)}/100 · weight ${Math.round((factor.effectiveWeight ?? 0) * 100)}%`}
                  </span>
                </div>
                <div className="h-1.5 rounded-full bg-white/6 overflow-hidden mt-1" aria-hidden>
                  {!factor.missing && factor.rawScore !== null && (
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-amber-500 to-orange-400"
                      style={{ width: `${Math.max(2, Math.min(100, factor.rawScore))}%` }}
                    />
                  )}
                </div>
                <p className="text-[10px] text-slate-500 mt-1 leading-relaxed">{factor.explanation}</p>
              </li>
            ))}
          </ul>
        </div>

        {/* Exposed reference cities */}
        <div>
          <h4 className="text-[11px] font-semibold text-slate-300 uppercase tracking-wider mb-2">
            Reference cities in estimated shaking zone
          </h4>
          {event.exposedPlaces.length === 0 ? (
            <p className="text-[11px] text-slate-400 leading-relaxed">
              No reference city within 500 km is modelled at MMI III or above. This does not mean the event was not felt locally.
            </p>
          ) : (
            <>
              <ul className="divide-y divide-white/5 rounded-lg border border-white/6 bg-[#132238] overflow-hidden">
                {event.exposedPlaces.map((place) => (
                  <li key={place.id} className="px-3 py-2 flex items-center justify-between gap-2 text-[11px]">
                    <div className="min-w-0">
                      <p className="text-slate-200 font-medium truncate">
                        {place.name}
                        <span className="text-slate-500 font-normal"> · {place.state}</span>
                      </p>
                      <p className="text-[10px] text-slate-500 mt-0.5">
                        {Math.round(place.distanceKm)} km epicentral · Zone {place.seismicZone} · {formatPopulation(place.population)} residents
                      </p>
                    </div>
                    <span
                      className={`inline-flex items-center rounded border px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider flex-shrink-0 ${SHAKING_BAND_STYLES[place.shakingBand]}`}
                    >
                      MMI {place.intensity.toFixed(1)} · {place.intensityLabel.split(' – ')[1] ?? place.intensityLabel}
                    </span>
                  </li>
                ))}
              </ul>
              <p className="text-[10px] text-slate-500 mt-2 leading-relaxed">
                Straight-line epicentral distances. Estimated intensities are planning-grade heuristics, not USGS ShakeMap or IMD observations.
              </p>
            </>
          )}
        </div>

        <div className="pt-1">
          <a
            href={event.url}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full inline-flex items-center justify-center gap-2 py-2 px-3 rounded-lg bg-white/5 hover:bg-white/10 text-xs font-medium text-slate-200 border border-white/10 transition-colors"
          >
            <span>View USGS event page</span>
            <ExternalLink size={12} aria-hidden />
          </a>
        </div>
      </div>
    </section>
  );
};
