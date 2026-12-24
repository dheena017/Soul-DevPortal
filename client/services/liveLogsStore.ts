import { useSyncExternalStore } from 'react';

export type LiveLogLevel = 'info' | 'warn' | 'error' | 'network' | 'debug';
export type LiveLogSource = 'console' | 'fetch' | 'runtime' | 'app';

export interface LiveLogEntry {
  id: number;
  timestamp: string;
  isoTime: string;
  level: LiveLogLevel;
  source: LiveLogSource;
  tag?: string;
  message: string;
  detail?: string;
  isPolling?: boolean;
  latencyMs?: number;
  status?: number;
}

const MAX_LOGS = 500;
let nextId = 1;
let entries: LiveLogEntry[] = [];
let paused = false;
let initialized = false;
const listeners = new Set<() => void>();

function notify() {
  listeners.forEach((cb) => cb());
}

function formatNow(): { timestamp: string; isoTime: string } {
  const d = new Date();
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const ss = String(d.getSeconds()).padStart(2, '0');
  const ms = String(d.getMilliseconds()).padStart(3, '0');
  return {
    timestamp: `${hh}:${mm}:${ss}.${ms}`,
    isoTime: d.toISOString(),
  };
}

function stringifyArg(arg: unknown): string {
  if (typeof arg === 'string') return arg;
  if (arg instanceof Error) return arg.stack || `${arg.name}: ${arg.message}`;
  try {
    return JSON.stringify(arg, null, 2);
  } catch {
    return String(arg);
  }
}

/**
 * Strips DevTools `%c` format tokens and their corresponding CSS style arguments,
 * extracts optional `[HH:MM:SS]` + `[TAG]` prefixes, and separates trailing objects into `detail`.
 */
function formatConsoleArgs(args: unknown[]): { tag?: string; message: string; detail?: string } {
  if (args.length === 0) return { message: '' };

  let remaining = [...args];
  let first = typeof remaining[0] === 'string' ? remaining[0] : '';

  if (first.includes('%c')) {
    const cssCount = (first.match(/%c/g) || []).length;
    first = first.replace(/%c/g, '').replace(/\s+/g, ' ').trim();
    // Drop the format string + its N CSS style arguments
    remaining = remaining.slice(1 + cssCount);
  } else {
    first = '';
  }

  // Strip leading timestamp like "[11:20:37]" since we already render exact ms timestamp
  first = first.replace(/^\[\d{2}:\d{2}:\d{2}\]\s*/, '').trim();

  // Extract leading logger category like "API", "UI", "SYSTEM", etc. if present before message
  let tag: string | undefined;
  const tagMatch = first.match(/^(API|UI|SYSTEM|WS|DB|AUTH|ROUTER|APP|PERF|TERMINAL)\s+(.+)$/i);
  if (tagMatch) {
    tag = tagMatch[1].toUpperCase();
    first = tagMatch[2].trim();
  }

  const extraStrings: string[] = [];
  const extraDetails: string[] = [];

  for (const item of remaining) {
    if (item === undefined || item === null) continue;
    if (typeof item === 'string' || typeof item === 'number' || typeof item === 'boolean') {
      extraStrings.push(String(item));
    } else {
      extraDetails.push(stringifyArg(item));
    }
  }

  const combinedMsg = [first, ...extraStrings].filter(Boolean).join(' ').trim();
  const detail = extraDetails.length > 0 ? extraDetails.join('\n') : undefined;

  return {
    tag,
    message: combinedMsg || (detail ? '(object payload)' : ''),
    detail,
  };
}

export function addLiveLog(
  level: LiveLogLevel,
  source: LiveLogSource,
  message: string,
  opts?: { detail?: string; tag?: string; isPolling?: boolean; latencyMs?: number; status?: number }
): void {
  if (paused) return;
  const { timestamp, isoTime } = formatNow();
  const entry: LiveLogEntry = {
    id: nextId++,
    timestamp,
    isoTime,
    level,
    source,
    tag: opts?.tag,
    message,
    detail: opts?.detail,
    isPolling: opts?.isPolling,
    latencyMs: opts?.latencyMs,
    status: opts?.status,
  };
  entries = [...entries.slice(-(MAX_LOGS - 1)), entry];
  notify();
}

