import React from 'react';
import ScrollRow from './ScrollRow';

export interface HeaderStat {
  label: string;
  value: React.ReactNode;
  /** Tailwind text colour for the value. */
  tone?: string;
  title?: string;
}

export interface PageHeaderProps {
  title: string;
  icon?: React.ReactNode;
  /** One short line; cut off when it does not fit, with the full text as a tooltip. */
  subtitle?: string;
  /** Small status chip beside the title. */
  badge?: React.ReactNode;
  stats?: HeaderStat[];
  onBack?: () => void;
  backLabel?: string;
  actions?: React.ReactNode;
  /** Search, filters or tabs, shown below the title row. */
  children?: React.ReactNode;
}

/** The one compact header used at the top of every page. */
export default function PageHeader({
  title,
  icon,
  subtitle,
  badge,
  stats = [],
  onBack,
  backLabel = 'Back to Overview',
  actions,
  children,
}: PageHeaderProps) {
  return (
    <header className="neu-card w-full bg-[#111115] border border-white/[0.08] rounded-2xl p-3 sm:px-4 flex flex-col gap-3 portal-header-sheen">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2.5">
        <div className="flex flex-[1_1_20rem] items-center gap-2.5 min-w-0">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              title={backLabel}
              aria-label={backLabel}
              className="neu-btn w-8 h-8 rounded-lg bg-[#16161c] border border-white/[0.08] text-zinc-300 hover:text-white hover:border-white/[0.2] flex items-center justify-center shrink-0 transition-colors cursor-pointer"
            >
              <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M19 12H5M12 19l-7-7 7-7" />
              </svg>
            </button>
          )}
          {icon && (
            <span className="w-8 h-8 rounded-lg flex items-center justify-center text-lg shrink-0 overflow-hidden" aria-hidden="true">
              {icon}
            </span>
          )}
          <div className="flex flex-col min-w-0">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 min-w-0">
              <h1 className="text-base sm:text-lg font-bold tracking-tight text-white truncate max-w-full">{title}</h1>
              {badge}
              {stats.length > 0 && (
                <ul className="min-w-0 max-w-full flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-zinc-400">
                  {stats.map((stat) => (
                    <li key={stat.label} title={stat.title} className="max-w-full truncate">
                      <strong className={`font-mono font-bold tabular-nums ${stat.tone || 'text-zinc-100'}`}>{stat.value}</strong>{' '}
                      {stat.label}
                    </li>
                  ))}
                </ul>
              )}
            </div>
            {subtitle && (
              <p className="text-xs text-zinc-400 truncate" title={subtitle}>
                {subtitle}
              </p>
            )}
          </div>
        </div>
        {actions && <ScrollRow gap="gap-2" className="py-0.5">{actions}</ScrollRow>}
      </div>
      {children}
    </header>
  );
}

export const HEADER_BUTTON =
  'neu-btn inline-flex items-center gap-1.5 h-8 px-3 rounded-lg text-xs font-semibold bg-[#16161c] border border-white/[0.1] text-zinc-200 hover:text-white hover:border-white/[0.22] disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap';

/** Search box and filters on one row (stacked on phones). */
export function HeaderToolbar({ children }: { children: React.ReactNode }) {
  return <div className="flex flex-col lg:flex-row lg:items-center gap-2">{children}</div>;
}

export function HeaderSearch({
  inputRef,
  value,
  onChange,
  placeholder,
  label,
}: {
  inputRef?: React.RefObject<HTMLInputElement | null>;
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  label: string;
}) {
  return (
    <div className="relative flex-1 min-w-0 lg:min-w-60 flex items-center">
      <svg className="absolute left-3 w-3.5 h-3.5 text-zinc-500 pointer-events-none" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <circle cx="11" cy="11" r="8" />
        <line x1="21" y1="21" x2="16.65" y2="16.65" />
      </svg>
      <input
        ref={inputRef}
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={label}
        className="w-full h-9 pl-9 pr-9 rounded-xl bg-[#09090c] border border-white/[0.08] text-xs text-zinc-100 placeholder-zinc-500 focus:outline-none focus:border-zinc-400 transition-colors"
      />
      {value ? (
        <button
          type="button"
          className="absolute right-3 text-xs text-zinc-400 hover:text-white p-1 cursor-pointer"
          onClick={() => {
            onChange('');
            inputRef?.current?.focus();
          }}
          aria-label="Clear search"
        >
          ✕
        </button>
      ) : (
        <kbd className="absolute right-3 px-1.5 py-0.5 rounded bg-[#16161c] border border-white/[0.08] text-[10px] text-zinc-400 font-mono">/</kbd>
      )}
    </div>
  );
}

export interface HeaderTab<T extends string> {
  id: T;
  label: string;
  count?: React.ReactNode;
  icon?: React.ReactNode;
  title?: string;
}

/** Tabs or filters on one line, with scroll arrows when they do not fit. */
export function HeaderTabs<T extends string>({
  tabs,
  active,
  onSelect,
  label,
}: {
  tabs: ReadonlyArray<HeaderTab<T>>;
  active: T;
  onSelect: (id: T) => void;
  label: string;
}) {
  return (
    <ScrollRow role="tablist" aria-label={label} className="bg-[#09090c] border border-white/[0.08] rounded-xl p-1">
      {tabs.map((tab) => {
        const selected = tab.id === active;
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={selected}
            title={tab.title}
            onClick={() => onSelect(tab.id)}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs whitespace-nowrap shrink-0 border transition-colors cursor-pointer ${
              selected
                ? 'text-white font-bold border-white/20'
                : 'text-zinc-400 hover:text-white hover:bg-white/[0.06] border-transparent font-medium'
            }`}
          >
            {tab.icon && <span aria-hidden="true">{tab.icon}</span>}
            <span>{tab.label}</span>
            {tab.count !== undefined && (
              <span className={`font-mono text-[10px] tabular-nums ${selected ? 'text-sky-300' : 'text-zinc-500'}`}>{tab.count}</span>
            )}
          </button>
        );
      })}
    </ScrollRow>
  );
}
