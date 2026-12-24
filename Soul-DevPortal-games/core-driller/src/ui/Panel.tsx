import React, { useEffect } from 'react';
import { X } from 'lucide-react';

/**
 * Shared frame for every popup in the game so they all have the same look and sizing:
 *  - sm: small dialogs (pause, emergency)        ~ 440px
 *  - md: lists (inventory)                        ~ 640px
 *  - lg: the tabbed Surface Base                  ~ 920px, fixed height so tabs don't jump
 */
export type PanelSize = 'sm' | 'md' | 'lg';

const SIZE_CLASS: Record<PanelSize, string> = {
  sm: 'max-w-[440px]',
  md: 'max-w-[640px] max-h-[min(86vh,720px)]',
  lg: 'max-w-[920px] h-[min(88vh,740px)]',
};

export type Accent = 'blue' | 'emerald' | 'amber' | 'yellow' | 'red';

export const ACCENT: Record<Accent, { icon: string; ring: string; text: string; soft: string; button: string }> = {
  blue: {
    icon: 'bg-blue-600 text-white shadow-blue-600/30',
    ring: 'border-blue-500/30',
    text: 'text-blue-300',
    soft: 'bg-blue-500/10 border-blue-500/25',
    button: 'bg-blue-600 hover:bg-blue-500 text-white shadow-blue-600/25',
  },
  emerald: {
    icon: 'bg-emerald-500 text-zinc-950 shadow-emerald-500/30',
    ring: 'border-emerald-500/30',
    text: 'text-emerald-300',
    soft: 'bg-emerald-500/10 border-emerald-500/25',
    button: 'bg-emerald-500 hover:bg-emerald-400 text-zinc-950 shadow-emerald-500/25',
  },
  amber: {
    icon: 'bg-amber-500 text-zinc-950 shadow-amber-500/30',
    ring: 'border-amber-500/30',
    text: 'text-amber-300',
    soft: 'bg-amber-500/10 border-amber-500/25',
    button: 'bg-amber-500 hover:bg-amber-400 text-zinc-950 shadow-amber-500/25',
  },
  yellow: {
    icon: 'bg-yellow-400 text-zinc-950 shadow-yellow-400/30',
    ring: 'border-yellow-400/30',
    text: 'text-yellow-200',
    soft: 'bg-yellow-400/10 border-yellow-400/25',
    button: 'bg-yellow-400 hover:bg-yellow-300 text-zinc-950 shadow-yellow-400/25',
  },
  red: {
    icon: 'bg-red-500 text-white shadow-red-500/30',
    ring: 'border-red-500/40',
    text: 'text-red-300',
    soft: 'bg-red-500/10 border-red-500/25',
    button: 'bg-red-600 hover:bg-red-500 text-white shadow-red-600/25',
  },
};

interface PanelProps {
  size: PanelSize;
  accent: Accent;
  icon: React.ReactNode;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  headerRight?: React.ReactNode;
  /** Row under the header (tabs, capacity bar...). */
  toolbar?: React.ReactNode;
  footer?: React.ReactNode;
  onClose?: () => void;
  /** Close when the dark backdrop is clicked. */
  closeOnBackdrop?: boolean;
  children: React.ReactNode;
}

export const Panel: React.FC<PanelProps> = ({
  size,
  accent,
  icon,
  title,
  subtitle,
  headerRight,
  toolbar,
  footer,
  onClose,
  closeOnBackdrop = true,
  children,
}) => {
  const a = ACCENT[accent];

  // Give focus back to whatever had it before the panel opened
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    return () => prev?.focus?.();
  }, []);

  return (
    <div
      className="panel-backdrop fixed inset-0 z-40 flex items-center justify-center bg-black/70 p-3 sm:p-6"
      onMouseDown={(e) => {
        if (closeOnBackdrop && onClose && e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        className={`panel-card flex w-full flex-col overflow-hidden rounded-2xl border bg-[#111113] shadow-2xl shadow-black/60 ${a.ring} ${SIZE_CLASS[size]}`}
      >
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-zinc-800/90 bg-gradient-to-b from-white/[0.03] to-transparent px-4 py-3 sm:px-5">
          <div className="flex min-w-0 items-center gap-3">
            <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl shadow-lg ${a.icon}`}>
              {icon}
            </div>
            <div className="min-w-0">
              <h2 className="truncate text-base font-bold leading-tight tracking-tight text-white sm:text-lg">{title}</h2>
              {subtitle && <div className="truncate text-xs text-zinc-400">{subtitle}</div>}
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {headerRight}
            {onClose && (
              <button
                onClick={onClose}
                className="flex h-9 w-9 items-center justify-center rounded-lg text-zinc-400 transition hover:bg-zinc-800 hover:text-white cursor-pointer"
                aria-label="Close (Esc)"
                title="Close (Esc)"
              >
                <X className="h-5 w-5" />
              </button>
            )}
          </div>
        </div>

        {toolbar && <div className="shrink-0 border-b border-zinc-800/90 bg-black/20">{toolbar}</div>}

        <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-5">{children}</div>

        {footer && (
          <div className="flex shrink-0 items-center justify-between gap-3 border-t border-zinc-800/90 bg-black/30 px-4 py-3 sm:px-5">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
};

/** Cash chip used in panel headers. */
export const CashChip: React.FC<{ cash: number }> = ({ cash }) => (
  <span className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 font-mono text-sm font-bold text-emerald-300">
    ${cash.toLocaleString()}
  </span>
);

/** Keyboard key chip. */
export const Kbd: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <kbd className="inline-flex min-w-[1.5rem] items-center justify-center rounded-md border border-zinc-700 border-b-2 bg-zinc-800 px-1.5 py-0.5 font-mono text-[11px] font-bold text-zinc-200">
    {children}
  </kbd>
);

/** Small stat tile: label on top, value below. */
export const StatTile: React.FC<{ label: string; value: React.ReactNode; tone?: string }> = ({
  label,
  value,
  tone = 'text-zinc-100',
}) => (
  <div className="flex min-w-0 flex-col gap-0.5 rounded-xl border border-zinc-800 bg-zinc-900/60 px-3 py-2">
    <span className="truncate text-[10px] font-semibold uppercase tracking-wider text-zinc-500">{label}</span>
    <span className={`truncate font-mono text-sm font-bold ${tone}`}>{value}</span>
  </div>
);
