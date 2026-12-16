import React, { forwardRef } from 'react';
import { Search, ChevronDown } from 'lucide-react';

// ─── Input ─── (Glassmorphic)
interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  icon?: React.ReactNode;
  iconRight?: React.ReactNode;
}

export const Input = forwardRef<HTMLInputElement, InputProps>((
  { label, error, icon, iconRight, className = '', id, ...props }, ref
) => (
  <div className="flex flex-col gap-1.5">
    {label && (
      <label htmlFor={id} className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
        {label}
      </label>
    )}
    <div className="relative">
      {icon && (
        <div className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 pointer-events-none z-10">
          {icon}
        </div>
      )}
      <input
        ref={ref}
        id={id}
        className={`
          w-full
          bg-[#0a1220]/70 backdrop-blur-md
          border rounded-xl text-sm text-slate-100 placeholder-slate-500
          focus:outline-none focus:ring-2 focus:border-blue-500/50 transition-all duration-200
          ${icon ? 'pl-9' : 'pl-3.5'} ${iconRight ? 'pr-9' : 'pr-3.5'} py-2.5
          disabled:opacity-50 disabled:cursor-not-allowed
          ${error
            ? 'border-red-500/50 focus:ring-red-500/30 focus:border-red-500/50'
            : 'border-white/10 focus:ring-blue-500/30 hover:border-white/18'
          }
          shadow-inner shadow-black/20
          ${className}
        `}
        {...props}
      />
      {iconRight && (
        <div className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 pointer-events-none z-10">
          {iconRight}
        </div>
      )}
    </div>
    {error && <p className="text-xs text-red-400 flex items-center gap-1">⚠ {error}</p>}
  </div>
));
Input.displayName = 'Input';

// ─── Textarea ─── (Glassmorphic)
interface TextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  error?: string;
}

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>((
  { label, error, className = '', id, ...props }, ref
) => (
  <div className="flex flex-col gap-1.5">
    {label && (
      <label htmlFor={id} className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
        {label}
      </label>
    )}
    <textarea
      ref={ref}
      id={id}
      className={`
        w-full
        bg-[#0a1220]/70 backdrop-blur-md
        border rounded-xl text-sm text-slate-100 placeholder-slate-500
        focus:outline-none focus:ring-2 focus:border-blue-500/50 transition-all duration-200
        px-3.5 py-2.5 resize-none
        shadow-inner shadow-black/20
        ${error
          ? 'border-red-500/50 focus:ring-red-500/30'
          : 'border-white/10 focus:ring-blue-500/30 hover:border-white/18'
        }
        ${className}
      `}
      {...props}
    />
    {error && <p className="text-xs text-red-400">⚠ {error}</p>}
  </div>
));
Textarea.displayName = 'Textarea';

// ─── Select ─── (Glassmorphic)
interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  error?: string;
  options: { value: string; label: string }[];
}

export const Select = forwardRef<HTMLSelectElement, SelectProps>((
  { label, error, options, className = '', id, ...props }, ref
) => (
  <div className="flex flex-col gap-1.5">
    {label && (
      <label htmlFor={id} className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
        {label}
      </label>
    )}
    <div className="relative">
      <select
        ref={ref}
        id={id}
        className={`
          w-full
          bg-[#0a1220]/80 backdrop-blur-md
          border rounded-xl text-sm text-slate-100
          focus:outline-none focus:ring-2 focus:border-blue-500/50 transition-all duration-200
          pl-3.5 pr-8 py-2.5 appearance-none
          shadow-inner shadow-black/20
          ${error
            ? 'border-red-500/50 focus:ring-red-500/30'
            : 'border-white/10 focus:ring-blue-500/30 hover:border-white/18'
          }
          ${className}
        `}
        {...props}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value} className="bg-[#0D1828]">{o.label}</option>
        ))}
      </select>
      <ChevronDown size={14} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 pointer-events-none" />
    </div>
    {error && <p className="text-xs text-red-400">⚠ {error}</p>}
  </div>
));
Select.displayName = 'Select';

// ─── Search Input ─── (Glassmorphic)
interface SearchInputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  onClear?: () => void;
}

export const SearchInput: React.FC<SearchInputProps> = ({ className = '', value, onClear, ...props }) => (
  <div className="relative">
    <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 pointer-events-none z-10" />
    <input
      type="search"
      className={`
        w-full
        bg-[#0a1220]/70 backdrop-blur-md
        border border-white/10 hover:border-white/18 rounded-xl text-sm text-slate-100 placeholder-slate-500
        focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500/50 transition-all duration-200
        pl-9 pr-3.5 py-2.5
        shadow-inner shadow-black/20
        ${className}
      `}
      value={value}
      {...props}
    />
  </div>
);
