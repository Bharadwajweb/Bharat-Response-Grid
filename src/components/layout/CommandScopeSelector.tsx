import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, ChevronRight, MapPin, Search } from 'lucide-react';
import { useAppStore } from '../../store/appStore';
import { INDIA_NATIONAL_SCOPE, JURISDICTION_PRESETS } from '../../data/mockData';
import { getAllDistrictScopes, getAllStateScopes } from '../../data/indiaGeographyMaster';
import type { JurisdictionScope } from '../../types';

const SEARCH_RESULT_LIMIT = 80;

const matchesQuery = (scope: JurisdictionScope, query: string) => {
  const haystack = `${scope.district ?? ''} ${scope.state ?? ''} ${scope.shortLabel}`.toLowerCase();
  return query.split(/\s+/).every((token) => haystack.includes(token));
};

export const CommandScopeSelector: React.FC = () => {
  const { activeJurisdiction, setJurisdiction } = useAppStore();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [expandedState, setExpandedState] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  const stateScopes = useMemo(
    () => [...getAllStateScopes()].sort((a, b) => (a.state || '').localeCompare(b.state || '')),
    []
  );
  const districtsByState = useMemo(() => {
    const grouped = new Map<string, JurisdictionScope[]>();
    for (const scope of getAllDistrictScopes()) {
      const key = scope.state || '';
      if (!grouped.has(key)) grouped.set(key, []);
      grouped.get(key)!.push(scope);
    }
    grouped.forEach((list) => list.sort((a, b) => (a.district || '').localeCompare(b.district || '')));
    return grouped;
  }, []);
  const allDistrictScopes = useMemo(
    () => Array.from(districtsByState.values()).flat(),
    [districtsByState]
  );
  const specialScopes = useMemo(
    () => JURISDICTION_PRESETS.filter((p) => p.level === 'operational_area' || p.level === 'citizen'),
    []
  );
  const districtCount = allDistrictScopes.length;

  const normalizedQuery = query.trim().toLowerCase();
  const searchResults = useMemo(() => {
    if (!normalizedQuery) return { states: [] as JurisdictionScope[], districts: [] as JurisdictionScope[], total: 0 };
    const states = stateScopes.filter((scope) => scope.state?.toLowerCase().includes(normalizedQuery));
    const districts = allDistrictScopes.filter((scope) => matchesQuery(scope, normalizedQuery));
    return { states, districts, total: states.length + districts.length };
  }, [normalizedQuery, stateScopes, allDistrictScopes]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  useEffect(() => {
    if (open) searchRef.current?.focus();
  }, [open]);

  const toggleMenu = () => {
    if (!open) {
      setQuery('');
      setExpandedState(activeJurisdiction.state ?? null);
    }
    setOpen((prev) => !prev);
  };

  const handleSelect = (scope: JurisdictionScope) => {
    setJurisdiction(scope);
    setOpen(false);
    setQuery('');
  };

  const isSelected = (scope: JurisdictionScope) => activeJurisdiction?.id === scope.id;

  const renderScopeRow = (scope: JurisdictionScope, subtitle: string, badge: string) => (
    <button
      key={scope.id}
      type="button"
      onClick={() => handleSelect(scope)}
      className={`w-full text-left px-3 py-2 rounded-lg text-xs transition-colors flex items-center justify-between gap-2 ${
        isSelected(scope)
          ? 'bg-cyan-500/15 text-cyan-200 font-bold border border-cyan-500/30'
          : 'text-slate-300 hover:bg-white/5 border border-transparent'
      }`}
    >
      <div className="min-w-0">
        <p className="leading-tight truncate">{scope.shortLabel}</p>
        <p className="text-[10px] text-slate-500 truncate">{subtitle}</p>
      </div>
      <span className="text-[9px] uppercase px-1.5 py-0.5 rounded bg-white/5 text-slate-400 font-mono flex-shrink-0">
        {badge}
      </span>
    </button>
  );

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        onClick={toggleMenu}
        aria-haspopup="dialog"
        aria-expanded={open}
        className="flex items-center gap-2 px-2.5 py-1 rounded-lg bg-[#0F1E33] hover:bg-[#152843] border border-cyan-500/30 text-xs font-semibold text-cyan-300 transition-colors shadow-sm"
        title="Switch Command Jurisdiction Scope"
      >
        <MapPin size={13} className="text-cyan-400 flex-shrink-0" />
        <span className="tracking-wide uppercase truncate max-w-[150px] sm:max-w-[240px]">
          {activeJurisdiction?.label || 'COMMAND SCOPE: INDIA'}
        </span>
        <ChevronDown size={13} className={`text-cyan-400/80 flex-shrink-0 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Select Command Scope"
          className="absolute left-0 top-full mt-1.5 w-[320px] sm:w-[380px] bg-[#0F1E33] border border-cyan-500/30 rounded-xl shadow-2xl z-50 overflow-hidden flex flex-col"
        >
          <div className="px-3 py-2 bg-[#0A1627] text-[11px] font-bold text-slate-400 uppercase tracking-wider flex items-center justify-between gap-2">
            <span>Select Command Scope</span>
            <span className="text-cyan-400 text-[10px] font-mono normal-case">
              {stateScopes.length} States/UTs · {districtCount} Cities
            </span>
          </div>

          <div className="p-2 border-b border-white/5">
            <div className="relative">
              <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-500 pointer-events-none" />
              <input
                ref={searchRef}
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search any city, district or State/UT..."
                aria-label="Search all Indian cities, districts and States/UTs"
                className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-[#07111F] border border-white/10 text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-cyan-500/50"
              />
            </div>
          </div>

          <div className="max-h-80 overflow-y-auto p-1">
            {normalizedQuery ? (
              <>
                {searchResults.total === 0 && (
                  <p className="px-3 py-6 text-center text-xs text-slate-500">
                    No city, district or State/UT matches “{query.trim()}”.
                  </p>
                )}
                {searchResults.states.length > 0 && (
                  <p className="px-3 pt-2 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    States & Union Territories
                  </p>
                )}
                {searchResults.states.map((scope) =>
                  renderScopeRow(scope, scope.description, scope.level === 'state' ? 'state' : scope.level)
                )}
                {searchResults.districts.length > 0 && (
                  <p className="px-3 pt-2 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    Cities & Districts ({searchResults.districts.length})
                  </p>
                )}
                {searchResults.districts.slice(0, SEARCH_RESULT_LIMIT).map((scope) =>
                  renderScopeRow(scope, `${scope.district}, ${scope.state}`, 'city')
                )}
                {searchResults.districts.length > SEARCH_RESULT_LIMIT && (
                  <p className="px-3 py-2 text-[10px] text-slate-500 text-center">
                    Showing first {SEARCH_RESULT_LIMIT} of {searchResults.districts.length} matches — refine your search to see more.
                  </p>
                )}
              </>
            ) : (
              <>
                {renderScopeRow(
                  INDIA_NATIONAL_SCOPE,
                  `All ${stateScopes.length} States & UTs · ${districtCount} cities`,
                  'national'
                )}

                <p className="px-3 pt-2 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  States & Union Territories ({stateScopes.length})
                </p>
                {stateScopes.map((scope) => {
                  const districts = districtsByState.get(scope.state || '') || [];
                  const expanded = expandedState === scope.state;
                  return (
                    <div key={scope.id}>
                      <div
                        className={`flex items-center rounded-lg transition-colors ${
                          isSelected(scope) ? 'bg-cyan-500/15 border border-cyan-500/30' : 'hover:bg-white/5 border border-transparent'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => handleSelect(scope)}
                          className="flex-1 min-w-0 text-left px-3 py-2 rounded-lg text-xs"
                        >
                          <span className={`block leading-tight truncate ${isSelected(scope) ? 'text-cyan-200 font-bold' : 'text-slate-300'}`}>
                            {scope.shortLabel}
                          </span>
                          <span className="block text-[10px] text-slate-500 truncate">
                            {districts.length} cities · {scope.description}
                          </span>
                        </button>
                        {districts.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setExpandedState(expanded ? null : scope.state || null)}
                            aria-expanded={expanded}
                            aria-label={`${expanded ? 'Hide' : 'Show'} cities in ${scope.state}`}
                            className="p-2 mr-1 rounded text-slate-400 hover:text-cyan-300 hover:bg-white/5 flex-shrink-0"
                          >
                            <ChevronRight size={13} className={`transition-transform ${expanded ? 'rotate-90' : ''}`} />
                          </button>
                        )}
                      </div>
                      {expanded && (
                        <div className="ml-3 pl-2 border-l border-white/10 py-1">
                          {districts.map((districtScope) =>
                            renderScopeRow(districtScope, `${districtScope.district}, ${districtScope.state}`, 'city')
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}

                <p className="px-3 pt-2 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Special Scopes
                </p>
                {specialScopes.map((scope) =>
                  renderScopeRow(scope, scope.description, scope.level === 'operational_area' ? 'ops area' : 'citizen')
                )}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