export function clearLiveLogs(): void {
  entries = [];
  notify();
}

export function setLiveLogsPaused(nextPaused: boolean): void {
  paused = nextPaused;
  notify();
}

export function getLiveLogsPaused(): boolean {
  return paused;
}

export function initLiveLogsCollector(): void {
  if (initialized || typeof window === 'undefined') return;
  initialized = true;

  addLiveLog('info', 'app', 'Website live log stream initialized', { tag: 'BOOT' });

  // 1. Wrap console methods (preserving original DevTools output)
  const origLog = console.log.bind(console);
  const origInfo = console.info.bind(console);
  const origWarn = console.warn.bind(console);
  const origError = console.error.bind(console);
  const origDebug = console.debug.bind(console);

  const forwardConsole = (
    level: LiveLogLevel,
    orig: (...args: unknown[]) => void,
    args: unknown[]
  ) => {
    try {
      const parsed = formatConsoleArgs(args);
      if (parsed.message) {
        addLiveLog(level, 'console', parsed.message, {
          tag: parsed.tag,
          detail: parsed.detail,
        });
      }
    } catch {
      // ignore formatting errors
    }
    orig(...args);
  };

  console.log = (...args: unknown[]) => forwardConsole('info', origLog, args);
  console.info = (...args: unknown[]) => forwardConsole('info', origInfo, args);
  console.warn = (...args: unknown[]) => forwardConsole('warn', origWarn, args);
  console.error = (...args: unknown[]) => forwardConsole('error', origError, args);
  console.debug = (...args: unknown[]) => forwardConsole('debug', origDebug, args);

  // 2. Wrap window.fetch to log live API & network requests with status + latency
  if (typeof window.fetch === 'function') {
    const origFetch = window.fetch.bind(window);
    window.fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
      const method = (init?.method || (input instanceof Request ? input.method : 'GET')).toUpperCase();
      const urlStr =
        typeof input === 'string'
          ? input
          : input instanceof URL
          ? input.toString()
          : input.url;

      // Skip internal client-log relay calls to avoid echoing every console log as a network row
      if (urlStr.includes('/__client_log')) {
        return origFetch(input, init);
      }

      const isPolling =
        urlStr.includes('/api/health') || urlStr.includes('/api/system/live');
      const started = performance.now();

      try {
        const res = await origFetch(input, init);
        const ms = Math.round(performance.now() - started);
        const lvl: LiveLogLevel = res.ok ? 'network' : res.status >= 500 ? 'error' : 'warn';
        addLiveLog(lvl, 'fetch', `${method} ${urlStr}`, {
          tag: String(res.status),
          isPolling,
          latencyMs: ms,
          status: res.status,
        });
        return res;
      } catch (err) {
        const ms = Math.round(performance.now() - started);
        addLiveLog('error', 'fetch', `${method} ${urlStr} → FAILED`, {
          tag: 'ERR',
          detail: stringifyArg(err),
          isPolling,
          latencyMs: ms,
        });
        throw err;
      }
    };
  }

  // 3. Capture uncaught runtime errors & promise rejections
  window.addEventListener('error', (ev) => {
    addLiveLog('error', 'runtime', ev.message || 'Uncaught window error', {
      tag: 'RUNTIME',
      detail: ev.filename ? `${ev.filename}:${ev.lineno}:${ev.colno}` : undefined,
    });
  });

  window.addEventListener('unhandledrejection', (ev) => {
    addLiveLog('error', 'runtime', 'Unhandled Promise Rejection', {
      tag: 'PROMISE',
      detail: stringifyArg(ev.reason),
    });
  });

  // 4. Track hash / route changes
  window.addEventListener('hashchange', () => {
    addLiveLog('info', 'app', `Navigated → ${window.location.hash || '#overview'}`, {
      tag: 'ROUTE',
    });
  });
}

function subscribe(cb: () => void): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

function getSnapshot(): LiveLogEntry[] {
  return entries;
}

export function useLiveLogs(): LiveLogEntry[] {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}
