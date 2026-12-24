import React, { useCallback, useEffect, useRef, useState } from 'react';
import EmptyState from '../../components/EmptyState';
import { HEADER_BUTTON } from '../../components/PageHeader';
import { Dialog, FIELD, PRIMARY_BUTTON } from '../../components/ToolUi';
import { Playback } from './MediaPlayer';
import { query, request } from '../../services/request';
import { formatBytes, formatCount, timeAgo } from '../../utils/format';
import { Chat, ChatFile, ChatFilters, Message, NO_CHAT_FILTERS, Queue, chatUrl, clock } from './telegramTypes';

const CARD = 'neu-card min-w-0 rounded-2xl border border-white/[0.08] bg-[#111115]';
const ACCENT = 'border-white/30 bg-white/[0.12] text-white';
const GROUPS = [['all', 'All'], ['starred', 'Starred'], ['channel', 'Channels'], ['group', 'Groups'], ['user', 'People'], ['archived', 'Archived']];
const KINDS = [['all', 'All'], ['media', 'Media'], ['video', 'Videos'], ['photo', 'Photos'], ['file', 'Files'], ['music', 'Music'], ['voice', 'Voice'], ['gif', 'GIFs'], ['link', 'Links']];
const KIND_ICON: Record<ChatFile['kind'], string> = { photo: '🖼️', video: '🎬', gif: '🎞️', voice: '🎙️', music: '🎵', file: '📄' };
const COLOURS = ['#e17076', '#eda86c', '#a695e7', '#7bc862', '#6ec9cb', '#65aadd', '#ee7aae'];
const STATE_TEXT: Record<string, string> = { waiting: 'Waiting', running: 'Downloading', paused: 'Paused', failed: 'Failed', cancelled: 'Stopped' };
const STARS_KEY = 'soul-media-starred-chats';
const LAYOUT_KEY = 'soul-media-chat-layout';

function readStars(): string[] {
  try {
    const saved = JSON.parse(localStorage.getItem(STARS_KEY) || '[]');
    return Array.isArray(saved) ? saved.filter((id) => typeof id === 'string') : [];
  } catch {
    return [];
  }
}

function keep(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Only the choice is lost
  }
}

const readLayout = () => { try { return localStorage.getItem(LAYOUT_KEY) === 'grid' ? 'grid' : 'list'; } catch { return 'list'; } };

function ChatPicture({ chat, size }: { chat: Chat; size: number }) {
  const [failed, setFailed] = useState(false);
  const colour = COLOURS[[...chat.id].reduce((sum, c) => sum + c.charCodeAt(0), 0) % COLOURS.length];
  if (chat.picture && !failed) return <img src={chatUrl(chat.id, 'photo')} alt="" width={size} height={size} loading="lazy" onError={() => setFailed(true)} className="shrink-0 rounded-full object-cover" style={{ width: size, height: size }} />;
  return <span aria-hidden="true" className="grid shrink-0 place-items-center rounded-full text-sm font-bold text-zinc-950" style={{ width: size, height: size, backgroundColor: colour }}>{chat.kind === 'saved' ? '★' : [...chat.title][0]?.toUpperCase()}</span>;
}

