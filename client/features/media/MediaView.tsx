import React, { useCallback, useEffect, useRef, useState } from 'react';
import PageHeader, { HEADER_BUTTON, HeaderSearch, HeaderTabs, HeaderToolbar } from '../../components/PageHeader';
import EmptyState from '../../components/EmptyState';
import { FIELD, MoreButton, PRIMARY_BUTTON, Panel, StatusLine } from '../../components/ToolUi';
import { API_BASE } from '../../services/api';
import { query, request } from '../../services/request';
import { formatBytes, formatTime } from '../../utils/format';
import MediaPlayer from './MediaPlayer';
import TelegramChats from './TelegramChats';
import TelegramDownloads from './TelegramDownloads';
import type { Queue } from './telegramTypes';

export type MediaKind = 'series' | 'movie' | 'video' | 'music' | 'image' | 'book' | 'document' | 'archive';

export interface MediaItem {
  id: string;
  kind: MediaKind;
  title: string;
  series: string;
  season: number | null;
  episode: number | null;
  year: number | null;
  quality: string;
  name: string;
  ext: string;
  size: number;
  modified: number;
  collection: string;
  plays: boolean;
  text: boolean;
  favorite: boolean;
  position: number;
  duration: number;
}

interface Folder { path: string; fixed: boolean; missing?: boolean }

interface Listing {
  items: MediaItem[];
  total: number;
  bytes: number;
  counts: Record<MediaKind, number>;
  collections: Array<{ name: string; count: number }>;
  folders: Folder[];
  truncated: boolean;
}

export const KIND_INFO: Record<MediaKind, { label: string; one: string; icon: string }> = {
  series: { label: 'Series', one: 'Episode', icon: '📺' },
  movie: { label: 'Movies', one: 'Movie', icon: '🎬' },
  video: { label: 'Videos', one: 'Video', icon: '🎥' },
  music: { label: 'Music', one: 'Song', icon: '🎵' },
  image: { label: 'Images', one: 'Picture', icon: '🖼️' },
  book: { label: 'Books', one: 'Book', icon: '📚' },
  document: { label: 'Documents', one: 'Document', icon: '📄' },
  archive: { label: 'Archives', one: 'Archive', icon: '🗜️' },
};
const PICTURED = new Set<MediaKind>(['series', 'movie', 'video', 'image']);
const LAYOUT_KEY = 'soul-media-layout';
const SORTS = [['new', 'Newest first'], ['name', 'Name'], ['episode', 'Episode order'], ['size', 'Largest first']] as const;

export const mediaUrl = (id: string, part: 'file' | 'thumb') => `${API_BASE}/media/items/${id}/${part}`;

export function itemTitle(item: MediaItem): string {
  if (item.kind === 'series') return `${item.series} · S${item.season} E${item.episode}`;
  return item.kind === 'movie' && item.year ? `${item.title} (${item.year})` : item.title;
}

const progress = (item: MediaItem) => (item.duration && item.position > 10 ? Math.min(100, (100 * item.position) / item.duration) : 0);
const details = (item: MediaItem) => [item.ext.toUpperCase(), item.quality, formatBytes(item.size)].filter(Boolean).join(' · ');

function readLayout(): 'grid' | 'list' {
  try { return localStorage.getItem(LAYOUT_KEY) === 'list' ? 'list' : 'grid'; } catch { return 'grid'; }
}

