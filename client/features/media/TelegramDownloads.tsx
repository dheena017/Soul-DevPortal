import React, { useState } from 'react';
import EmptyState from '../../components/EmptyState';
import { HEADER_BUTTON, HeaderTabs } from '../../components/PageHeader';
import { request } from '../../services/request';
import { formatBytes } from '../../utils/format';
import { Job, Queue, clock } from './telegramTypes';

const CARD = 'neu-card min-w-0 rounded-2xl border border-white/[0.08] bg-[#111115]';
const TEXT: Record<Job['state'], string> = { running: 'Downloading', waiting: 'Waiting', paused: 'Paused', done: 'In the library', failed: 'Failed', cancelled: 'Stopped' };
const TONE: Record<Job['state'], string> = { running: 'text-zinc-100', waiting: 'text-zinc-300', paused: 'text-amber-200', done: 'text-emerald-300', failed: 'text-rose-300', cancelled: 'text-zinc-400' };
const BAR: Partial<Record<Job['state'], string>> = { running: 'bg-zinc-200', paused: 'bg-amber-300', failed: 'bg-rose-400' };
type Group = 'all' | 'active' | 'done' | 'problems';
const inGroup = (job: Job, group: Group) => group === 'all'
  || (group === 'active' && ['running', 'waiting', 'paused'].includes(job.state))
  || (group === 'done' && job.state === 'done')
  || (group === 'problems' && ['failed', 'cancelled'].includes(job.state));

function Tile({ label, value, note }: { label: string; value: string; note?: string }) {
  return <div className={`${CARD} px-4 py-3`}><p className="text-xs text-zinc-400">{label}</p><p className="mt-1 font-mono text-lg font-bold tabular-nums text-white">{value}</p>{note && <p className="text-xs text-zinc-400">{note}</p>}</div>;
}

