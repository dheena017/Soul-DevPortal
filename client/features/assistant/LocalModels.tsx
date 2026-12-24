import React, { useCallback, useEffect, useState } from 'react';
import { HEADER_BUTTON } from '../../components/PageHeader';
import {
  cancelLocalModel, fetchLocalModels, installLocalModel, removeLocalModel,
  type LocalModel, type LocalModelsReply, type ModelJob,
} from '../../services/localModelsStore';
import { FIELD, GROUP, PRIMARY_BUTTON } from './settingsStyles';

const LEVELS = [
  ['installed', 'On this computer', 'ready to use'],
  ['light', 'Light', 'under 2 GB, fastest'],
  ['medium', 'Medium', '2 to 6 GB'],
  ['large', 'Large', '6 to 16 GB, slow without a graphics card'],
  ['huge', 'Very large', 'over 16 GB, for strong computers'],
] as const;
const USES = { chat: 'Chat', code: 'Coding', reasoning: 'Reasoning' };
const FITS = {
  good: ['Fits now', 'text-emerald-300'],
  tight: ['Close apps first', 'text-amber-300'],
  too_big: ['Too big for this computer', 'text-rose-300'],
} as const;
const FILTERS = [['all', 'All models'], ['installed', 'Installed'], ['fits', 'Fits this computer'], ['chat', 'Chat'], ['code', 'Coding'], ['reasoning', 'Reasoning']] as const;

const gb = (bytes: number) => `${(bytes / 1e9).toFixed(bytes < 1e10 ? 1 : 0)} GB`;
const problemText = (err: unknown) => (err instanceof TypeError ? 'The portal backend is not running.' : (err as Error).message);

function Progress({ job, onCancel }: { job: ModelJob; onCancel: () => void }) {
  const percent = job.total ? Math.min(100, Math.floor((job.done / job.total) * 100)) : 0;
  if (job.state === 'failed') {
    return (
      <div className="mt-2 flex items-center gap-3">
        <p role="alert" className="min-w-0 flex-1 text-xs text-rose-300">{job.error}</p>
        <button type="button" className={HEADER_BUTTON} onClick={onCancel}>Dismiss</button>
      </div>
    );
  }
  return (
    <div className="mt-2 flex items-center gap-3">
      <div className="min-w-0 flex-1">
        <div role="progressbar" aria-label={`Installing ${job.name}`} aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100} className="h-1.5 overflow-hidden rounded-full bg-zinc-700">
          <div className="h-full bg-[#7c9cff] transition-[width]" style={{ width: `${percent}%` }} />
        </div>
        <p className="mt-1 text-xs text-zinc-400">
          {job.state === 'waiting' ? 'Waiting for the other download' : percent === 100 ? 'Finishing…' : `${percent}% · ${gb(job.done)} of ${gb(job.total)}`}
        </p>
      </div>
      <button type="button" className={HEADER_BUTTON} onClick={onCancel}>Cancel</button>
    </div>
  );
}

interface Props {
  /** Whether the local AI answers the requests now, instead of an online one. */
  active: boolean;
  onUse: (name: string) => Promise<unknown>;
}

