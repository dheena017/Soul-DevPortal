import React, { useEffect, useState } from 'react';
import EmptyState from '../../components/EmptyState';
import { HEADER_BUTTON, HeaderSearch } from '../../components/PageHeader';
import { Dialog, FIELD, MoreButton, PRIMARY_BUTTON } from '../../components/ToolUi';
import { formatCount, timeAgo } from '../../utils/format';
import { Avatar, CARD, Dot, LoadingCards, RepoBadges, RepoTabs, ScoreBadge, Stars, ownerPicture } from './parts';
import { Collection, Filters, NO_FILTERS, Repo, RepoActions } from './types';

const SORTS = [['score', 'Best score'], ['stars', 'Most stars'], ['forks', 'Most forks'], ['updated', 'Newest work'], ['seen', 'Newly found']];
const MAX_COMPARED = 4;
const WIDE = '(min-width: 1280px)';
const toggled = (list: string[], name: string) => (list.includes(name) ? list.filter((n) => n !== name) : [...list, name]);
const option = (on: boolean) => `min-h-8 cursor-pointer rounded-lg border px-2.5 text-left text-[11px] font-medium ${on ? 'border-white/30 bg-white/[0.1] text-white' : 'border-white/[0.08] bg-[#16161c] text-zinc-300 hover:text-white'}`;

function Choice({ on, onClick, children }: { key?: React.Key; on: boolean; onClick: () => void; children: React.ReactNode }) {
  return <button type="button" aria-pressed={on} className={option(on)} onClick={onClick}>{children}</button>;
}

function Group({ title, grid = true, children }: { title: string; grid?: boolean; children: React.ReactNode }) {
  return (
    <fieldset className="min-w-0">
      <legend className="mb-2 text-xs font-semibold text-zinc-300">{title}</legend>
      <div className={grid ? 'grid grid-cols-2 gap-1.5' : 'flex flex-wrap gap-1.5'}>{children}</div>
    </fieldset>
  );
}