/** Everything that was asked from Telegram, and how it is doing. */
export default function TelegramDownloads({ queue, problem, onRetry, onQueue, onChats, onOpenSaved, onSay }: {
  queue: Queue | null;
  problem: string;
  onRetry: () => void;
  onQueue: (queue: Queue) => void;
  onChats: () => void;
  onOpenSaved: (chatId: string, messageId: number) => void;
  onSay: (text: string, isError?: boolean) => void;
}) {
  const [group, setGroup] = useState<Group>('all');
  if (!queue && problem) return <EmptyState title="The downloads could not be read" description={problem} actionLabel="Try again" onAction={onRetry} />;
  if (!queue) return <div role="status" className={`${CARD} h-64 motion-safe:animate-pulse`}><span className="sr-only">Loading the downloads…</span></div>;

  const change = (action: 'pause' | 'resume' | 'cancel' | 'remove', job_id?: number) =>
    request<Queue>('/media/telegram/downloads/change', 'POST', { action, job_id }).then(onQueue, (err: Error) => onSay(err.message, true));
  const count = (g: Group) => queue.items.filter((j) => inGroup(j, g)).length;
  const open = queue.items.filter((j) => inGroup(j, 'active'));
  const speed = open.reduce((sum, j) => sum + (j.speed || 0), 0);
  const left = open.reduce((sum, j) => sum + j.size - j.done, 0);
  const moving = open.some((j) => j.state !== 'paused');
  const clearable = queue.items.some((j) => j.state === 'done' || j.state === 'cancelled');
  const stopped = queue.items.some((j) => j.state === 'paused' || j.state === 'failed');
  if (!queue.items.length) return <EmptyState title="No downloads yet" description="Choose files in one of your chats. They appear here, and in the Library when they are done." actionLabel="Open chats" onAction={onChats} />;
  return (
    <>
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <Tile label="Now downloading" value={`${open.filter((j) => j.state === 'running').length} of ${open.length}`} note={queue.wait > 0 ? `Telegram asks to wait ${queue.wait} s` : undefined} />
        <Tile label="Speed" value={`${formatBytes(speed)}/s`} note={speed > 0 && left > 0 ? `about ${clock(Math.round(left / speed))} left` : undefined} />
        <Tile label="Still to come" value={formatBytes(left)} />
        <div className={`${CARD} px-4 py-3`}>
          <p className="text-xs text-zinc-400">Files at the same time</p>
          <div role="group" aria-label="Files at the same time" className="mt-1.5 flex gap-1.5">
            {[1, 2, 3, 4].map((n) => <button key={n} type="button" aria-pressed={queue.workers === n} onClick={() => request<Queue>('/media/telegram/downloads/workers', 'PUT', { count: n }).then(onQueue, (err: Error) => onSay(err.message, true))} className={`h-8 w-9 cursor-pointer rounded-lg border font-mono text-xs ${queue.workers === n ? 'border-white/30 bg-white/[0.12] text-white' : 'border-white/[0.08] bg-[#16161c] text-zinc-300 hover:text-white'}`}>{n}</button>)}
          </div>
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <HeaderTabs<Group> label="Which downloads" active={group} onSelect={setGroup} tabs={[{ id: 'all', label: 'All', count: count('all') }, { id: 'active', label: 'Active', count: count('active') }, { id: 'done', label: 'Finished', count: count('done') }, { id: 'problems', label: 'Problems', count: count('problems') }]} />
        <span className="flex flex-wrap gap-2">
          {moving && <button type="button" className={HEADER_BUTTON} onClick={() => void change('pause')}>Pause all</button>}
          {stopped && <button type="button" className={HEADER_BUTTON} onClick={() => void change('resume')}>Resume all</button>}
          {open.length > 0 && <button type="button" className={HEADER_BUTTON} onClick={() => void change('cancel')}>Stop all</button>}
          {clearable && <button type="button" className={HEADER_BUTTON} title="Removes finished and stopped downloads from this list. Saved files stay in the library; failed ones stay so you can try again." onClick={() => void change('remove')}>Clear finished</button>}
        </span>
      </div>
      <ul className={`${CARD} divide-y divide-white/[0.05] overflow-hidden`}>
        {queue.items.filter((j) => inGroup(j, group)).map((j) => {
          const part = Math.min(100, (100 * j.done) / j.size);
          return (
            <li key={j.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 text-xs">
              <div className="min-w-0 flex-[1_1_16rem]">
                <p className="truncate text-sm font-semibold text-zinc-100" title={j.name}>{j.name}</p>
                <p className="truncate text-zinc-400">{j.chat} · <span className={TONE[j.state]}>{TEXT[j.state]}</span>{j.message && ` · ${j.message}`}</p>
                {BAR[j.state] && <div role="progressbar" aria-label={j.name} aria-valuenow={Math.round(part)} aria-valuemin={0} aria-valuemax={100} className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/[0.08]"><div className={`h-full rounded-full ${BAR[j.state]}`} style={{ width: `${part}%` }} /></div>}
              </div>
              <span className="whitespace-nowrap font-mono text-zinc-300">{j.state === 'done' || !j.done ? formatBytes(j.size) : `${formatBytes(j.done)} of ${formatBytes(j.size)}`}{j.speed > 0 && ` · ${formatBytes(j.speed)}/s`}</span>
              <span className="flex gap-1.5">
                {(j.state === 'running' || j.state === 'waiting') && <button type="button" className={HEADER_BUTTON} aria-label={`Pause ${j.name}`} onClick={() => void change('pause', j.id)}>Pause</button>}
                {(j.state === 'paused' || j.state === 'failed' || j.state === 'cancelled') && <button type="button" className={HEADER_BUTTON} aria-label={`Resume ${j.name}`} onClick={() => void change('resume', j.id)}>{j.state === 'paused' ? 'Resume' : 'Try again'}</button>}
                {j.state === 'done' && <button type="button" className={HEADER_BUTTON} aria-label={`Open ${j.name}`} onClick={() => onOpenSaved(j.chat_id, j.msg_id)}>Open</button>}
                {inGroup(j, 'active')
                  ? <button type="button" className={HEADER_BUTTON} aria-label={`Stop ${j.name}`} onClick={() => void change('cancel', j.id)}>Stop</button>
                  : <button type="button" className={HEADER_BUTTON} aria-label={`Remove ${j.name} from the list`} title={j.state === 'done' ? 'The file stays in the library' : 'The unfinished part is deleted'} onClick={() => void change('remove', j.id)}>✕</button>}
              </span>
            </li>
          );
        })}
        {!count(group) && <li className="px-4 py-3 text-xs text-zinc-400">Nothing here.</li>}
      </ul>
      <p className="break-all px-1 text-xs text-zinc-400">Saved in {queue.folder}</p>
    </>
  );
}
