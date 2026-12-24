import React, { useEffect, useState } from 'react';
import EmptyState from '../../components/EmptyState';
import { HEADER_BUTTON, HeaderSearch, HeaderTabs, HeaderToolbar } from '../../components/PageHeader';
import { query, request } from '../../services/request';
import { timeAgo } from '../../utils/format';
import { Avatar, CARD, LoadingCards, PersonLink } from './parts';

interface Row { login: string; avatar: string; commits: number; projects: number; last_at: string; bot: boolean; names: string[] }
interface Reply { items: Row[]; projects: number }
type Kind = 'all' | 'humans' | 'bots';

/** Who works the most on the projects looked at so far. */
export default function People({ onOpen }: { onOpen: (name: string) => void }) {
  const [text, setText] = useState('');
  const [kind, setKind] = useState<Kind>('humans');
  const [reply, setReply] = useState<Reply | null>(null);
  const [error, setError] = useState('');
  const [reading, setReading] = useState(false);
  const [round, setRound] = useState(0);

  useEffect(() => {
    const stop = new AbortController();
    const timer = window.setTimeout(() => {
      request<Reply>(`/github/people${query({ q: text, kind })}`, 'GET', undefined, stop.signal).then(
        (r) => { setReply(r); setError(''); },
        (err: Error) => { if (err.name !== 'AbortError') setError(err.message); }
      );
    }, 200);
    return () => { window.clearTimeout(timer); stop.abort(); };
  }, [text, kind, round]);

  const read = async () => {
    if (reading) return;
    setReading(true);
    try {
      await request('/github/people/read', 'POST');
      setRound((n) => n + 1);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setReading(false);
    }
  };

  const most = reply?.items[0]?.commits || 1;
  const readLabel = reading ? 'Reading GitHub…' : 'Read top projects';
  return (
    <>
      <HeaderToolbar>
        <HeaderSearch value={text} onChange={setText} placeholder="Search a person or project…" label="Search people" />
        <HeaderTabs label="Kind of account" active={kind} onSelect={setKind} tabs={[{ id: 'humans', label: 'People' }, { id: 'bots', label: 'Bots' }, { id: 'all', label: 'All' }]} />
        <button type="button" className={HEADER_BUTTON} disabled={reading} onClick={() => void read()}>{readLabel}</button>
      </HeaderToolbar>
      {error && <p role="alert" className="px-1 text-xs text-rose-300">{error}</p>}
      {!reply && !error && <LoadingCards text="Loading people…" />}
      {reply && <p className="px-1 text-xs text-zinc-400">Counted from the 20 newest commits of each of {reply.projects} projects you looked at.</p>}
      {reply?.items.length === 0 && (text || kind === 'bots'
        ? <EmptyState title="Nobody found" description="Try other words, or show all accounts." />
        : <EmptyState title="Nobody here yet" description="Read the watched and best projects to see who works on them." actionLabel={readLabel} onAction={() => void read()} />)}
      {reply && reply.items.length > 0 && (
        <ol className={`${CARD} divide-y divide-white/[0.05] overflow-hidden`}>
          {reply.items.map((p, i) => (
            <li key={p.login} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 text-xs">
              <span className="flex min-w-0 flex-[1_1_14rem] items-center gap-3">
                <span className={`w-6 font-mono ${i < 3 ? 'font-bold text-amber-300' : 'text-zinc-500'}`}>{i + 1}</span>
                <Avatar address={p.avatar} size={32} />
                <span className="min-w-0">
                  <span className="flex text-sm font-semibold"><PersonLink login={p.login} account /></span>
                  <span className="text-[11px] text-zinc-400">{p.last_at && `Last commit ${timeAgo(p.last_at)}`}</span>
                </span>
              </span>
              <span className="flex w-48 items-center gap-2">
                <span aria-hidden="true" className="h-2 flex-1 overflow-hidden rounded-full bg-white/[0.06]"><span className="block h-full rounded-full bg-zinc-300" style={{ width: `${(p.commits / most) * 100}%` }} /></span>
                <span className="w-20 text-right font-mono text-zinc-200">{p.commits} {p.commits === 1 ? 'commit' : 'commits'}</span>
              </span>
              <span className="flex min-w-0 flex-[1_1_14rem] flex-wrap gap-1.5">
                {p.names.slice(0, 3).map((n) => <button key={n} type="button" onClick={() => onOpen(n)} className="min-h-6 max-w-full cursor-pointer truncate rounded-md border border-white/[0.08] bg-[#16161c] px-2 text-[11px] text-zinc-100 underline-offset-2 hover:underline">{n}</button>)}
                {p.projects > 3 && <span className="self-center text-zinc-400">and {p.projects - 3} more</span>}
              </span>
            </li>
          ))}
        </ol>
      )}
    </>
  );
}
