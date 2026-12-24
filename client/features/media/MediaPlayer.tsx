import React, { useEffect, useRef, useState } from 'react';
import { HEADER_BUTTON } from '../../components/PageHeader';
import { Chip, Dialog, PRIMARY_BUTTON, StatusLine } from '../../components/ToolUi';
import { API_BASE } from '../../services/api';
import { request } from '../../services/request';
import { formatBytes, formatTime } from '../../utils/format';
import { KIND_INFO, MediaItem, itemTitle, mediaUrl } from './MediaView';

const VIDEO = new Set(['series', 'movie', 'video']);
const SAVE_EVERY = 10;
const SHORTCUTS = 'Space play or pause · ← → 5 s · J L 10 s · ↑ ↓ volume · M mute · F full screen · C subtitles · N P next or previous';
// Kept while the page is open, so the next episode starts as loud as the last one ended
const sound = { volume: 1, muted: false };

interface Prepared { state: string; message: string; percent?: number }

/** True when a key press was meant for a text box or a button, not for the player. */
function typing(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  return Boolean(el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)));
}

/**
 * A <video> or <audio> whose source is let go when it closes. A browser keeps loading a
 * removed player for a while, which can use up its few connections to the portal.
 */
export function Playback({ video, src, className, label, startAt, tracks = [], onReady, onSave, onEnded, onFailed }: {
  key?: React.Key;
  video: boolean;
  src: string;
  className: string;
  label: string;
  startAt?: number;
  tracks?: Array<{ label: string; src: string }>;
  onReady?: (player: HTMLMediaElement) => void;
  onSave?: (player: HTMLMediaElement, force: boolean) => void;
  onEnded?: () => void;
  onFailed: () => void;
}) {
  const ref = useRef<HTMLVideoElement & HTMLAudioElement>(null);
  const save = useRef(onSave);
  save.current = onSave;
  useEffect(() => {
    const player = ref.current;
    if (!player) return undefined;
    player.volume = sound.volume;
    player.muted = sound.muted;
    player.src = src;
    return () => {
      if (player.currentTime > 0) save.current?.(player, true);
      player.pause();
      player.removeAttribute('src');
      player.load();
    };
  }, [src]);
  const common = {
    ref,
    controls: true,
    autoPlay: true,
    'aria-label': label,
    className,
    onLoadedMetadata: (e: React.SyntheticEvent<HTMLMediaElement>) => {
      const player = e.currentTarget;
      if (startAt && startAt > 10 && startAt < player.duration * 0.95) player.currentTime = startAt;
      onReady?.(player);
    },
    onVolumeChange: (e: React.SyntheticEvent<HTMLMediaElement>) => { sound.volume = e.currentTarget.volume; sound.muted = e.currentTarget.muted; },
    onTimeUpdate: (e: React.SyntheticEvent<HTMLMediaElement>) => onSave?.(e.currentTarget, false),
    onPause: (e: React.SyntheticEvent<HTMLMediaElement>) => onSave?.(e.currentTarget, true),
    onEnded,
    onError: (e: React.SyntheticEvent<HTMLMediaElement>) => { if (e.currentTarget.getAttribute('src')) onFailed(); },
  };
  return video
    ? <video {...common} playsInline>{tracks.map((t, i) => <track key={t.src} kind="subtitles" label={t.label} src={t.src} default={i === 0} />)}</video>
    : <audio {...common} />;
}

