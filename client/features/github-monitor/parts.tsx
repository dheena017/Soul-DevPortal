import React, { useEffect, useState } from 'react';
import CopyButton from '../../components/CopyButton';
import Markdown from '../../components/Markdown';
import { Chip } from '../../components/ToolUi';
import { request } from '../../services/request';
import { formatCount, timeAgo } from '../../utils/format';
import type { MarkdownBlock } from '../../types';
import type { Commit, Person, Repo } from './types';

const PATHS = {
  star: 'M12 2l3.1 6.3 6.9 1-5 4.9 1.2 6.8-6.2-3.2L5.8 21 7 14.2 2 9.3l6.9-1z',
  fork: 'M6 3v6a3 3 0 003 3h6a3 3 0 003-3V3M12 12v9',
  eye: 'M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7zM12 9a3 3 0 100 6 3 3 0 000-6z',
  issue: 'M12 3a9 9 0 100 18 9 9 0 000-18zM12 8v5M12 16h.01',
  folder: 'M3 6h6l2 2h10v11H3z',
  pulse: 'M3 12h4l3-8 4 16 3-8h4',
  terminal: 'M4 6l6 6-6 6M12 18h8',
  bookmark: 'M6 3h12v18l-6-4-6 4z',
};
export type IconName = keyof typeof PATHS;