function ChatList({ chats, chosen, stars, onChoose, onStar, onRefresh }: {
  chats: Chat[];
  chosen: string;
  stars: string[];
  onChoose: (chat: Chat) => void;
  onStar: (id: string) => void;
  onRefresh: () => void;
}) {
  const [text, setText] = useState('');
  const [group, setGroup] = useState('all');
  const [most, setMost] = useState(100);
  const words = text.trim().toLowerCase();
  const inGroup = (c: Chat, id: string) => (id === 'all' ? !c.archived : id === 'archived' ? Boolean(c.archived) : id === 'starred' ? stars.includes(c.id) : c.kind === id && !c.archived);
  const shown = chats.filter((c) => (words ? `${c.title} ${c.username ?? ''}`.toLowerCase().includes(words) : inGroup(c, group)));
  return (
    <aside aria-label="Chats" className={`${CARD} flex flex-col overflow-hidden lg:h-full`}>
      <div className="flex flex-col gap-2 border-b border-white/[0.08] p-3">
        <div className="flex gap-2">
          <input aria-label="Search chats" className={`${FIELD} min-w-0 flex-1`} value={text} onChange={(e) => setText(e.target.value)} placeholder="Search chats…" />
          <button type="button" className={`${HEADER_BUTTON} !h-9`} aria-label="Read the chats again" title="Read the chats again" onClick={onRefresh}>↻</button>
        </div>
        <div role="group" aria-label="Kind of chat" className="flex flex-wrap gap-1.5">
          {GROUPS.filter(([id]) => id === 'all' || chats.some((c) => inGroup(c, id))).map(([id, label]) => (
            <button key={id} type="button" aria-pressed={!words && group === id} onClick={() => { setGroup(id); setText(''); }} className={`min-h-7 cursor-pointer rounded-lg border px-2.5 text-[11px] font-medium ${!words && group === id ? ACCENT : 'border-white/[0.08] bg-[#16161c] text-zinc-300 hover:text-white'}`}>{label}</button>
          ))}
        </div>
      </div>
      <ul className="max-h-96 flex-1 overflow-y-auto lg:max-h-none">
        {shown.slice(0, most).map((c) => (
          <li key={c.id} className={`flex items-center pr-2 ${chosen === c.id ? 'bg-white/[0.08]' : 'hover:bg-white/[0.04]'}`}>
            <button type="button" aria-current={chosen === c.id || undefined} onClick={() => onChoose(c)} className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 px-3 py-2.5 text-left">
              <ChatPicture chat={c} size={42} />
              <span className="min-w-0 flex-1">
                <span className="flex items-baseline gap-2"><span className="min-w-0 flex-1 truncate text-sm font-semibold text-zinc-100">{c.pinned && <span title="Pinned">📌 </span>}{c.title}</span>{c.at && <span className="whitespace-nowrap text-[10px] text-zinc-400">{timeAgo(c.at)}</span>}</span>
                <span className="flex items-center gap-2"><span className="min-w-0 flex-1 truncate text-xs text-zinc-400">{c.preview || c.kind}</span>{Boolean(c.unread) && <span aria-label={`${c.unread} unread`} className="rounded-full bg-zinc-200 px-1.5 text-[10px] font-bold leading-4 text-zinc-950">{formatCount(c.unread!)}</span>}</span>
              </span>
            </button>
            <button type="button" aria-pressed={stars.includes(c.id)} aria-label={`Star ${c.title}`} onClick={() => onStar(c.id)} className={`min-h-8 min-w-7 cursor-pointer text-sm ${stars.includes(c.id) ? 'text-amber-300' : 'text-zinc-500 hover:text-zinc-200'}`}>{stars.includes(c.id) ? '★' : '☆'}</button>
          </li>
        ))}
        {!shown.length && <li className="p-4 text-xs text-zinc-400">{group === 'starred' && !words ? 'Star a chat to keep it here.' : 'No chats found.'}</li>}
        {shown.length > most && <li className="p-3 text-center"><button type="button" className={HEADER_BUTTON} onClick={() => setMost(most + 200)}>Show more</button></li>}
      </ul>
    </aside>
  );
}

