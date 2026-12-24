import React, { useState } from 'react';
import type { SavedTurn } from '../../services/assistantStore';
import type { Assistant } from './useAssistant';

const SHOWN = 30;
const RESULT: Record<SavedTurn['result'], { label: string; tone: string }> = {
  done: { label: 'Done', tone: 'text-emerald-300' },
  failed: { label: 'Failed', tone: 'text-rose-300' },
  cancelled: { label: 'Cancelled', tone: 'text-amber-300' },
};
const FILTERS = [
  ['all', 'All'],
  ['done', 'Done'],
  ['failed', 'Failed'],
] as const;
const LINK = 'inline-flex min-h-6 cursor-pointer items-center rounded px-1.5 text-xs font-medium text-zinc-400 transition-colors hover:bg-white/[0.06] hover:text-white focus-visible:outline-2 focus-visible:outline-white/30 disabled:opacity-40';

function dayOf(iso: string): string {
  const date = new Date(iso);
  const today = new Date();
  const yesterday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1);
  if (date.toDateString() === today.toDateString()) return 'Today';
  if (date.toDateString() === yesterday.toDateString()) return 'Yesterday';
  return date.toLocaleDateString([], { day: 'numeric', month: 'long' });
}

/** Everything the assistant was asked, newest first. */
export default function AssistantHistory({
  assistant: a,
  embedded = false,
  onAskAgain,
}: {
  assistant: Assistant;
  embedded?: boolean;
  onAskAgain?: () => void;
}) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<(typeof FILTERS)[number][0]>('all');
  const [all, setAll] = useState(false);
  const [clearing, setClearing] = useState(false);
  const wanted = query.trim().toLowerCase();
  const found = a.history
    .filter((t) =>
      (filter === 'all' || t.result === filter)
      && (!wanted || `${t.request} ${t.reply}`.toLowerCase().includes(wanted)))
    .reverse();
  const shown = all ? found : found.slice(0, SHOWN);

  return (
    <section
      aria-labelledby="assistant-history-title"
      className={embedded ? 'flex h-full min-h-0 flex-col' : 'rounded-2xl border border-white/[0.08] bg-[#111115] p-4'}
    >
      <div className={embedded ? 'flex shrink-0 items-center justify-between gap-2 px-3.5 pt-3 pb-2' : 'flex shrink-0 items-center justify-between gap-2'}>
        <div className="flex min-w-0 items-center gap-2">
          <h2 id="assistant-history-title" className="text-[13px] font-semibold text-zinc-100">History</h2>
          {a.history.length > 0 && (
            <span className="rounded-full bg-white/[0.07] px-2 py-0.5 text-[10px] font-medium tabular-nums text-zinc-400">
              {filter !== 'all' || wanted ? `${found.length} / ${a.history.length}` : a.history.length}
            </span>
          )}
        </div>
        {a.history.length > 0 && (clearing ? (
          <span className="flex items-center gap-1.5">
            <button type="button" className={`${LINK} text-rose-300 hover:bg-rose-500/15 hover:text-rose-200`} onClick={() => { setClearing(false); void a.removeHistory().catch(() => {}); }}>Delete all</button>
            <button type="button" className={LINK} onClick={() => setClearing(false)}>Keep</button>
          </span>
        ) : (
          <button type="button" className={LINK} onClick={() => setClearing(true)}>Clear</button>
        ))}
      </div>

      {a.history.length === 0 ? (
        <p className={embedded ? 'px-3.5 pb-3 text-xs leading-relaxed text-zinc-400' : 'mt-2 text-xs leading-relaxed text-zinc-400'}>Your requests and what was done for them will be listed here.</p>
      ) : (
        <>
          <div className={embedded ? 'flex shrink-0 items-center gap-1.5 border-b border-white/[0.06] px-3 pb-2.5' : 'mt-2.5 flex shrink-0 items-center gap-2'}>
            {a.history.length > 4 && (
              <div className="relative min-w-0 flex-1">
                <svg
                  aria-hidden="true"
                  viewBox="0 0 16 16"
                  className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <circle cx="7" cy="7" r="4.5" />
                  <path d="M10.5 10.5L13.5 13.5" />
                </svg>
                <input
                  id="assistant-history-search"
                  name="assistant-history-search"
                  type="search"
                  aria-label="Search the history"
                  placeholder="Search…"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  className="h-7 w-full rounded-lg border border-white/[0.08] bg-[#09090c] pl-7 pr-2 text-xs text-zinc-100 outline-none placeholder:text-zinc-500 focus:border-white/25"
                />
              </div>
            )}
            <div
              role="group"
              aria-label="Filter history by result"
              className="flex h-7 shrink-0 items-center gap-0.5 rounded-lg border border-white/[0.08] bg-[#09090c] p-0.5"
            >
              {FILTERS.map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  aria-pressed={filter === id}
                  onClick={() => setFilter(id)}
                  className={`inline-flex h-full cursor-pointer items-center rounded-md px-2 text-[11px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-white/30 ${
                    filter === id ? 'bg-white/[0.12] text-white' : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {found.length === 0 && (
            <p className={embedded ? 'px-3.5 py-3 text-xs text-zinc-400' : 'mt-3 shrink-0 text-xs text-zinc-400'}>
              {query.trim() ? `Nothing matches “${query}”.` : 'No matching items.'}
            </p>
          )}
          <ul className={`custom-scrollbar ${embedded ? 'min-h-0 flex-1 overflow-y-auto px-2.5 pb-2' : 'mt-2 max-h-[520px] overflow-y-auto pr-1'}`}>
            {shown.map((t, i) => (
              <li key={t.id} className="group/item">
                {dayOf(t.time) !== (i ? dayOf(shown[i - 1].time) : '') && (
                  <h3 className={`sticky top-0 z-10 pb-1 pt-2 text-[10px] font-semibold uppercase tracking-wider text-zinc-500 ${embedded ? 'bg-[#111115] px-1' : 'bg-[#111115]'}`}>
                    {dayOf(t.time)}
                  </h3>
                )}
                <details className="group border-b border-white/[0.05] group-last/item:border-b-0">
                  <summary className="flex min-h-8 cursor-pointer list-none items-center gap-2 rounded-lg px-1.5 py-1.5 text-xs transition-colors hover:bg-white/[0.04] focus-visible:outline-2 focus-visible:outline-white/30">
                    <svg
                      aria-hidden="true"
                      viewBox="0 0 16 16"
                      className="h-3 w-3 shrink-0 text-zinc-500 transition-transform group-open:rotate-90"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.8"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="M6 4l4 4-4 4" />
                    </svg>
                    <span className="min-w-0 flex-1 truncate text-zinc-200 group-open:whitespace-normal group-open:break-words">{t.request}</span>
                    <span className={`shrink-0 text-[11px] font-medium ${RESULT[t.result]?.tone ?? 'text-zinc-400'}`}>{RESULT[t.result]?.label ?? t.result}</span>
                    <time dateTime={t.time} className="shrink-0 text-[10px] tabular-nums text-zinc-500">
                      {new Date(t.time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </time>
                  </summary>
                  <div className="space-y-2 pb-2.5 pl-6 pr-1.5 text-xs leading-relaxed text-zinc-400">
                    {t.steps.length > 0 && <ol className="list-decimal space-y-0.5 pl-4">{t.steps.map((s, n) => <li key={n} className="break-words">{s}</li>)}</ol>}
                    {t.reply && <p className="custom-scrollbar max-h-40 overflow-y-auto whitespace-pre-wrap break-words text-zinc-300">{t.reply}</p>}
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        className={LINK}
                        disabled={a.busy}
                        onClick={() => {
                          onAskAgain?.();
                          a.submit(t.request);
                        }}
                      >
                        Ask again
                      </button>
                      <button type="button" className={`${LINK} hover:text-rose-200`} onClick={() => void a.removeHistory(t.id).catch(() => {})}>Delete</button>
                    </div>
                  </div>
                </details>
              </li>
            ))}
          </ul>
          {found.length > shown.length && (
            <button type="button" className={`${LINK} shrink-0 self-start ${embedded ? 'mx-3.5 mb-2.5 mt-1' : 'mt-2'}`} onClick={() => setAll(true)}>
              Show all {found.length}
            </button>
          )}
        </>
      )}
    </section>
  );
}