// Pictures are made with FFmpeg and can take seconds each. A browser opens only about six
// connections to the portal, so at most two pictures load at once and the rest of the page stays quick.
const thumbQueue: Array<() => void> = [];
let thumbsLoading = 0;
function nextThumb() {
  while (thumbsLoading < 2 && thumbQueue.length) {
    thumbsLoading += 1;
    thumbQueue.shift()!();
  }
}
/** Loads a picture when its turn comes; the returned function gives up the place or the load. */
function queueThumb(url: string, done: (ok: boolean) => void): () => void {
  let image: HTMLImageElement | null = null;
  let finished = false;
  const finish = (ok: boolean | null) => {
    if (finished) return;
    finished = true;
    if (image) { thumbsLoading -= 1; nextThumb(); }
    if (ok !== null) done(ok);
  };
  const start = () => {
    image = new Image();
    image.onload = () => finish(true);
    image.onerror = () => finish(false);
    image.src = url;
  };
  thumbQueue.push(start);
  nextThumb();
  return () => {
    const at = thumbQueue.indexOf(start);
    if (at >= 0) thumbQueue.splice(at, 1);
    if (image && !finished) image.src = '';
    finish(null);
  };
}

/** The small picture of a file, or its type's icon when there is none. */
function Picture({ item, className, icon = 'text-4xl' }: { item: MediaItem; className: string; icon?: string }) {
  const url = `${mediaUrl(item.id, 'thumb')}?v=${Math.floor(item.modified)}`;
  const [state, setState] = useState<'wait' | 'ok' | 'none'>(PICTURED.has(item.kind) ? 'wait' : 'none');
  const box = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (state !== 'wait' || !box.current) return undefined;
    let cancel = () => {};
    const seen = new IntersectionObserver((entries) => {
      if (!entries.some((e) => e.isIntersecting)) return;
      seen.disconnect();
      cancel = queueThumb(url, (ok) => setState(ok ? 'ok' : 'none'));
    }, { rootMargin: '200px' });
    seen.observe(box.current);
    return () => { seen.disconnect(); cancel(); };
  }, [url, state]);
  return (
    <span ref={box} className={`relative block overflow-hidden bg-gradient-to-br from-[#18181d] to-[#0b0b0e] ${className}`}>
      {state === 'ok'
        ? <img src={url} alt="" decoding="async" className="absolute inset-0 w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]" />
        : <span className={`absolute inset-0 flex items-center justify-center ${icon} ${state === 'wait' ? 'opacity-30' : ''}`} aria-hidden="true">{KIND_INFO[item.kind].icon}</span>}
    </span>
  );
}

function ProgressBar({ part }: { part: number }) {
  if (!part) return null;
  return (
    <span className="absolute left-0 right-0 bottom-0 h-1 bg-black/60" aria-hidden="true">
      <span className="block h-full bg-white" style={{ width: `${part}%` }} />
    </span>
  );
}

function Star({ item, onFavorite, className }: { item: MediaItem; onFavorite: () => void; className: string }) {
  return (
    <button
      type="button"
      aria-pressed={item.favorite}
      aria-label={`Favourite ${itemTitle(item)}`}
      title={item.favorite ? 'Remove from favourites' : 'Add to favourites'}
      onClick={onFavorite}
      className={`rounded-lg text-sm cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-white ${item.favorite ? 'text-amber-300' : 'text-zinc-300 hover:text-white'} ${className}`}
    >
      {item.favorite ? '★' : '☆'}
    </button>
  );
}

