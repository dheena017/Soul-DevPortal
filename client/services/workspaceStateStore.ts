import { useCallback, useEffect, useRef, useState } from 'react';
import { API_BASE } from './api';

export type WorkspaceNamespace =
  | 'tasks'
  | 'notes'
  | 'habits'
  | 'bookmarks'
  | 'scratchpad'
  | 'focus'
  | 'expenses'
  | 'goals'
  | 'catalog'
  | 'schedule'
  | 'checklists';

function localStorageKey(namespace: WorkspaceNamespace): string {
  return `soul-human-${namespace}-v1`;
}

function localTimestampKey(namespace: WorkspaceNamespace): string {
  return `soul-human-${namespace}-ts-v1`;
}

function readLocalValue<T>(namespace: WorkspaceNamespace, fallback: T): T {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(localStorageKey(namespace));
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function readLocalTimestamp(namespace: WorkspaceNamespace): number {
  if (typeof window === 'undefined') return 0;
  try {
    const raw = window.localStorage.getItem(localTimestampKey(namespace));
    return raw ? Number(raw) || 0 : 0;
  } catch {
    return 0;
  }
}

function writeLocalValue<T>(namespace: WorkspaceNamespace, value: T, tsMs = Date.now()): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(localStorageKey(namespace), JSON.stringify(value));
    window.localStorage.setItem(localTimestampKey(namespace), String(tsMs));
  } catch {
    // ignore storage quota errors
  }
}

/** How long to wait before trying an unanswered load or save again. */
const RETRY_MS = 15000;

/** Returns when the server saved it, or null when it did not. */
function pushStateToServer(namespace: WorkspaceNamespace, payload: unknown, keepalive = false): Promise<string | null> {
  return fetch(`${API_BASE}/workspace-tools/state/${namespace}`, {
    method: 'PUT',
    keepalive,
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({ data: payload }),
  })
    .then(async (r) => {
      if (!r.ok) return null;
      const res: { updatedAt?: string } | null = await r.json();
      return res?.updatedAt || new Date().toISOString();
    })
    .catch(() => null);
}

export interface SyncStatus {
  hydratedFromServer: boolean;
  saving: boolean;
  /** The backend did not answer, so the data is only in this browser for now. */
  failed: boolean;
  lastSavedAt: string | null;
}

const WORKSPACE_SYNC_EVENT = 'soul-workspace-state-sync';

interface WorkspaceSyncDetail {
  namespace: WorkspaceNamespace;
  data: unknown;
  sourceId: symbol;
}

function broadcastWorkspaceSync(namespace: WorkspaceNamespace, data: unknown, sourceId: symbol): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent<WorkspaceSyncDetail>(WORKSPACE_SYNC_EVENT, {
      detail: { namespace, data, sourceId },
    })
  );
}

/**
 * Dual-persistence React state hook backed by instant localStorage cache
 * and FastAPI SQLite WAL storage (/api/workspace-tools/state/{namespace}).
 * Always flushes pending writes on navigation/unmount and syncs live across mounted hook instances.
 */
