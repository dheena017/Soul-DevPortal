import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  clearLiveLogs,
  getLiveLogsPaused,
  LiveLogLevel,
  setLiveLogsPaused,
  useLiveLogs,
} from '../services/liveLogsStore';
import { copyTextSafe } from '../utils/clipboard';

export interface LiveLogsModalProps {
  open: boolean;
  onClose: () => void;
  isBackendLive?: boolean;
  backendPort?: number;
}

const LEVEL_STYLES: Record<LiveLogLevel, { badge: string; row: string; label: string }> = {
  network: {
    badge: 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300',
    row: 'hover:bg-emerald-500/[0.04]',
    label: 'NET',
  },
  info: {
    badge: 'bg-sky-500/15 border-sky-400/35 text-sky-300',
    row: 'hover:bg-white/[0.03]',
    label: 'INFO',
  },
  warn: {
    badge: 'bg-amber-500/15 border-amber-400/40 text-amber-300',
    row: 'bg-amber-500/[0.03] hover:bg-amber-500/[0.06]',
    label: 'WARN',
  },
  error: {
    badge: 'bg-rose-500/20 border-rose-400/45 text-rose-300',
    row: 'bg-rose-500/[0.05] hover:bg-rose-500/[0.09]',
    label: 'ERR',
  },
  debug: {
    badge: 'bg-purple-500/15 border-purple-400/35 text-purple-300',
    row: 'hover:bg-white/[0.03]',
    label: 'DBG',
  },
};

