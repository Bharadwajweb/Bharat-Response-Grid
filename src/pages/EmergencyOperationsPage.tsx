import React, { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Radio, Target, Users, Clock, CheckCircle2, PlayCircle,
  PauseCircle, XCircle, Plus, MapPin
} from 'lucide-react';
import { MOCK_MISSIONS, MOCK_TEAMS } from '../data/mockData';
import {
  INDIA_NATIONAL_SCOPE,
  buildJurisdictionScope,
  getAllStatesAndUTs,
  getDistrictsForState,
  getStateOrUT,
} from '../data/indiaGeographyMaster';
import { useIncidentStore } from '../store/incidentStore';
import { useAppStore } from '../store/appStore';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { ProgressBar } from '../components/ui/Card';
import { Modal } from '../components/ui/Modal';
import { Input, Select } from '../components/ui/Input';
import { brgSocket } from '../utils/socket';
import type { Mission, MissionStatus, Team } from '../types';

const STATUS_CONFIG: Record<MissionStatus, { label: string; icon: React.ReactNode; color: string; bg: string; }> = {
  planning: { label: 'Planning', icon: <Clock size={12} />, color: 'text-slate-400', bg: 'bg-slate-500/10 border-slate-500/20' },
  active: { label: 'Active', icon: <PlayCircle size={12} />, color: 'text-blue-400', bg: 'bg-blue-500/10 border-blue-500/20' },
  paused: { label: 'Paused', icon: <PauseCircle size={12} />, color: 'text-amber-400', bg: 'bg-amber-500/10 border-amber-500/20' },
  completed: { label: 'Completed', icon: <CheckCircle2 size={12} />, color: 'text-green-400', bg: 'bg-green-500/10 border-green-500/20' },
  aborted: { label: 'Aborted', icon: <XCircle size={12} />, color: 'text-red-400', bg: 'bg-red-500/10 border-red-500/20' },
};

const PRIORITY_CONFIG = {
  critical: 'text-red-400 bg-red-500/10 border-red-500/20',
  high: 'text-orange-400 bg-orange-500/10 border-orange-500/20',
  medium: 'text-yellow-400 bg-yellow-500/10 border-yellow-500/20',
  low: 'text-blue-400 bg-blue-500/10 border-blue-500/20',
};

const normalize = (value?: string | null) => (value || '').trim().toLowerCase();

interface MissionFormState {
  name: string;
  priority: 'critical' | 'high' | 'medium' | 'low';
  incidentId: string;
  eta: string;
  objective: string;
  assignedTeamId: string;
  state: string;
  district: string;
}

