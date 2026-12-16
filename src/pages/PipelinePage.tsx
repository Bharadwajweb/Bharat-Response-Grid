import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Workflow, ArrowRight, CheckCircle2, Clock, AlertTriangle, Shield,
  Play, Pause, RotateCcw, Sparkles, Terminal, Layers, Database, Cpu,
  Radio, Send, GitBranch, Server, Check, Flame, Waves, Wind, Mountain,
  ChevronRight, Activity, Info, ExternalLink, Download, FileText,
  CheckCircle, BellRing, Smartphone, MapPin, Gauge, ShieldAlert
} from 'lucide-react';
import { Card, GlassCard, Panel, StatCard } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';

// ─── Disaster Pipeline Stages ───
interface PipelineStage {
  id: number;
  title: string;
  subtitle: string;
  agency: string;
  sla: string;
  status: 'completed' | 'in_progress' | 'pending' | 'critical';
  progress: number; // 0 - 100
  inputs: string[];
  actions: string[];
  outputs: string[];
  automatedTrigger: string;
}

const DEFAULT_STAGES: PipelineStage[] = [
  {
    id: 1,
    title: 'Detection & Early Warning Ingestion',
    subtitle: 'Multi-agency real-time telemetry and citizen SOS streams',
    agency: 'IMD / CWC / ISRO Bhuvan / Citizen Mesh',
    sla: '< 60 seconds',
    status: 'completed',
    progress: 100,
    inputs: [
      'IMD Doppler Radar: Wind velocity > 140 km/h detected',
      'CWC River Sensors: Godavari water level +3.4m above danger mark',
      'ISRO Bhuvan SAR Feed: Coastal storm surge vector acquired',
      'Citizen SOS Gateway: 28 reports logged via PWA & WhatsApp'
    ],
    actions: [
      'Automated telemetry ingestion via Kafka pipeline',
      'Spatial clustering & cross-sensor anomaly validation',
      'Initial event packet assembled & tagged with UUID'
    ],
    outputs: ['Verified Threat Vector Matrix', 'Telemetry Confidence Score: 98.6%'],
    automatedTrigger: 'Threshold cross: Wind > 110 km/h or River level > Alert Mark'
  },
  {
    id: 2,
    title: 'AI Triage & Dynamic Geo-Fencing',
    subtitle: 'Automated severity classification & population risk modeling',
    agency: 'BRG AI Engine / SDMA Threat Cell',
    sla: '< 180 seconds',
    status: 'completed',
    progress: 100,
    inputs: [
      'Raw threat vector packet [UUID: BRG-CYC-2026-904]',
      'Census 2024 geospatial demographic layer',
      'Elevation Digital Terrain Model (DTM)'
    ],
    actions: [
      'NLP Deduplication: 28 reports merged to 4 focal clusters',
      'Hydrodynamic flood inundation simulation run',
      'Dynamic evacuation polygon calculated: 32 km coastal zone'
    ],
    outputs: ['Severity: CRITICAL (Grade-IV)', 'Estimated Affected Population: 142,000', 'Impact Horizon: 4.5 Hours'],
    automatedTrigger: 'Severity Classifier Score > 0.85 generates Red Alert'
  },
  {
    id: 3,
    title: 'Command Activation & Mobilization',
    subtitle: 'Incident Command System (ICS) declaration & unit assignment',
    agency: 'National Command / NDRF HQ / District Collector',
    sla: '< 15 minutes',
    status: 'in_progress',
    progress: 75,
    inputs: [
      'Validated Red Alert Protocol #AP-VIZ-008',
      'State Disaster Response Force (SDRF) readiness ledger',
      'NDRF 10th Battalion Deployment Roster'
    ],
    actions: [
      'District Collector assumes Incident Commander (IC) protocol',
      'NDRF 10th Battalion mobilized: 4 Teams (180 personnel)',
      'Common Alerting Protocol (CAP-India) broadcast dispatches',
      'Emergency Operations Center (EOC) Level-3 activated'
    ],
    outputs: ['Command Roster Locked', 'CAP XML Alert Dispatched to Cell Towers', 'Green Corridors Notified'],
    automatedTrigger: 'IC Authorization signature or Auto-escalation upon SLA timeout'
  },
  {
    id: 4,
    title: 'Tactical Deployment & Field Operations',
    subtitle: 'Search & rescue, medical air-drops & perimeter control',
    agency: 'NDRF / Indian Coast Guard / Civil Defence',
    sla: '< 45 minutes',
    status: 'in_progress',
    progress: 40,
    inputs: [
      'Real-time GPS responder beacons',
      'Drone thermal video stream (Squadron Alpha)',
      'Hospital ICU bed availability stream'
    ],
    actions: [
      '4 Inflatable Gemini rescue boats launched in tidal basin',
      'Coast Guard chopper CG-802 positioned for air-lifts',
      'Tactical mesh radio repeater erected at High Point B'
    ],
    outputs: ['34 Rescues completed', 'Zero responder casualties', 'Field triage clinic active'],
    automatedTrigger: 'Field commander GPS beacon sync with EOC Map Grid'
  },
  {
    id: 5,
    title: 'Evacuation Corridors & Relief Management',
    subtitle: 'Safe route routing, relief camp supply chain & citizen tracking',
    agency: 'Civil Supplies / Red Cross / Health Dept',
    sla: 'Continuous Active',
    status: 'pending',
    progress: 15,
    inputs: [
      'Live road waterlogging sensor feed',
      '12 Dedicated cyclone shelter statuses',
      'Relief ration inventories (Rice, Water, Med kits)'
    ],
    actions: [
      'Safe route dynamic navigation broadcasted to citizen portal',
      'Shelter #3 & #7 opened: Capacity 8,500 citizens',
      '4,000 Food packets & 10,000L potable water in transit'
    ],
    outputs: ['14,800 Citizens safely sheltered', 'Water purification station online'],
    automatedTrigger: 'Shelter capacity reaches 80% triggers secondary shelter alert'
  },
  {
    id: 6,
    title: 'Stabilization & After-Action Review (AAR)',
    subtitle: 'Damage audit, post-incident analytics & recovery pipeline',
    agency: 'NDMA Evaluation Cell / State Finance Dept',
    sla: '< 48 hours post-clearance',
    status: 'pending',
    progress: 0,
    inputs: [
      'Satellite post-disaster optical imagery',
      'Drone orthomosaic infrastructure scans',
      'Responder telemetry logs & audit timestamps'
    ],
    actions: [
      'Automated building damage classification via AI vision',
      'Compensation disbursement claim validation queue',
      'Incident Command debrief & playbook effectiveness scoring'
    ],
    outputs: ['Full GIS Audit Report (PDF)', 'Playbook Optimization Recommendations'],
    automatedTrigger: 'Weather warning cleared + Incident Commander debrief sign-off'
  }
];