export const LiveLogsModal: React.FC<LiveLogsModalProps> = ({
  open,
  onClose,
  isBackendLive = false,
  backendPort = 8008,
}) => {
  const logs = useLiveLogs();
  const [levelFilter, setLevelFilter] = useState<'all' | LiveLogLevel>('all');
  const [hidePolling, setHidePolling] = useState<boolean>(true);
  const [query, setQuery] = useState<string>('');
  const [autoScroll, setAutoScroll] = useState<boolean>(true);
  const [paused, setPaused] = useState<boolean>(() => getLiveLogsPaused());
  const [copied, setCopied] = useState<boolean>(false);
  const listRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [open, onClose]);

  const counts = useMemo(() => {
    const c = { all: 0, network: 0, info: 0, warn: 0, error: 0, debug: 0 };
    for (const l of logs) {
      if (hidePolling && l.isPolling) continue;
      c.all += 1;
      c[l.level] += 1;
    }
    return c;
  }, [logs, hidePolling]);

  const filteredLogs = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return logs.filter((entry) => {
      if (hidePolling && entry.isPolling) return false;
      if (levelFilter !== 'all' && entry.level !== levelFilter) return false;
      if (!needle) return true;
      return (
        entry.message.toLowerCase().includes(needle) ||
        entry.source.toLowerCase().includes(needle) ||
        (entry.tag || '').toLowerCase().includes(needle) ||
        (entry.detail || '').toLowerCase().includes(needle)
      );
    });
  }, [logs, hidePolling, levelFilter, query]);

  useEffect(() => {
    if (!open || !autoScroll || !listRef.current) return;
    listRef.current.scrollTop = listRef.current.scrollHeight;
  }, [open, autoScroll, filteredLogs.length]);

  if (!open) return null;

  const handleTogglePause = () => {
    const next = !paused;
    setPaused(next);
    setLiveLogsPaused(next);
  };

  const handleCopyAll = async () => {
    const text = filteredLogs
      .map((l) => {
        const tagPart = l.tag ? ` [${l.tag}]` : '';
        const latPart = l.latencyMs !== undefined ? ` (${l.latencyMs}ms)` : '';
        return `[${l.timestamp}] [${l.level.toUpperCase()}] [${l.source}]${tagPart} ${l.message}${latPart}${
          l.detail ? `\n${l.detail}` : ''
        }`;
      })
      .join('\n');
    const ok = await copyTextSafe(text || 'No logs');
    if (ok) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    }
  };

  const modal = (
    <div
      className="fixed inset-0 z-[110] flex items-center justify-center p-3 sm:p-5 bg-black/80 backdrop-blur-sm animate-fade-in"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label="Website Live Logs"
    >
      <div className="neu-card w-full max-w-5xl h-[min(86vh,760px)] rounded-2xl bg-[#0e0e12] border border-white/[0.12] flex flex-col overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="px-4 sm:px-5 py-3.5 border-b border-white/[0.08] bg-[#121217] flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <span className="relative flex h-2.5 w-2.5 shrink-0">
              {!paused && (
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
              )}
              <span
                className={`relative inline-flex rounded-full h-2.5 w-2.5 ${
                  paused ? 'bg-amber-400' : 'bg-emerald-400'
                }`}
              />
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="text-sm sm:text-base font-extrabold text-white truncate">
                  Website Live Logs
                </h2>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-emerald-500/15 border border-emerald-500/30 text-emerald-300">
                  {paused ? 'Paused' : 'Streaming'} · {filteredLogs.length}
                </span>
                <span className="hidden sm:inline-block px-2 py-0.5 rounded-full text-[10px] font-mono bg-white/[0.05] border border-white/[0.08] text-zinc-400">
                  {isBackendLive ? `API :${backendPort} Live` : 'Client Runtime'}
                </span>
              </div>
              <p className="text-[11px] font-mono text-zinc-400 truncate">
                Clean browser console, API fetch latency, navigation, and runtime errors
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setHidePolling((v) => !v)}
              className={`neu-btn h-8 px-2.5 rounded-lg border text-[11px] font-mono cursor-pointer transition-colors ${
                hidePolling
                  ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-200 font-bold'
                  : 'bg-[#16161c] border-white/[0.08] text-zinc-400 hover:text-white'
              }`}
              title="Hide background /api/health & /api/system/live polling requests"
            >
              {hidePolling ? 'Polling Hidden' : 'Show Polling'}
            </button>
            <button
              type="button"
              onClick={() => setAutoScroll((v) => !v)}
              className={`neu-btn h-8 px-2.5 rounded-lg border text-[11px] font-mono cursor-pointer transition-colors ${
                autoScroll
                  ? 'bg-sky-500/15 border-sky-400/35 text-sky-200 font-bold'
                  : 'bg-[#16161c] border-white/[0.08] text-zinc-400 hover:text-white'
              }`}
            >
              Auto-scroll
            </button>
            <button
              type="button"
              onClick={handleTogglePause}
              className={`neu-btn h-8 px-2.5 rounded-lg border text-[11px] font-mono font-semibold cursor-pointer transition-colors ${
                paused
                  ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300'
                  : 'bg-amber-500/15 border-amber-400/35 text-amber-200'
              }`}
            >
              {paused ? '▶ Resume' : '⏸ Pause'}
            </button>
            <button
              type="button"
              onClick={handleCopyAll}
              className="neu-btn h-8 px-2.5 rounded-lg bg-[#16161c] border border-white/[0.08] hover:border-white/20 text-[11px] font-mono text-zinc-200 cursor-pointer"
            >
              {copied ? 'Copied ✓' : 'Copy'}
            </button>
            <button
              type="button"
              onClick={clearLiveLogs}
              className="neu-btn h-8 px-2.5 rounded-lg bg-rose-500/10 border border-rose-500/30 hover:bg-rose-500/20 text-[11px] font-mono text-rose-300 cursor-pointer"
            >
              Clear
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close live logs"
              className="w-8 h-8 rounded-lg bg-[#16161c] border border-white/[0.1] hover:border-white/25 text-zinc-400 hover:text-white flex items-center justify-center cursor-pointer"
            >
              ✕
            </button>
          </div>
        </div>

        {/* Filter & Search Bar */}
        <div className="px-4 sm:px-5 py-2.5 border-b border-white/[0.07] bg-[#0b0b0e] flex flex-col sm:flex-row sm:items-center justify-between gap-2 shrink-0">
          <div className="flex flex-wrap items-center gap-1">
            {(
              [
                { id: 'all', label: 'All', count: counts.all },
                { id: 'network', label: 'Network', count: counts.network },
                { id: 'info', label: 'Info', count: counts.info },
                { id: 'warn', label: 'Warn', count: counts.warn },
                { id: 'error', label: 'Error', count: counts.error },
                { id: 'debug', label: 'Debug', count: counts.debug },
              ] as const
            ).map((f) => {
              const active = levelFilter === f.id;
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setLevelFilter(f.id)}
                  className={`inline-flex items-center gap-1.5 h-7 px-2.5 rounded-lg text-[11px] font-mono border transition-colors cursor-pointer ${
                    active
                      ? 'bg-sky-500/15 border-sky-400/40 text-white font-bold'
                      : 'bg-[#141419] border-white/[0.06] text-zinc-400 hover:text-white'
                  }`}
                >
                  <span>{f.label}</span>
                  <span className="text-[10px] text-zinc-400 tabular-nums">{f.count}</span>
                </button>
              );
            })}
          </div>

          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter logs by message, URL, or tag..."
            aria-label="Filter live logs"
            className="h-8 w-full sm:w-72 px-3 rounded-lg bg-[#070709] border border-white/[0.1] text-xs font-mono text-zinc-200 placeholder-zinc-500 focus:outline-none focus:border-sky-400/50"
          />
        </div>

        {/* Log Stream */}
        <div
          ref={listRef}
          className="flex-1 overflow-y-auto p-3 sm:p-4 bg-[#070709] font-mono text-[11.5px] flex flex-col gap-1"
        >
          {filteredLogs.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center text-zinc-500 gap-1.5 py-12">
              <span className="text-lg">📜</span>
              <span>No matching live logs yet.</span>
            </div>
          ) : (
            filteredLogs.map((entry) => {
              const st = LEVEL_STYLES[entry.level];
              const latencyCls =
                entry.latencyMs === undefined
                  ? ''
                  : entry.latencyMs >= 2000
                  ? 'text-rose-300 bg-rose-500/15 border-rose-500/30'
                  : entry.latencyMs >= 500
                  ? 'text-amber-300 bg-amber-500/15 border-amber-500/30'
                  : 'text-emerald-300 bg-emerald-500/10 border-emerald-500/25';

              return (
                <div
                  key={entry.id}
                  className={`px-2.5 py-1.5 rounded-lg border border-white/[0.03] ${st.row} flex flex-col gap-1`}
                >
                  <div className="flex items-center gap-2 leading-relaxed flex-wrap sm:flex-nowrap">
                    <span className="text-zinc-500 shrink-0 tabular-nums text-[10.5px]">
                      {entry.timestamp}
                    </span>
                    <span
                      className={`px-1.5 py-0.5 rounded border text-[9.5px] font-bold shrink-0 leading-none ${st.badge}`}
                    >
                      {st.label}
                    </span>
                    <span className="px-1.5 py-0.5 rounded bg-white/[0.04] border border-white/[0.06] text-[9.5px] text-zinc-400 shrink-0 leading-none">
                      {entry.source}
                    </span>
                    {entry.tag && (
                      <span className="px-1.5 py-0.5 rounded bg-indigo-500/15 border border-indigo-400/30 text-[9.5px] font-bold text-indigo-200 shrink-0 leading-none">
                        {entry.tag}
                      </span>
                    )}
                    <span className="text-zinc-100 break-all whitespace-pre-wrap flex-1 min-w-0">
                      {entry.message}
                    </span>
                    {entry.latencyMs !== undefined && (
                      <span
                        className={`px-1.5 py-0.5 rounded border text-[10px] font-bold tabular-nums shrink-0 leading-none ${latencyCls}`}
                      >
                        {entry.latencyMs}ms
                      </span>
                    )}
                  </div>
                  {entry.detail && (
                    <pre className="ml-20 px-2.5 py-1.5 rounded bg-[#0c0c10] border border-white/[0.06] text-[10.5px] text-zinc-300 whitespace-pre-wrap break-all">
                      {entry.detail}
                    </pre>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );

  return createPortal(modal, document.body);
};