function FilterPanel({ filters, saved, onChange }: { filters: Filters; saved: Collection | null; onChange: (filters: Filters) => void }) {
  const [all, setAll] = useState(false);
  const set = (part: Partial<Filters>) => onChange({ ...filters, ...part });
  const languages = saved?.languages ?? [];
  const topics = [...new Set([...filters.topics, ...(saved?.topics.map((t) => t.name) ?? [])])].slice(0, 14);
  const monthAgo = () => new Date(Date.now() - 30 * 86_400_000).toISOString().slice(0, 10);
  return (
    <div className="flex flex-col gap-4 p-4 text-xs">
      <Group title="Quick choices">
        <Choice on={filters.minStars >= 1000} onClick={() => set({ minStars: filters.minStars >= 1000 ? 0 : 1000 })}>1k+ stars</Choice>
        <Choice on={filters.licensed} onClick={() => set({ licensed: !filters.licensed })}>Has a licence</Choice>
        <Choice on={filters.active} onClick={() => set({ active: !filters.active })}>Not archived</Choice>
        <Choice on={Boolean(filters.updatedAfter)} onClick={() => set({ updatedAfter: filters.updatedAfter ? '' : monthAgo() })}>Work this month</Choice>
      </Group>
      <Group title="Order">
        {SORTS.map(([id, label]) => <Choice key={id} on={filters.sort === id} onClick={() => set({ sort: id })}>{label}</Choice>)}
      </Group>
      <Group title="Languages">
        {(all ? languages : languages.slice(0, 8)).map((l) => (
          <Choice key={l.name} on={filters.languages.includes(l.name)} onClick={() => set({ languages: toggled(filters.languages, l.name) })}>
            <span className="flex min-w-0 items-center gap-1.5"><Dot language={l.name} /><span className="min-w-0 flex-1 truncate">{l.name}</span><span className="font-mono text-zinc-400">{l.count}</span></span>
          </Choice>
        ))}
        {languages.length > 8 && <button type="button" className="col-span-2 min-h-6 cursor-pointer text-left text-zinc-100 underline-offset-2 hover:underline" onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show all ${languages.length}`}</button>}
      </Group>
      <Group title="Limits">
        {([['minStars', 'Stars from'], ['minForks', 'Forks from']] as const).map(([key, label]) => (
          <label key={key} className="flex min-w-0 flex-col gap-1 text-zinc-400">{label}
            <input type="number" min={0} className={FIELD} value={filters[key] || ''} placeholder="0" onChange={(e) => set({ [key]: Math.max(0, Math.floor(Number(e.target.value)) || 0) })} />
          </label>
        ))}
        {([['createdAfter', 'Made after'], ['updatedAfter', 'Work after']] as const).map(([key, label]) => (
          <label key={key} className="flex min-w-0 flex-col gap-1 text-zinc-400">{label}
            <input type="date" className={`${FIELD} !px-2 [color-scheme:dark]`} value={filters[key]} onChange={(e) => set({ [key]: e.target.value })} />
          </label>
        ))}
      </Group>
      {topics.length > 0 && (
        <Group title="Topics" grid={false}>
          {topics.map((t) => <Choice key={t} on={filters.topics.includes(t)} onClick={() => set({ topics: toggled(filters.topics, t) })}>#{t}</Choice>)}
        </Group>
      )}
    </div>
  );
}

interface Fact { label: string; show: (r: Repo) => string; rank?: (r: Repo) => number }
const FACTS: Fact[] = [
  { label: 'Score', show: (r) => `${r.score} of 100`, rank: (r) => r.score },
  { label: 'Stars', show: (r) => r.stars.toLocaleString(), rank: (r) => r.stars },
  { label: 'Forks', show: (r) => r.forks.toLocaleString(), rank: (r) => r.forks },
  { label: 'Open issues', show: (r) => r.issues.toLocaleString() },
  { label: 'Language', show: (r) => r.language || 'Not known' },
  { label: 'Licence', show: (r) => r.license || 'None' },
  { label: 'Last code', show: (r) => (r.pushed_at ? timeAgo(r.pushed_at) : 'Not known'), rank: (r) => Date.parse(r.pushed_at) || 0 },
  { label: 'Created', show: (r) => (r.created_at ? timeAgo(r.created_at) : 'Not known') },
  { label: 'Archived', show: (r) => (r.archived ? 'Yes' : 'No') },
];

function Compare({ repos, onClose, onRemove, onOpen }: { repos: Repo[]; onClose: () => void; onRemove: (repo: Repo) => void; onOpen: (name: string) => void }) {
  return (
    <Dialog title={`Compare ${repos.length} projects`} onClose={onClose}>
      <div className="overflow-x-auto" tabIndex={0} aria-label="Comparison">
        <table className="w-full border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-white/[0.1]">
              <th scope="col" className="py-2 pr-4 font-semibold text-zinc-400">Fact</th>
              {repos.map((r) => (
                <th key={r.full_name} scope="col" className="min-w-40 px-3 py-2 align-top">
                  <button type="button" className="cursor-pointer break-all text-left font-bold text-white hover:underline" onClick={() => onOpen(r.full_name)}>{r.full_name}</button>
                  <button type="button" aria-label={`Remove ${r.full_name}`} className="ml-2 min-h-6 min-w-6 cursor-pointer text-zinc-400 hover:text-rose-300" onClick={() => onRemove(r)}>✕</button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-white/[0.06]">
            {FACTS.map(({ label, show, rank }) => {
              const best = rank && repos.length > 1 ? Math.max(...repos.map(rank)) : null;
              return (
                <tr key={label}>
                  <th scope="row" className="py-2 pr-4 font-medium text-zinc-400">{label}</th>
                  {repos.map((r) => {
                    const wins = rank !== undefined && rank(r) === best;
                    return <td key={r.full_name} className={`px-3 py-2 font-mono ${wins ? 'font-bold text-emerald-300' : 'text-zinc-100'}`}>{show(r)}{wins && <span className="sr-only"> (best)</span>}</td>;
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Dialog>
  );
}

function Row({ repo, selected, picked, full, onPick, onChoose }: { key?: React.Key; repo: Repo; selected: boolean; picked: boolean; full: boolean; onPick: () => void; onChoose: () => void }) {
  return (
    <li className={`flex items-start gap-3 px-3 py-3 sm:px-4 ${selected ? 'bg-white/[0.06]' : 'hover:bg-white/[0.03]'}`}>
      <input type="checkbox" aria-label={`Compare ${repo.full_name}`} title="Compare" className="mt-2 h-4 w-4 shrink-0 cursor-pointer accent-zinc-200" checked={picked} disabled={!picked && full} onChange={onPick} />
      <button type="button" aria-current={selected || undefined} onClick={onChoose} className="flex min-w-0 flex-1 cursor-pointer items-start gap-3 text-left">
        <Avatar address={ownerPicture(repo)} size={32} />
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
            <span className="break-all text-sm font-semibold text-white">{repo.full_name}</span>
            <Stars repo={repo} />
            {repo.watched && <span className="text-[11px] font-semibold text-emerald-300">Watching</span>}
          </span>
          <span className="mt-0.5 line-clamp-2 break-words text-xs text-zinc-300">{repo.description || 'No description.'}</span>
          <span className="mt-1 flex flex-wrap items-center gap-x-3 text-[11px] text-zinc-400">
            {repo.language && <span className="inline-flex items-center gap-1.5"><Dot language={repo.language} />{repo.language}</span>}
            <span>{formatCount(repo.forks)} forks</span>
            {repo.pushed_at && <span>{timeAgo(repo.pushed_at)}</span>}
            {repo.archived && <span className="text-rose-300">Archived</span>}
            {repo.gone && <span className="text-rose-300">Not on GitHub any more</span>}
          </span>
        </span>
      </button>
      <ScoreBadge score={repo.score} />
    </li>
  );
}

export default function Explorer({ filters, saved, refreshing, loadingMore, onFilters, onMore, onRefresh, onFind, onOpen, onWatch, onTopic }: RepoActions & {
  filters: Filters;
  saved: Collection | null;
  refreshing: boolean;
  loadingMore: boolean;
  onFilters: (filters: Filters) => void;
  onMore: () => void;
  onRefresh: () => void;
  onFind: () => void;
}) {
  const [chosen, setChosen] = useState('');
  const [compared, setCompared] = useState<Repo[]>([]);
  const [comparing, setComparing] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  const [wide, setWide] = useState(() => window.matchMedia(WIDE).matches);
  useEffect(() => {
    const media = window.matchMedia(WIDE);
    const change = () => setWide(media.matches);
    media.addEventListener('change', change);
    return () => media.removeEventListener('change', change);
  }, []);
  const repo = saved?.items.find((r) => r.full_name === chosen) ?? saved?.items[0];
  const used = filters.languages.length + filters.topics.length
    + [filters.minStars, filters.minForks, filters.createdAfter, filters.updatedAfter, filters.licensed, filters.active].filter(Boolean).length;
  const isCompared = (r: Repo) => compared.some((c) => c.full_name === r.full_name);
  const compare = (r: Repo) => setCompared(isCompared(r) ? compared.filter((c) => c.full_name !== r.full_name) : [...compared, r].slice(0, MAX_COMPARED));

  return (
    <>
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[16.5rem_minmax(0,1fr)] xl:grid-cols-[16.5rem_minmax(0,1fr)_minmax(0,25rem)]">
        <aside aria-label="Filters" className={CARD}>
          <div className="flex min-h-12 items-center justify-between gap-2 border-b border-white/[0.08] px-4 py-2">
            <h2 className="text-sm font-semibold text-white">Filters{used > 0 && <span className="ml-1.5 rounded bg-white/[0.12] px-1.5 font-mono text-[11px] text-white">{used}</span>}</h2>
            <span className="flex gap-2">
              {(used > 0 || filters.q) && <button type="button" className={HEADER_BUTTON} onClick={() => onFilters({ ...NO_FILTERS, sort: filters.sort })}>Clear</button>}
              <button type="button" aria-expanded={showFilters} className={`${HEADER_BUTTON} lg:hidden`} onClick={() => setShowFilters(!showFilters)}>{showFilters ? 'Hide' : 'Show'}</button>
            </span>
          </div>
          <div className={showFilters ? '' : 'hidden lg:block'}><FilterPanel filters={filters} saved={saved} onChange={onFilters} /></div>
        </aside>

        <section aria-label="Projects" className="flex min-w-0 flex-col gap-3">
          <div className="flex items-center gap-2">
            <HeaderSearch value={filters.q} onChange={(q) => onFilters({ ...filters, q })} placeholder="Search your catalogue…" label="Search the catalogue" />
            <button type="button" className={HEADER_BUTTON} disabled={refreshing || !saved?.items.length} onClick={onRefresh}>{refreshing ? 'Reading GitHub…' : 'Refresh'}</button>
          </div>
          <div className="flex min-h-9 flex-wrap items-center justify-between gap-2 px-1 text-xs text-zinc-400">
            <span role="status">{saved ? `${saved.total.toLocaleString()} projects` : 'Loading…'}</span>
            {compared.length > 0 ? (
              <span className="flex items-center gap-2">
                {compared.length} of {MAX_COMPARED} chosen
                <button type="button" className={PRIMARY_BUTTON} disabled={compared.length < 2} onClick={() => setComparing(true)}>Compare</button>
                <button type="button" className={HEADER_BUTTON} onClick={() => setCompared([])}>Clear</button>
              </span>
            ) : <span>Tick two or more to compare them</span>}
          </div>
          {!saved && <LoadingCards wide text="Loading the catalogue…" />}
          {saved?.items.length === 0 && <EmptyState title="No projects here" description="Use fewer filters, or search GitHub for more." actionLabel="Search GitHub" onAction={onFind} />}
          {saved && saved.items.length > 0 && (
            <>
              <ul className={`${CARD} divide-y divide-white/[0.05] overflow-hidden`}>
                {saved.items.map((r) => (
                  <Row key={r.full_name} repo={r} selected={wide && r.full_name === repo?.full_name} picked={isCompared(r)} full={compared.length >= MAX_COMPARED} onPick={() => compare(r)} onChoose={() => (wide ? setChosen(r.full_name) : onOpen(r.full_name))} />
                ))}
              </ul>
              <MoreButton shown={saved.items.length} total={saved.total} busy={loadingMore} onClick={onMore} />
            </>
          )}
        </section>

        {wide && repo && (
          <aside aria-label={`About ${repo.full_name}`} className={`${CARD} sticky top-2 flex max-h-[calc(100dvh-9rem)] flex-col gap-3.5 overflow-y-auto p-4`}>
            <div className="flex items-start gap-3">
              <Avatar address={ownerPicture(repo)} size={40} />
              <div className="min-w-0">
                <h2 className="break-all text-base font-bold text-white">{repo.full_name}</h2>
                <p className="mt-0.5 break-words text-xs leading-relaxed text-zinc-300">{repo.description || 'No description.'}</p>
              </div>
            </div>
            <RepoBadges repo={repo} />
            <div className="flex flex-wrap gap-2">
              <button type="button" className={PRIMARY_BUTTON} onClick={() => onOpen(repo.full_name)}>Full report</button>
              <button type="button" aria-pressed={repo.watched} className={`${HEADER_BUTTON} !h-9 ${repo.watched ? 'text-emerald-300' : ''}`} onClick={() => onWatch(repo)}>{repo.watched ? 'Watching' : 'Watch'}</button>
              <a className={`${HEADER_BUTTON} !h-9`} href={`https://github.com/${repo.full_name}`} target="_blank" rel="noreferrer">GitHub ↗</a>
            </div>
            <RepoTabs key={repo.full_name} repo={repo} onTopic={onTopic} narrow />
          </aside>
        )}
      </div>
      {comparing && compared.length > 0 && <Compare repos={compared} onClose={() => setComparing(false)} onRemove={compare} onOpen={onOpen} />}
    </>
  );
}
