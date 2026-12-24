import React from 'react';

interface SwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  hint?: string;
  disabled?: boolean;
  /** Without its own frame, as a row in a group. */
  flat?: boolean;
  /** Slightly tighter padding for sidebars. */
  compact?: boolean;
}

/** A labelled on/off switch; the whole row can be clicked. */
export default function Switch({ checked, onChange, label, hint, disabled, flat, compact }: SwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`flex w-full cursor-pointer items-center gap-3 text-left transition-colors focus-visible:outline-2 focus-visible:outline-white/30 disabled:cursor-default disabled:opacity-50 ${
        flat && compact
          ? 'px-3.5 py-2.5 -outline-offset-2 hover:bg-white/[0.03]'
          : flat
            ? 'px-4 py-3.5 -outline-offset-2 hover:bg-white/[0.03]'
            : compact
              ? 'neu-card rounded-2xl border border-white/[0.08] bg-[#111115] px-3.5 py-2.5 hover:bg-[#16161c]'
              : 'neu-tile rounded-xl border border-white/[0.08] bg-[#16161c] px-3.5 py-3 hover:bg-[#1c1c21]'}`}
    >
      <span className="min-w-0 flex-1">
        <span className={`block font-semibold text-zinc-100 ${compact ? 'text-[13px] leading-tight' : 'text-sm'}`}>{label}</span>
        {hint && (
          <span className={`mt-0.5 block text-zinc-400 ${compact ? 'truncate text-[11px] leading-snug' : 'text-xs leading-relaxed'}`}>
            {hint}
          </span>
        )}
      </span>
      <span className={`w-6 shrink-0 text-right text-[11px] font-semibold ${checked ? 'text-emerald-300' : 'text-zinc-500'}`}>{checked ? 'On' : 'Off'}</span>
      <span
        aria-hidden="true"
        className={`relative shrink-0 rounded-full transition-colors ${compact ? 'h-5 w-9' : 'h-6 w-11'} ${checked ? 'bg-emerald-500' : 'bg-zinc-700'}`}
      >
        <span
          className={`absolute left-0.5 top-0.5 rounded-full bg-white shadow-sm transition-transform ${
            compact ? `h-4 w-4 ${checked ? 'translate-x-4' : ''}` : `h-5 w-5 ${checked ? 'translate-x-5' : ''}`
          }`}
        />
      </span>
    </button>
  );
}
