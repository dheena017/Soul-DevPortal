import React from 'react';
import EmptyState from '../../components/EmptyState';
import { HEADER_BUTTON } from '../../components/PageHeader';
import { Panel } from '../../components/ToolUi';
import { formatCount, timeAgo } from '../../utils/format';
import { Avatar, CARD, Icon, IconName, LoadingCards, ScoreBadge, TopicRow, languageColor, ownerPicture, useAbout } from './parts';
import type { Change, Count, Repo } from './types';

interface Board {
  projects: number;
  stars: number;
  forks: number;
  score: number;
  found_today: number;
  active_week: number;
  top: Repo[];
  languages: Count[];
  topics: string[];
  watched: number;
  changes: Change[];
}

function Kpi({ label, value, note, icon, tone }: { label: string; value: string; note: string; icon: IconName; tone: string }) {
  return (
    <div className={`${CARD} p-4`}>
      <div className="flex items-center justify-between text-xs text-zinc-400"><span>{label}</span><Icon name={icon} className={tone} /></div>
      <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-white">{value}</p>
      <p className="mt-1 text-xs text-zinc-400">{note}</p>
    </div>
  );
}

export const changeText = (c: Change) => {
  if (c.field === 'last update') return 'got new code';
  if (c.field === 'public') return c.new === 'no' ? 'is not on GitHub any more' : 'is back on GitHub';
  if (c.field === 'archived') return c.new === 'True' ? 'was archived' : 'is active again';
  return `${c.field}: ${c.old || 'none'} → ${c.new || 'none'}`;
};

export default function Dashboard({ onOpen, onSection, onFind, onLanguage, onTopic }: {
  onFind: () => void;
  onOpen: (name: string) => void;
  onSection: (section: 'explorer' | 'watchlist') => void;
  onLanguage: (language: string) => void;
  onTopic: (topic: string) => void;
}) {
  const { data, error } = useAbout<Board>('/github/dashboard');
  if (error) return <p role="alert" className="px-1 text-xs text-rose-300">{error}</p>;
  if (!data) return <LoadingCards text="Loading the dashboard…" />;
  if (!data.projects) {
    return <EmptyState title="Your catalogue is empty" description="Search GitHub once. Everything found is saved here and stays readable when GitHub's limit is used up." actionLabel="Find projects" onAction={onFind} />;
  }
  return (
    <>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi label="Projects in the catalogue" value={data.projects.toLocaleString()} note={`${data.found_today.toLocaleString()} found in the last 24 hours`} icon="folder" tone="text-zinc-100 underline-offset-2" />
        <Kpi label="Stars together" value={formatCount(data.stars)} note={`${formatCount(data.forks)} forks`} icon="star" tone="text-amber-300" />
        <Kpi label="Active this week" value={data.active_week.toLocaleString()} note={`Average score ${data.score}`} icon="pulse" tone="text-emerald-300" />
        <Kpi label="You are watching" value={data.watched.toLocaleString()} note={data.changes.length ? `${data.changes.length} recent changes below` : 'Changes are listed below'} icon="bookmark" tone="text-zinc-300" />
      </div>
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-12">
        <Panel title="Best projects" className="lg:col-span-7" actions={<button type="button" className={HEADER_BUTTON} onClick={() => onSection('explorer')}>See all</button>}>
          <ol className="divide-y divide-white/[0.05]">
            {data.top.map((r, i) => (
              <li key={r.full_name} className="flex items-center gap-3 px-4 py-2.5 text-xs">
                <span className={`w-5 font-mono ${i === 0 ? 'font-bold text-amber-300' : 'text-zinc-500'}`}>{i + 1}</span>
                <Avatar address={ownerPicture(r)} size={28} />
                <span className="min-w-0 flex-1">
                  <button type="button" onClick={() => onOpen(r.full_name)} className="block max-w-full cursor-pointer truncate text-left text-sm font-semibold text-zinc-100 hover:underline">{r.full_name}</button>
                  <span className="block truncate text-zinc-400">{[r.language, `${formatCount(r.stars)} stars`, r.pushed_at && timeAgo(r.pushed_at)].filter(Boolean).join(' · ')}</span>
                </span>
                <ScoreBadge score={r.score} />
              </li>
            ))}
            {!data.top.length && <li className="px-4 py-3 text-xs text-zinc-400">No active projects yet. Search under Find first.</li>}
          </ol>
        </Panel>
        <div className="flex min-w-0 flex-col gap-4 lg:col-span-5">
          <Panel title="Languages">
            <ul className="flex flex-col gap-3 p-4">
              {data.languages.map((l) => (
                <li key={l.name}>
                  <button type="button" title={`Show ${l.name} projects`} onClick={() => onLanguage(l.name)} className="group w-full cursor-pointer text-left text-xs">
                    <span className="flex justify-between"><span className="text-zinc-200 group-hover:underline">{l.name}</span><span className="font-mono text-zinc-400">{l.count.toLocaleString()} ({Math.round((l.count / data.projects) * 100)}%)</span></span>
                    <span className="mt-1 block h-2 overflow-hidden rounded-full bg-white/[0.06]"><span className="block h-full rounded-full" style={{ width: `${(l.count / data.projects) * 100}%`, backgroundColor: languageColor(l.name) }} /></span>
                  </button>
                </li>
              ))}
              {!data.languages.length && <li className="text-xs text-zinc-400">Not known yet.</li>}
            </ul>
          </Panel>
          <Panel title="Latest changes" actions={<button type="button" className={HEADER_BUTTON} onClick={() => onSection('watchlist')}>Watchlist</button>}>
            <ul className="divide-y divide-white/[0.05]">
              {data.changes.map((c, i) => (
                <li key={i} className="flex flex-wrap items-baseline gap-x-2 px-4 py-2 text-xs"><button type="button" className="min-h-6 min-w-0 cursor-pointer break-all text-left font-semibold text-zinc-100 hover:underline" onClick={() => onOpen(c.full_name)}>{c.full_name}</button><span className="text-zinc-300">{changeText(c)}</span><span className="text-zinc-500">{timeAgo(c.at)}</span></li>
              ))}
              {!data.changes.length && <li className="px-4 py-3 text-xs text-zinc-400">{data.watched ? 'No changes since you started watching.' : 'Watch a project, and its changes appear here.'}</li>}
            </ul>
            {data.topics.length > 0 && <div className="border-t border-white/[0.08] p-4"><TopicRow topics={data.topics} onTopic={onTopic} /></div>}
          </Panel>
        </div>
      </div>
    </>
  );
}