export default function MediaPlayer({ item, onClose, onPrevious, onNext, onChange, previousTitle, nextTitle }: {
  key?: React.Key;
  item: MediaItem;
  onClose: () => void;
  onPrevious?: () => void;
  onNext?: () => void;
  previousTitle?: string;
  nextTitle?: string;
  onChange: (id: string, values: Partial<MediaItem>) => void;
}) {
  const isVideo = VIDEO.has(item.kind);
  const [ready, setReady] = useState(item.plays);
  // "again" also converts a type that should play, after the browser refused this file
  const [prepared, setPrepared] = useState<Prepared | null>(null);
  const [failed, setFailed] = useState(false);
  const [text, setText] = useState<{ text: string; cut: boolean } | null>(null);
  const [tracks, setTracks] = useState<Array<{ label: string; src: string }>>([]);
  const [message, setMessage] = useState<{ text: string; isError?: boolean } | null>(null);
  const [round, setRound] = useState(0);
  const saved = useRef(item.position);
  const alive = useRef(true);
  const run = useRef(0); // the newest request to prepare; an older loop stops
  const player = useRef<HTMLMediaElement | null>(null);
  const keys = useRef<(e: KeyboardEvent) => void>(() => {});

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  useEffect(() => {
    if (!item.text) return undefined;
    const stop = new AbortController();
    request<{ text: string; cut: boolean }>(`/media/items/${item.id}/text`, 'GET', undefined, stop.signal)
      .then(setText, (err: Error) => { if (err.name !== 'AbortError') setMessage({ text: err.message, isError: true }); });
    return () => stop.abort();
  }, [item.id, item.text]);

  useEffect(() => {
    if (!isVideo) return undefined;
    const stop = new AbortController();
    request<{ items: string[] }>(`/media/items/${item.id}/subtitles`, 'GET', undefined, stop.signal).then(
      (reply) => setTracks(reply.items.map((label, i) => ({ label, src: `${API_BASE}/media/items/${item.id}/subtitles/${i}` }))),
      () => {}
    );
    return () => stop.abort();
  }, [item.id, isVideo]);

  const prepare = async (again: boolean) => {
    const mine = ++run.current;
    const going = () => alive.current && run.current === mine;
    setMessage(null);
    setFailed(false);
    setPrepared({ state: 'working', message: 'Preparing the video for the browser…', percent: 0 });
    try {
      for (;;) {
        const reply = await request<Prepared>(`/media/items/${item.id}/prepare${again ? '?again=true' : ''}`, 'POST');
        if (!going()) return;
        if (reply.state === 'ready') {
          setReady(true);
          setRound((n) => n + 1);
          onChange(item.id, { plays: true });
          break;
        }
        if (reply.state === 'failed') throw new Error(reply.message);
        setPrepared(reply);
        await new Promise((done) => window.setTimeout(done, 1000));
        if (!going()) return;
      }
    } catch (err) {
      if (going()) setMessage({ text: (err as Error).message, isError: true });
    }
    if (going()) setPrepared(null);
  };

  const stopPreparing = () => {
    run.current += 1; // ends the loop above
    setPrepared(null);
    request(`/media/items/${item.id}/prepare/stop`, 'POST').then(() => setMessage({ text: 'Stopped. Nothing was kept.' }), () => {});
  };

  const openOutside = (where: 'player' | 'folder') =>
    request<{ message: string }>(`/media/items/${item.id}/open`, 'POST', { where }).then(
      (r) => setMessage({ text: r.message }), (err: Error) => setMessage({ text: err.message, isError: true }));

  const favourite = () =>
    request(`/media/items/${item.id}/state`, 'PUT', { favorite: !item.favorite }).then(
      () => onChange(item.id, { favorite: !item.favorite }), (err: Error) => setMessage({ text: err.message, isError: true }));

  const remember = (media: HTMLMediaElement, force: boolean) => {
    const { currentTime, duration } = media;
    if (!Number.isFinite(duration) || currentTime === saved.current || (!force && Math.abs(currentTime - saved.current) < SAVE_EVERY)) return;
    saved.current = currentTime;
    void fetch(`${API_BASE}/media/items/${item.id}/state`, {
      method: 'PUT',
      keepalive: true, // still sent when the player has just been closed
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ position: currentTime, duration }),
    }).then((res) => { if (res.ok) onChange(item.id, { position: currentTime, duration }); }, () => {});
  };

  keys.current = (e: KeyboardEvent) => {
    if (e.ctrlKey || e.metaKey || e.altKey || typing(e.target)) return;
    const media = player.current;
    const key = e.key.toLowerCase();
    const act = (fn: () => void) => { e.preventDefault(); fn(); };
    if (key === 'n' && onNext) return act(onNext);
    if (key === 'p' && onPrevious) return act(onPrevious);
    if (!media) {
      if (e.key === 'ArrowRight' && onNext) act(onNext);
      else if (e.key === 'ArrowLeft' && onPrevious) act(onPrevious);
      return;
    }
    const seek = (by: number) => act(() => { media.currentTime = Math.max(0, Math.min(media.duration || 0, media.currentTime + by)); });
    if ((key === ' ' || key === 'k') && (e.target as HTMLElement)?.tagName !== 'BUTTON') act(() => void (media.paused ? media.play().catch(() => {}) : media.pause()));
    else if (e.key === 'ArrowRight') seek(5);
    else if (e.key === 'ArrowLeft') seek(-5);
    else if (key === 'l') seek(10);
    else if (key === 'j') seek(-10);
    else if (e.key === 'ArrowUp') act(() => { media.volume = Math.min(1, media.volume + 0.1); });
    else if (e.key === 'ArrowDown') act(() => { media.volume = Math.max(0, media.volume - 0.1); });
    else if (key === 'm') act(() => { media.muted = !media.muted; });
    else if (key === 'f' && media instanceof HTMLVideoElement) act(() => void (document.fullscreenElement ? document.exitFullscreen() : media.requestFullscreen()).catch(() => {}));
    else if (key === 'c' && media instanceof HTMLVideoElement && media.textTracks.length) {
      act(() => {
        const list = Array.from(media.textTracks);
        const on = list.findIndex((t) => t.mode === 'showing');
        list.forEach((t, i) => { t.mode = i === on + 1 ? 'showing' : 'disabled'; });
      });
    }
  };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => keys.current(e);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const fail = () => {
    setFailed(true);
    setMessage(null);
  };
  const playable = isVideo ? ready : item.kind === 'music' && item.plays;
  const title = itemTitle(item);
  const facts = [item.ext.toUpperCase(), item.quality, formatBytes(item.size), item.collection].filter(Boolean);

  return (
    <Dialog title={title} onClose={onClose}>
      {playable && !failed && (
        <Playback
          key={round}
          video={isVideo}
          src={mediaUrl(item.id, 'file')}
          label={title}
          startAt={item.position}
          tracks={tracks}
          className={isVideo ? 'w-full max-h-[65dvh] bg-black rounded-xl' : 'w-full'}
          onReady={(media) => { player.current = media; }}
          onSave={remember}
          onEnded={onNext}
          onFailed={fail}
        />
      )}
      {isVideo && (!ready || failed) && (
        <div className="aspect-video max-h-[60dvh] w-full bg-[#09090c] border border-white/[0.06] rounded-xl flex flex-col items-center justify-center gap-3 p-4 text-center">
          <span className="text-4xl" aria-hidden="true">{KIND_INFO[item.kind].icon}</span>
          {prepared ? (
            <>
              <p className="text-sm text-zinc-200" role="status">{prepared.message} {prepared.percent ? `${prepared.percent}%` : ''}</p>
              <div className="w-full max-w-sm h-1.5 rounded-full bg-white/[0.08] overflow-hidden" role="progressbar" aria-label="Preparing" aria-valuenow={prepared.percent || 0} aria-valuemin={0} aria-valuemax={100}>
                <div className="h-full bg-zinc-200 transition-[width] duration-700" style={{ width: `${Math.max(3, prepared.percent || 0)}%` }} />
              </div>
              <button type="button" className={HEADER_BUTTON} onClick={stopPreparing}>Stop</button>
            </>
          ) : (
            <>
              <p className="text-sm text-zinc-300 max-w-md">
                {failed
                  ? 'The browser cannot play the picture or sound of this file. The portal can make a copy that plays here; the original stays as it is.'
                  : `Browsers cannot play ${item.ext.toUpperCase()} files. The portal can make a copy that plays here; the original stays as it is.`}
              </p>
              <div className="flex flex-wrap justify-center gap-2">
                <button type="button" className={PRIMARY_BUTTON} onClick={() => void prepare(failed)}>Make a copy and play</button>
              </div>
            </>
          )}
        </div>
      )}
      {item.kind === 'music' && (!item.plays || failed) && <p className="text-sm text-zinc-300">The browser cannot play this {item.ext.toUpperCase()} file. Use “Open in player”.</p>}
      {item.kind === 'image' && (failed
        ? <p className="text-sm text-zinc-300">The browser cannot show this picture. Use “Open in player”.</p>
        : <img src={mediaUrl(item.id, 'file')} alt={item.title} onError={fail} className="mx-auto max-h-[65dvh] max-w-full object-contain rounded-xl" />)}
      {item.ext === 'pdf' && <iframe title={item.title} src={mediaUrl(item.id, 'file')} className="w-full h-[65dvh] rounded-xl bg-white" />}
      {item.text && !text && !message && <div role="status" className="h-40 rounded-xl bg-white/[0.04] motion-safe:animate-pulse"><span className="sr-only">Reading the file…</span></div>}
      {item.text && text && <pre tabIndex={0} aria-label={`Text of ${item.name}`} className="max-h-[60dvh] overflow-auto rounded-xl bg-[#09090c] border border-white/[0.06] p-3 text-xs text-zinc-300 whitespace-pre-wrap break-words font-mono">{text.text}{text.cut && '\n\n… only the start of this file is shown.'}</pre>}
      {((item.kind === 'book' && !item.plays) || (item.kind === 'document' && !item.text) || item.kind === 'archive') && (
        <div className="rounded-xl bg-[#09090c] border border-white/[0.06] p-6 text-center text-sm text-zinc-300">
          <span className="block text-3xl mb-2" aria-hidden="true">{KIND_INFO[item.kind].icon}</span>
          There is no preview for {item.ext.toUpperCase()} files. Open it in its own program, or show it in its folder.
        </div>
      )}

      <StatusLine status={message} />
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {facts.map((fact) => <Chip key={fact}>{fact}</Chip>)}
          {item.position > 10 && item.duration > 0 && <Chip tone="good">Stopped at {formatTime(item.position)} of {formatTime(item.duration)}</Chip>}
          {tracks.length > 0 && <Chip>{tracks.length === 1 ? 'Subtitles' : `${tracks.length} subtitles`}</Chip>}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className={HEADER_BUTTON} disabled={!onPrevious} onClick={onPrevious} title={previousTitle} aria-label={previousTitle ? `Previous: ${previousTitle}` : 'Previous'}>← Previous</button>
          <button type="button" className={HEADER_BUTTON} disabled={!onNext} onClick={onNext} title={nextTitle} aria-label={nextTitle ? `Next: ${nextTitle}` : 'Next'}>Next →</button>
          <button type="button" className={HEADER_BUTTON} aria-pressed={item.favorite} onClick={() => void favourite()}>
            <span className={item.favorite ? 'text-amber-300' : ''} aria-hidden="true">{item.favorite ? '★' : '☆'}</span> Favourite
          </button>
          <span className="flex-1" />
          {item.kind !== 'document' && item.kind !== 'archive' && <button type="button" className={HEADER_BUTTON} onClick={() => void openOutside('player')}>Open in player</button>}
          <button type="button" className={HEADER_BUTTON} onClick={() => void openOutside('folder')}>Show in folder</button>
        </div>
        <p className="text-[11px] text-zinc-500 break-all">{item.name}</p>
        {(playable || item.kind === 'image') && <p className="hidden sm:block text-[11px] text-zinc-500">{item.kind === 'image' ? '← → previous or next picture' : SHORTCUTS}</p>}
      </div>
    </Dialog>
  );
}
