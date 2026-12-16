import React from 'react';
import type { Severity, IncidentStatus, DisasterType } from '../../types';

// ─── Severity Badge ─── (Glassmorphic + specular)
export const SEVERITY_STYLES: Record<Severity, string> = {
  critical: 'bg-red-500/12 text-red-300 border border-red-500/35 shadow-sm shadow-red-500/10 backdrop-blur-sm',
  high:     'bg-orange-500/12 text-orange-300 border border-orange-500/35 shadow-sm shadow-orange-500/10 backdrop-blur-sm',
  medium:   'bg-yellow-500/12 text-yellow-300 border border-yellow-500/35 shadow-sm shadow-yellow-500/10 backdrop-blur-sm',
  low:      'bg-blue-500/12 text-blue-300 border border-blue-500/35 shadow-sm shadow-blue-500/10 backdrop-blur-sm',
};

export const SEVERITY_DOT: Record<Severity, string> = {
  critical: 'bg-red-400 shadow-sm shadow-red-400/60',
  high:     'bg-orange-400 shadow-sm shadow-orange-400/60',
  medium:   'bg-yellow-400 shadow-sm shadow-yellow-400/60',
  low:      'bg-blue-400 shadow-sm shadow-blue-400/60',
};

export const SEVERITY_LABELS: Record<Severity, string> = {
  critical: 'CRITICAL',
  high: 'HIGH',
  medium: 'MEDIUM',
  low: 'LOW',
};

interface SeverityBadgeProps {
  severity: Severity;
  size?: 'sm' | 'md';
  dot?: boolean;
}