export function Icon({ name, className = '' }: { name: IconName; className?: string }) {
  return <svg className={`h-4 w-4 shrink-0 ${className}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={PATHS[name]} /></svg>;
}

export const CARD = 'neu-card min-w-0 rounded-2xl border border-white/[0.08] bg-[#111115]';
const LANGUAGE_COLORS: Record<string, string> = {
  TypeScript: '#3178c6', JavaScript: '#f1e05a', Python: '#3b8dd1', Rust: '#f97316', Go: '#00add8', Java: '#b07219', 'C++': '#f34b7d', C: '#8a8a8a',
  'C#': '#3fa648', Ruby: '#cc342d', PHP: '#7a86b8', Swift: '#f05138', Kotlin: '#a97bff', Shell: '#89e051', HTML: '#e34c26', CSS: '#8a63d2',
  Vue: '#41b883', 'Jupyter Notebook': '#da5b0b', Dart: '#00b4ab', Lua: '#5a6bd8', Zig: '#ec915c',
};
export const languageColor = (name: string) => LANGUAGE_COLORS[name] ?? '#a1a1aa';
export const Dot = ({ language }: { language: string }) => <span aria-hidden="true" className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: languageColor(language) }} />;

export function Avatar({ address, size = 24 }: { address: string; size?: number }) {
  return address
    ? <img src={`${address}${address.includes('?') ? '&' : '?'}s=${size * 2}`} alt="" width={size} height={size} loading="lazy" referrerPolicy="no-referrer" className="shrink-0 rounded-full bg-white/[0.06]" style={{ width: size, height: size }} />
    : <span aria-hidden="true" className="grid shrink-0 place-items-center rounded-full bg-white/[0.08] text-[10px] text-zinc-400" style={{ width: size, height: size }}>?</span>;
}
export const ownerPicture = (repo: Repo) => repo.avatar || `https://github.com/${repo.owner}.png`;

export function PersonLink({ login, account }: { login: string; account: boolean }) {
  return account
    ? <a href={login.endsWith('[bot]') ? `https://github.com/apps/${login.slice(0, -5)}` : `https://github.com/${login}`} target="_blank" rel="noreferrer" className="truncate text-zinc-200 hover:underline">{login}</a>
    : <span className="truncate text-zinc-300" title="No GitHub account is linked">{login}</span>;
}

function StatTile({ icon, tone, label, value }: { icon: IconName; tone: string; label: string; value: string }) {
  return (
    <div className="flex min-w-0 items-center gap-2.5 rounded-xl border border-white/[0.08] bg-[#16161c] px-3 py-2">
      <Icon name={icon} className={tone} />
      <span className="min-w-0">
        <span className="block text-[11px] text-zinc-400">{label}</span>
        <span className="block truncate font-mono text-xs font-semibold tabular-nums text-zinc-100">{value}</span>
      </span>
    </div>
  );
}

export function RepoStats({ repo, watchers, narrow }: { repo: Repo; watchers?: number | null; narrow?: boolean }) {
  return (
    <div className={`grid grid-cols-2 gap-2.5 ${narrow ? '' : 'sm:grid-cols-4'}`}>
      <StatTile icon="star" tone="text-amber-300" label="Stars" value={repo.stars.toLocaleString()} />
      <StatTile icon="fork" tone="text-zinc-300" label="Forks" value={repo.forks.toLocaleString()} />
      {typeof watchers === 'number'
        ? <StatTile icon="eye" tone="text-zinc-300" label="Watchers" value={watchers.toLocaleString()} />
        : <StatTile icon="pulse" tone="text-zinc-300" label="Last code" value={repo.pushed_at ? timeAgo(repo.pushed_at) : 'Not known'} />}
      <StatTile icon="issue" tone="text-rose-300" label="Open issues" value={repo.issues.toLocaleString()} />
    </div>
  );
}

export function ScoreBadge({ score }: { score: number }) {
  return <span title="Score out of 100: popularity, recent work, forks, licence and description" className="whitespace-nowrap rounded-md border border-emerald-400/40 bg-emerald-400/10 px-2 py-0.5 font-mono text-[11px] font-semibold text-emerald-300">Score {score}</span>;
}

export function RepoBadges({ repo }: { repo: Repo }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {repo.language && <span className="inline-flex items-center gap-1.5 rounded-md border border-white/[0.08] bg-[#16161c] px-2 py-0.5 font-mono text-[11px] text-zinc-200"><Dot language={repo.language} />{repo.language}</span>}
      <ScoreBadge score={repo.score} />
      {Date.now() - Date.parse(repo.created_at) < 7 * 86_400_000 && <Chip tone="good" title="Made in the last 7 days">New</Chip>}
      {repo.gone && <Chip tone="bad" title="It was removed, or made private">Not on GitHub any more</Chip>}
      {repo.archived && <Chip tone="bad">Archived</Chip>}
      {repo.fork && <Chip tone="warn" title="A copy of another project">Fork</Chip>}
      {repo.license ? <Chip>{repo.license}</Chip> : Boolean(repo.fetched_at) && <Chip tone="warn" title="Without a licence you may not reuse the code">No licence</Chip>}
      {repo.downloaded && <Chip tone="good">Downloaded</Chip>}
    </div>
  );
}

export function TopicRow({ topics, onTopic }: { topics: string[]; onTopic: (topic: string) => void }) {
  if (!topics.length) return null;
  return (
    <div className="flex flex-wrap gap-1.5">
      {topics.map((t) => <button key={t} type="button" title={`Projects about ${t}`} onClick={() => onTopic(t)} className="min-h-6 cursor-pointer whitespace-nowrap rounded-md border border-white/[0.08] bg-[#09090c] px-2 text-[11px] text-zinc-300 hover:border-white/30 hover:text-white">#{t}</button>)}
    </div>
  );
}

/** The address of a project in the form that is needed, ready to copy. */
export function CloneBar({ name }: { name: string }) {
  const [mode, setMode] = useState<'url' | 'git' | 'gh'>('git');
  const address = `https://github.com/${name}.git`;
  const text = { url: address, git: `git clone ${address}`, gh: `gh repo clone ${name}` }[mode];
  return (
    <div className="flex min-w-0 items-center gap-2 rounded-xl border border-white/[0.08] bg-[#09090c] px-3 py-1.5">
      <Icon name="terminal" className="text-emerald-300" />
      <code className="min-w-0 flex-1 truncate font-mono text-[11px] text-zinc-300" title={text}>{text}</code>
      <div role="group" aria-label="Form of the address" className="flex rounded-lg border border-white/[0.08] bg-[#16161c] p-0.5">
        {(['url', 'git', 'gh'] as const).map((m) => <button key={m} type="button" aria-pressed={mode === m} onClick={() => setMode(m)} className={`min-h-6 cursor-pointer rounded px-1.5 font-mono text-[10px] uppercase ${mode === m ? 'bg-white/[0.12] font-semibold text-white' : 'text-zinc-400 hover:text-white'}`}>{m}</button>)}
      </div>
      <CopyButton text={text} variant="compact" />
    </div>
  );
}

export function CommitRows({ commits, repo }: { commits: Commit[]; repo: string }) {
  return (
    <ul className="divide-y divide-white/[0.05]">
      {commits.map((c) => (
        <li key={c.sha} className="flex min-w-0 items-center gap-3 py-2 text-xs">
          <Avatar address={c.avatar} size={20} />
          <span className="min-w-0 flex-1">
            <a href={`https://github.com/${repo}/commit/${c.sha}`} target="_blank" rel="noreferrer" className="block break-words text-zinc-200 hover:underline">{c.message}</a>
            <span className="flex min-w-0 gap-1.5 text-[11px] text-zinc-400"><PersonLink login={c.author} account={c.account} /><span className="whitespace-nowrap">· {timeAgo(c.at)}</span></span>
          </span>
          <code className="text-[11px] text-zinc-500">{c.sha}</code>
        </li>
      ))}
    </ul>
  );
}

/** Reads something from the portal again whenever its address changes. An empty address reads nothing. */
export function useAbout<T>(path: string): { data: T | null; error: string } {
  const [state, setState] = useState<{ path: string; data: T | null; error: string }>({ path: '', data: null, error: '' });
  useEffect(() => {
    if (!path) return undefined;
    const stop = new AbortController();
    request<T>(path, 'GET', undefined, stop.signal).then(
      (data) => setState({ path, data, error: '' }),
      (err: Error) => { if (err.name !== 'AbortError') setState({ path, data: null, error: err.message }); }
    );
    return () => stop.abort();
  }, [path]);
  return state.path === path ? state : { data: null, error: '' };
}

export function Lines({ text }: { text: string }) {
  return (
    <div role="status" className="flex flex-col gap-2.5 py-3 motion-safe:animate-pulse">
      <span className="sr-only">{text}</span>
      {['w-2/3', 'w-full', 'w-4/5'].map((w) => <span key={w} aria-hidden="true" className={`h-3 rounded bg-white/[0.07] ${w}`} />)}
    </div>
  );
}

/** Overview and README of one project, from sources that do not use GitHub's hourly limit. */
export function RepoTabs({ repo, onTopic, commits = 3, narrow }: { key?: React.Key; repo: Repo; onTopic: (topic: string) => void; commits?: number; narrow?: boolean }) {
  const [tab, setTab] = useState<'overview' | 'readme'>('overview');
  const peek = useAbout<{ commits: Commit[]; people: Person[] }>(`/github/peek/${repo.full_name}`);
  const readme = useAbout<{ blocks: MarkdownBlock[]; cut: boolean }>(tab === 'readme' ? `/github/readme/${repo.full_name}` : '');
  const address = `https://github.com/${repo.full_name}`;
  return (
    <>
      <div role="tablist" aria-label="Parts of the project" className="grid shrink-0 grid-cols-2 gap-1 rounded-xl border border-white/[0.08] bg-[#09090c] p-1">
        {(['overview', 'readme'] as const).map((t) => <button key={t} type="button" role="tab" aria-selected={tab === t} onClick={() => setTab(t)} className={`min-h-7 cursor-pointer rounded-lg text-xs font-semibold ${tab === t ? 'bg-[#1d1d25] text-white' : 'text-zinc-400 hover:text-white'}`}>{t === 'overview' ? 'Overview' : 'README'}</button>)}
      </div>
      {tab === 'readme' ? (
        <div tabIndex={0} aria-label="README text" className="max-h-[32rem] overflow-auto break-words rounded-xl border border-white/[0.08] bg-white/[0.02] px-4 py-3">
          {readme.error && <p role="alert" className="text-xs text-rose-300">{readme.error}</p>}
          {!readme.error && !readme.data && <Lines text="Reading the README…" />}
          {readme.data && (readme.data.blocks.length > 0 ? <Markdown blocks={readme.data.blocks} /> : <p className="text-xs text-zinc-400">This project has no README.</p>)}
          {readme.data?.cut && <a className="text-xs text-zinc-100 underline-offset-2 hover:underline" href={`${address}#readme`} target="_blank" rel="noreferrer">Read the rest on GitHub</a>}
        </div>
      ) : (
        <>
          <RepoStats repo={repo} narrow={narrow} />
          <CloneBar name={repo.full_name} />
          <TopicRow topics={repo.topics.slice(0, 10)} onTopic={onTopic} />
          <section>
            <h3 className="text-xs font-semibold text-zinc-300">Newest commits</h3>
            {peek.error && <p role="alert" className="py-2 text-xs text-rose-300">{peek.error}</p>}
            {!peek.error && !peek.data && <Lines text="Reading the newest commits…" />}
            {peek.data && (peek.data.commits.length > 0 ? <CommitRows commits={peek.data.commits.slice(0, commits)} repo={repo.full_name} /> : <p className="py-2 text-xs text-zinc-400">No commits to show.</p>)}
          </section>
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.08] pt-3 text-xs">
            {peek.data && peek.data.people.length > 0 && (
              <span className="flex items-center gap-2 text-zinc-400">By
                <span className="flex -space-x-1.5">{peek.data.people.slice(0, 6).map((p) => <span key={p.login} title={`${p.login}: ${p.commits} of the newest commits`}><Avatar address={p.avatar} size={22} /></span>)}</span>
              </span>
            )}
            <span className="flex flex-wrap gap-x-3">
              {[['issues', 'Issues'], ['pulls', 'Pull requests'], ['releases', 'Releases']].map(([page, label]) => <a key={page} href={`${address}/${page}`} target="_blank" rel="noreferrer" className="inline-flex min-h-6 items-center text-zinc-400 hover:text-white">{label}</a>)}
            </span>
          </div>
        </>
      )}
    </>
  );
}

/** Empty cards while the real ones are read. */
export function LoadingCards({ text, wide }: { text: string; wide?: boolean }) {
  return (
    <div role="status">
      <span className="sr-only">{text}</span>
      <div aria-hidden="true" className={`grid grid-cols-1 gap-3 ${wide ? '' : 'md:grid-cols-2 xl:grid-cols-3'}`}>
        {[1, 2, 3, 4, 5, 6].map((n) => <div key={n} className={`flex h-36 flex-col gap-3 p-4 motion-safe:animate-pulse ${CARD}`}><span className="h-4 w-2/3 rounded bg-white/[0.1]" /><span className="h-3 w-full rounded bg-white/[0.06]" /><span className="h-3 w-4/5 rounded bg-white/[0.06]" /></div>)}
      </div>
    </div>
  );
}

export const Stars = ({ repo }: { repo: Repo }) => <span className="inline-flex items-center gap-1 whitespace-nowrap font-mono text-[11px] text-amber-300"><Icon name="star" className="!h-3 !w-3" /><span className="sr-only">Stars: </span>{formatCount(repo.stars)}</span>;

export interface Limit { remaining: number; limit: number; reset: number }

const clock = (seconds: number) => new Date(seconds * 1000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

/** How many of GitHub's hourly requests are left. Without a key the computer gets 60, shared with everything else on it. */
export function Budget({ limit, signedIn }: { limit?: Limit; signedIn: boolean }) {
  if (!limit) return <p className="px-1 text-[11px] text-zinc-500">GitHub requests left: not known yet.</p>;
  const over = limit.reset * 1000 <= Date.now();
  const left = over ? limit.limit : limit.remaining;
  const share = limit.limit ? left / limit.limit : 0;
  if (left <= 0) {
    return (
      <p role="status" className="rounded-xl border border-amber-400/30 bg-amber-400/[0.07] px-3 py-2 text-xs text-amber-200">
        <strong>GitHub's hourly limit is used up.</strong> It is full again at {clock(limit.reset)}. Saved projects, the feed, READMEs and commits still work.
        {!signedIn && ' A GITHUB_TOKEN raises the limit to 5,000.'}
      </p>
    );
  }
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 px-1 text-[11px] text-zinc-400" title="Each search, report or refresh may use some. The feed, READMEs and commits use none.">
      <span>GitHub requests left this hour</span>
      <span aria-hidden="true" className="h-1.5 w-24 overflow-hidden rounded-full bg-white/[0.08]">
        <span className={`block h-full rounded-full ${share < 0.2 ? 'bg-amber-300' : 'bg-zinc-300'}`} style={{ width: `${share * 100}%` }} />
      </span>
      <span className={`font-mono tabular-nums ${share < 0.2 ? 'text-amber-300' : 'text-zinc-200'}`}>{left} of {limit.limit}</span>
      {!over && left < limit.limit && <span>· full again at {clock(limit.reset)}</span>}
    </div>
  );
}
