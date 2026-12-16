import React from 'react';
import { Loader2 } from 'lucide-react';

// ─── Button Variants with full glassmorphism ───
type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'warning' | 'outline' | 'success' | 'glass';
type ButtonSize = 'xs' | 'sm' | 'md' | 'lg';

const VARIANTS: Record<ButtonVariant, string> = {
  primary:   'bg-blue-600/90 text-white hover:bg-blue-500 border border-blue-400/40 shadow-lg shadow-blue-500/25 hover:shadow-blue-500/35 backdrop-blur-sm',
  secondary: 'bg-white/[0.07] text-slate-200 hover:bg-white/[0.12] border border-white/12 backdrop-blur-sm shadow-sm shadow-black/20',
  ghost:     'text-slate-400 hover:text-slate-100 hover:bg-white/[0.07] border border-transparent backdrop-blur-sm',
  danger:    'bg-red-600/85 text-white hover:bg-red-500 border border-red-400/40 shadow-lg shadow-red-500/25 backdrop-blur-sm',
  warning:   'bg-amber-600/85 text-white hover:bg-amber-500 border border-amber-400/40 shadow-lg shadow-amber-500/20 backdrop-blur-sm',
  outline:   'bg-transparent text-slate-300 hover:bg-white/[0.06] border border-white/15 hover:border-white/28 backdrop-blur-sm shadow-sm shadow-black/10',
  success:   'bg-emerald-600/20 text-emerald-300 hover:bg-emerald-600/30 border border-emerald-500/35 backdrop-blur-sm shadow-sm shadow-emerald-500/10',
  // Pure glass variant — fully transparent frosted
  glass:     'bg-white/[0.05] text-slate-200 hover:bg-white/[0.1] border border-white/15 backdrop-blur-md shadow-md shadow-black/20 hover:border-white/25 hover:shadow-lg',
};

const SIZES: Record<ButtonSize, string> = {
  xs: 'px-2.5 py-1    text-xs  gap-1   rounded-lg',
  sm: 'px-3   py-1.5  text-sm  gap-1.5 rounded-lg',
  md: 'px-4   py-2    text-sm  gap-2   rounded-xl',
  lg: 'px-6   py-3    text-base gap-2  rounded-xl',
};

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  icon?: React.ReactNode;
  iconRight?: React.ReactNode;
  fullWidth?: boolean;
}

export const Button: React.FC<ButtonProps> = ({
  children, variant = 'primary', size = 'md', loading = false, icon, iconRight,
  fullWidth, className = '', disabled, ...props
}) => (
  <button
    className={`
      inline-flex items-center justify-center font-semibold transition-all duration-200
      focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 focus-visible:ring-offset-2 focus-visible:ring-offset-[#07111F]
      disabled:opacity-50 disabled:pointer-events-none select-none
      active:scale-[0.97]
      ${SIZES[size]} ${VARIANTS[variant]}
      ${fullWidth ? 'w-full' : ''}
      ${className}
    `}
    disabled={disabled || loading}
    {...props}
  >
    {loading
      ? <Loader2 size={14} className="animate-spin flex-shrink-0" />
      : icon && <span className="flex-shrink-0">{icon}</span>
    }
    {children && <span>{children}</span>}
    {iconRight && !loading && <span className="flex-shrink-0">{iconRight}</span>}
  </button>
);

// ─── Icon Button ───
interface IconButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  icon: React.ReactNode;
  label: string;
  size?: ButtonSize;
  variant?: ButtonVariant;
  active?: boolean;
}

export const IconButton: React.FC<IconButtonProps> = ({
  icon, label, size = 'sm', variant = 'ghost', active = false, className = '', ...props
}) => (
  <button
    aria-label={label}
    title={label}
    className={`
      inline-flex items-center justify-center rounded-xl transition-all duration-200
      focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 focus-visible:ring-offset-2 focus-visible:ring-offset-[#07111F]
      disabled:opacity-50 disabled:pointer-events-none active:scale-[0.93]
      ${size === 'xs' ? 'w-7 h-7' : size === 'sm' ? 'w-8 h-8' : size === 'md' ? 'w-9 h-9' : 'w-11 h-11'}
      ${VARIANTS[variant]}
      ${active ? 'text-blue-400 bg-blue-500/15 border-blue-500/35 shadow-sm shadow-blue-500/20' : ''}
      ${className}
    `}
    {...props}
  >
    {icon}
  </button>
);
