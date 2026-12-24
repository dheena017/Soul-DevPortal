import React, { useCallback, useEffect, useRef, useState } from 'react';
import PageHeader, { HEADER_BUTTON, HeaderTabs } from '../../components/PageHeader';
import CopyButton from '../../components/CopyButton';
import EmptyState from '../../components/EmptyState';
import Markdown from '../../components/Markdown';
import { Chip, PRIMARY_BUTTON, Panel, StatusLine, TONE_TEXT, Tone } from '../../components/ToolUi';
import { request } from '../../services/request';
import { formatBytes, formatCount, timeAgo } from '../../utils/format';
import type { MarkdownBlock } from '../../types';
import type { DownloadJob } from './GitHubMonitorView';
import { Avatar, CARD, CloneBar, CommitRows, Lines, PersonLink, RepoBadges, RepoStats, RepoTabs, TopicRow, ownerPicture, useAbout } from './parts';
import type { Commit, Person, Repo } from './types';

interface Report {
  repo: Repo;
  verdict: { level: Tone; text: string };
  checks: Array<{ level: Tone; title: string; detail: string }>;
  languages: Array<{ name: string; percent: number }>;
  /** Counted from file names, because GitHub did not give its own numbers. */
  languages_estimated: boolean;
  commits: Commit[];
  contributors: Person[];
  /** The people are only those of the newest commits, because GitHub did not give the full list. */
  contributors_recent: boolean;
  releases: Array<{ name: string; tag: string; at: string; test: boolean; downloads: number; notes: string }>;
  watchers: number | null;
  /** The project this one was copied from. */
  parent: string;
  community: { percent: number; files: Array<{ name: string; there: boolean }> } | null;
  issues: Array<{ number: number; title: string; change: boolean; comments: number; labels: string[]; at: string }>;
  inside: { parts: Array<{ file: string; count: number; packages: string[] }>; commands: string[] };
  similar: Array<{ full_name: string; description: string; stars: number; language: string }>;
  files: Array<{ name: string; folder: boolean; size: number }>;
  readme_blocks: MarkdownBlock[];
  /** The README was longer than what is shown. */
  readme_cut: boolean;
  missing: string[];
  /** Why parts are missing. */
  problem: string;
}

/** The shape of the report while it is read, so the page does not jump. */
function Loading() {
  return (
    <div role="status" className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-start">
      <span className="sr-only">Reading the project from GitHub…</span>
      {[['h-44', 'h-96'], ['h-28', 'h-40', 'h-56']].map((heights, column) => (
        <div key={column} aria-hidden="true" className={`flex flex-col gap-4 ${column ? '' : 'lg:col-span-2'}`}>
          {heights.map((height) => <div key={height} className={`${height} rounded-2xl border border-white/[0.08] bg-[#111115] p-4 flex flex-col gap-3 motion-safe:animate-pulse`}><span className="h-3 w-1/3 rounded bg-white/[0.1]" /><span className="h-3 w-full rounded bg-white/[0.06]" /><span className="h-3 w-4/5 rounded bg-white/[0.06]" /></div>)}
        </div>
      ))}
    </div>
  );
}

const MARK: Record<Tone, string> = { good: '✓', warn: '!', bad: '✕', plain: '·' };