export const SeverityBadge: React.FC<SeverityBadgeProps> = ({ severity, size = 'sm', dot = true }) => {
  const base = size === 'sm'
    ? 'inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg text-xs font-bold uppercase tracking-wider'
    : 'inline-flex items-center gap-1.5 px-3 py-1 rounded-xl text-sm font-bold uppercase tracking-wider';
  return (
    <span className={`${base} ${SEVERITY_STYLES[severity]}`} role="status" aria-label={`Severity: ${severity}`}>
      {dot && <span className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${SEVERITY_DOT[severity]}`} aria-hidden />}
      {SEVERITY_LABELS[severity]}
    </span>
  );
};

// ─── Status Badge ─── (Glassmorphic)
const STATUS_STYLES: Record<IncidentStatus, string> = {
  reported:   'bg-slate-500/12 text-slate-300 border border-slate-500/30 backdrop-blur-sm',
  verified:   'bg-blue-500/12 text-blue-300 border border-blue-500/30 backdrop-blur-sm',
  responding: 'bg-indigo-500/12 text-indigo-300 border border-indigo-500/30 backdrop-blur-sm',
  contained:  'bg-cyan-500/12 text-cyan-300 border border-cyan-500/30 backdrop-blur-sm',
  resolved:   'bg-emerald-500/12 text-emerald-300 border border-emerald-500/30 backdrop-blur-sm',
};

const STATUS_LABELS: Record<IncidentStatus, string> = {
  reported:   'Reported',
  verified:   'Verified',
  responding: 'Responding',
  contained:  'Contained',
  resolved:   'Resolved',
};

interface StatusBadgeProps {
  status: IncidentStatus;
  size?: 'sm' | 'md';
}

export const StatusBadge: React.FC<StatusBadgeProps> = ({ status, size = 'sm' }) => {
  const base = size === 'sm'
    ? 'inline-flex items-center px-2.5 py-0.5 rounded-lg text-xs font-semibold'
    : 'inline-flex items-center px-3 py-1 rounded-xl text-sm font-semibold';
  return (
    <span className={`${base} ${STATUS_STYLES[status]}`} role="status" aria-label={`Status: ${status}`}>
      {STATUS_LABELS[status]}
    </span>
  );
};

// ─── Generic Badge ─── (Glassmorphic - all variants)
interface BadgeProps {
  children: React.ReactNode;
  variant?: 'default' | 'primary' | 'critical' | 'warning' | 'success' | 'info' | 'ghost' | 'glass';
  size?: 'xs' | 'sm' | 'md';
  className?: string;
}

const BADGE_VARIANTS = {
  default:  'bg-slate-500/12 text-slate-300 border border-slate-500/25 backdrop-blur-sm',
  primary:  'bg-blue-500/12 text-blue-300 border border-blue-500/30 backdrop-blur-sm shadow-sm shadow-blue-500/10',
  critical: 'bg-red-500/12 text-red-300 border border-red-500/30 backdrop-blur-sm shadow-sm shadow-red-500/10',
  warning:  'bg-amber-500/12 text-amber-300 border border-amber-500/30 backdrop-blur-sm shadow-sm shadow-amber-500/10',
  success:  'bg-emerald-500/12 text-emerald-300 border border-emerald-500/30 backdrop-blur-sm shadow-sm shadow-emerald-500/10',
  info:     'bg-cyan-500/12 text-cyan-300 border border-cyan-500/30 backdrop-blur-sm shadow-sm shadow-cyan-500/10',
  ghost:    'bg-white/[0.05] text-slate-400 border border-white/10 backdrop-blur-sm',
  // Pure glass badge - ultra frosted
  glass:    'bg-white/[0.06] text-white border border-white/15 backdrop-blur-md shadow-sm shadow-black/20',
};

const BADGE_SIZES = {
  xs: 'px-1.5 py-0.5 text-xs rounded-md',
  sm: 'px-2.5 py-0.5 text-xs font-medium rounded-lg',
  md: 'px-3 py-1 text-sm font-medium rounded-xl',
};

export const Badge: React.FC<BadgeProps> = ({ children, variant = 'default', size = 'sm', className = '' }) => (
  <span className={`inline-flex items-center gap-1 ${BADGE_SIZES[size]} ${BADGE_VARIANTS[variant]} ${className}`}>
    {children}
  </span>
);

// ─── Disaster Type Badge ─── (Glassmorphic)
const TYPE_ICONS: Record<DisasterType, string> = {
  flood: '🌊', cyclone: '🌀', earthquake: '⚡', fire: '🔥', landslide: '⛰️',
  drought: '☀️', heatwave: '🌡️', tsunami: '🌊', industrial: '🏭', other: '⚠️',
};

const TYPE_LABELS: Record<DisasterType, string> = {
  flood: 'Flood', cyclone: 'Cyclone', earthquake: 'Earthquake', fire: 'Fire',
  landslide: 'Landslide', drought: 'Drought', heatwave: 'Heatwave',
  tsunami: 'Tsunami', industrial: 'Industrial', other: 'Other',
};

interface TypeBadgeProps { type: DisasterType; showIcon?: boolean; }
export const TypeBadge: React.FC<TypeBadgeProps> = ({ type, showIcon = true }) => (
  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg text-xs font-medium bg-white/[0.05] text-slate-300 border border-white/12 backdrop-blur-sm">
    {showIcon && <span aria-hidden className="text-xs">{TYPE_ICONS[type]}</span>}
    {TYPE_LABELS[type]}
  </span>
);

// ─── Live indicator ─── (Glass pulsing dot)
interface LiveIndicatorProps { label?: string; critical?: boolean; }
export const LiveIndicator: React.FC<LiveIndicatorProps> = ({ label = 'LIVE', critical = false }) => (
  <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-lg bg-white/[0.04] border border-white/10 backdrop-blur-sm">
    <span className={critical ? 'live-dot-critical' : 'live-dot'} aria-hidden />
    <span className={`text-xs font-bold uppercase tracking-widest ${critical ? 'text-red-400' : 'text-emerald-400'}`}>
      {label}
    </span>
  </span>
);

// ─── Connection status dot ───
interface ConnectionDotProps { status: 'connected' | 'disconnected' | 'reconnecting'; }
export const ConnectionDot: React.FC<ConnectionDotProps> = ({ status }) => {
  const styles = {
    connected:    'bg-emerald-500 shadow-sm shadow-emerald-500/60',
    disconnected: 'bg-red-500 shadow-sm shadow-red-500/60',
    reconnecting: 'bg-amber-500 animate-pulse shadow-sm shadow-amber-500/60',
  };
  const labels = {
    connected:    'System Operational',
    disconnected: 'Disconnected',
    reconnecting: 'Reconnecting',
  };
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className={`w-2 h-2 rounded-full ${styles[status]}`} aria-hidden />
      <span className="text-xs font-medium text-slate-400">{labels[status]}</span>
    </span>
  );
};