/** The AI models on this computer: pick one, install more, or remove them. */
export default function LocalModels({ active, onUse }: Props) {
  const [data, setData] = useState<LocalModelsReply | null>(null);
  const [problem, setProblem] = useState('');
  const [filter, setFilter] = useState<(typeof FILTERS)[number][0]>('all');
  const [search, setSearch] = useState('');
  const [other, setOther] = useState('');
  const [busy, setBusy] = useState(false);
  const [removing, setRemoving] = useState('');

  const load = useCallback(async () => {
    try {
      setData(await fetchLocalModels());
    } catch (err) {
      setProblem(problemText(err));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const downloading = !!data?.jobs.some((j) => j.state !== 'failed');
  useEffect(() => {
    if (!downloading) return;
    // The next check starts only after the last one was answered
    const timer = setTimeout(() => void load(), 1000);
    return () => clearTimeout(timer);
  }, [downloading, data, load]);

  const run = async (work: () => Promise<unknown>) => {
    setBusy(true);
    setProblem('');
    try {
      await work();
      await load();
      return true;
    } catch (err) {
      setProblem(problemText(err));
      return false;
    } finally {
      setBusy(false);
    }
  };

  if (!data) return problem
    ? <p role="alert" className="text-sm text-rose-300">{problem}</p>
    : <p role="status" className="text-sm text-zinc-400">Looking for local models…</p>;

  const ready = data.state === 'ready';
  const word = search.trim().toLowerCase();
  const shown = data.models.filter((m) =>
    (!word || `${m.name} ${m.about} ${USES[m.use]}`.toLowerCase().includes(word))
    && (filter === 'all' || (filter === 'installed' ? m.installed : filter === 'fits' ? m.fit !== 'too_big' : m.use === filter)));
  const installed = data.models.filter((m) => m.installed);
  const missing = ready && !installed.some((m) => m.name === data.selected);
  // Downloads typed in by name have no row in the list
  const extraJobs = data.jobs.filter((j) => !data.models.some((m) => m.name === j.name));

  const row = (m: LocalModel) => {
    const job = data.jobs.find((j) => j.name === m.name);
    const inUse = m.installed && m.name === data.selected;
    const [fitLabel, fitColor] = FITS[m.fit];
    return (
      <li key={m.name} className={`px-4 py-3 ${inUse ? 'bg-[#7c9cff]/10' : ''}`}>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <div className="min-w-44 flex-1">
            <p className="flex flex-wrap items-center gap-2 text-sm font-semibold text-zinc-100">
              <span className="break-all">{m.name}</span>
              {inUse && <span className="rounded-md bg-[#7c9cff]/20 px-1.5 py-0.5 text-xs font-medium text-[#b9c9ff]">{active ? 'In use' : 'Backup'}</span>}
            </p>
            <p className="mt-0.5 text-xs leading-relaxed text-zinc-400">{m.about}</p>
            <p className="mt-0.5 text-xs text-zinc-400">{[USES[m.use], m.license].filter(Boolean).join(' · ')}</p>
          </div>
          <p className="w-32 text-xs sm:text-right">
            <span className="block font-semibold text-zinc-200">{gb(m.size)}</span>
            <span className={fitColor}>{fitLabel}</span>
          </p>
          <div className="flex items-center gap-2 sm:w-36 sm:justify-end">
            {removing === m.name ? (
              <>
                <button type="button" disabled={busy} aria-label={`Delete ${m.name}`} className={`${HEADER_BUTTON} text-rose-300`} onClick={() => void run(() => removeLocalModel(m.name)).then(() => setRemoving(''))}>Delete</button>
                <button type="button" aria-label={`Keep ${m.name}`} className={HEADER_BUTTON} onClick={() => setRemoving('')}>Keep</button>
              </>
            ) : m.installed ? (
              <>
                {!inUse && <button type="button" disabled={busy} aria-label={`Remove ${m.name}`} className={HEADER_BUTTON} onClick={() => setRemoving(m.name)}>Remove</button>}
                {!(inUse && active) && <button type="button" disabled={busy} aria-label={`Use ${m.name}`} className={PRIMARY_BUTTON} onClick={() => void run(() => onUse(m.name))}>Use</button>}
              </>
            ) : (!job || job.state === 'failed') && (
              <button type="button" disabled={busy || !ready} aria-label={`Install ${m.name}`} className={`${HEADER_BUTTON} disabled:opacity-40`} onClick={() => void run(() => installLocalModel(m.name))}>Install</button>
            )}
          </div>
        </div>
        {job && <Progress job={job} onCancel={() => void run(() => cancelLocalModel(m.name))} />}
      </li>
    );
  };

  return (
    <div className="space-y-5">
      <dl className="grid grid-cols-1 gap-x-6 gap-y-2 border-y border-white/[0.08] py-3 text-sm sm:grid-cols-3">
        {[
          [active ? 'Model in use' : 'Backup model', data.selected],
          ['Memory free', `${gb(data.memory_free)} of ${gb(data.memory_total)}`],
          ['Disk free', gb(data.disk_free)],
        ].map(([name, value]) => (
          <div key={name} className="flex justify-between gap-3 sm:block">
            <dt className="text-xs text-zinc-400">{name}</dt>
            <dd className="break-all font-semibold text-zinc-100">{value}</dd>
          </div>
        ))}
      </dl>
      {!ready && (
        <div role="alert" className="flex flex-wrap items-center gap-3 rounded-lg border border-amber-400/40 bg-amber-500/10 px-3 py-2 text-sm text-amber-200">
          <span className="min-w-0 flex-1">{data.problem}</span>
          {data.state === 'missing' && <a href="https://ollama.com/download" target="_blank" rel="noreferrer" className={HEADER_BUTTON}>Get Ollama</a>}
          <button type="button" disabled={busy} className={HEADER_BUTTON} onClick={() => void run(async () => undefined)}>Try again</button>
        </div>
      )}
      {missing && <p className="text-xs text-amber-300">{data.selected} is chosen but not installed. Install it, or use another model.</p>}
      {problem && <p role="alert" className="text-sm text-rose-300">{problem}</p>}

      <div className="flex gap-2">
        <input type="search" aria-label="Search models" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search models" className={FIELD} />
        <select aria-label="Show" value={filter} onChange={(e) => setFilter(e.target.value as typeof filter)} className={`${FIELD} max-w-44`}>
          {FILTERS.map(([id, label]) => <option key={id} value={id}>{label}{id === 'installed' ? ` (${installed.length})` : ''}</option>)}
        </select>
      </div>

      {extraJobs.map((job) => (
        <div key={job.name} className={`${GROUP} px-4 py-3`}>
          <p className="break-all text-sm font-semibold">{job.name}</p>
          <Progress job={job} onCancel={() => void run(() => cancelLocalModel(job.name))} />
        </div>
      ))}

      {LEVELS.map(([level, title, hint]) => {
        const rows = shown.filter((m) => (m.installed ? 'installed' : m.level) === level);
        return rows.length > 0 && (
          <section key={level} aria-label={`${title} models`} className="space-y-2">
            <h4 className="text-sm font-semibold text-zinc-200">{title} <span className="text-xs font-normal text-zinc-400">{hint}</span></h4>
            <ul className={GROUP}>{rows.map(row)}</ul>
          </section>
        );
      })}
      {shown.length === 0 && <p className="text-sm text-zinc-400">No model matches.</p>}

      <form
        className="flex gap-2 border-t border-white/[0.08] pt-5"
        onSubmit={(e) => {
          e.preventDefault();
          if (other.trim()) void run(() => installLocalModel(other)).then((ok) => ok && setOther(''));
        }}
      >
        <input aria-label="Other model name" value={other} onChange={(e) => setOther(e.target.value)} placeholder="Other model from ollama.com, like qwen3:4b" className={FIELD} />
        <button type="submit" disabled={busy || !ready || !other.trim()} className={`${HEADER_BUTTON} shrink-0 disabled:opacity-40`}>Install</button>
      </form>
    </div>
  );
}