function MediaCard({ item, onOpen, onFavorite }: { key?: React.Key; item: MediaItem; onOpen: () => void; onFavorite: () => void }) {
  const title = itemTitle(item);
  const part = progress(item);
  return (
    <li className="group relative neu-card bg-[#111115] border border-white/[0.08] hover:border-white/[0.25] focus-within:border-white/[0.35] rounded-2xl overflow-hidden min-w-0 transition-colors">
      <button type="button" onClick={onOpen} aria-label={`Open ${title}`} className="w-full text-left cursor-pointer flex flex-col focus-visible:outline-none">
        <span className="relative block w-full">
          <Picture item={item} className="w-full aspect-video" />
          {(item.plays || !item.text) && PICTURED.has(item.kind) && item.kind !== 'image' && (
            <span aria-hidden="true" className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity bg-black/30">
              <span className="w-11 h-11 rounded-full bg-white/90 text-zinc-950 flex items-center justify-center text-base pl-0.5">▶</span>
            </span>
          )}
          <span className="absolute left-2 top-2 px-1.5 py-0.5 rounded-md bg-black/70 text-[10px] font-semibold text-zinc-200">{item.kind === 'series' ? `S${item.season} · E${item.episode}` : KIND_INFO[item.kind].one}</span>
          <ProgressBar part={part} />
        </span>
        <span className="block px-3 pt-2.5 text-xs font-semibold text-zinc-100 truncate w-full" title={item.name}>{item.kind === 'series' ? item.series : title}</span>
        <span className="block px-3 pb-3 pt-0.5 text-[11px] text-zinc-400 truncate w-full">
          {part > 0 ? `${formatTime(item.duration - item.position)} left` : details(item)}
        </span>
      </button>
      <Star item={item} onFavorite={onFavorite} className="absolute top-2 right-2 w-8 h-8 bg-black/70" />
    </li>
  );
}

function MediaRow({ item, onOpen, onFavorite }: { key?: React.Key; item: MediaItem; onOpen: () => void; onFavorite: () => void }) {
  const title = itemTitle(item);
  const part = progress(item);
  return (
    <li className="group flex items-center gap-1 pr-2 hover:bg-white/[0.03] focus-within:bg-white/[0.04]">
      <button type="button" onClick={onOpen} aria-label={`Open ${title}`} className="flex flex-1 min-w-0 items-center gap-3 px-3 py-2 text-left cursor-pointer focus-visible:outline-none">
        <span className="relative shrink-0">
          <Picture item={item} className="w-16 h-10 sm:w-20 sm:h-12 rounded-lg" icon="text-xl" />
          <ProgressBar part={part} />
        </span>
        <span className="flex-1 min-w-0">
          <span className="block truncate text-sm font-semibold text-zinc-100" title={item.name}>{title}</span>
          <span className="block truncate text-[11px] text-zinc-400">{item.collection}{part > 0 && ` · ${formatTime(item.duration - item.position)} left`}</span>
        </span>
        <span className="hidden sm:block shrink-0 text-right text-[11px] text-zinc-400 font-mono tabular-nums">
          <span className="block">{formatBytes(item.size)}</span>
          <span className="block">{item.ext.toUpperCase()}</span>
        </span>
      </button>
      <Star item={item} onFavorite={onFavorite} className="shrink-0 w-8 h-8" />
    </li>
  );
}

