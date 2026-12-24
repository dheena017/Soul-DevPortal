import React, { useCallback, useEffect, useRef, useState } from 'react';
import PageHeader, { HEADER_BUTTON, HeaderTabs } from '../../components/PageHeader';
import EmptyState from '../../components/EmptyState';
import { Chip, FIELD, MoreButton, PRIMARY_BUTTON, Panel, StatusLine } from '../../components/ToolUi';
import { query, request } from '../../services/request';
import { formatCount, timeAgo } from '../../utils/format';
import Dashboard, { changeText } from './Dashboard';
import Explorer from './Explorer';
import Feed from './Feed';
import People from './People';
import { Avatar, Budget, CARD, CloneBar, Limit, LoadingCards, RepoBadges, RepoStats, TopicRow, ownerPicture } from './parts';
import RepoReport from './RepoReport';
import { Change, Collection, Filters, NO_FILTERS, Repo, RepoActions } from './types';

interface Status {
  limits: Record<string, Limit>;
  signed_in: boolean;
  ai_model: string | null;
  folder: string;
  total: number;
}

interface SearchReply {
  items: Repo[];
  total: number;
  understood: string[];
  query: string;
  by_ai: boolean;
  note: string;
}

interface Monitor {
  instructions: Array<{ id: number; text: string; checked_at: number | null; fresh: string[]; understood: string[] }>;
  watched: Array<{ full_name: string; checked_at: number | null; repo: Repo | null }>;
  changes: Change[];
  topics: string[];
}

export interface DownloadJob {
  full_name: string;
  state: 'running' | 'done' | 'failed' | 'cancelled';
  message: string;
  folder: string;
}

const SECTIONS = ['dashboard', 'feed', 'explorer', 'find', 'watchlist', 'people'] as const;
type Section = (typeof SECTIONS)[number];
const EXAMPLES = ['python ai agents with more than 1k stars', 'new rust tools this week', 'beginner friendly typescript projects', 'telegram downloader MIT licence', 'https://github.com/microsoft', 'https://github.com/topics/mcp'];
const STALE_SECONDS = 1800;
const OLD_FACTS_SECONDS = 86400;
const REFRESH_BATCH = 30;

const factsAge = (repo: Repo) => Date.now() / 1000 - (repo.fetched_at || 0);

function RepoCard({ repo, onOpen, onWatch, onTopic }: { key?: React.Key; repo: Repo } & RepoActions) {
  return (
    <li className={`${CARD} flex flex-col gap-3 p-4`}>
      <div className="flex items-start gap-3">
        <Avatar address={ownerPicture(repo)} size={36} />
        <div className="min-w-0 flex-1">
          <button type="button" onClick={() => onOpen(repo.full_name)} className="min-h-6 cursor-pointer break-all text-left text-sm font-bold text-white hover:underline">{repo.full_name}</button>
          <p className="line-clamp-2 break-words text-xs leading-relaxed text-zinc-300">{repo.description || 'No description.'}</p>
        </div>
      </div>
      <RepoBadges repo={repo} />
      <RepoStats repo={repo} />
      <CloneBar name={repo.full_name} />
      <TopicRow topics={repo.topics.slice(0, 5)} onTopic={onTopic} />
      <div className="mt-auto flex flex-wrap items-center gap-2 border-t border-white/[0.08] pt-3">
        <button type="button" className={HEADER_BUTTON} onClick={() => onOpen(repo.full_name)}>Full report</button>
        <button type="button" aria-pressed={repo.watched} aria-label={`Watch ${repo.full_name}`} onClick={() => onWatch(repo)} className={`${HEADER_BUTTON} ${repo.watched ? 'text-emerald-300' : ''}`}>{repo.watched ? 'Watching' : 'Watch'}</button>
        <a className={HEADER_BUTTON} href={`https://github.com/${repo.full_name}`} target="_blank" rel="noreferrer" aria-label={`Open ${repo.full_name} on GitHub`}>GitHub ↗</a>
      </div>
    </li>
  );
}