export function useSyncedWorkspaceState<T>(
  namespace: WorkspaceNamespace,
  initialFallback: T | (() => T),
  debounceMs = 120
): [T, (updater: T | ((prev: T) => T)) => void, SyncStatus] {
  const [fallbackValue] = useState<T>(() =>
    typeof initialFallback === 'function'
      ? (initialFallback as () => T)()
      : initialFallback
  );

  const [value, setValue] = useState<T>(() => readLocalValue<T>(namespace, fallbackValue));
  const [syncStatus, setSyncStatus] = useState<SyncStatus>({
    hydratedFromServer: false,
    saving: false,
    failed: false,
    lastSavedAt: null,
  });

  const hookIdRef = useRef<symbol>(Symbol('workspace-hook'));
  const latestValueRef = useRef<T>(value);
  latestValueRef.current = value;

  const dirtyBeforeHydrateRef = useRef<boolean>(false);
  const saveTimerRef = useRef<number | null>(null);
  const pendingPayloadRef = useRef<{ hasPending: boolean; data: T }>({
    hasPending: false,
    data: value,
  });

  useEffect(() => {
    const onSiblingSync = (evt: Event) => {
      const detail = (evt as CustomEvent<WorkspaceSyncDetail>).detail;
      if (!detail || detail.namespace !== namespace || detail.sourceId === hookIdRef.current) return;
      const nextData = detail.data as T;
      latestValueRef.current = nextData;
      pendingPayloadRef.current.data = nextData; // a retry must never send an older list
      setValue(nextData);
    };
    window.addEventListener(WORKSPACE_SYNC_EVENT, onSiblingSync);
    return () => window.removeEventListener(WORKSPACE_SYNC_EVENT, onSiblingSync);
  }, [namespace]);

  useEffect(() => {
    let active = true;
    let retryTimer: number | undefined;

    const load = () => {
      const localTsBeforeFetch = readLocalTimestamp(namespace);
      fetch(`${API_BASE}/workspace-tools/state/${namespace}`, {
        headers: { Accept: 'application/json' },
      })
        .then((r) => {
          if (!r.ok) throw new Error(`HTTP ${r.status}`);
          return r.json();
        })
        .then((res: { exists?: boolean; data?: T; updatedAt?: string } | null) => {
          if (!active) return;
          const serverTs = res?.updatedAt ? Date.parse(res.updatedAt) || 0 : 0;
          if (
            res &&
            res.exists &&
            res.data !== null &&
            res.data !== undefined &&
            !dirtyBeforeHydrateRef.current &&
            // Read again: another part of the page may have changed the data while this answer was on its way
            serverTs >= readLocalTimestamp(namespace)
          ) {
            latestValueRef.current = res.data;
            setValue(res.data);
            writeLocalValue(namespace, res.data, serverTs || Date.now());
            broadcastWorkspaceSync(namespace, res.data, hookIdRef.current);
            setSyncStatus({
              hydratedFromServer: true,
              saving: false,
              failed: false,
              lastSavedAt: res.updatedAt || null,
            });
          } else {
            setSyncStatus((prev) => ({ ...prev, hydratedFromServer: true, failed: false }));
            if (localTsBeforeFetch > serverTs && localTsBeforeFetch > 0) {
              void pushStateToServer(namespace, latestValueRef.current, false);
            }
          }
        })
        .catch(() => {
          if (!active) return;
          setSyncStatus((prev) => ({ ...prev, hydratedFromServer: true, failed: true }));
          retryTimer = window.setTimeout(load, RETRY_MS);
        });
    };
    load();

    return () => {
      active = false;
      window.clearTimeout(retryTimer);
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
      if (pendingPayloadRef.current.hasPending) {
        pendingPayloadRef.current.hasPending = false;
        void pushStateToServer(namespace, pendingPayloadRef.current.data, true);
      }
    };
  }, [namespace]);

  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const schedulePush = useCallback(
    (delayMs: number) => {
      if (saveTimerRef.current !== null) window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = window.setTimeout(() => {
        saveTimerRef.current = null;
        if (!pendingPayloadRef.current.hasPending) return;
        pendingPayloadRef.current.hasPending = false;
        void pushStateToServer(namespace, pendingPayloadRef.current.data, false).then((updatedAt) => {
          if (!mountedRef.current) return; // the browser copy is newer and is sent when the page opens again
          if (updatedAt) {
            setSyncStatus((s) => ({ ...s, saving: false, failed: false, lastSavedAt: updatedAt }));
            return;
          }
          setSyncStatus((s) => ({ ...s, saving: false, failed: true }));
          if (pendingPayloadRef.current.hasPending) return; // a newer change is already on its way
          pendingPayloadRef.current = { hasPending: true, data: latestValueRef.current };
          schedulePush(RETRY_MS);
        });
      }, delayMs);
    },
    [namespace]
  );

  const setSyncedValue = useCallback(
    (updater: T | ((prev: T) => T)) => {
      dirtyBeforeHydrateRef.current = true;
      const next =
        typeof updater === 'function'
          ? (updater as (p: T) => T)(latestValueRef.current)
          : updater;

      latestValueRef.current = next;
      writeLocalValue(namespace, next, Date.now());
      setValue(next);
      broadcastWorkspaceSync(namespace, next, hookIdRef.current);
      setSyncStatus((s) => ({ ...s, saving: true }));

      pendingPayloadRef.current = { hasPending: true, data: next };
      schedulePush(debounceMs);
    },
    [namespace, debounceMs, schedulePush]
  );

  return [value, setSyncedValue, syncStatus];
}