export default function RepoReport({ name, aiModel, folder, downloads, budget, message, onBack, onRead, onOpen, onOwner, onTopic, onWatch, onDownload, onCancelDownload }: {
  key?: React.Key;
  name: string;
  aiModel: string | null;
  folder: string;
  downloads: DownloadJob[];
  /** The line that shows how many GitHub requests are left. */
  budget: React.ReactNode;
  message: { text: string; isError?: boolean } | null;
  onBack: () => void;
  /** Called after GitHub was asked, so the request count can be read again. */
  onRead: () => void;
  onOpen: (name: string) => void;
  /** Shows all projects of an owner. */
  onOwner: (owner: string) => void;
  onTopic: (topic: string) => void;
  onWatch: (repo: Repo) => Promise<boolean>;
  onDownload: (name: string) => Promise<void>;
  onCancelDownload: (name: string) => void;
}) {
  const [report, setReport] = useState<Report | null>(null);
  const [error, setError] = useState('');
  const [tab, setTab] = useState<'overview' | 'readme' | 'activity'>('overview');
  const [busy, setBusy] = useState(true);
  const [summary, setSummary] = useState<{ text: string; model: string } | null>(null);
  const [summaryState, setSummaryState] = useState('');

  // The project as the catalogue saved it, so the page has something to show before GitHub answers
  const found = useAbout<{ items: Repo[] }>(`/github/collection?q=${encodeURIComponent(name)}&limit=5`);
  const saved = found.data?.items.find((r) => r.full_name.toLowerCase() === name.toLowerCase()) ?? null;

  const turn = useRef(0);
  const load = useCallback((refresh = false) => {
    const mine = ++turn.current;  // only the newest answer is shown
    setBusy(true);
    setError('');
    return request<Report>(`/github/report/${name.split('/').map(encodeURIComponent).join('/')}${refresh ? '?refresh=true' : ''}`)
      .then((r) => { if (mine === turn.current) setReport(r); }, (err: Error) => { if (mine === turn.current) setError(err.message); })
      .finally(() => { if (mine === turn.current) { setBusy(false); onRead(); } });
  }, [name, onRead]);

  useEffect(() => {
    void load();
    return () => { turn.current += 1; };
  }, [load]);

  const summarise = async () => {
    setSummaryState('busy');
    try {
      setSummary(await request('/github/summary', 'POST', { full_name: name }));
      setSummaryState('');
    } catch (err) {
      setSummaryState((err as Error).message);
    }
  };

  if (!report) {
    return (
      <div className="w-full flex flex-col gap-5 pb-12">
        <PageHeader title={saved?.full_name ?? name} icon={<Avatar address={saved ? ownerPicture(saved) : `https://github.com/${name.split('/')[0]}.png`} size={32} />} subtitle={error ? undefined : saved?.description || 'Reading the project from GitHub…'} onBack={onBack} backLabel="Back to GitHub Monitor" />
        {budget}
        {error ? <EmptyState title="No report" description={error} actionLabel="Try again" onAction={() => void load()} /> : saved ? (
          // What the catalogue already knows is shown at once, while the full report is read
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
            <section aria-label="Saved facts" className={`flex min-w-0 flex-col gap-4 p-4 ${CARD}`}><RepoTabs repo={saved} onTopic={onTopic} commits={6} /></section>
            <div role="status" className={`flex h-fit flex-col gap-2 p-4 text-xs text-zinc-400 ${CARD}`}>
              <span className="font-semibold text-zinc-200">Reading the full report…</span>
              <span>Releases, issues, people, files and the verdict follow in a few seconds.</span>
              <Lines text="Reading the full report…" />
            </div>
          </div>
        ) : <Loading />}
      </div>
    );
  }

  const { repo } = report;
  const job = downloads.find((d) => [repo.full_name.toLowerCase(), name.toLowerCase()].includes(d.full_name.toLowerCase()));
  /** What an empty part says: whether there is nothing, or GitHub did not tell. */
  const none = (part: string, text: string) => (report.missing.includes(part) ? 'GitHub did not send this part. Use Refresh later.' : text);
  const here = repo.downloaded || job?.state === 'done';
  const address = `https://github.com/${repo.full_name}`;
  return (
    <div className="w-full flex flex-col gap-5 pb-12 animate-in fade-in duration-300">
      <PageHeader
        title={repo.full_name}
        icon={<Avatar address={ownerPicture(repo)} size={32} />}
        subtitle={repo.description}
        onBack={onBack}
        backLabel="Back to GitHub Monitor"
        stats={[
          { label: 'score', value: `${repo.score}/100`, title: 'Popularity, recent work, forks, licence and description' },
        ]}
        actions={
          <>
            <button type="button" className={HEADER_BUTTON} disabled={busy} onClick={() => void load(true)}>{busy ? 'Loading…' : 'Refresh'}</button>
            <button type="button" className={HEADER_BUTTON} aria-pressed={repo.watched} onClick={() => void onWatch(repo).then((done) => { if (done) setReport((r) => r && { ...r, repo: { ...r.repo, watched: !repo.watched } }); })}>{repo.watched ? 'Watching' : 'Watch'}</button>
            <a className={HEADER_BUTTON} href={address} target="_blank" rel="noreferrer">Open on GitHub ↗</a>
          </>
        }
      >
        <HeaderTabs label="Parts of the report" active={tab} onSelect={setTab} tabs={[{ id: 'overview', label: 'Overview' }, { id: 'readme', label: 'README' }, { id: 'activity', label: 'Activity' }]} />
      </PageHeader>
      {budget}
      <StatusLine status={error ? { text: error, isError: true } : message} />
      {report.repo.gone && <p role="alert" className="rounded-xl border border-rose-400/30 bg-rose-400/[0.07] px-3 py-2 text-xs text-rose-200">GitHub no longer shows this project. It may be private, renamed or removed. These are the facts saved earlier.</p>}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-start">
        <div className="lg:col-span-2 flex flex-col gap-4 min-w-0">
          {tab === 'overview' && <><RepoBadges repo={repo} /><RepoStats repo={repo} watchers={report.watchers} /><CloneBar name={repo.full_name} />
          <Panel title="Should you use it?">
            <p className={`px-4 pt-3 text-sm font-semibold ${TONE_TEXT[report.verdict.level]}`}>{report.verdict.text}</p>
            <ul className="px-4 py-3 grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2.5">
              {report.checks.map((c) => (
                <li key={c.title} className="flex gap-2 text-xs min-w-0">
                  <span aria-hidden="true" className={`font-bold w-3 ${TONE_TEXT[c.level]}`}>{MARK[c.level]}</span>
                  <span className="min-w-0"><strong className="text-zinc-100">{c.title}</strong><span className="sr-only"> ({c.level})</span><br /><span className="text-zinc-400">{c.detail}</span></span>
                </li>
              ))}
            </ul>
            {report.missing.length > 0 && <p className="px-4 pb-3 text-xs text-amber-300">Not shown: {report.missing.join(', ')}. {report.problem || 'Use Refresh later.'}</p>}
            {aiModel && (
              <div className="px-4 py-3 border-t border-white/[0.08] flex flex-col gap-2 items-start">
                {summary
                  ? <><p className="text-sm text-zinc-200 whitespace-pre-wrap break-words">{summary.text}</p><p className="text-[11px] text-zinc-500">Written by {summary.model} on this computer. It can be wrong.</p></>
                  : <button type="button" className={HEADER_BUTTON} disabled={summaryState === 'busy'} onClick={() => void summarise()}>{summaryState === 'busy' ? 'The AI is reading… this can take a minute' : 'Explain with the AI on this computer'}</button>}
                {summaryState && summaryState !== 'busy' && <p role="alert" className="text-xs text-rose-300">{summaryState}</p>}
              </div>
            )}
          </Panel>
          {report.inside.commands.length > 0 && (
            <Panel title="How to start it" actions={<CopyButton text={report.inside.commands.join('\n')} variant="compact" />}>
              <pre tabIndex={0} aria-label="Commands" className="overflow-x-auto px-4 py-3 font-mono text-xs leading-relaxed text-zinc-200">{report.inside.commands.join('\n')}</pre>
              <p className="px-4 pb-3 text-xs text-zinc-500">Suggested by its setup files. Read the README first.</p>
            </Panel>
          )}
          {report.inside.parts.length > 0 && (
            <Panel title="Built with">
              <div className="flex flex-col gap-3 p-4">
                {report.inside.parts.map((p) => (
                  <div key={p.file} className="text-xs">
                    <p className="mb-1.5 text-zinc-400"><code className="text-zinc-200">{p.file}</code> · {p.count} {p.count === 1 ? 'package' : 'packages'}</p>
                    <div className="flex flex-wrap gap-1.5">{p.packages.map((n) => <Chip key={n}>{n}</Chip>)}{p.count > p.packages.length && <span className="self-center text-zinc-500">and {p.count - p.packages.length} more</span>}</div>
                  </div>
                ))}
              </div>
            </Panel>
          )}
          </>}
          {tab === 'readme' && <Panel title="README">
            {report.readme_blocks.length > 0 ? <div tabIndex={0} aria-label="README text" className="overflow-x-auto break-words px-5 py-4 text-sm"><Markdown blocks={report.readme_blocks} />{report.readme_cut && <p className="mt-4 text-xs text-zinc-400">This README is very long. <a className="text-zinc-100 underline-offset-2 hover:underline" href={`${address}#readme`} target="_blank" rel="noreferrer">Read the rest on GitHub</a></p>}</div> : <p className="px-4 py-3 text-xs text-zinc-400">{none('readme', 'This project has no README.')}</p>}
          </Panel>}
          {tab === 'activity' && <>
          <Panel title="Releases" count={report.releases.length || undefined}>
            <ul className="divide-y divide-white/[0.05]">
              {report.releases.map((r) => (
                <li key={r.tag} className="px-4 py-2.5 text-xs">
                  <details>
                    <summary className="flex min-h-6 cursor-pointer flex-wrap items-center gap-x-3 gap-y-1">
                      <strong className="min-w-0 flex-1 break-words text-zinc-100">{r.name}</strong>
                      {r.test && <Chip tone="warn">Test version</Chip>}
                      <span className="text-zinc-500">{r.downloads > 0 && `${formatCount(r.downloads)} downloads · `}{timeAgo(r.at)}</span>
                    </summary>
                    <p className="mt-2 whitespace-pre-wrap break-words leading-relaxed text-zinc-300">{r.notes || 'No notes.'}</p>
                  </details>
                </li>
              ))}
              {!report.releases.length && <li className="px-4 py-3 text-xs text-zinc-400">{none('releases', 'No releases.')}</li>}
            </ul>
          </Panel>
          <Panel title="Newest open issues and changes">
            <ul className="divide-y divide-white/[0.05]">
              {report.issues.map((i) => (
                <li key={i.number} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2 text-xs">
                  <Chip tone={i.change ? 'good' : 'plain'}>{i.change ? 'Change' : 'Issue'}</Chip>
                  <a className="min-h-6 min-w-0 flex-1 basis-48 content-center break-words text-zinc-200 hover:underline" href={`${address}/issues/${i.number}`} target="_blank" rel="noreferrer">{i.title}</a>
                  {i.labels.map((label) => <Chip key={label}>{label}</Chip>)}
                  <span className="whitespace-nowrap text-zinc-500">{i.comments > 0 && `${i.comments} replies · `}{timeAgo(i.at)}</span>
                </li>
              ))}
              {!report.issues.length && <li className="px-4 py-3 text-xs text-zinc-400">{none('open issues', 'Nothing open.')}</li>}
            </ul>
          </Panel>
          <Panel title="Latest commits">
            <div className="px-4 py-1">{report.commits.length > 0 ? <CommitRows commits={report.commits} repo={repo.full_name} /> : <p className="py-2 text-xs text-zinc-400">{none('commits', 'No commits to show.')}</p>}</div>
          </Panel>
          </>}
        </div>

        <div className="flex flex-col gap-4 min-w-0">
          <Panel title="Author">
            <div className="flex items-center gap-3 p-4">
              <Avatar address={ownerPicture(repo)} size={40} />
              <div className="min-w-0 flex-1 text-xs">
                <p className="text-sm font-semibold"><PersonLink login={repo.owner} account /></p>
                <p className="text-zinc-400">{repo.owner_type === 'Organization' ? 'Organization' : repo.owner_type === 'User' ? 'Person' : 'Owner of this project'}</p>
              </div>
              <button type="button" className={HEADER_BUTTON} onClick={() => onOwner(repo.owner)}>All projects</button>
            </div>
          </Panel>
          <Panel title="Download">
            <div className="p-4 flex flex-col gap-2.5 text-xs text-zinc-400">
              {job?.state === 'running'
                ? <button type="button" className={PRIMARY_BUTTON} onClick={() => onCancelDownload(repo.full_name)}>Downloading… Stop</button>
                : <button type="button" className={PRIMARY_BUTTON} disabled={here} onClick={() => void onDownload(repo.full_name)}>{here ? 'Already downloaded' : `Download the code${repo.size_kb ? ` (up to ${formatBytes(repo.size_kb * 1024)})` : ''}`}</button>}
              {job && job.state !== 'running' && <p className={job.state === 'failed' ? 'text-rose-300' : 'text-zinc-200'}>{job.message}</p>}
              <p className="break-all">Saved in {folder}. Only the newest version is copied, and nothing in it is run.</p>
            </div>
          </Panel>
          <Panel title="Languages">
            <ul className="p-4 flex flex-col gap-2 text-xs">
              {report.languages.map((l) => (
                <li key={l.name}>
                  <span className="flex justify-between text-zinc-300"><span>{l.name}</span><span className="font-mono">{l.percent}%</span></span>
                  <span className="block h-1.5 mt-1 rounded bg-white/[0.06]"><span className="block h-full rounded bg-zinc-300" style={{ width: `${l.percent}%` }} /></span>
                </li>
              ))}
              {report.languages_estimated && <li className="text-zinc-500">Estimated from the number of files.</li>}
              {!report.languages.length && <li className="text-zinc-400">{none('languages', 'Not known.')}</li>}
            </ul>
          </Panel>
          <Panel title="Details">
            <dl className="p-4 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-xs">
              <dt className="text-zinc-500">Licence</dt><dd className="text-zinc-200">{repo.license || 'None'}</dd>
              <dt className="text-zinc-500">Created</dt><dd className="text-zinc-200">{timeAgo(repo.created_at)}</dd>
              <dt className="text-zinc-500">Last code</dt><dd className="text-zinc-200">{timeAgo(repo.pushed_at)}</dd>
              {repo.branch && <><dt className="text-zinc-500">Main branch</dt><dd className="text-zinc-200 break-all">{repo.branch}</dd></>}
              {repo.size_kb > 0 && <><dt className="text-zinc-500">Size</dt><dd className="text-zinc-200">{formatBytes(repo.size_kb * 1024)}</dd></>}
              {report.parent && <><dt className="text-zinc-500">Copied from</dt><dd className="min-w-0"><button type="button" className="cursor-pointer break-all text-left text-zinc-100 underline-offset-2 hover:underline" onClick={() => onOpen(report.parent)}>{report.parent}</button></dd></>}
              {/^https?:\/\//.test(repo.homepage) && <><dt className="text-zinc-500">Website</dt><dd className="min-w-0"><a className="text-zinc-100 underline-offset-2 hover:underline break-all" href={repo.homepage} target="_blank" rel="noreferrer">{repo.homepage}</a></dd></>}
            </dl>
            {repo.topics.length > 0 && <div className="px-4 pb-4"><TopicRow topics={repo.topics} onTopic={onTopic} /></div>}
          </Panel>
          {report.community && (
            <Panel title="Project files GitHub expects" count={`${report.community.percent}%`}>
              <ul className="grid grid-cols-2 gap-x-4 gap-y-1.5 p-4 text-xs">
                {report.community.files.map((f) => <li key={f.name} className={f.there ? 'text-zinc-200' : 'text-zinc-500'}><span aria-hidden="true" className={f.there ? 'text-emerald-300' : ''}>{f.there ? '✓' : '–'}</span> {f.name}<span className="sr-only">{f.there ? ' is there' : ' is missing'}</span></li>)}
              </ul>
            </Panel>
          )}
          {report.similar.length > 0 && (
            <Panel title="Similar projects">
              <ul className="divide-y divide-white/[0.05]">
                {report.similar.map((s) => (
                  <li key={s.full_name} className="px-4 py-2.5 text-xs">
                    <span className="flex items-baseline justify-between gap-3">
                      <button type="button" className="min-h-6 min-w-0 cursor-pointer break-all text-left font-semibold text-zinc-100 underline-offset-2 hover:underline" onClick={() => onOpen(s.full_name)}>{s.full_name}</button>
                      <span className="whitespace-nowrap text-zinc-400">★ {formatCount(s.stars)}</span>
                    </span>
                    <span className="line-clamp-2 text-zinc-400">{s.description}</span>
                  </li>
                ))}
              </ul>
            </Panel>
          )}
          <Panel title={report.contributors_recent ? 'People in the newest commits' : 'People'}>
            <ul className="p-4 flex flex-col gap-1.5 text-xs">
              {report.contributors.map((p) => <li key={p.login} className="flex items-center gap-2.5 min-w-0"><Avatar address={p.avatar} /><span className="flex min-w-0 flex-1"><PersonLink login={p.login} account={p.account} /></span><span className="text-zinc-500 whitespace-nowrap">{p.commits.toLocaleString()} {p.commits === 1 ? 'commit' : 'commits'}</span></li>)}
              {!report.contributors.length && <li className="text-zinc-400">{none('contributors', 'Not known.')}</li>}
            </ul>
          </Panel>
          <Panel title="Files">
            <ul className="p-4 max-h-72 overflow-y-auto flex flex-col gap-1 text-xs" tabIndex={0} aria-label="Files">
              {report.files.map((f) => <li key={f.name} className="flex justify-between gap-3"><a className="truncate text-zinc-200 hover:underline" href={`${address}/${f.folder ? 'tree' : 'blob'}/${repo.branch || 'HEAD'}/${encodeURIComponent(f.name)}`} target="_blank" rel="noreferrer">{f.folder ? '📁' : '📄'} {f.name}</a>{!f.folder && f.size > 0 && <span className="text-zinc-500 whitespace-nowrap">{formatBytes(f.size)}</span>}</li>)}
              {!report.files.length && <li className="text-zinc-400">{none('files', 'No files to show.')}</li>}
            </ul>
          </Panel>
        </div>
      </div>
    </div>
  );
}
