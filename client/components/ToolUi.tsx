import React, { useEffect, useRef } from 'react';

export type Tone = 'good' | 'warn' | 'bad' | 'plain';

export const TONE_TEXT: Record<Tone, string> = {
  good: 'text-emerald-300',
  warn: 'text-amber-300',
  bad: 'text-rose-300',
  plain: 'text-zinc-300',
};

export const PRIMARY_BUTTON =
  'neu-btn inline-flex items-center justify-center gap-1.5 h-9 px-4 rounded-xl text-xs font-bold bg-white text-zinc-950 hover:bg-zinc-200 disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap';

export const FIELD =
  'h-9 px-3 rounded-xl bg-[#09090c] border border-white/[0.08] text-xs text-zinc-100 placeholder-zinc-500 focus:outline-none focus:border-zinc-400 transition-colors min-w-0';

export function Panel({ title, count, actions, children, className = '' }: {
  title: string;
  count?: React.ReactNode;
  actions?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={`neu-card bg-[#111115] border border-white/[0.08] rounded-2xl overflow-hidden min-w-0 ${className}`}>
      <div className="px-4 py-2.5 border-b border-white/[0.08] flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-xs font-bold uppercase tracking-wider text-zinc-300">
          {title} {count !== undefined && <span className="text-zinc-500 font-mono">{count}</span>}
        </h2>
        {actions}
      </div>
      {children}
    </section>
  );
}

export function Chip({ children, tone = 'plain', title }: { key?: React.Key; children: React.ReactNode; tone?: Tone; title?: string }) {
  return (
    <span title={title} className={`inline-flex items-center px-1.5 py-0.5 rounded bg-white/[0.06] text-[11px] font-medium whitespace-nowrap ${TONE_TEXT[tone]}`}>
      {children}
    </span>
  );
}

/** One line that reports what happened; screen readers announce it. */
export function StatusLine({ status }: { status: { text: string; isError?: boolean } | null }) {
  return (
    <p role="status" className={`text-xs px-1 empty:hidden break-words ${status?.isError ? 'text-rose-300' : 'text-zinc-200'}`}>
      {status?.text}
    </p>
  );
}

/** A window over the page. Escape or a click outside closes it, and focus returns to where it was. */
export function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    box.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !document.fullscreenElement) {
        e.stopPropagation();
        close.current();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      opener?.focus?.();
    };
  }, []);
  return (
    <div className="fixed inset-0 z-[95] bg-black/75 flex items-center justify-center p-2 sm:p-4" onClick={onClose}>
      <div
        ref={box}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-5xl max-h-full flex flex-col rounded-2xl bg-[#111115] border border-white/[0.14] shadow-2xl outline-none"
      >
        <div className="flex items-center gap-3 px-4 py-2.5 border-b border-white/[0.08]">
          <h2 className="flex-1 min-w-0 truncate text-sm font-bold text-white" title={title}>{title}</h2>
          <button type="button" aria-label="Close" onClick={onClose} className="w-8 h-8 rounded-lg text-zinc-300 hover:text-white hover:bg-white/[0.08] cursor-pointer">✕</button>
        </div>
        <div className="min-h-0 overflow-y-auto p-4 flex flex-col gap-4">{children}</div>
      </div>
    </div>
  );
}

export function MoreButton({ shown, total, busy, onClick }: { shown: number; total: number; busy?: boolean; onClick: () => void }) {
  if (shown >= total) return null;
  return (
    <button type="button" disabled={busy} onClick={onClick} className="neu-btn self-center h-9 px-4 rounded-xl text-xs font-semibold bg-[#16161c] border border-white/[0.1] text-zinc-200 hover:text-white disabled:opacity-50 cursor-pointer">
      {busy ? 'Loading…' : `Show more (${shown.toLocaleString()} of ${total.toLocaleString()})`}
    </button>
  );
}