/** A row of what was started and not finished. */
function ContinueShelf({ items, onOpen }: { items: MediaItem[]; onOpen: (item: MediaItem) => void }) {
  if (!items.length) return null;
  return (
    <section aria-labelledby="media-continue" className="flex flex-col gap-2">
      <h2 id="media-continue" className="px-1 text-xs font-bold uppercase tracking-wider text-zinc-300">Continue watching</h2>
      <ul className="flex gap-3 overflow-x-auto pb-1 snap-x">
        {items.map((item) => (
          <li key={item.id} className="snap-start shrink-0 w-56 sm:w-64">
            <button type="button" onClick={() => onOpen(item)} aria-label={`Continue ${itemTitle(item)}`} className="group w-full text-left cursor-pointer rounded-2xl overflow-hidden border border-white/[0.08] hover:border-white/[0.25] bg-[#111115] focus-visible:outline focus-visible:outline-2 focus-visible:outline-white">
              <span className="relative block">
                <Picture item={item} className="w-full aspect-video" />
                <ProgressBar part={progress(item)} />
              </span>
              <span className="block px-3 pt-2 text-xs font-semibold text-zinc-100 truncate">{itemTitle(item)}</span>
              <span className="block px-3 pb-2.5 text-[11px] text-zinc-400">{formatTime(item.duration - item.position)} left</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Skeleton({ layout }: { layout: 'grid' | 'list' }) {
  return (
    <div role="status" className="motion-safe:animate-pulse">
      <span className="sr-only">Looking through your folders…</span>
      {layout === 'grid' ? (
        <ul className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-3" aria-hidden="true">
          {Array.from({ length: 10 }, (_, i) => (
            <li key={i} className="rounded-2xl border border-white/[0.06] bg-[#111115] overflow-hidden">
              <span className="block aspect-video bg-white/[0.04]" />
              <span className="block m-3 h-3 w-3/4 rounded bg-white/[0.06]" />
              <span className="block mx-3 mb-3 h-2.5 w-1/2 rounded bg-white/[0.04]" />
            </li>
          ))}
        </ul>
      ) : (
        <ul className="rounded-2xl border border-white/[0.06] bg-[#111115] divide-y divide-white/[0.04]" aria-hidden="true">
          {Array.from({ length: 8 }, (_, i) => <li key={i} className="flex items-center gap-3 px-3 py-2"><span className="w-20 h-12 rounded-lg bg-white/[0.05]" /><span className="h-3 w-1/2 rounded bg-white/[0.06]" /></li>)}
        </ul>
      )}
    </div>
  );
}

/** Items in groups: one per series and season when the episodes are in order. */
function grouped(items: MediaItem[], bySeries: boolean): Array<[string, Array<[MediaItem, number]>]> {
  const groups: Array<[string, Array<[MediaItem, number]>]> = [];
  items.forEach((item, at) => {
    const label = bySeries && item.kind === 'series' ? `${item.series} · Season ${item.season}` : '';
    const last = groups[groups.length - 1];
    if (last && last[0] === label) last[1].push([item, at]);
    else groups.push([label, [[item, at]]]);
  });
  return groups;
}

const TABS = ['library', 'chats', 'downloads', 'folders'] as const;
type Tab = (typeof TABS)[number];

export default function MediaView({ active, onNavigate }: { active: string; onNavigate: (id: string) => void }) {
  const tab: Tab = TABS.find((id) => active === `media/${id}`) ?? 'library';
  const setTab = (id: Tab) => onNavigate(id === 'library' ? 'media' : `media/${id}`);
  const [queue, setQueue] = useState<Queue | null>(null);
  const [queueProblem, setQueueProblem] = useState('');
  const [single, setSingle] = useState<MediaItem | null>(null);
  const [text, setText] = useState('');
  const [kind, setKind] = useState<MediaKind | ''>('');
  const [collection, setCollection] = useState('');
  const [only, setOnly] = useState('');
  const [sort, setSort] = useState('new');
  const [layout, setLayout] = useState(readLayout);
  const [list, setList] = useState<Listing | null>(null);
  const [listProblem, setListProblem] = useState('');
  const [shelf, setShelf] = useState<MediaItem[]>([]);
  const [busy, setBusy] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const [folder, setFolder] = useState('');
  const [message, setMessage] = useState<{ text: string; isError?: boolean } | null>(null);
  const search = useRef<HTMLInputElement>(null);
  const asked = useRef<AbortController | null>(null);
  const queueVersion = useRef(0);
  // A message belongs to the page it appeared on
  useEffect(() => setMessage(null), [active]);

  const fail = useCallback((err: unknown) => setMessage({ text: (err as Error).message, isError: true }), []);

  // Only the newest question counts, so a slow answer for old filters never replaces a newer one.
  const load = useCallback((offset = 0, refresh = false) => {
    asked.current?.abort();
    const stop = new AbortController();
    asked.current = stop;
    setBusy(true);
    return request<Listing>(`/media/items${query({ q: text, kind, collection, only, sort, offset, refresh })}`, 'GET', undefined, stop.signal)
      .then((reply) => {
        setListProblem('');
        setList((old) => {
          if (!offset || !old) return reply;
          const seen = new Set(old.items.map((i) => i.id));
          return { ...reply, items: [...old.items, ...reply.items.filter((i) => !seen.has(i.id))] };
        });
        setBusy(false);
      }, (err: Error) => {
        if (err.name === 'AbortError') return;
        setBusy(false);
        setListProblem(err.message);
      });
  }, [text, kind, collection, only, sort]);

  const loadShelf = useCallback(() => {
    request<Listing>(`/media/items${query({ only: 'continue', limit: 12 })}`).then((reply) => setShelf(reply.items), () => {});
  }, []);

  useEffect(() => {
    if (tab === 'chats' || tab === 'downloads') return undefined;
    const timer = window.setTimeout(() => void load(0), text ? 200 : 0);
    return () => { window.clearTimeout(timer); asked.current?.abort(); };
  }, [tab, load, text]);
  useEffect(() => { if (tab === 'library') loadShelf(); }, [tab, loadShelf]);

  // "/" jumps to the search box
  useEffect(() => {
    if (tab !== 'library') return undefined;
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (e.key === '/' && !/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) && !el.isContentEditable && !document.querySelector('[role="dialog"]')) {
        e.preventDefault();
        search.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [tab]);

  const listRef = useRef<Listing | null>(null);
  listRef.current = list;
  const singleRef = useRef<MediaItem | null>(null);
  singleRef.current = single;
  const change = useCallback((id: string, values: Partial<MediaItem>) => {
    setList((old) => old && { ...old, items: old.items.map((i) => (i.id === id ? { ...i, ...values } : i)) });
    setShelf((old) => {
      const known = old.find((i) => i.id === id) ?? listRef.current?.items.find((i) => i.id === id) ?? (singleRef.current?.id === id ? singleRef.current : undefined);
      if (!known) return old;
      const next = { ...known, ...values };
      const rest = old.filter((i) => i.id !== id);
      if (values.position === undefined) return old.map((i) => (i.id === id ? next : i));
      // What was just watched comes first; what was finished leaves the row
      return progress(next) > 0 && progress(next) < 95 ? [next, ...rest].slice(0, 12) : rest;
    });
  }, []);

  // The queue: an answer to an older poll never replaces what a click just returned
  const putQueue = useCallback((next: Queue) => { queueVersion.current += 1; setQueue(next); setQueueProblem(''); }, []);
  const readQueue = useCallback(() => {
    const version = queueVersion.current;
    return request<Queue>('/media/telegram/downloads').then(
      (next) => { if (version === queueVersion.current) putQueue(next); },
      (err: Error) => setQueueProblem(err.message));
  }, [putQueue]);
  const loading = queue?.items.filter((j) => j.state === 'running' || j.state === 'waiting').length ?? 0;
  const finished = queue?.items.filter((j) => j.state === 'done').length ?? 0;
  useEffect(() => { void readQueue(); }, [readQueue]);
  useEffect(() => {
    if (!loading) return undefined;
    let timer = 0;
    let stopped = false;
    const next = () => {
      timer = window.setTimeout(async () => {
        if (!document.hidden) await readQueue();
        if (!stopped) next();
      }, 1000);
    };
    next();
    return () => { stopped = true; window.clearTimeout(timer); };
  }, [loading, readQueue]);
  // A finished download shows up in the Library without a click
  const seenDone = useRef(finished);
  useEffect(() => {
    if (finished > seenDone.current && tab === 'library') void load(0);
    seenDone.current = finished;
  }, [finished, tab, load]);

  const say = useCallback((words: string, isError?: boolean) => setMessage({ text: words, isError }), []);
  const openSaved = (chatId: string, messageId: number) =>
    request<MediaItem>(`/media/telegram/chats/${chatId}/files/${messageId}/saved`).then(setSingle, fail);

  const favorite = (item: MediaItem) =>
    request(`/media/items/${item.id}/state`, 'PUT', { favorite: !item.favorite }).then(() => change(item.id, { favorite: !item.favorite }), fail);

  const changeFolders = async (path: string, remove: boolean) => {
    try {
      const reply = await request<{ folders: Folder[] }>(`/media/folders${remove ? '/remove' : ''}`, 'POST', { path });
      setList((old) => old && { ...old, folders: reply.folders });
      if (!remove) setFolder('');
      setMessage({ text: remove ? 'Folder removed from the library. Its files were not touched.' : 'Folder added. Its files are in the Library now.' });
      void load();
      loadShelf();
    } catch (err) {
      fail(err);
    }
  };

  const chooseLayout = (next: 'grid' | 'list') => {
    setLayout(next);
    try { localStorage.setItem(LAYOUT_KEY, next); } catch { /* only the choice is lost */ }
  };

  const all = list ? (Object.values(list.counts) as number[]).reduce((sum, n) => sum + n, 0) : 0;
  const filtered = Boolean(text || kind || collection || only);
  const items = list?.items ?? [];
  const openAt = openId === null ? -1 : items.findIndex((i) => i.id === openId);
  const open = openAt >= 0 ? items[openAt] : null;
  const shelfOpen = !open && openId ? shelf.find((i) => i.id === openId) ?? null : null;
  const clear = () => { setText(''); setKind(''); setCollection(''); setOnly(''); };
  const missing = list?.folders.filter((f) => f.missing) ?? [];
  const groups = grouped(items, kind === 'series' && sort === 'episode');

  return (
    <div className="w-full flex flex-col gap-4 pb-12 animate-in fade-in duration-300">
      <PageHeader
        title="Media Vault"
        icon="🎬"
        subtitle="Your movies, series, music, pictures and books, from this computer and your Telegram chats."
        onBack={() => onNavigate('overview')}
        stats={list ? [{ label: 'files', value: all.toLocaleString() }, { label: 'shown', value: formatBytes(list.bytes) }] : []}
        actions={(tab === 'library' || tab === 'folders') && (
          <button type="button" className={HEADER_BUTTON} disabled={busy} onClick={() => void load(0, true)} title="Look in the folders again for new or removed files">
            <span aria-hidden="true">↻</span>{busy ? 'Looking…' : 'Look for new files'}
          </button>
        )}
      >
        <HeaderTabs label="Media Vault sections" active={tab} onSelect={setTab} tabs={[
          { id: 'library', label: 'Library', count: list ? all : undefined },
          { id: 'chats', label: 'Telegram chats' },
          { id: 'downloads', label: 'Downloads', count: loading || undefined },
          { id: 'folders', label: 'Folders', count: list?.folders.length },
        ]} />
      </PageHeader>
      <StatusLine status={message} />

      {tab === 'chats' && <TelegramChats queue={queue} onQueue={putQueue} onReadQueue={readQueue} onNavigate={onNavigate} onOpenSaved={openSaved} onSay={say} />}
      {tab === 'downloads' && <TelegramDownloads queue={queue} problem={queueProblem} onRetry={() => void readQueue()} onQueue={putQueue} onChats={() => setTab('chats')} onOpenSaved={openSaved} onSay={say} />}

      {tab === 'folders' && (
        <Panel title="Folders in the library" count={list?.folders.length}>
          {!list && !listProblem && <div role="status" className="h-24 m-4 rounded-xl bg-white/[0.04] motion-safe:animate-pulse"><span className="sr-only">Loading the folders…</span></div>}
          {listProblem && !list && <p role="alert" className="px-4 py-3 text-xs text-rose-300">{listProblem}</p>}
          <ul className="divide-y divide-white/[0.05]">
            {list?.folders.map((f) => (
              <li key={f.path} className="px-4 py-3 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs">
                <span aria-hidden="true" className="text-base">{f.missing ? '⚠️' : '📁'}</span>
                <span className="flex-[1_1_12rem] min-w-0 break-all text-zinc-200">{f.path}</span>
                {f.missing && <span className="text-amber-300">Not found. Connect the drive, or remove it.</span>}
                {f.fixed
                  ? <span className="text-zinc-500" title="Telegram downloads are saved here">from TeleVault</span>
                  : <button type="button" aria-label={`Remove folder ${f.path}`} title="Its files are not deleted" className={HEADER_BUTTON} onClick={() => void changeFolders(f.path, true)}>Remove</button>}
              </li>
            ))}
          </ul>
          <form className="p-4 border-t border-white/[0.08] flex flex-col gap-2" onSubmit={(e) => { e.preventDefault(); void changeFolders(folder, false); }}>
            <label htmlFor="media-folder" className="text-xs font-semibold text-zinc-300">Add a folder</label>
            <div className="flex flex-col sm:flex-row gap-2">
              <input id="media-folder" className={`${FIELD} flex-1`} value={folder} onChange={(e) => setFolder(e.target.value)} placeholder="Full path, such as D:\Movies" spellCheck={false} autoComplete="off" />
              <button type="submit" className={PRIMARY_BUTTON} disabled={!folder.trim()}>Add folder</button>
            </div>
            <p className="text-[11px] text-zinc-500">Tip: in File Explorer, right-click the folder and choose “Copy as path”, then paste it here. Folders inside it are included; nothing is moved or changed.</p>
          </form>
        </Panel>
      )}

      {tab === 'library' && (
        <>
          {!filtered && <ContinueShelf items={shelf} onOpen={(item) => setOpenId(item.id)} />}
          {missing.length > 0 && (
            <p role="alert" className="flex flex-wrap items-center gap-2 px-1 text-xs text-amber-300">
              {missing.length === 1 ? `The folder ${missing[0].path} was not found, so its files are hidden.` : `${missing.length} folders were not found, so their files are hidden.`}
              <button type="button" className={HEADER_BUTTON} onClick={() => setTab('folders')}>See folders</button>
            </p>
          )}
          <HeaderTabs<MediaKind | ''>
            label="Type of media"
            active={kind}
            onSelect={(k) => { setKind(k); setCollection(''); if (k === 'series') setSort('episode'); else if (sort === 'episode') setSort('new'); }}
            tabs={[{ id: '', label: 'All', count: all }, ...(Object.keys(KIND_INFO) as MediaKind[]).filter((k) => !list || list.counts[k] > 0 || k === kind).map((k) => ({ id: k, label: KIND_INFO[k].label, icon: KIND_INFO[k].icon, count: list?.counts[k] ?? 0 }))]}
          />
          <HeaderToolbar>
            <HeaderSearch inputRef={search} value={text} onChange={setText} placeholder="Search by title, file or folder…" label="Search media" />
            <div className="grid grid-cols-2 sm:flex gap-2">
              <select aria-label="Show" className={FIELD} value={only} onChange={(e) => setOnly(e.target.value)}>
                <option value="">Everything</option>
                <option value="continue">Not finished</option>
                <option value="favorites">Favourites</option>
              </select>
              <select aria-label="Folder" className={`${FIELD} sm:max-w-48`} value={collection} onChange={(e) => setCollection(e.target.value)}>
                <option value="">All folders</option>
                {list?.collections.map((c) => <option key={c.name} value={c.name}>{c.name} ({c.count})</option>)}
              </select>
              <select aria-label="Sort by" className={FIELD} value={sort} onChange={(e) => setSort(e.target.value)}>
                {SORTS.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
              </select>
              <div role="group" aria-label="Layout" className="flex h-9 rounded-xl border border-white/[0.08] bg-[#09090c] p-0.5">
                {(['grid', 'list'] as const).map((id) => (
                  <button key={id} type="button" aria-pressed={layout === id} title={id === 'grid' ? 'Show as pictures' : 'Show as a list'} onClick={() => chooseLayout(id)}
                    className={`flex-1 sm:w-9 rounded-lg text-sm cursor-pointer ${layout === id ? 'bg-white/[0.12] text-white' : 'text-zinc-400 hover:text-white'}`}>
                    <span aria-hidden="true">{id === 'grid' ? '▦' : '☰'}</span><span className="sr-only">{id === 'grid' ? 'Pictures' : 'List'}</span>
                  </button>
                ))}
              </div>
            </div>
          </HeaderToolbar>

          {list === null && !listProblem && <Skeleton layout={layout} />}
          {list === null && listProblem && <EmptyState title="The library could not be read" description={listProblem} actionLabel="Try again" onAction={() => void load(0)} />}
          {list?.truncated && <p className="text-xs text-amber-300 px-1">Only the first 20,000 files are shown. Remove a very large folder to see the rest.</p>}
          {list && !items.length && (
            all === 0 && !filtered
              ? <EmptyState title="Your library is empty" description="Add a folder with movies, music or pictures, or download files from your Telegram chats." actionLabel="Add a folder" onAction={() => setTab('folders')} />
              : only === 'continue' && !text && !kind
                ? <EmptyState title="Nothing to continue" description="Videos and songs you stop halfway show up here." actionLabel="Show everything" onAction={clear} />
                : only === 'favorites' && !text && !kind
                  ? <EmptyState title="No favourites yet" description="Press the star on a file to keep it here." actionLabel="Show everything" onAction={clear} />
                  : <EmptyState title="Nothing matches" description="Try other words, or clear the filters." actionLabel="Clear filters" onAction={clear} />
          )}
          {list && items.length > 0 && (
            <p className="px-1 -mb-1 text-[11px] text-zinc-500" aria-live="polite">{list.total.toLocaleString()} {list.total === 1 ? 'file' : 'files'}{filtered ? ' match' : ''}{busy && ' · updating…'}</p>
          )}
          {groups.map(([label, entries], g) => (
            <section key={`${g}-${label}`} aria-label={label || undefined} className="flex flex-col gap-2">
              {label && <h2 className="px-1 pt-1 text-xs font-bold text-zinc-200">{label} <span className="font-mono text-zinc-500">{entries.length}</span></h2>}
              {layout === 'grid' ? (
                <ul className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-3">
                  {entries.map(([item]) => <MediaCard key={item.id} item={item} onOpen={() => setOpenId(item.id)} onFavorite={() => void favorite(item)} />)}
                </ul>
              ) : (
                <ul className="neu-card rounded-2xl border border-white/[0.08] bg-[#111115] divide-y divide-white/[0.05] overflow-hidden">
                  {entries.map(([item]) => <MediaRow key={item.id} item={item} onOpen={() => setOpenId(item.id)} onFavorite={() => void favorite(item)} />)}
                </ul>
              )}
            </section>
          ))}
          {list && <MoreButton shown={items.length} total={list.total} busy={busy} onClick={() => void load(items.length)} />}
        </>
      )}

      {single && <MediaPlayer key={single.id} item={single} onClose={() => setSingle(null)} onChange={(id, values) => { setSingle((old) => old && { ...old, ...values }); change(id, values); }} />}
      {shelfOpen && <MediaPlayer key={shelfOpen.id} item={shelfOpen} onClose={() => setOpenId(null)} onChange={change} />}
      {open && (
        <MediaPlayer
          key={open.id}
          item={open}
          onClose={() => setOpenId(null)}
          onPrevious={openAt > 0 ? () => setOpenId(items[openAt - 1].id) : undefined}
          onNext={openAt < items.length - 1 ? () => setOpenId(items[openAt + 1].id) : undefined}
          previousTitle={openAt > 0 ? itemTitle(items[openAt - 1]) : undefined}
          nextTitle={openAt < items.length - 1 ? itemTitle(items[openAt + 1]) : undefined}
          onChange={change}
        />
      )}
    </div>
  );
}
