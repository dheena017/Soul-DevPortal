import React, { useCallback, useEffect, useState } from 'react';
import EmptyState from '../../components/EmptyState';
import { HEADER_BUTTON } from '../../components/PageHeader';
import { Panel } from '../../components/ToolUi';
import { formatCount, timeAgo } from '../../utils/format';
import { Avatar, CARD, LoadingCards, RepoBadges, RepoTabs, ownerPicture, useAbout } from './parts';
import type { Collection, RepoActions } from './types';

const SECONDS = 60;
const SHOWN_NEXT = 7;
/** The arrow keys belong to a field or a text that is being used. */
const inUse = (target: EventTarget | null) => target instanceof HTMLElement && Boolean(target.closest('input, textarea, select, [role="tab"], [tabindex="0"]'));

/** One project at a time, the newest work first. */
export default function Feed({ onOpen, onWatch, onTopic, onFind, watched }: RepoActions & { watched: Record<string, boolean>; onFind: () => void }) {
  const { data, error } = useAbout<Collection>('/github/collection?sort=updated&active=true&limit=50');
  const [at, setAt] = useState(0);
  const [left, setLeft] = useState(SECONDS);
  const [paused, setPaused] = useState(false);
  /** The timer waits while the pointer or the keyboard is on the project, so it never moves away while it is read. */
  const [holding, setHolding] = useState(false);
  const total = data?.items.length ?? 0;

  const go = useCallback((next: number) => {
    if (total) setAt((next + total) % total);
    setLeft(SECONDS);
  }, [total]);

  useEffect(() => {
    if (paused || holding || !total) return undefined;
    const timer = window.setInterval(() => { if (!document.hidden) setLeft((s) => s - 1); }, 1000);
    return () => window.clearInterval(timer);
  }, [paused, holding, total]);
  useEffect(() => { if (left <= 0) go(at + 1); }, [left, at, go]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (inUse(e.target) || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === 'ArrowRight') go(at + 1);
      else if (e.key === 'ArrowLeft') go(at - 1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [at, go]);

  if (error) return <p role="alert" className="px-1 text-xs text-rose-300">{error}</p>;
  if (!data) return <LoadingCards wide text="Loading the feed…" />;
  if (!total) return <EmptyState title="The feed is empty" description="Search under Find first. Everything found appears here, newest work first." actionLabel="Find projects" onAction={onFind} />;
  const repo = { ...data.items[at], watched: watched[data.items[at].full_name] ?? data.items[at].watched };
  return (
    <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_18rem]">
      <article className={`${CARD} overflow-hidden`} onMouseEnter={() => setHolding(true)} onMouseLeave={() => setHolding(false)}
        onFocus={() => setHolding(true)} onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setHolding(false); }}>
        <div aria-hidden="true" className="h-1 bg-white/[0.06]"><div className="h-full bg-zinc-300" style={{ width: `${(left / SECONDS) * 100}%` }} /></div>
        <div className="flex flex-col gap-3.5 p-4 sm:p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex min-w-0 flex-[1_1_18rem] gap-3">
              <Avatar address={ownerPicture(repo)} size={44} />
              <div className="min-w-0">
                <button type="button" onClick={() => onOpen(repo.full_name)} className="cursor-pointer break-all text-left text-lg font-bold leading-snug text-white hover:underline">{repo.full_name}</button>
                <p className="mt-0.5 break-words text-xs leading-relaxed text-zinc-300">{repo.description || 'No description.'}</p>
              </div>
            </div>
            <div className="flex gap-2">
              <button type="button" aria-pressed={repo.watched} className={`${HEADER_BUTTON} ${repo.watched ? 'text-emerald-300' : ''}`} onClick={() => onWatch(repo)}>{repo.watched ? 'Watching' : 'Watch'}</button>
              <button type="button" className={HEADER_BUTTON} onClick={() => onOpen(repo.full_name)}>Full report</button>
            </div>
          </div>
          <RepoBadges repo={repo} />
          <RepoTabs key={repo.full_name} repo={repo} onTopic={onTopic} commits={4} />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.08] px-4 py-3">
          <div className="flex flex-wrap gap-2">
            <button type="button" className={HEADER_BUTTON} onClick={() => go(at - 1)}>← Back</button>
            <button type="button" className={HEADER_BUTTON} aria-pressed={paused} onClick={() => setPaused((p) => !p)}>{paused ? 'Play' : 'Pause'}</button>
            <button type="button" className={HEADER_BUTTON} onClick={() => go(at + 1)}>Next →</button>
            <button type="button" className={HEADER_BUTTON} onClick={() => go(Math.floor(Math.random() * total))}>Shuffle</button>
          </div>
          <span className="font-mono text-[11px] text-zinc-400">{at + 1} of {total} · {paused ? 'paused' : holding ? 'waiting while you read' : `next in ${Math.max(0, left)} s`}</span>
        </div>
      </article>
      <Panel title="Next in the feed">
        <ul className="divide-y divide-white/[0.05]">
          {Array.from({ length: Math.min(SHOWN_NEXT, total - 1) }, (_, i) => (at + 1 + i) % total).map((index) => {
            const r = data.items[index];
            return (
              <li key={r.full_name}>
                <button type="button" onClick={() => go(index)} className="flex w-full min-w-0 cursor-pointer items-center gap-2.5 px-4 py-2.5 text-left hover:bg-white/[0.04]">
                  <Avatar address={ownerPicture(r)} size={24} />
                  <span className="min-w-0">
                    <span className="block truncate text-xs font-semibold text-zinc-100">{r.full_name}</span>
                    <span className="block truncate text-[11px] text-zinc-400">{formatCount(r.stars)} stars · {timeAgo(r.pushed_at)}</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </Panel>
    </div>
  );
}