export default function GitHubMonitorView({ active, onNavigate }: { active: string; onNavigate: (id: string) => void }) {
  const place = active.startsWith('github/') ? active.slice(7) : 'dashboard';
  const opened = place.includes('/') ? place : '';
  const tab: Section = SECTIONS.find((id) => id === place) ?? 'dashboard';
  const lastPlace = useRef('github');
  useEffect(() => { if (!opened) lastPlace.current = active; }, [opened, active]);
  const setTab = useCallback((id: Section) => onNavigate(id === 'dashboard' ? 'github' : `github/${id}`), [onNavigate]);
  const [status, setStatus] = useState<Status | null>(null);
  const [message, setMessage] = useState<{ text: string; isError?: boolean } | null>(null);
  // A message belongs to the page it appeared on
  useEffect(() => setMessage(null), [active]);
  const [instruction, setInstruction] = useState('');
  const [useAi, setUseAi] = useState(false);
  const [searching, setSearching] = useState(false);
  const [checking, setChecking] = useState(false);
  const [checkNote, setCheckNote] = useState<{ text: string; isError?: boolean } | null>(null);
  const [limits, setLimits] = useState<Record<string, Limit>>({});
  const [loadingMore, setLoadingMore] = useState(false);
  /** Projects already read again in this visit, so turning filters on and off does not ask GitHub again. */
  const asked = useRef(new Set<string>());
  /** When the watchlist was last checked by itself in this visit. */
  const autoChecked = useRef(0);
  const usedUp = useRef(false);
  usedUp.current = Boolean(limits.core && limits.core.remaining <= 0 && limits.core.reset * 1000 > Date.now());
  const [found, setFound] = useState<(SearchReply & { text: string; ai: boolean; page: number }) | null>(null);
  const [filters, setFilters] = useState<Filters>(NO_FILTERS);
  const [watchedNow, setWatchedNow] = useState<Record<string, boolean>>({});
  const [newTopic, setNewTopic] = useState('');
  const [saved, setSaved] = useState<Collection | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [monitor, setMonitor] = useState<Monitor | null>(null);
  const [downloads, setDownloads] = useState<DownloadJob[]>([]);

  const fail = useCallback((err: unknown) => setMessage({ text: (err as Error).message, isError: true }), []);
  const loadStatus = useCallback(() => request<Status>('/github/status').then((s) => { setStatus(s); setLimits((l) => ({ ...l, ...s.limits })); }, fail), [fail]);
  /** Asks GitHub how many requests are left; this question is free, and the server asks at most once a minute. */
  const loadLimits = useCallback(() => request<{ limits: Record<string, Limit> }>('/github/limits').then((r) => setLimits((l) => ({ ...l, ...r.limits })), () => {}), []);
  const loadDownloads = useCallback(() => request<{ items: DownloadJob[] }>('/github/downloads').then((r) => setDownloads(r.items), () => {}), []);

  useEffect(() => {
    void loadStatus();
    void loadDownloads();
    void loadLimits();
  }, [loadStatus, loadDownloads, loadLimits]);

  const running = downloads.some((d) => d.state === 'running');
  useEffect(() => {
    if (!running) return undefined;
    const timer = window.setInterval(loadDownloads, 1500);
    return () => window.clearInterval(timer);
  }, [running, loadDownloads]);

  const search = async (text: string, ai = useAi, page = 1) => {
    if (!text.trim() || searching) return;
    setSearching(true);
    setMessage(null);
    try {
      const reply = await request<SearchReply>('/github/search', 'POST', { instruction: text, use_ai: ai, page });
      setFound((old) => ({
        ...reply, text, ai, page,
        items: page > 1 && old ? [...old.items, ...reply.items.filter((r) => !old.items.some((o) => o.full_name === r.full_name))] : reply.items,
      }));
      void loadStatus();
    } catch (err) {
      fail(err);
    } finally {
      setSearching(false);
    }
  };

  /** Asks GitHub for today's facts about saved projects and puts them on the cards that are shown. */
  const refreshSaved = useCallback(async (repos: Repo[], signal?: AbortSignal, quiet = false) => {
    repos = quiet ? repos.filter((r) => !asked.current.has(r.full_name)) : repos;
    if (!repos.length) return;
    repos.forEach((r) => asked.current.add(r.full_name));
    setRefreshing(true);
    try {
      for (let i = 0; i < repos.length; i += REFRESH_BATCH) {
        const names = repos.slice(i, i + REFRESH_BATCH).map((r) => r.full_name);
        const reply = await request<{ items: Array<Repo & { asked: string }>; gone: string[]; problem: string }>('/github/refresh', 'POST', { names, look_up: !quiet }, signal);
        const fresh = new Map(reply.items.map((r) => [r.asked, r]));
        setSaved((s) => s && { ...s, items: s.items.map((r) => fresh.get(r.full_name) ?? (reply.gone.includes(r.full_name) ? { ...r, gone: true, fetched_at: Date.now() / 1000 } : r)) });
        if (reply.problem) {
          // Read by itself, a refused refresh is only a note: the saved facts are still shown
          setMessage(quiet ? { text: `Showing saved facts. ${reply.problem}` } : { text: reply.problem, isError: true });
          break;
        }
      }
    } catch (err) {
      if ((err as Error).name !== 'AbortError') fail(err);
    } finally {
      setRefreshing(false);
      void loadStatus();
    }
  }, [fail, loadStatus]);

  const loadSaved = useCallback((offset: number, signal?: AbortSignal) =>
    request<Collection>(`/github/collection${query({
      q: filters.q, language: filters.languages.join(','), topic: filters.topics.join(','), sort: filters.sort, offset, min_stars: filters.minStars, min_forks: filters.minForks,
      created_after: filters.createdAfter, updated_after: filters.updatedAfter, licensed: filters.licensed, active: filters.active,
    })}`, 'GET', undefined, signal).then(
      (reply) => {
        setSaved((old) => ({ ...reply, items: offset && old ? [...old.items, ...reply.items.filter((r) => !old.items.some((o) => o.full_name === r.full_name))] : reply.items }));
        void refreshSaved(reply.items.filter((r) => factsAge(r) > OLD_FACTS_SECONDS), signal, true);
      },
      (err: Error) => { if (err.name !== 'AbortError') fail(err); }
    ), [filters, fail, refreshSaved]);

  const explore = (part: Partial<Filters>) => {
    setFilters({ ...NO_FILTERS, ...part });
    setTab('explorer');
  };
  const showTopic = (name: string) => explore({ topics: [name] });

  useEffect(() => {
    if (opened || tab !== 'explorer') return undefined;
    const stop = new AbortController();
    const timer = window.setTimeout(() => void loadSaved(0, stop.signal), 200);
    return () => { window.clearTimeout(timer); stop.abort(); };
  }, [opened, tab, loadSaved]);

  const check = useCallback(async () => {
    setChecking(true);
    setCheckNote(null);
    try {
      const reply = await request<Monitor & { fresh: number; changed: number; problem: string }>('/github/monitor/check', 'POST');
      setMonitor(reply);
      setCheckNote(reply.problem
        ? { text: reply.problem, isError: true }
        : { text: reply.fresh || reply.changed ? `Found ${reply.fresh} new projects and ${reply.changed} changes.` : 'Checked. Nothing new.' });
    } catch (err) {
      setCheckNote({ text: (err as Error).message, isError: true });
    } finally {
      setChecking(false);
      void loadStatus();
    }
  }, [loadStatus]);

  useEffect(() => {
    if (opened || tab !== 'watchlist') return;
    request<Monitor>('/github/monitor').then((reply) => {
      setMonitor(reply);
      const entries = [...reply.instructions, ...reply.watched];
      // Checked by itself at most every 30 minutes, and never while GitHub's limit is used up
      const now = Date.now() / 1000;
      const old = entries.some((e) => !e.checked_at || now - e.checked_at > STALE_SECONDS);
      if (old && now - autoChecked.current > STALE_SECONDS && !usedUp.current) {
        autoChecked.current = now;
        void check();
      }
    }, fail);
  }, [opened, tab, check, fail]);

  const watch = async (repo: Pick<Repo, 'full_name' | 'watched'>): Promise<boolean> => {
    const on = !repo.watched;
    try {
      setMonitor(await request<Monitor>('/github/watch', 'POST', { full_name: repo.full_name, on }));
      setWatchedNow((w) => ({ ...w, [repo.full_name]: on }));
      const mark = (items: Repo[]) => items.map((r) => (r.full_name === repo.full_name ? { ...r, watched: on } : r));
      setFound((f) => f && { ...f, items: mark(f.items) });
      setSaved((s) => s && { ...s, items: mark(s.items) });
      setMessage({ text: on ? `Watching ${repo.full_name}. Changes appear under Watchlist.` : `Stopped watching ${repo.full_name}.` });
      return true;
    } catch (err) {
      fail(err);
      return false;
    }
  };

  const saveInstruction = async (text: string) => {
    try {
      setMonitor(await request<Monitor>('/github/monitor/instructions', 'POST', { text }));
      setMessage({ text: 'Saved. New matching projects will appear under Watchlist.' });
    } catch (err) {
      fail(err);
    }
  };

  const pinTopic = async (topic: string, on: boolean) => {
    const name = topic.trim().toLowerCase().replace(/^#/, '').replace(/[\s_]+/g, '-');
    if (!name) return;
    try {
      const reply = await request<{ topics: string[] }>('/github/topics', 'POST', { topic: name, on });
      setMonitor((m) => m && { ...m, topics: reply.topics });
      if (on) setNewTopic('');
    } catch (err) {
      fail(err);
    }
  };

  const removeInstruction = (id: number) => request<Monitor>(`/github/monitor/instructions/${id}`, 'DELETE').then(setMonitor, fail);

  const download = async (name: string) => {
    try {
      await request('/github/downloads', 'POST', { full_name: name });
    } catch (err) {
      fail(err);
    }
    void loadDownloads();
  };
  const cancelDownload = (name: string) =>
    request<{ items: DownloadJob[] }>('/github/downloads/cancel', 'POST', { full_name: name }).then((r) => setDownloads(r.items), fail);

  const open = (name: string) => { setMessage(null); onNavigate(`github/${name}`); };

  if (opened) {
    return (
      <RepoReport
        key={opened}
        name={opened}
        aiModel={status?.ai_model || null}
        folder={status?.folder || ''}
        downloads={downloads}
        message={message}
        onBack={() => { setMessage(null); onNavigate(lastPlace.current); }}
        onRead={loadStatus}
        budget={<Budget limit={limits.core} signedIn={Boolean(status?.signed_in)} />}
        onOpen={open}
        onTopic={showTopic}
        onOwner={(owner) => { const text = `https://github.com/${owner}`; setTab('find'); setInstruction(text); void search(text); }}
        onWatch={watch}
        onDownload={download}
        onCancelDownload={cancelDownload}
      />
    );
  }

  return (
    <div className="w-full flex flex-col gap-5 pb-12 animate-in fade-in duration-300">
      <PageHeader
        title="GitHub Monitor"
        icon="🛰️"
        subtitle="Say what you need, read a report on any project, watch it for changes, and download its code."
        onBack={() => onNavigate('overview')}
        actions={<button type="button" className={HEADER_BUTTON} title="Say or type it: find, explain, watch, check or download projects" onClick={() => onNavigate('assistant')}>🎙️ Ask the assistant</button>}
        stats={[{ label: 'saved projects', value: status ? status.total.toLocaleString() : '…' }]}
      >
        <Budget limit={limits.core} signedIn={Boolean(status?.signed_in)} />
        <HeaderTabs label="GitHub Monitor sections" active={tab} onSelect={(id) => { setMessage(null); setTab(id); }} tabs={[
          { id: 'dashboard', label: 'Dashboard' }, { id: 'feed', label: 'Feed' }, { id: 'explorer', label: 'Explorer', count: status?.total },
          { id: 'find', label: 'Find' }, { id: 'watchlist', label: 'Watchlist' }, { id: 'people', label: 'Contributors' },
        ]} />
      </PageHeader>

      <StatusLine status={message} />

      {downloads.length > 0 && (
        <Panel title="Downloads">
          <ul className="divide-y divide-white/[0.05]">
            {downloads.slice(0, 5).map((d) => (
              <li key={d.full_name} className="flex items-center gap-3 px-4 py-2 text-xs min-w-0">
                <span className="font-semibold text-zinc-100 truncate">{d.full_name}</span>
                <span className={`flex-1 min-w-0 truncate ${d.state === 'failed' ? 'text-rose-300' : 'text-zinc-400'}`} title={`${d.message} ${d.folder}`}>{d.message}</span>
                {d.state === 'running' && <button type="button" className={HEADER_BUTTON} onClick={() => void cancelDownload(d.full_name)}>Stop</button>}
              </li>
            ))}
          </ul>
        </Panel>
      )}

      {tab === 'dashboard' && <Dashboard onOpen={open} onSection={setTab} onFind={() => setTab('find')} onLanguage={(name) => explore({ languages: [name] })} onTopic={showTopic} />}
      {tab === 'feed' && <Feed onOpen={open} onWatch={watch} onTopic={showTopic} onFind={() => setTab('find')} watched={watchedNow} />}
      {tab === 'people' && <People onOpen={open} />}
      {tab === 'explorer' && (
        <Explorer
          filters={filters}
          saved={saved}
          refreshing={refreshing}
          onFilters={setFilters}
          loadingMore={loadingMore}
          onMore={() => { if (loadingMore) return; setLoadingMore(true); void loadSaved(saved?.items.length ?? 0).finally(() => setLoadingMore(false)); }}
          onRefresh={() => void refreshSaved(saved?.items ?? [])}
          onFind={() => setTab('find')}
          onOpen={open}
          onWatch={watch}
          onTopic={showTopic}
        />
      )}

      {tab === 'find' && (
        <>
          <form
            className="neu-card bg-[#111115] border border-white/[0.08] rounded-2xl p-4 flex flex-col gap-3"
            onSubmit={(e) => { e.preventDefault(); void search(instruction); }}
          >
            <label htmlFor="github-instruction" className="text-sm font-semibold text-white">What are you looking for?</label>
            <div className="flex flex-col sm:flex-row gap-2">
              <textarea
                id="github-instruction"
                rows={2}
                className={`${FIELD} !h-auto flex-1 resize-y py-2 leading-relaxed`}
                value={instruction}
                maxLength={4000}
                onChange={(e) => setInstruction(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void search(instruction); } }}
                placeholder="Describe it, or paste GitHub addresses"
              />
              <button type="submit" className={`${PRIMARY_BUTTON} sm:self-center`} disabled={searching || !instruction.trim()}>{searching ? 'Searching…' : 'Search GitHub'}</button>
            </div>
            <p className="text-xs text-zinc-400">An address can be a project, several projects, an owner, a topic, trending or a GitHub search. Everything found is added to the catalogue.</p>
            <div className="flex flex-wrap items-center gap-2">
              {EXAMPLES.map((text) => (
                <button key={text} type="button" className="min-h-6 px-2 py-1 rounded-lg text-[11px] text-zinc-300 bg-white/[0.05] hover:bg-white/[0.1] text-left cursor-pointer" onClick={() => { setInstruction(text); void search(text); }}>{text}</button>
              ))}
            </div>
            {status?.ai_model && (
              <label className="inline-flex items-center gap-2 min-h-6 text-xs text-zinc-300 cursor-pointer">
                <input type="checkbox" className="w-4 h-4" checked={useAi} onChange={(e) => setUseAi(e.target.checked)} />
                Let the AI on this computer read the request ({status.ai_model}, free, slower)
              </label>
            )}
          </form>

          {searching && !found && <LoadingCards text="Searching GitHub…" />}
          {found && (
            <div className="flex flex-wrap items-center gap-2 px-1 text-xs text-zinc-400">
              <span>{found.by_ai ? 'The AI looked for' : 'Looked for'}</span>
              {found.understood.map((label) => <Chip key={label}>{label}</Chip>)}
              {found.query !== found.text && (
                <button type="button" className={HEADER_BUTTON} onClick={() => void saveInstruction(found.text)}>Keep watching for this</button>
              )}
              {found.note && <span className="text-amber-300">{found.note}</span>}
            </div>
          )}
          {found?.items.length === 0 && <EmptyState title="No projects found" description="Try fewer or different words." actionLabel="Clear" onAction={() => { setFound(null); setInstruction(''); }} />}
          {found && found.items.length > 0 && (
            <>
              <ul className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">{found.items.map((r) => <RepoCard key={r.full_name} repo={r} onOpen={open} onWatch={watch} onTopic={showTopic} />)}</ul>
              <MoreButton shown={found.items.length} total={found.total} busy={searching} onClick={() => void search(found.text, found.ai, found.page + 1)} />
            </>
          )}
        </>
      )}

      {tab === 'watchlist' && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2 px-1">
            <p className="text-xs text-zinc-400">Checked by itself when you open this page, at most every 30 minutes. A check uses no hourly requests unless a project moved.</p>
            <button type="button" className={PRIMARY_BUTTON} disabled={checking} onClick={() => void check()}>{checking ? 'Checking…' : 'Check now'}</button>
          </div>
          <StatusLine status={checkNote} />
          {!monitor && <LoadingCards text="Loading the watchlist…" />}
          {monitor && <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
            <Panel title="Saved instructions" count={monitor?.instructions.length}>
              {monitor.instructions.length === 0 && <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-xs text-zinc-400"><span>Search under Find, then choose “Keep watching for this”.</span><button type="button" className={HEADER_BUTTON} onClick={() => setTab('find')}>Go to Find</button></div>}
              <ul className="divide-y divide-white/[0.05]">
                {monitor?.instructions.map((i) => (
                  <li key={i.id} className="px-4 py-3 flex flex-col gap-1.5 text-xs">
                    <div className="flex items-start gap-2">
                      <span className="flex-1 min-w-0 text-sm text-zinc-100 break-words">{i.text}</span>
                      <button type="button" aria-label={`Remove instruction ${i.text}`} className={HEADER_BUTTON} onClick={() => void removeInstruction(i.id)}>Remove</button>
                    </div>
                    {i.fresh.length > 0 ? (
                      <span className="flex flex-wrap gap-x-3 gap-y-1">
                        <span className="text-emerald-300 font-semibold self-center">New:</span>
                        {i.fresh.slice(0, 8).map((name) => <button key={name} type="button" className="min-h-6 text-zinc-100 underline-offset-2 hover:underline cursor-pointer break-all text-left" onClick={() => open(name)}>{name}</button>)}
                      </span>
                    ) : <span className="text-zinc-400">{i.checked_at ? `Nothing new, checked ${timeAgo(i.checked_at)}.` : 'Not checked yet.'}</span>}
                  </li>
                ))}
              </ul>
            </Panel>
            <Panel title="Watched projects" count={monitor?.watched.length}>
              {monitor.watched.length === 0 && <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-xs text-zinc-400"><span>Choose Watch on any project to see its changes here.</span><button type="button" className={HEADER_BUTTON} onClick={() => setTab('explorer')}>Browse projects</button></div>}
              <ul className="divide-y divide-white/[0.05]">
                {monitor?.watched.map((w) => (
                  <li key={w.full_name} className="px-4 py-2 flex items-center gap-2 text-xs">
                    <button type="button" className="flex-1 min-w-0 min-h-6 truncate text-left text-sm text-zinc-100 hover:underline cursor-pointer" onClick={() => open(w.full_name)}>{w.full_name}</button>
                    {w.repo && <span className="text-zinc-400 whitespace-nowrap">★ {formatCount(w.repo.stars)}</span>}
                    <button type="button" aria-label={`Stop watching ${w.full_name}`} className={HEADER_BUTTON} onClick={() => void watch({ full_name: w.full_name, watched: true })}>Remove</button>
                  </li>
                ))}
              </ul>
            </Panel>
          </div>}
          <Panel title="Pinned topics" count={monitor ? `${monitor.topics.length}/8` : undefined}>
            <div className="flex flex-col gap-3 p-4">
              <form className="flex max-w-md gap-2" onSubmit={(e) => { e.preventDefault(); void pinTopic(newTopic, true); }}>
                <input aria-label="Topic to pin" className={`${FIELD} flex-1`} value={newTopic} maxLength={50} placeholder="For example rust or ai-agents" onChange={(e) => setNewTopic(e.target.value)} />
                <button type="submit" className={PRIMARY_BUTTON} disabled={!newTopic.trim()}>Pin</button>
              </form>
              <div className="flex flex-wrap gap-2">
                {monitor?.topics.map((t) => (
                  <span key={t} className="inline-flex items-center rounded-lg border border-white/[0.14] bg-white/[0.05] text-xs text-zinc-100">
                    <button type="button" title={`Projects about ${t}`} className="min-h-7 cursor-pointer pl-2.5 pr-1 hover:underline" onClick={() => showTopic(t)}>#{t}</button>
                    <button type="button" aria-label={`Remove topic ${t}`} className="min-h-7 min-w-7 cursor-pointer hover:text-white" onClick={() => void pinTopic(t, false)}>✕</button>
                  </span>
                ))}
                {monitor?.topics.length === 0 && <p className="text-xs text-zinc-400">Pin topics you like to reach their projects with one click.</p>}
              </div>
            </div>
          </Panel>
          <Panel title="Changes">
            {!monitor?.changes.length && <p className="px-4 py-3 text-xs text-zinc-400">Changes to watched projects appear here after the second check.</p>}
            <ul className="divide-y divide-white/[0.05]">
              {monitor?.changes.map((c, i) => (
                <li key={i} className="px-4 py-2 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs">
                  <button type="button" className="min-h-6 text-zinc-100 font-semibold hover:underline cursor-pointer" onClick={() => open(c.full_name)}>{c.full_name}</button>
                  <span className="flex-1 text-zinc-300 break-words">{changeText(c)}</span>
                  <span className="text-zinc-500">{timeAgo(c.at)}</span>
                </li>
              ))}
            </ul>
          </Panel>
        </>
      )}
    </div>
  );
}