// ─── Scenario Options ───
const SCENARIOS = [
  {
    id: 'cyclone',
    name: 'Cyclone Vardah Surge',
    location: 'Andhra Pradesh & Odisha Coast',
    type: 'Cyclone',
    severity: 'CRITICAL',
    icon: Wind,
    color: 'text-cyan-400',
    description: 'Category-4 severe cyclonic storm approaching Machilipatnam coast with storm surge of 3.2m.'
  },
  {
    id: 'flood',
    name: 'Brahmaputra Flash Floods',
    location: 'Kaziranga & Barpeta, Assam',
    type: 'Flood',
    severity: 'HIGH',
    icon: Waves,
    color: 'text-blue-400',
    description: 'Catastrophic river breach overflowing downstream embankment into 18 rural clusters.'
  },
  {
    id: 'landslide',
    name: 'Wayanad Hill Slope Debris Flow',
    location: 'Meppadi & Chooralmala, Kerala',
    type: 'Landslide',
    severity: 'CRITICAL',
    icon: Mountain,
    color: 'text-amber-400',
    description: 'Intense 24h cloudburst triggering mass soil liquefaction across 4 tea estate valleys.'
  }
];

export const PipelinePage: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'lifecycle' | 'architecture' | 'devops' | 'guide'>('lifecycle');
  const [selectedScenario, setSelectedScenario] = useState('cyclone');
  const [stages, setStages] = useState<PipelineStage[]>(DEFAULT_STAGES);
  const [isRunning, setIsRunning] = useState(false);
  const [activeStageId, setActiveStageId] = useState(3);
  const [logs, setLogs] = useState<string[]>([
    'SYSTEM: Initialized Bharat Response Grid Incident Engine v2.4',
    'IMD-RADAR: Doppler wind anomaly validated at Lat 16.18, Lon 81.13',
    'AI-TRIAGE: Geospatial hazard buffer generated (32km radius)',
    'COMMAND: NDMA Crisis Room broadcasted alert to AP-SDMA EOC',
    'TELECOM: CAP-India cell broadcast push queued for 8 BTS towers',
    'NDRF: 10th Battalion Alpha Company convoy en route (ETA 18 min)'
  ]);

  // Automated pipeline simulator timer
  useEffect(() => {
    let interval: any;
    if (isRunning) {
      interval = setInterval(() => {
        setStages((prev) => {
          const updated = [...prev];
          const current = updated.find((s) => s.id === activeStageId);
          if (current) {
            if (current.progress < 100) {
              current.progress = Math.min(100, current.progress + 15);
              if (current.progress === 100) {
                current.status = 'completed';
                setLogs((prevLogs) => [
                  `PIPELINE: Stage ${current.id} [${current.title}] COMPLETED successfully.`,
                  ...prevLogs
                ]);
                if (activeStageId < 6) {
                  setActiveStageId((id) => id + 1);
                  const next = updated.find((s) => s.id === activeStageId + 1);
                  if (next) {
                    next.status = 'in_progress';
                    next.progress = 10;
                    setLogs((prevLogs) => [
                      `DISPATCH: Activating Stage ${next.id} [${next.title}] — Lead: ${next.agency}`,
                      ...prevLogs
                    ]);
                  }
                } else {
                  setIsRunning(false);
                  setLogs((prevLogs) => [
                    'SUCCESS: Full Incident Response Lifecycle completed. AAR Audit Ready.',
                    ...prevLogs
                  ]);
                }
              }
            }
          }
          return updated;
        });
      }, 1400);
    }
    return () => clearInterval(interval);
  }, [isRunning, activeStageId]);

  const handleAdvanceStep = () => {
    setStages((prev) => {
      const updated = [...prev];
      const current = updated.find((s) => s.id === activeStageId);
      if (current) {
        current.progress = 100;
        current.status = 'completed';
        setLogs((prevLogs) => [
          `MANUAL ADVANCE: Completed Stage ${current.id} [${current.title}]`,
          ...prevLogs
        ]);
        if (activeStageId < 6) {
          const next = updated.find((s) => s.id === activeStageId + 1);
          if (next) {
            next.status = 'in_progress';
            next.progress = 25;
            setActiveStageId(activeStageId + 1);
            setLogs((prevLogs) => [
              `MANUAL ADVANCE: Triggered Stage ${next.id} [${next.title}]`,
              ...prevLogs
            ]);
          }
        }
      }
      return updated;
    });
  };

  const handleReset = () => {
    setIsRunning(false);
    setActiveStageId(1);
    setStages(DEFAULT_STAGES.map((s, idx) => ({
      ...s,
      status: idx === 0 ? 'in_progress' : 'pending',
      progress: idx === 0 ? 30 : 0
    })));
    setLogs([
      'SYSTEM: Pipeline reset to Stage 1 for clean incident execution.',
      'SENSORS: Standing by for new telemetry triggers...'
    ]);
  };

  const handleInjectEmergency = () => {
    const alerts = [
      'URGENT ALERT: Secondary levee breach detected in Sector-4! Additional 2 rescue boats routed.',
      'TELECOM OUTAGE: Cellular tower #14 offline. Activating BLE LoRaWAN mesh relay nodes.',
      'MEDICAL PRIORITY: Field clinic reports shortage of Type-O blood. Drone emergency flight dispatched.',
      'POWER GRID: 33kV Substation inundated. Emergency diesel gensets mobilized to District Hospital.'
    ];
    const picked = alerts[Math.floor(Math.random() * alerts.length)];
    setLogs((prev) => [picked, ...prev]);
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6 max-w-7xl mx-auto">
      {/* ─── Page Header with Glass Finish ─── */}
      <div className="relative overflow-hidden rounded-2xl p-6 sm:p-8 bg-gradient-to-r from-blue-950/40 via-[#0D1828]/80 to-cyan-950/30 backdrop-blur-xl border border-white/10 shadow-2xl">
        {/* Iridescent light reflections */}
        <div className="absolute top-0 inset-x-0 h-px bg-gradient-to-r from-transparent via-cyan-400/30 to-transparent" />
        <div className="absolute -right-20 -bottom-20 w-80 h-80 bg-blue-500/10 rounded-full blur-3xl pointer-events-none" />

        <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6 relative z-10">
          <div className="space-y-2">
            <div className="flex items-center gap-3">
              <span className="px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider bg-blue-500/15 text-blue-400 border border-blue-500/30 flex items-center gap-1.5 shadow-sm shadow-blue-500/20">
                <Workflow size={13} className="text-blue-400" />
                NDMA / ICS Response Lifecycle
              </span>
              <span className="px-2.5 py-0.5 rounded text-xs font-semibold bg-emerald-500/15 text-emerald-400 border border-emerald-500/25 flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping" />
                Live Engine Active
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
              Incident Response & Operational Pipeline
            </h1>
            <p className="text-sm text-slate-300 max-w-2xl leading-relaxed">
              Real-time multi-agency coordination pipeline for Bharat Response Grid. Seamlessly translates raw sensory alerts into verified triage, battalion mobilization, safe evacuations, and post-action restitution.
            </p>
          </div>

          {/* Quick Stats in Glass Badge */}
          <div className="flex items-center gap-3 bg-white/[0.04] backdrop-blur-md border border-white/10 rounded-xl p-3.5 shadow-inner">
            <div className="px-3 py-1 text-center border-r border-white/10">
              <p className="text-2xl font-black text-cyan-400 font-mono-data">6</p>
              <p className="text-[10px] text-slate-400 uppercase tracking-widest font-semibold">Stages</p>
            </div>
            <div className="px-3 py-1 text-center border-r border-white/10">
              <p className="text-2xl font-black text-emerald-400 font-mono-data">99.4%</p>
              <p className="text-[10px] text-slate-400 uppercase tracking-widest font-semibold">SLA Adherence</p>
            </div>
            <div className="px-3 py-1 text-center">
              <p className="text-2xl font-black text-amber-400 font-mono-data">&lt; 3m</p>
              <p className="text-[10px] text-slate-400 uppercase tracking-widest font-semibold">Avg Triage</p>
            </div>
          </div>
        </div>

        {/* ─── Navigation Tabs ─── */}
        <div className="flex items-center gap-2 mt-6 pt-5 border-t border-white/10 overflow-x-auto pb-1">
          <button
            onClick={() => setActiveTab('lifecycle')}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold uppercase tracking-wider transition-all duration-200 ${
              activeTab === 'lifecycle'
                ? 'bg-blue-600/30 text-white border border-blue-400/40 shadow-lg shadow-blue-500/20 backdrop-blur-md'
                : 'text-slate-400 hover:text-slate-200 hover:bg-white/5 border border-transparent'
            }`}
          >
            <Activity size={14} className={activeTab === 'lifecycle' ? 'text-blue-400' : ''} />
            Live Response Pipeline
          </button>
          <button
            onClick={() => setActiveTab('architecture')}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold uppercase tracking-wider transition-all duration-200 ${
              activeTab === 'architecture'
                ? 'bg-blue-600/30 text-white border border-blue-400/40 shadow-lg shadow-blue-500/20 backdrop-blur-md'
                : 'text-slate-400 hover:text-slate-200 hover:bg-white/5 border border-transparent'
            }`}
          >
            <Cpu size={14} className={activeTab === 'architecture' ? 'text-blue-400' : ''} />
            System & Data Pipeline
          </button>
          <button
            onClick={() => setActiveTab('devops')}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold uppercase tracking-wider transition-all duration-200 ${
              activeTab === 'devops'
                ? 'bg-blue-600/30 text-white border border-blue-400/40 shadow-lg shadow-blue-500/20 backdrop-blur-md'
                : 'text-slate-400 hover:text-slate-200 hover:bg-white/5 border border-transparent'
            }`}
          >
            <GitBranch size={14} className={activeTab === 'devops' ? 'text-blue-400' : ''} />
            CI/CD & DevOps Pipeline
          </button>
          <button
            onClick={() => setActiveTab('guide')}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold uppercase tracking-wider transition-all duration-200 ${
              activeTab === 'guide'
                ? 'bg-amber-600/30 text-amber-200 border border-amber-400/40 shadow-lg shadow-amber-500/20 backdrop-blur-md'
                : 'text-slate-400 hover:text-slate-200 hover:bg-white/5 border border-transparent'
            }`}
          >
            <Sparkles size={14} className={activeTab === 'guide' ? 'text-amber-400' : ''} />
            Next Steps & Project Roadmap
          </button>
        </div>
      </div>

      {/* ─── TAB 1: Live Response Pipeline (Incident Lifecycle) ─── */}
      {activeTab === 'lifecycle' && (
        <div className="space-y-6">
          {/* Controls & Scenario Picker Bar */}
          <div className="glass-panel rounded-xl p-4 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
            {/* Scenario Picker */}
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-bold text-slate-400 uppercase tracking-widest mr-1">
                Active Scenario:
              </span>
              {SCENARIOS.map((sc) => {
                const Icon = sc.icon;
                const active = selectedScenario === sc.id;
                return (
                  <button
                    key={sc.id}
                    onClick={() => setSelectedScenario(sc.id)}
                    className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                      active
                        ? 'bg-white/10 text-white border border-white/20 shadow-md'
                        : 'text-slate-400 hover:text-slate-200 hover:bg-white/5 border border-transparent'
                    }`}
                  >
                    <Icon size={14} className={sc.color} />
                    {sc.name}
                  </button>
                );
              })}
            </div>

            {/* Pipeline Action Controls */}
            <div className="flex items-center gap-2 w-full md:w-auto justify-end">
              <button
                onClick={() => setIsRunning(!isRunning)}
                className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold uppercase tracking-wider transition-all ${
                  isRunning
                    ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30 hover:bg-amber-500/30'
                    : 'bg-emerald-600/30 text-emerald-300 border border-emerald-500/40 hover:bg-emerald-600/40 shadow-lg shadow-emerald-500/10'
                }`}
              >
                {isRunning ? <Pause size={14} /> : <Play size={14} />}
                {isRunning ? 'Pause Engine' : 'Auto-Run Engine'}
              </button>

              <button
                onClick={handleAdvanceStep}
                className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-white/5 text-slate-200 hover:bg-white/10 border border-white/10 transition-all"
                title="Advance to next stage"
              >
                <ArrowRight size={14} />
                Next Stage
              </button>

              <button
                onClick={handleInjectEmergency}
                className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-red-500/15 text-red-300 hover:bg-red-500/25 border border-red-500/30 transition-all"
                title="Inject sudden tactical hurdle"
              >
                <AlertTriangle size={14} />
                Inject Event
              </button>

              <button
                onClick={handleReset}
                className="p-2 rounded-lg bg-white/5 text-slate-400 hover:text-slate-200 hover:bg-white/10 border border-white/10 transition-all"
                title="Reset Pipeline"
              >
                <RotateCcw size={14} />
              </button>
            </div>
          </div>

          {/* ─── Visual Pipeline Flow Track ─── */}
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
            {stages.map((st) => {
              const isCurrent = st.id === activeStageId;
              const isDone = st.status === 'completed';

              return (
                <div
                  key={st.id}
                  onClick={() => setActiveStageId(st.id)}
                  className={`cursor-pointer rounded-xl p-3.5 transition-all relative overflow-hidden backdrop-blur-md border ${
                    isCurrent
                      ? 'bg-blue-600/20 border-blue-400/50 shadow-xl shadow-blue-500/15 scale-[1.02]'
                      : isDone
                      ? 'bg-emerald-950/15 border-emerald-500/25 hover:border-emerald-500/40'
                      : 'bg-[#0D1828]/50 border-white/5 hover:border-white/15 opacity-70 hover:opacity-100'
                  }`}
                >
                  {/* Top highlight bar */}
                  <div
                    className={`absolute top-0 inset-x-0 h-1 ${
                      isDone
                        ? 'bg-emerald-500'
                        : isCurrent
                        ? 'bg-gradient-to-r from-blue-500 to-cyan-400 animate-pulse'
                        : 'bg-white/10'
                    }`}
                  />

                  <div className="flex items-center justify-between mb-2">
                    <span className="text-[11px] font-mono-data font-bold text-slate-400">
                      0{st.id}
                    </span>
                    {isDone ? (
                      <CheckCircle2 size={15} className="text-emerald-400" />
                    ) : isCurrent ? (
                      <span className="w-2 h-2 rounded-full bg-cyan-400 animate-ping" />
                    ) : (
                      <Clock size={13} className="text-slate-500" />
                    )}
                  </div>

                  <h4 className="text-xs font-bold text-white line-clamp-1">
                    {st.title.split(' ')[0]} {st.title.split(' ')[1]}
                  </h4>
                  <p className="text-[10px] text-slate-400 truncate mt-0.5">
                    {st.agency.split('/')[0]}
                  </p>

                  {/* Progress bar */}
                  <div className="w-full bg-white/10 h-1.5 rounded-full mt-3 overflow-hidden">
                    <div
                      className={`h-full transition-all duration-300 ${
                        isDone ? 'bg-emerald-400' : 'bg-cyan-400'
                      }`}
                      style={{ width: `${st.progress}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          {/* ─── Active Stage Deep-Dive Card (Glass Finish) ─── */}
          {(() => {
            const currentStage = stages.find((s) => s.id === activeStageId) || stages[0];
            return (
              <div className="glass-card-elevated rounded-2xl p-6 relative overflow-hidden border border-white/15">
                <div className="absolute top-0 right-0 w-96 h-96 bg-blue-500/5 rounded-full blur-3xl pointer-events-none" />

                <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 pb-6 border-b border-white/10">
                  <div className="space-y-1">
                    <div className="flex items-center gap-3">
                      <span className="px-2.5 py-0.5 rounded text-xs font-black font-mono-data bg-blue-500/20 text-blue-300 border border-blue-500/30">
                        STAGE 0{currentStage.id} OF 06
                      </span>
                      <span className="text-xs font-semibold text-slate-400 flex items-center gap-1.5">
                        <Clock size={12} className="text-cyan-400" />
                        SLA Target: <strong className="text-slate-200">{currentStage.sla}</strong>
                      </span>
                    </div>
                    <h2 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
                      {currentStage.title}
                    </h2>
                    <p className="text-sm text-slate-300">{currentStage.subtitle}</p>
                  </div>

                  <div className="flex items-center gap-3 bg-white/[0.04] p-3 rounded-xl border border-white/10">
                    <div className="text-right">
                      <p className="text-[10px] text-slate-400 uppercase tracking-widest font-semibold">Stage Progress</p>
                      <p className="text-xl font-bold text-cyan-400 font-mono-data">{currentStage.progress}%</p>
                    </div>
                    <div className="w-12 h-12 rounded-xl bg-cyan-500/10 border border-cyan-500/30 flex items-center justify-center text-cyan-400">
                      <Workflow size={22} />
                    </div>
                  </div>
                </div>

                {/* 3-Column Glass Data Flow: Inputs -> Execution Playbook -> Outputs */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6 pt-6">
                  {/* Column 1: Inputs */}
                  <div className="space-y-3">
                    <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-cyan-400">
                      <Database size={14} />
                      Raw Ingestion & Inputs
                    </div>
                    <div className="space-y-2">
                      {currentStage.inputs.map((inp, idx) => (
                        <div
                          key={idx}
                          className="p-3 rounded-xl bg-white/[0.03] border border-white/8 text-xs text-slate-300 leading-relaxed flex items-start gap-2"
                        >
                          <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 mt-1.5 flex-shrink-0" />
                          <span>{inp}</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Column 2: Tactical Actions */}
                  <div className="space-y-3">
                    <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-blue-400">
                      <Cpu size={14} />
                      Playbook Execution & Actions
                    </div>
                    <div className="space-y-2">
                      {currentStage.actions.map((act, idx) => (
                        <div
                          key={idx}
                          className="p-3 rounded-xl bg-blue-500/[0.05] border border-blue-500/15 text-xs text-slate-200 leading-relaxed flex items-start gap-2"
                        >
                          <Check size={14} className="text-blue-400 mt-0.5 flex-shrink-0" />
                          <span>{act}</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Column 3: Outputs & Triggers */}
                  <div className="space-y-3">
                    <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-emerald-400">
                      <CheckCircle2 size={14} />
                      Outputs & Automated Triggers
                    </div>
                    <div className="space-y-2">
                      {currentStage.outputs.map((out, idx) => (
                        <div
                          key={idx}
                          className="p-3 rounded-xl bg-emerald-500/[0.05] border border-emerald-500/15 text-xs text-emerald-200 leading-relaxed font-medium flex items-start gap-2"
                        >
                          <Sparkles size={14} className="text-emerald-400 mt-0.5 flex-shrink-0" />
                          <span>{out}</span>
                        </div>
                      ))}

                      {/* Automated Next-Stage Trigger */}
                      <div className="p-3 rounded-xl bg-amber-500/[0.06] border border-amber-500/20 text-xs text-amber-200/90 leading-relaxed">
                        <span className="font-bold text-amber-300 block mb-0.5">Automated Gate Trigger:</span>
                        {currentStage.automatedTrigger}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            );
          })()}

          {/* ─── Live Event Stream (Console Terminal) ─── */}
          <div className="glass-panel rounded-2xl p-5 border border-white/10 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-300">
                <Terminal size={14} className="text-cyan-400" />
                Live Pipeline Event Stream (Kafka / WebSockets)
              </div>
              <span className="text-[10px] text-slate-400 font-mono-data">
                TOPIC: <span className="text-cyan-300">brg.incident.telemetry.stream</span>
              </span>
            </div>

            <div className="h-40 overflow-y-auto font-mono-data text-xs space-y-1.5 p-3 rounded-xl bg-black/40 border border-white/5 text-slate-300 scrollbar-thin">
              {logs.map((lg, idx) => (
                <div key={idx} className="flex items-start gap-2">
                  <span className="text-slate-600 select-none">&gt;</span>
                  <span
                    className={
                      lg.includes('URGENT') || lg.includes('ALERT')
                        ? 'text-red-400 font-bold'
                        : lg.includes('COMPLETED') || lg.includes('SUCCESS')
                        ? 'text-emerald-400'
                        : lg.includes('DISPATCH') || lg.includes('COMMAND')
                        ? 'text-cyan-300'
                        : 'text-slate-300'
                    }
                  >
                    {lg}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ─── TAB 2: System & Data Architecture Pipeline ─── */}
      {activeTab === 'architecture' && (
        <div className="space-y-6">
          <div className="glass-panel rounded-2xl p-6 border border-white/10 space-y-6">
            <div>
              <h2 className="text-xl font-bold text-white">
                Technical Data Pipeline Architecture
              </h2>
              <p className="text-sm text-slate-300 mt-1">
                How telemetry, satellite feeds, citizen reports, and emergency dispatches flow end-to-end through the Bharat Response Grid infrastructure.
              </p>
            </div>

            {/* Architecture Node Flow Diagram */}
            <div className="grid grid-cols-1 md:grid-cols-5 gap-4 relative">
              {/* Node 1: Ingestion */}
              <div className="glass-card rounded-xl p-4 border border-cyan-500/30 flex flex-col justify-between">
                <div>
                  <div className="w-8 h-8 rounded-lg bg-cyan-500/20 text-cyan-300 flex items-center justify-center font-bold mb-3">
                    01
                  </div>
                  <h3 className="text-sm font-bold text-white">Ingestion Layer</h3>
                  <p className="text-xs text-slate-400 mt-1">Edge telemetry, radars, and citizen portals</p>
                  <ul className="text-[11px] text-slate-300 space-y-1 mt-3">
                    <li>• IMD Doppler Radar API</li>
                    <li>• CWC River Gauge IoT</li>
                    <li>• ISRO Bhuvan WMS</li>
                    <li>• Citizen SOS (PWA/SMS)</li>
                  </ul>
                </div>
                <div className="mt-4 pt-3 border-t border-white/10 text-[10px] text-cyan-400 font-mono-data">
                  Protocol: MQTT / REST / Webhook
                </div>
              </div>

              {/* Node 2: Message Broker */}
              <div className="glass-card rounded-xl p-4 border border-blue-500/30 flex flex-col justify-between">
                <div>
                  <div className="w-8 h-8 rounded-lg bg-blue-500/20 text-blue-300 flex items-center justify-center font-bold mb-3">
                    02
                  </div>
                  <h3 className="text-sm font-bold text-white">Event Streaming</h3>
                  <p className="text-xs text-slate-400 mt-1">Fault-tolerant distributed stream queue</p>
                  <ul className="text-[11px] text-slate-300 space-y-1 mt-3">
                    <li>• Apache Kafka cluster</li>
                    <li>• State & District partitioning</li>
                    <li>• Zero message drop SLA</li>
                    <li>• 150k msgs/sec capacity</li>
                  </ul>
                </div>
                <div className="mt-4 pt-3 border-t border-white/10 text-[10px] text-blue-400 font-mono-data">
                  Queue: Apache Kafka / Redis Streams
                </div>
              </div>

              {/* Node 3: AI Processing */}
              <div className="glass-card rounded-xl p-4 border border-indigo-500/30 flex flex-col justify-between">
                <div>
                  <div className="w-8 h-8 rounded-lg bg-indigo-500/20 text-indigo-300 flex items-center justify-center font-bold mb-3">
                    03
                  </div>
                  <h3 className="text-sm font-bold text-white">AI/ML Core</h3>
                  <p className="text-xs text-slate-400 mt-1">Predictive flood & severity classification</p>
                  <ul className="text-[11px] text-slate-300 space-y-1 mt-3">
                    <li>• Flood Inundation Model</li>
                    <li>• NLP SOS Deduplication</li>
                    <li>• Geo-fencing & Buffer calculation</li>
                    <li>• Triage Risk Scoring</li>
                  </ul>
                </div>
                <div className="mt-4 pt-3 border-t border-white/10 text-[10px] text-indigo-400 font-mono-data">
                  Engine: Python FastAPI / PyTorch
                </div>
              </div>

              {/* Node 4: Storage */}
              <div className="glass-card rounded-xl p-4 border border-purple-500/30 flex flex-col justify-between">
                <div>
                  <div className="w-8 h-8 rounded-lg bg-purple-500/20 text-purple-300 flex items-center justify-center font-bold mb-3">
                    04
                  </div>
                  <h3 className="text-sm font-bold text-white">Geospatial DB</h3>
                  <p className="text-xs text-slate-400 mt-1">Spatial indexes & state persistence</p>
                  <ul className="text-[11px] text-slate-300 space-y-1 mt-3">
                    <li>• PostgreSQL 16 + PostGIS</li>
                    <li>• TimescaleDB for telemetry</li>
                    <li>• Spatial polygon queries</li>
                    <li>• MinIO for satellite rasters</li>
                  </ul>
                </div>
                <div className="mt-4 pt-3 border-t border-white/10 text-[10px] text-purple-400 font-mono-data">
                  Storage: PostGIS / TimescaleDB
                </div>
              </div>

              {/* Node 5: Dissemination */}
              <div className="glass-card rounded-xl p-4 border border-emerald-500/30 flex flex-col justify-between">
                <div>
                  <div className="w-8 h-8 rounded-lg bg-emerald-500/20 text-emerald-300 flex items-center justify-center font-bold mb-3">
                    05
                  </div>
                  <h3 className="text-sm font-bold text-white">Command Mesh</h3>
                  <p className="text-xs text-slate-400 mt-1">EOC dashboard & mobile responder sync</p>
                  <ul className="text-[11px] text-slate-300 space-y-1 mt-3">
                    <li>• WebSockets live updates</li>
                    <li>• CAP Cell Broadcast XML</li>
                    <li>• NDRF Commander PWA</li>
                    <li>• Offline-first mesh sync</li>
                  </ul>
                </div>
                <div className="mt-4 pt-3 border-t border-white/10 text-[10px] text-emerald-400 font-mono-data">
                  Client: React 19 + Leaflet GIS
                </div>
              </div>
            </div>

            {/* In-depth Details Box */}
            <div className="p-4 rounded-xl bg-white/[0.03] border border-white/10 space-y-2">
              <h4 className="text-xs font-bold text-white uppercase tracking-wider flex items-center gap-2">
                <Shield size={14} className="text-cyan-400" />
                Resilience & High Availability (HA) Standard
              </h4>
              <p className="text-xs text-slate-300 leading-relaxed">
                During cyclone and earthquake incidents, terrestrial fiber cables often sever. Bharat Response Grid utilizes an Active-Active deployment across two geographically isolated MeitY-certified data center zones (NIC Delhi and STPI Hyderabad) with automated failover in &lt; 4.2 seconds and satellite uplink backup.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* ─── TAB 3: CI/CD & DevOps Pipeline ─── */}
      {activeTab === 'devops' && (
        <div className="space-y-6">
          <div className="glass-panel rounded-2xl p-6 border border-white/10 space-y-6">
            <div>
              <h2 className="text-xl font-bold text-white">
                Software Engineering & DevOps Pipeline
              </h2>
              <p className="text-sm text-slate-300 mt-1">
                Automated continuous integration and zero-downtime deployment pipeline powering Bharat Response Grid.
              </p>
            </div>

            {/* Pipeline Stage Cards */}
            <div className="space-y-3">
              {[
                {
                  phase: 'Stage 1: Lint & Strict TypeCheck',
                  tool: 'oxlint + tsc',
                  desc: 'High-speed AST linting and TypeScript compile validation ensures zero type leaks in mission-critical alert models.',
                  status: 'Passing',
                  duration: '1.2s'
                },
                {
                  phase: 'Stage 2: Playbook Simulation Tests',
                  tool: 'Vitest + Playwright',
                  desc: 'Simulates 50,000 concurrent mock citizen SOS signals and verifies that triage SLAs trigger within sub-second thresholds.',
                  status: 'Passing',
                  duration: '8.4s'
                },
                {
                  phase: 'Stage 3: Production Build & Tree-shaking',
                  tool: 'Vite 8 + Rolldown Engine',
                  desc: 'Compiles optimized bundles, splits Leaflet map chunks, and enforces gzip budget under 350kB for 2G network resilience.',
                  status: 'Passing',
                  duration: '14.8s'
                },
                {
                  phase: 'Stage 4: Containerization & Security Scan',
                  tool: 'Docker Alpine + Trivy CVE Scanner',
                  desc: 'Multi-stage Docker builds generate distroless minimal containers with zero critical vulnerabilities.',
                  status: 'Passing',
                  duration: '22.1s'
                },
                {
                  phase: 'Stage 5: Multi-Region Kubernetes Rollout',
                  tool: 'ArgoCD + Helm',
                  desc: 'Canary deployment to National EOC clusters with automatic health check rollback upon error rate spike.',
                  status: 'Passing',
                  duration: '45.0s'
                }
              ].map((step, idx) => (
                <div
                  key={idx}
                  className="glass-card rounded-xl p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border border-white/10"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 flex items-center justify-center flex-shrink-0 font-bold">
                      ✓
                    </div>
                    <div>
                      <h4 className="text-sm font-bold text-white flex items-center gap-2">
                        {step.phase}
                        <span className="text-[10px] font-mono-data px-2 py-0.5 rounded bg-white/10 text-cyan-300">
                          {step.tool}
                        </span>
                      </h4>
                      <p className="text-xs text-slate-400 mt-0.5">{step.desc}</p>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 text-xs font-mono-data flex-shrink-0">
                    <span className="px-2 py-1 rounded bg-emerald-500/15 text-emerald-400 border border-emerald-500/25">
                      {step.status}
                    </span>
                    <span className="text-slate-500">{step.duration}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ─── TAB 4: Project Guide, How-To & Next Steps Roadmap ─── */}
      {activeTab === 'guide' && (
        <div className="space-y-6">
          {/* Section: How to execute and present this project */}
          <div className="glass-panel rounded-2xl p-6 sm:p-8 border border-white/10 space-y-6">
            <div className="flex items-center gap-3 pb-4 border-b border-white/10">
              <div className="p-3 rounded-xl bg-amber-500/15 text-amber-400 border border-amber-500/30">
                <Sparkles size={22} />
              </div>
              <div>
                <h2 className="text-xl sm:text-2xl font-bold text-white">
                  Master Blueprint: How to Build & Scale Your Incident Response Project
                </h2>
                <p className="text-sm text-slate-300">
                  Comprehensive roadmap to take Bharat Response Grid from a prototype to a national-scale government submission.
                </p>
              </div>
            </div>

            {/* 3 Core Pillars */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              <div className="p-5 rounded-xl bg-white/[0.03] border border-white/10 space-y-3">
                <div className="flex items-center gap-2 text-cyan-400 font-bold text-sm">
                  <ShieldAlert size={18} />
                  1. The Incident Command System (ICS)
                </div>
                <p className="text-xs text-slate-300 leading-relaxed">
                  In real disaster management, the <strong>Incident Command System (ICS)</strong> mandated by NDMA governs who makes decisions:
                </p>
                <ul className="text-xs text-slate-400 space-y-1.5 list-disc pl-4">
                  <li><strong>Incident Commander (IC):</strong> Typically the District Magistrate / Collector.</li>
                  <li><strong>Operations Section:</strong> Directs NDRF, Fire & Police QRT on the ground.</li>
                  <li><strong>Logistics Section:</strong> Manages shelters, diesel generators, rations, and medical inventory.</li>
                  <li><strong>Planning Section:</strong> Collects weather telemetry, forecasts inundation, and tracks casualty rates.</li>
                </ul>
              </div>

              <div className="p-5 rounded-xl bg-white/[0.03] border border-white/10 space-y-3">
                <div className="flex items-center gap-2 text-emerald-400 font-bold text-sm">
                  <Activity size={18} />
                  2. The 4 R's of Disaster Management
                </div>
                <p className="text-xs text-slate-300 leading-relaxed">
                  Structure your presentation and application around the internationally recognized 4 R's:
                </p>
                <ul className="text-xs text-slate-400 space-y-1.5 list-disc pl-4">
                  <li><strong>Reduction:</strong> Threat simulation to identify weak levees and flood-prone slums before the cyclone.</li>
                  <li><strong>Readiness:</strong> Pre-positioning NDRF battalions and auditing shelter medical kits.</li>
                  <li><strong>Response:</strong> Live GIS tracking, emergency alert dispatch, search & rescue coordination.</li>
                  <li><strong>Recovery:</strong> Post-flood damage assessment, drone restitution mapping, and citizen relief distribution.</li>
                </ul>
              </div>

              <div className="p-5 rounded-xl bg-white/[0.03] border border-white/10 space-y-3">
                <div className="flex items-center gap-2 text-amber-400 font-bold text-sm">
                  <Smartphone size={18} />
                  3. Field Accessibility Standards
                </div>
                <p className="text-xs text-slate-300 leading-relaxed">
                  Disasters destroy infrastructure. A great disaster management software must operate in degraded conditions:
                </p>
                <ul className="text-xs text-slate-400 space-y-1.5 list-disc pl-4">
                  <li><strong>High Contrast Dark Mode:</strong> For power-conserving OLED mobile screens during blackouts.</li>
                  <li><strong>Bilingual / Multilingual:</strong> English and Telugu (with support for Hindi, Tamil, Bengali).</li>
                  <li><strong>Sub-second UI:</strong> Minimal bloat and fast vector maps for sluggish 2G/EDGE networks.</li>
                </ul>
              </div>
            </div>

            {/* Strategic Next Steps (Roadmap) */}
            <div className="pt-6 border-t border-white/10 space-y-4">
              <h3 className="text-lg font-bold text-white flex items-center gap-2">
                <Sparkles size={18} className="text-amber-400" />
                Next Steps to Drastically Improve the Project
              </h3>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-4 rounded-xl bg-gradient-to-br from-blue-950/30 to-slate-900/60 border border-blue-500/20 space-y-2">
                  <div className="flex items-center justify-between">
                    <h4 className="text-sm font-bold text-blue-300">
                      Step 1: Common Alerting Protocol (CAP-India) XML Feed
                    </h4>
                    <span className="text-[10px] uppercase font-bold text-blue-400 bg-blue-500/10 px-2 py-0.5 rounded border border-blue-500/20">
                      High Impact
                    </span>
                  </div>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    Connect an OASIS CAP 1.2 XML parser that automatically ingests official alerts from the National Disaster Management Authority (NDMA) Sachet portal, standardizing polygon geo-coordinates and alert severities.
                  </p>
                </div>

                <div className="p-4 rounded-xl bg-gradient-to-br from-cyan-950/30 to-slate-900/60 border border-cyan-500/20 space-y-2">
                  <div className="flex items-center justify-between">
                    <h4 className="text-sm font-bold text-cyan-300">
                      Step 2: Offline-First LoRa / BLE Mesh PWA
                    </h4>
                    <span className="text-[10px] uppercase font-bold text-cyan-400 bg-cyan-500/10 px-2 py-0.5 rounded border border-cyan-500/20">
                      Zero Connectivity
                    </span>
                  </div>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    Add a Service Worker with IndexedDB caching and Web Bluetooth API. When cell towers collapse during a cyclone, field responders can relay citizen SOS messages peer-to-peer across phones until reaching a satellite uplink.
                  </p>
                </div>

                <div className="p-4 rounded-xl bg-gradient-to-br from-purple-950/30 to-slate-900/60 border border-purple-500/20 space-y-2">
                  <div className="flex items-center justify-between">
                    <h4 className="text-sm font-bold text-purple-300">
                      Step 3: Satellite SAR Cloud-Penetrating Inundation Map
                    </h4>
                    <span className="text-[10px] uppercase font-bold text-purple-400 bg-purple-500/10 px-2 py-0.5 rounded border border-purple-500/20">
                      Space-Tech
                    </span>
                  </div>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    Regular optical satellites cannot see through storm clouds. Integrate Copernicus Sentinel-1 Synthetic Aperture Radar (SAR) imagery to penetrate dense storm covers and map submerged road networks in near real-time.
                  </p>
                </div>

                <div className="p-4 rounded-xl bg-gradient-to-br from-emerald-950/30 to-slate-900/60 border border-emerald-500/20 space-y-2">
                  <div className="flex items-center justify-between">
                    <h4 className="text-sm font-bold text-emerald-300">
                      Step 4: AI Routing under Dynamic Waterlogging
                    </h4>
                    <span className="text-[10px] uppercase font-bold text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/20">
                      Algorithm
                    </span>
                  </div>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    Standard Google Maps routes ambulances down flooded roads that trap vehicles. Implement Dijkstra / A* routing with penalty weights for roads exceeding 0.3m water depth, guiding emergency convoys exclusively via elevated flyovers.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