export const EmergencyOperationsPage: React.FC = () => {
  const { incidents, getById } = useIncidentStore();
  const { activeJurisdiction, setJurisdiction, currentUser } = useAppStore();
  const [activeTab, setActiveTab] = useState<'missions' | 'teams'>('missions');
  const [missions, setMissions] = useState<Mission[]>(MOCK_MISSIONS);
  const [teams, setTeams] = useState<Team[]>(MOCK_TEAMS);
  const [newMissionModalOpen, setNewMissionModalOpen] = useState(false);

  // ─── All-India Theatre Scope: every State/UT and every city/district ───
  const allStatesAndUTs = useMemo(() => getAllStatesAndUTs(), []);
  const statesInScope = useMemo(() => {
    if (!currentUser?.stateAssigned || currentUser.commandLevel === 'national') return allStatesAndUTs;
    return allStatesAndUTs.filter((state) => normalize(state.name) === normalize(currentUser.stateAssigned));
  }, [allStatesAndUTs, currentUser]);

  const scopeStateInfo = useMemo(
    () => statesInScope.find((state) => normalize(state.name) === normalize(activeJurisdiction.state)),
    [statesInScope, activeJurisdiction.state]
  );
  const districtsInScope = useMemo(() => {
    if (!scopeStateInfo) return [];
    return getDistrictsForState(scopeStateInfo.code).filter(
      (district) =>
        !currentUser?.districtAssigned ||
        currentUser.commandLevel !== 'district' ||
        normalize(district.name) === normalize(currentUser.districtAssigned)
    );
  }, [scopeStateInfo, currentUser]);

  const scopeState = scopeStateInfo?.name ?? null;
  const scopeDistrict =
    scopeState && activeJurisdiction.district ? activeJurisdiction.district : null;

  const handleScopeStateChange = (stateName: string) => {
    if (!stateName) {
      setJurisdiction(INDIA_NATIONAL_SCOPE);
      return;
    }
    setJurisdiction(buildJurisdictionScope({ level: 'state', state: stateName }));
  };

  const handleScopeDistrictChange = (districtName: string) => {
    if (!scopeState) return;
    if (!districtName) {
      setJurisdiction(buildJurisdictionScope({ level: 'state', state: scopeState }));
      return;
    }
    setJurisdiction(buildJurisdictionScope({ level: 'district', state: scopeState, district: districtName }));
  };

  const missionLocation = (mission: Mission) => {
    if (mission.state && mission.district) {
      return { state: mission.state, district: mission.district };
    }
    const incident = getById(mission.incidentId);
    return { state: incident?.location.state, district: incident?.location.district };
  };

  const scopedMissions = missions.filter((mission) => {
    const location = missionLocation(mission);
    if (scopeState && normalize(location.state) !== normalize(scopeState)) return false;
    if (scopeDistrict && normalize(location.district) !== normalize(scopeDistrict)) return false;
    return true;
  });

  const scopedTeams = teams.filter((team) => {
    if (!scopeState) return true;
    if (normalize(team.state) !== normalize(scopeState)) return false;
    if (scopeDistrict) return !team.district || normalize(team.district) === normalize(scopeDistrict);
    return true;
  });

  const buildDefaultMissionForm = (): MissionFormState => {
    const state = scopeState && statesInScope.some((s) => normalize(s.name) === normalize(scopeState))
      ? scopeState
      : (statesInScope[0]?.name ?? 'Tamil Nadu');
    const stateDistricts = getDistrictsForState(state);
    const stateInfo = getStateOrUT(state);
    const district =
      (scopeDistrict && stateDistricts.find((d) => normalize(d.name) === normalize(scopeDistrict))?.name) ||
      stateDistricts.find((d) => normalize(d.name) === normalize(stateInfo?.capital))?.name ||
      stateDistricts[0]?.name ||
      '';
    return {
      name: '',
      priority: 'critical',
      incidentId: incidents[0]?.id || 'INC-2024-001',
      eta: '4 hours',
      objective: '',
      assignedTeamId: scopedTeams[0]?.id || 'TEAM-002',
      state,
      district,
    };
  };

  const [newMissionForm, setNewMissionForm] = useState<MissionFormState>(buildDefaultMissionForm);

  const formDistricts = newMissionForm.state ? getDistrictsForState(newMissionForm.state) : [];

  const openNewMissionModal = () => {
    setNewMissionForm(buildDefaultMissionForm());
    setNewMissionModalOpen(true);
  };

  const activeMissions = scopedMissions.filter((m) => m.status === 'active');
  const deployedTeams = scopedTeams.filter((t) => t.status === 'deployed');
  const availableTeams = scopedTeams.filter((t) => t.status === 'available');
  const scopeLabel = activeJurisdiction.shortLabel || 'ALL INDIA';
  const isFiltered = Boolean(scopeState);

  const handleCreateMission = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMissionForm.name.trim() || !newMissionForm.state || !newMissionForm.district) return;

    const newMsn: Mission = {
      id: `MSN-00${missions.length + 1}`,
      name: newMissionForm.name.trim(),
      priority: newMissionForm.priority,
      status: 'active',
      assignedTeamIds: [newMissionForm.assignedTeamId],
      incidentId: newMissionForm.incidentId,
      state: newMissionForm.state,
      district: newMissionForm.district,
      progress: 10,
      startedAt: new Date().toISOString(),
      eta: newMissionForm.eta || 'Ongoing',
      objective: newMissionForm.objective || 'Provide tactical disaster relief.',
    };

    setMissions([newMsn, ...missions]);

    // Update team status to deployed
    setTeams((prev) =>
      prev.map((t) =>
        t.id === newMissionForm.assignedTeamId
          ? { ...t, status: 'deployed', assignedIncidentId: newMissionForm.incidentId }
          : t
      )
    );

    // Focus the board on the mission's theatre so the newly deployed mission stays visible
    setJurisdiction(
      buildJurisdictionScope({ level: 'district', state: newMissionForm.state, district: newMissionForm.district })
    );

    brgSocket.emit('mission:updated', newMsn);
    setNewMissionForm(buildDefaultMissionForm());
    setNewMissionModalOpen(false);
  };

  const handleUpdateMissionStatus = (missionId: string, newStatus: MissionStatus) => {
    setMissions((prev) =>
      prev.map((m) => (m.id === missionId ? { ...m, status: newStatus } : m))
    );
    brgSocket.emit('mission:updated', { id: missionId, status: newStatus });
  };

  const handleAdvanceMissionProgress = (missionId: string) => {
    setMissions((prev) =>
      prev.map((m) => {
        if (m.id !== missionId) return m;
        const newProgress = Math.min(m.progress + 20, 100);
        const newStatus = newProgress >= 100 ? 'completed' : m.status;
        return { ...m, progress: newProgress, status: newStatus };
      })
    );
  };

  return (
    <div className="flex flex-col min-h-full">
      <div className="px-6 py-5 border-b border-white/6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-bold text-slate-100 flex items-center gap-2">
              <Radio size={20} className="text-blue-400" />
              Emergency Operations
            </h1>
            <p className="text-sm text-slate-500 mt-0.5">
              Command board · Active missions and battalion deployment
            </p>
          </div>
          <Button
            variant="primary"
            size="sm"
            icon={<Plus size={14} />}
            onClick={openNewMissionModal}
          >
            New Mission
          </Button>
        </div>

        {/* Summary Bar */}
        <div className="flex gap-6 mt-4 flex-wrap">
          {[
            { label: 'Active Missions', value: activeMissions.length, color: 'text-blue-400' },
            { label: 'Teams Deployed', value: deployedTeams.length, color: 'text-amber-400' },
            { label: 'Teams Available', value: availableTeams.length, color: 'text-green-400' },
            {
              label: 'Responders On-Mission',
              value: deployedTeams.reduce((sum, t) => sum + t.strength, 0),
              color: 'text-slate-200',
            },
          ].map((item) => (
            <div key={item.label} className="flex flex-col">
              <span className={`text-2xl font-bold tabular-nums ${item.color}`}>{item.value}</span>
              <span className="text-xs text-slate-500 uppercase tracking-wider">{item.label}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="flex-1 p-4 sm:p-6 overflow-auto">
        {/* Theatre Scope — every State/UT and every city/district of India */}
        <div className="mb-4 rounded-xl border border-white/8 bg-[#0D1828] p-3 flex flex-col xl:flex-row xl:items-end justify-between gap-3">
          <div className="flex items-end gap-3 flex-wrap flex-1 min-w-0">
            <div className="flex items-center gap-2 pb-2 pr-1 text-cyan-300">
              <MapPin size={15} className="text-cyan-400 flex-shrink-0" />
              <div className="leading-tight">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Deployment Theatre</p>
                <p className="text-xs font-bold text-cyan-300">{scopeLabel}</p>
              </div>
            </div>
            <div className="w-full sm:w-56">
              <Select
                id="ops-theatre-state"
                label="State / UT"
                options={[
                  { value: '', label: `All India (${statesInScope.length} States & UTs)` },
                  ...statesInScope.map((state) => ({ value: state.name, label: state.name })),
                ]}
                value={scopeState || ''}
                onChange={(e) => handleScopeStateChange(e.target.value)}
              />
            </div>
            <div className="w-full sm:w-60">
              <Select
                id="ops-theatre-city"
                label={`City / District${districtsInScope.length ? ` (${districtsInScope.length})` : ''}`}
                disabled={!scopeStateInfo}
                options={[
                  {
                    value: '',
                    label: scopeStateInfo ? `All cities in ${scopeStateInfo.name}` : 'Select a State/UT first',
                  },
                  ...districtsInScope.map((district) => ({ value: district.name, label: district.name })),
                ]}
                value={
                  scopeDistrict && districtsInScope.some((d) => normalize(d.name) === normalize(scopeDistrict))
                    ? districtsInScope.find((d) => normalize(d.name) === normalize(scopeDistrict))!.name
                    : ''
                }
                onChange={(e) => handleScopeDistrictChange(e.target.value)}
              />
            </div>
            {isFiltered && (
              <Button
                variant="ghost"
                size="sm"
                type="button"
                onClick={() => setJurisdiction(INDIA_NATIONAL_SCOPE)}
                className="mb-0.5 text-xs"
              >
                Reset to All India
              </Button>
            )}
          </div>
          <p className="text-xs text-slate-400 xl:text-right">
            Showing <strong className="text-slate-200">{scopedMissions.length}</strong> of {missions.length} missions ·{' '}
            <strong className="text-slate-200">{scopedTeams.length}</strong> of {teams.length} battalions in{' '}
            <strong className="text-cyan-300">{scopeLabel}</strong>
          </p>
        </div>

        {/* Tab buttons */}
        <div className="flex gap-1 mb-4">
          {(['missions', 'teams'] as const).map((tab) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`px-4 py-1.5 rounded-lg text-sm font-semibold transition-all capitalize ${
                activeTab === tab
                  ? 'bg-blue-500/15 text-blue-400 border border-blue-500/25 shadow-sm'
                  : 'text-slate-500 hover:text-slate-300 hover:bg-white/5'
              }`}
            >
              {tab === 'missions'
                ? `Tactical Missions (${scopedMissions.length})`
                : `Battalions & Teams (${scopedTeams.length})`}
            </button>
          ))}
        </div>

        {activeTab === 'missions' && (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {scopedMissions.length === 0 && (
              <div className="col-span-full rounded-xl border border-dashed border-white/12 bg-[#0D1828]/60 p-8 text-center space-y-3">
                <p className="text-sm font-semibold text-slate-200">
                  No tactical missions in {scopeDistrict || scopeState} yet
                </p>
                <p className="text-xs text-slate-500">
                  Deploy a mission to {scopeDistrict || scopeState} and it will appear on the command board here.
                </p>
                <Button variant="primary" size="sm" icon={<Plus size={14} />} onClick={openNewMissionModal}>
                  Deploy Mission in {scopeDistrict || scopeState}
                </Button>
              </div>
            )}

            {scopedMissions.map((mission, idx) => {
              const statusCfg = STATUS_CONFIG[mission.status];
              const incident = getById(mission.incidentId);
              const assignedTeamsList = teams.filter((t) => mission.assignedTeamIds.includes(t.id));
              const location = missionLocation(mission);

              return (
                <motion.div
                  key={mission.id}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: Math.min(idx * 0.04, 0.2) }}
                  className="bg-[#0D1828] border border-white/8 rounded-xl p-4 space-y-3.5 hover:border-white/15 transition-all shadow-lg"
                >
                  {/* Header */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-bold text-slate-100 leading-snug">{mission.name}</p>
                      <p className="text-xs font-mono text-slate-500 mt-0.5">{mission.id}</p>
                      {location.state && location.district && (
                        <p className="text-[11px] text-slate-400 mt-1 flex items-center gap-1">
                          <MapPin size={11} className="text-cyan-400 flex-shrink-0" />
                          <span className="truncate">{location.district}, {location.state}</span>
                        </p>
                      )}
                    </div>
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded border text-xs font-bold flex-shrink-0 ${statusCfg.bg} ${statusCfg.color}`}
                    >
                      {statusCfg.icon} {statusCfg.label}
                    </span>
                  </div>

                  {/* Priority & Target Incident */}
                  <div className="space-y-1.5 text-xs">
                    <div className="flex items-center gap-2">
                      <Target size={12} className="text-slate-500" />
                      <span className="text-slate-400">Priority:</span>
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${PRIORITY_CONFIG[mission.priority]}`}>
                        {mission.priority}
                      </span>
                    </div>

                    {incident && (
                      <div className="px-2.5 py-1.5 rounded-lg bg-white/4 border border-white/6">
                        <p className="text-[10px] text-slate-500 uppercase tracking-wider">Target Incident</p>
                        <p className="text-xs font-medium text-slate-200 line-clamp-1">{incident.title}</p>
                      </div>
                    )}
                  </div>

                  {/* Progress with interactive step */}
                  <div className="space-y-1.5">
                    <ProgressBar
                      value={mission.progress}
                      label="Objective Execution"
                      showValue
                      size="sm"
                      color={mission.progress >= 100 ? 'green' : mission.progress >= 50 ? 'blue' : 'amber'}
                    />
                    <div className="flex justify-between items-center text-xs text-slate-500">
                      <span>Target ETA: <strong className="text-slate-300">{mission.eta || '—'}</strong></span>
                      {mission.status === 'active' && mission.progress < 100 && (
                        <button
                          onClick={() => handleAdvanceMissionProgress(mission.id)}
                          className="text-[11px] text-blue-400 hover:text-blue-300 font-semibold"
                        >
                          + Advance +20%
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Objective */}
                  <p className="text-xs text-slate-400 leading-relaxed line-clamp-2">
                    {mission.objective}
                  </p>

                  {/* Assigned Teams list */}
                  <div className="pt-2 border-t border-white/5 flex items-center justify-between text-xs">
                    <div className="flex items-center gap-1.5 text-slate-400">
                      <Users size={12} className="text-slate-500" />
                      <span>{assignedTeamsList.length} Units Assigned</span>
                    </div>

                    {/* Quick status actions */}
                    <div className="flex items-center gap-1.5">
                      {mission.status === 'active' ? (
                        <button
                          onClick={() => handleUpdateMissionStatus(mission.id, 'completed')}
                          className="px-2 py-0.5 rounded bg-green-500/15 hover:bg-green-500/25 text-green-400 border border-green-500/30 text-[11px] font-semibold"
                        >
                          Complete
                        </button>
                      ) : (
                        <button
                          onClick={() => handleUpdateMissionStatus(mission.id, 'active')}
                          className="px-2 py-0.5 rounded bg-blue-500/15 hover:bg-blue-500/25 text-blue-400 border border-blue-500/30 text-[11px] font-semibold"
                        >
                          Reactivate
                        </button>
                      )}
                    </div>
                  </div>
                </motion.div>
              );
            })}
          </div>
        )}

        {activeTab === 'teams' && (
          <div className="bg-[#0D1828] border border-white/8 rounded-xl overflow-hidden shadow-xl">
            <table className="data-table min-w-[700px]">
              <thead>
                <tr>
                  <th>Status</th>
                  <th>Battalion / Team</th>
                  <th>Corps Type</th>
                  <th>State Hub</th>
                  <th>Command Level</th>
                  <th>Strength</th>
                  <th>Assigned Task</th>
                  <th>Contact</th>
                </tr>
              </thead>
              <tbody>
                {scopedTeams.length === 0 && (
                  <tr>
                    <td colSpan={8} className="text-center text-xs text-slate-500 py-6">
                      No battalions headquartered in {scopeDistrict || scopeState}.{' '}
                      <button
                        type="button"
                        onClick={() => setJurisdiction(INDIA_NATIONAL_SCOPE)}
                        className="text-cyan-400 hover:text-cyan-300 font-semibold"
                      >
                        Show all India units
                      </button>
                    </td>
                  </tr>
                )}
                {scopedTeams.map((team, idx) => {
                  const incident = team.assignedIncidentId ? getById(team.assignedIncidentId) : null;
                  const statusColors: Record<string, string> = {
                    deployed: 'bg-amber-500',
                    available: 'bg-green-500',
                    standby: 'bg-blue-500',
                    'off-duty': 'bg-slate-600',
                  };
                  return (
                    <motion.tr
                      key={team.id}
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      transition={{ delay: Math.min(idx * 0.02, 0.2) }}
                      className="hover:bg-white/[0.02]"
                    >
                      <td>
                        <div className="flex items-center gap-1.5">
                          <span className={`w-2 h-2 rounded-full ${statusColors[team.status] || 'bg-slate-500'}`} />
                          <span className="text-xs capitalize text-slate-300 font-medium">{team.status}</span>
                        </div>
                      </td>
                      <td>
                        <p className="text-sm font-semibold text-slate-200">{team.name}</p>
                        <p className="text-xs font-mono text-slate-500">{team.id}</p>
                      </td>
                      <td><Badge variant="ghost" size="xs">{team.type}</Badge></td>
                      <td>
                        <span className="text-sm text-slate-300">{team.state}</span>
                        {team.district && (
                          <p className="text-xs text-slate-500">{team.district}</p>
                        )}
                      </td>
                      <td><span className="text-xs text-slate-400 capitalize">{team.commandLevel}</span></td>
                      <td>
                        <span className="text-sm font-semibold text-slate-200 tabular-nums">{team.strength}</span>
                        <span className="text-xs text-slate-500 ml-1">personnel</span>
                      </td>
                      <td>
                        {incident ? (
                          <div>
                            <p className="text-xs text-slate-200 font-medium truncate max-w-40">{incident.title}</p>
                            <p className="text-xs font-mono text-slate-500">{incident.id}</p>
                          </div>
                        ) : (
                          <span className="text-slate-500 text-xs">Unassigned</span>
                        )}
                      </td>
                      <td>
                        <a href={`tel:${team.contactNumber}`} className="text-xs text-blue-400 hover:underline">
                          {team.contactNumber}
                        </a>
                      </td>
                    </motion.tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* New Mission Modal */}
      <Modal
        open={newMissionModalOpen}
        onClose={() => setNewMissionModalOpen(false)}
        title="Deploy New Tactical Mission"
        subtitle="National Disaster Response Coordination Board"
        size="lg"
      >
        <form onSubmit={handleCreateMission} className="space-y-4">
          <Input
            label="Mission Codename"
            required
            placeholder="e.g. Op Cyclone Shield — Sector 4"
            value={newMissionForm.name}
            onChange={(e) => setNewMissionForm({ ...newMissionForm, name: e.target.value })}
          />

          {/* Mission Theatre — all States/UTs and all cities/districts */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Select
              id="mission-state"
              label="Mission State / UT"
              options={statesInScope.map((state) => ({ value: state.name, label: state.name }))}
              value={newMissionForm.state}
              onChange={(e) => {
                const stateName = e.target.value;
                const districts = getDistrictsForState(stateName);
                setNewMissionForm((prev) => ({
                  ...prev,
                  state: stateName,
                  district:
                    districts.find((d) => normalize(d.name) === normalize(prev.district))?.name ||
                    districts.find((d) => normalize(d.name) === normalize(getStateOrUT(stateName)?.capital))?.name ||
                    districts[0]?.name ||
                    '',
                }));
              }}
            />
            <Select
              id="mission-city"
              label={`Mission City / District (${formDistricts.length})`}
              options={formDistricts.map((district) => ({ value: district.name, label: district.name }))}
              value={newMissionForm.district}
              onChange={(e) => setNewMissionForm({ ...newMissionForm, district: e.target.value })}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Select
              label="Operational Priority"
              options={[
                { value: 'critical', label: 'Critical' },
                { value: 'high', label: 'High' },
                { value: 'medium', label: 'Medium' },
                { value: 'low', label: 'Low' },
              ]}
              value={newMissionForm.priority}
              onChange={(e) =>
                setNewMissionForm({ ...newMissionForm, priority: e.target.value as any })
              }
            />

            <Select
              label="Target Incident"
              options={incidents.map((i) => ({
                value: i.id,
                label: `${i.id}: ${i.title.slice(0, 24)}... (${i.location.district})`,
              }))}
              value={newMissionForm.incidentId}
              onChange={(e) => setNewMissionForm({ ...newMissionForm, incidentId: e.target.value })}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Select
              label="Assign Lead Battalion"
              options={teams.map((t) => ({
                value: t.id,
                label: `${t.name} (${t.type}) — ${t.state}`,
              }))}
              value={newMissionForm.assignedTeamId}
              onChange={(e) => setNewMissionForm({ ...newMissionForm, assignedTeamId: e.target.value })}
            />
            <Input
              label="Target Completion ETA"
              placeholder="e.g. 6 hours"
              value={newMissionForm.eta}
              onChange={(e) => setNewMissionForm({ ...newMissionForm, eta: e.target.value })}
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5">
              Mission Objective & Scope
            </label>
            <textarea
              rows={3}
              required
              placeholder="State key directives: Evacuate residents, distribute life jackets, restore power lines..."
              value={newMissionForm.objective}
              onChange={(e) => setNewMissionForm({ ...newMissionForm, objective: e.target.value })}
              className="w-full px-3 py-2 text-sm bg-white/5 border border-white/15 rounded-lg text-slate-100 placeholder-slate-500 focus:outline-none focus:border-blue-500"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-white/10">
            <Button variant="ghost" type="button" onClick={() => setNewMissionModalOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" type="submit">
              Mobilize & Deploy
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