/** Text with its web addresses made clickable. */
function Words({ text }: { text: string }) {
  return <>{text.split(/(https?:\/\/[^\s<>"]+)/).map((part, i) => (i % 2 ? <a key={i} href={part} target="_blank" rel="noreferrer noopener" className="break-all text-zinc-100 underline decoration-zinc-500 hover:decoration-white">{part}</a> : part))}</>;
}

function Thumb({ chat, message, className }: { chat: Chat; message: Message; className: string }) {
  const [failed, setFailed] = useState(false);
  const file = message.file!;
  const pictured = !failed && file.kind !== 'voice' && file.kind !== 'music';
  return (
    <span className={`relative grid place-items-center overflow-hidden bg-[#09090c] ${className}`}>
      {pictured ? <img src={chatUrl(chat.id, `files/${message.id}/thumb`)} alt="" loading="lazy" onError={() => setFailed(true)} className="h-full w-full object-cover" /> : <span aria-hidden="true" className="text-2xl">{KIND_ICON[file.kind]}</span>}
      {file.seconds > 0 && <span className="absolute bottom-1 right-1 rounded bg-black/75 px-1 font-mono text-[10px] text-white">{clock(file.seconds)}</span>}
    </span>
  );
}

const canShow = (file: ChatFile) => file.state === 'saved' || /^(image|video|audio)\//.test(file.mime);

function Preview({ chat, message, onClose, onDownload }: { chat: Chat; message: Message; onClose: () => void; onDownload: () => void }) {
  const file = message.file!;
  const [failed, setFailed] = useState(false);
  const source = chatUrl(chat.id, `files/${message.id}/content`);
  const shape = 'mx-auto max-h-[65dvh] max-w-full rounded-xl';
  return (
    <Dialog title={file.name} onClose={onClose}>
      {failed ? <p role="alert" className="text-xs text-amber-200">This file cannot be shown here. Download it, then open it from the Library.</p>
        : file.mime.startsWith('image/') ? <img src={source} alt={message.text || file.name} className={shape} onError={() => setFailed(true)} />
          : <Playback video={file.mime.startsWith('video/')} src={source} label={file.name} className={file.mime.startsWith('video/') ? shape : 'w-full'} onFailed={() => setFailed(true)} />}
      {message.text && <p className="whitespace-pre-wrap break-words text-sm text-zinc-200"><Words text={message.text} /></p>}
      <div className="flex flex-wrap items-center gap-3 text-xs text-zinc-400"><button type="button" className={PRIMARY_BUTTON} onClick={onDownload}>Download</button>{formatBytes(file.size)} · shown straight from Telegram, not saved yet</div>
    </Dialog>
  );
}

function MessageCard({ chat, message, grid, picked, onPick, onShow, onDownload }: {
  key?: React.Key;
  chat: Chat;
  message: Message;
  grid: boolean;
  picked: boolean;
  onPick: () => void;
  onShow: () => void;
  onDownload: () => void;
}) {
  const { file } = message;
  const at = new Date(message.at);
  const locked = message.protected;
  const free = file && !locked && !['saved', 'waiting', 'running', 'paused'].includes(file.state);
  const status = !file ? '' : locked ? 'Saving not allowed' : file.state === 'saved' ? 'In the library' : STATE_TEXT[file.state] || '';
  const tick = free && <input type="checkbox" aria-label={`Choose ${file.name}`} checked={picked} onChange={onPick} className="h-4 w-4 shrink-0 cursor-pointer accent-zinc-200" />;
  const actions = file && !locked && (
    <span className="flex gap-1.5">
      {canShow(file) && <button type="button" className={HEADER_BUTTON} aria-label={`Open ${file.name}`} onClick={onShow}>Open</button>}
      {free && <button type="button" className={HEADER_BUTTON} aria-label={`Download ${file.name}`} onClick={onDownload}>{file.state ? 'Again' : 'Download'}</button>}
    </span>
  );
  const tone = file?.state === 'saved' ? 'text-emerald-300' : file?.state === 'failed' || locked ? 'text-rose-300' : 'text-zinc-300';
  if (grid && file) {
    return (
      <li className={`flex min-w-0 flex-col overflow-hidden rounded-xl border bg-[#16161c] ${picked ? 'border-white/50' : 'border-white/[0.08]'}`}>
        <button type="button" disabled={locked || !canShow(file)} aria-label={`Show ${file.name}`} onClick={onShow} className="cursor-pointer disabled:cursor-default"><Thumb chat={chat} message={message} className="aspect-video w-full" /></button>
        <div className="flex flex-1 flex-col gap-1.5 p-2.5 text-[11px]">
          <span className="flex items-center gap-2">{tick}<span className="min-w-0 flex-1 truncate text-xs font-semibold text-zinc-100" title={file.name}>{file.name}</span></span>
          <span className="text-zinc-400">{formatBytes(file.size)} · {at.toLocaleDateString()}</span>
          <span className="mt-auto flex flex-wrap items-center justify-between gap-1.5">{actions}{status && <span className={tone}>{status}</span>}</span>
        </div>
      </li>
    );
  }
  return (
    <li className={`w-fit max-w-full rounded-2xl border px-3.5 py-2.5 sm:max-w-[42rem] ${message.out ? 'self-end bg-white/[0.09]' : 'bg-[#1b1b21]'} ${picked ? 'border-white/50' : 'border-white/[0.06]'}`}>
      {message.sender && !message.out && <p className="mb-1 truncate text-xs font-semibold text-zinc-300">{message.sender}</p>}
      {file && (
        <div className="flex items-center gap-3">
          {tick}
          <Thumb chat={chat} message={message} className="h-16 w-24 shrink-0 rounded-lg" />
          <div className="min-w-0 flex-1">
            <p className="break-words text-sm font-semibold text-zinc-100 line-clamp-2" title={file.name}>{file.name}</p>
            <p className="mb-1.5 mt-0.5 text-xs text-zinc-400">{formatBytes(file.size)}{status && <span className={tone}> · {status}</span>}</p>
            {actions}
          </div>
        </div>
      )}
      {message.text && <p className={`whitespace-pre-wrap break-words text-sm leading-relaxed text-zinc-200 ${file ? 'mt-2' : ''}`}><Words text={message.text} /></p>}
      <p className="mt-1 text-right text-[10px] text-zinc-400">{message.views ? `${formatCount(message.views)} views · ` : ''}{at.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</p>
    </li>
  );
}

function Timeline({ chat, queue, onQueue, onReadQueue, onBack, onOpenSaved, onSay }: {
  key?: React.Key;
  chat: Chat;
  queue: Queue | null;
  onQueue: (queue: Queue) => void;
  onReadQueue: () => void;
  onBack: () => void;
  onOpenSaved: (chatId: string, messageId: number) => void;
  onSay: (text: string, isError?: boolean) => void;
}) {
  const [filters, setFilters] = useState<ChatFilters>(NO_CHAT_FILTERS);
  const [more, setMore] = useState(false);
  const [page, setPage] = useState<{ items: Message[]; next: number } | null>(null);
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState('');
  const [picked, setPicked] = useState<Set<number>>(new Set());
  const [shown, setShown] = useState<Message | null>(null);
  const [layout, setLayout] = useState(readLayout);
  const [round, setRound] = useState(0);
  const asked = useRef<AbortController | null>(null);

  const load = useCallback((before: number) => {
    asked.current?.abort();
    const stop = new AbortController();
    asked.current = stop;
    setBusy('read');
    setProblem('');
    request<{ items: Message[]; next: number }>(`/media/telegram/chats/${chat.id}/messages${query({ ...filters, before })}`, 'GET', undefined, stop.signal).then(
      (reply) => {
        setPage((old) => {
          if (!before || !old) return reply;
          const seen = new Set(old.items.map((m) => m.id));
          return { next: reply.next, items: [...old.items, ...reply.items.filter((m) => !seen.has(m.id))] };
        });
        setBusy('');
        if (!before) onReadQueue(); // the server may have found a saved file that was deleted
      },
      (err: Error) => { if (err.name !== 'AbortError') { setProblem(err.message); setBusy(''); } }
    );
  }, [chat.id, filters, onReadQueue]);

  useEffect(() => {
    setPage(null);
    setPicked(new Set());
    const timer = window.setTimeout(() => load(0), 350);
    return () => { window.clearTimeout(timer); asked.current?.abort(); };
  }, [load, round]);

  // The queue knows best how a download is doing
  const states = new Map((queue?.items ?? []).filter((j) => j.chat_id === chat.id).map((j) => [j.msg_id, j.state] as const));
  const items = (page?.items ?? []).map((m) => {
    const state = states.get(m.id);
    return m.file && state && m.file.state !== 'saved' ? { ...m, file: { ...m.file, state: state === 'done' ? 'saved' : state } } : m;
  });
  const free = items.filter((m) => m.file && !m.protected && !['saved', 'waiting', 'running', 'paused'].includes(m.file.state));
  const chosen = free.filter((m) => picked.has(m.id));
  const set = (part: Partial<ChatFilters>) => setFilters((f) => ({ ...f, ...part }));
  const used = [filters.after, filters.until, filters.min_mb].filter(Boolean).length;

  const download = async (messages: Message[]) => {
    setBusy('add');
    try {
      const files = messages.map((m) => ({ id: m.id, name: m.file!.name, size: m.file!.size }));
      const reply = await request<Queue & { added: number }>('/media/telegram/downloads', 'POST', { chat_id: chat.id, chat_title: chat.title, files });
      onQueue(reply);
      setPicked(new Set());
      onSay(`${reply.added} ${reply.added === 1 ? 'file' : 'files'} added to the downloads.`);
    } catch (err) {
      onSay((err as Error).message, true);
    }
    setBusy('');
  };
  const downloadAll = async () => {
    if (!window.confirm(`Download every file in “${chat.title}” that matches the filters? This can be a lot of data.`)) return;
    setBusy('all');
    try {
      const reply = await request<Queue & { added: number; protected: number; more: boolean }>(`/media/telegram/chats/${chat.id}/download`, 'POST', filters);
      onQueue(reply);
      onSay(`${reply.added} files added.${reply.protected ? ` ${reply.protected} may not be saved.` : ''}${reply.more ? ' The chat goes further back; do it again later with an “Until” date to go on.' : ''}`);
    } catch (err) {
      onSay((err as Error).message, true);
    }
    setBusy('');
  };
  const show = (m: Message) => (m.file!.state === 'saved' ? onOpenSaved(chat.id, m.id) : setShown(m));

  const days: Array<[string, Message[]]> = [];
  for (const m of items) {
    // A grid reads better without a break for every day
    const label = layout === 'grid' ? '' : new Date(m.at).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' });
    if (days[days.length - 1]?.[0] === label) days[days.length - 1][1].push(m);
    else days.push([label, [m]]);
  }

  return (
    <section aria-label={chat.title} className={`${CARD} flex flex-col overflow-hidden lg:h-full`}>
      <header className="flex flex-wrap items-center gap-3 border-b border-white/[0.08] px-3 py-2.5">
        <button type="button" className={`${HEADER_BUTTON} lg:hidden`} onClick={onBack}>← Chats</button>
        <ChatPicture chat={chat} size={36} />
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-sm font-bold text-white">{chat.title}</h2>
          <p className="truncate text-xs text-zinc-400">{[chat.username && `@${chat.username}`, chat.members && `${formatCount(chat.members)} members`, chat.protected && 'saving is not allowed here'].filter(Boolean).join(' · ') || chat.kind}</p>
        </div>
        {!chat.protected && <button type="button" className={HEADER_BUTTON} disabled={Boolean(busy) || !items.some((m) => m.file)} onClick={() => void downloadAll()}>{busy === 'all' ? 'Reading the chat…' : 'Download all that match'}</button>}
      </header>
      <div className="flex flex-col gap-2 border-b border-white/[0.08] p-3">
        <div role="group" aria-label="Type of message" className="flex flex-wrap gap-1.5">
          {KINDS.map(([id, label]) => <button key={id} type="button" aria-pressed={filters.kind === id} onClick={() => set({ kind: id })} className={`min-h-7 cursor-pointer rounded-lg border px-2.5 text-[11px] font-medium ${filters.kind === id ? ACCENT : 'border-white/[0.08] bg-[#16161c] text-zinc-300 hover:text-white'}`}>{label}</button>)}
        </div>
        <div className="flex flex-wrap gap-2">
          <input aria-label="Search in this chat" className={`${FIELD} min-w-0 flex-[1_1_12rem]`} value={filters.q} maxLength={200} onChange={(e) => set({ q: e.target.value })} placeholder="Search in this chat…" />
          <button type="button" aria-expanded={more} className={`${HEADER_BUTTON} !h-9`} onClick={() => setMore(!more)}>Dates and size{used > 0 && ` (${used})`}</button>
          <button type="button" className={`${HEADER_BUTTON} !h-9`} onClick={() => { const next = layout === 'grid' ? 'list' : 'grid'; setLayout(next); keep(LAYOUT_KEY, next); }}>{layout === 'grid' ? 'As messages' : 'As grid'}</button>
          <button type="button" className={`${HEADER_BUTTON} !h-9`} aria-label="Read the newest messages" title="Read the newest messages" onClick={() => setRound((n) => n + 1)}>↻</button>
        </div>
        {more && (
          <div className="flex flex-wrap items-end gap-2 text-xs text-zinc-400">
            <label className="flex flex-col gap-1">From<input type="date" className={`${FIELD} [color-scheme:dark]`} value={filters.after} onChange={(e) => set({ after: e.target.value })} /></label>
            <label className="flex flex-col gap-1">Until<input type="date" className={`${FIELD} [color-scheme:dark]`} value={filters.until} onChange={(e) => set({ until: e.target.value })} /></label>
            <label className="flex flex-col gap-1">At least (MB)<input type="number" min={0} max={4096} className={`${FIELD} w-28`} value={filters.min_mb || ''} placeholder="0" onChange={(e) => set({ min_mb: Math.min(4096, Math.max(0, Math.floor(Number(e.target.value)) || 0)) })} /></label>
            {used > 0 && <button type="button" className={`${HEADER_BUTTON} !h-9`} onClick={() => set({ after: '', until: '', min_mb: 0 })}>Clear</button>}
          </div>
        )}
      </div>
      <div className="min-h-64 flex-1 overflow-y-auto bg-[#0c0c10] p-3 sm:p-4" tabIndex={0} aria-label="Messages">
        {!page && !problem && <div role="status" className="flex flex-col gap-3 motion-safe:animate-pulse"><span className="sr-only">Reading the chat…</span>{['w-2/3', 'w-1/2', 'w-3/4', 'w-2/5'].map((w) => <span key={w} aria-hidden="true" className={`h-20 rounded-2xl bg-white/[0.05] ${w}`} />)}</div>}
        {problem && <div role="alert" className="flex flex-wrap items-center gap-3 text-xs text-rose-300">{problem}<button type="button" className={HEADER_BUTTON} onClick={() => load(page?.next ?? 0)}>Try again</button></div>}
        {page && items.length > 0 && layout === 'grid' && !items.some((m) => m.file) && !problem && <p className="py-10 text-center text-sm text-zinc-400">These messages have no files. Show them as messages to read them.</p>}
        {page && !items.length && !problem && <p className="py-10 text-center text-sm text-zinc-400">{page.next ? 'Nothing in this part of the chat. Look further back.' : 'Nothing found. Try another type or fewer filters.'}</p>}
        {days.map(([label, messages]) => (
          <div key={label} className="mb-4">
            {label && <h3 className="mx-auto mb-2.5 w-fit rounded-full bg-white/[0.08] px-3 py-1 text-[11px] font-semibold text-zinc-300">{label}</h3>}
            <ul className={layout === 'grid' ? 'grid grid-cols-2 gap-2.5 md:grid-cols-3 2xl:grid-cols-4' : 'flex flex-col gap-2'}>
              {messages.filter((m) => layout === 'list' || m.file).map((m) => (
                <MessageCard key={m.id} chat={chat} message={m} grid={layout === 'grid'} picked={picked.has(m.id)} onShow={() => show(m)} onDownload={() => void download([m])}
                  onPick={() => setPicked((old) => { const next = new Set(old); if (!next.delete(m.id)) next.add(m.id); return next; })} />
              ))}
            </ul>
          </div>
        ))}
        {page && page.next > 0 && !problem && <p className="text-center"><button type="button" className={HEADER_BUTTON} disabled={busy === 'read'} onClick={() => load(page.next)}>{busy === 'read' ? 'Reading…' : 'Show older messages'}</button></p>}
      </div>
      {free.length > 0 && (
        <footer className="flex flex-wrap items-center gap-2 border-t border-white/[0.08] px-3 py-2.5 text-xs text-zinc-300">
          <button type="button" className={HEADER_BUTTON} onClick={() => setPicked(chosen.length === free.length ? new Set() : new Set(free.map((m) => m.id)))}>{chosen.length === free.length ? 'Choose none' : `Choose all ${free.length}`}</button>
          <button type="button" className={PRIMARY_BUTTON} disabled={!chosen.length || Boolean(busy)} onClick={() => void download(chosen)}>Download chosen</button>
          <span role="status" className="flex-1">{chosen.length > 0 && `${chosen.length} chosen, ${formatBytes(chosen.reduce((sum, m) => sum + m.file!.size, 0))}`}</span>
        </footer>
      )}
      {shown && <Preview chat={chat} message={shown} onClose={() => setShown(null)} onDownload={() => { void download([shown]); setShown(null); }} />}
    </section>
  );
}

/** The user's own Telegram chats: read, filter, look at files and download them. */
export default function TelegramChats({ queue, onQueue, onReadQueue, onNavigate, onOpenSaved, onSay }: {
  queue: Queue | null;
  onQueue: (queue: Queue) => void;
  onReadQueue: () => void;
  onNavigate: (id: string) => void;
  onOpenSaved: (chatId: string, messageId: number) => void;
  onSay: (text: string, isError?: boolean) => void;
}) {
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const [chats, setChats] = useState<Chat[] | null>(null);
  const [problem, setProblem] = useState('');
  const [chat, setChat] = useState<Chat | null>(null);
  const [stars, setStars] = useState(readStars);

  const hadChats = useRef(false);
  hadChats.current = Boolean(chats);
  const load = useCallback(async () => {
    setProblem('');
    // A request that never answers must not leave the page loading for ever
    const wait = () => AbortSignal.timeout(30_000);
    try {
      const status = await request<{ account: object | null }>('/drive/status', 'GET', undefined, wait());
      setSignedIn(Boolean(status.account));
      if (status.account) setChats((await request<{ items: Chat[] }>('/media/telegram/chats', 'GET', undefined, wait())).items);
    } catch (err) {
      const slow = ['TimeoutError', 'AbortError'].includes((err as Error).name);
      const message = slow ? 'Telegram took too long to answer. Try again in a moment.' : (err as Error).message;
      setProblem(message);
      if (hadChats.current) onSay(message, true);
    }
  }, [onSay]);
  useEffect(() => { void load(); }, [load]);

  const star = (id: string) => {
    const next = stars.includes(id) ? stars.filter((s) => s !== id) : [...stars, id];
    setStars(next);
    keep(STARS_KEY, JSON.stringify(next));
  };

  if (signedIn === false) return <EmptyState title="Sign in to Telegram first" description="The Media Vault uses the account you connect on the Telegram Drive page. You only need to do this once." actionLabel="Open Telegram Drive" onAction={() => onNavigate('drive')} />;
  if (problem && !chats) return <EmptyState title="Your chats could not be read" description={problem} actionLabel="Try again" onAction={() => void load()} />;
  if (!chats) return <div role="status" className={`${CARD} h-96 motion-safe:animate-pulse`}><span className="sr-only">Loading your chats…</span></div>;
  return (
    <>
      <div className="grid grid-cols-1 gap-4 lg:h-[calc(100dvh-17.5rem)] lg:min-h-[34rem] lg:grid-cols-[20rem_minmax(0,1fr)]">
        <div className={`min-h-0 min-w-0 ${chat ? 'hidden lg:block' : ''}`}><ChatList chats={chats} chosen={chat?.id ?? ''} stars={stars} onChoose={setChat} onStar={star} onRefresh={() => void load()} /></div>
        <div className={`min-h-0 min-w-0 ${chat ? '' : 'hidden lg:block'}`}>
          {chat
            ? <Timeline key={chat.id} chat={chat} queue={queue} onQueue={onQueue} onReadQueue={onReadQueue} onBack={() => setChat(null)} onOpenSaved={onOpenSaved} onSay={onSay} />
            : <div className={`${CARD} grid h-full place-items-center p-6 text-center text-sm text-zinc-400`}>Choose a chat to see its messages and files.</div>}
        </div>
      </div>
      <p className="px-1 text-xs text-zinc-400">Only chats you have joined are shown. Chats that forbid saving are respected; download only what you have the right to keep.</p>
    </>
  );
}
