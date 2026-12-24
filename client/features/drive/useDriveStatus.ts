import { useCallback, useEffect, useRef, useState } from 'react';
import { driveApi } from './driveApi';
import { pollDelay } from './driveUtils';
import type { DriveStatus } from './driveTypes';

export function usePageHidden(): boolean {
  const [hidden, setHidden] = useState(() => document.hidden);
  useEffect(() => {
    const update = () => setHidden(document.hidden);
    document.addEventListener('visibilitychange', update);
    return () => document.removeEventListener('visibilitychange', update);
  }, []);
  return hidden;
}

export function useDriveStatus() {
  const [status, setStatus] = useState<DriveStatus | null>(null);
  const [failure, setFailure] = useState<{ error: unknown } | null>(null);
  const hidden = usePageHidden();
  // Requests are numbered: an answer counts only when nothing newer was shown already.
  const asked = useRef(0);
  const shown = useRef(0);

  const apply = useCallback((next: DriveStatus) => {
    shown.current = asked.current += 1;
    setStatus(next);
    setFailure(null);
  }, []);

  const refresh = useCallback(async () => {
    const mine = (asked.current += 1);
    const isNews = () => {
      if (mine <= shown.current) return false;
      shown.current = mine;
      return true;
    };
    try {
      const next = await driveApi.status();
      if (!isNews()) return;
      setStatus(next);
      setFailure(null);
    } catch (error) {
      if (isNews()) setFailure({ error });
    }
  }, []);

  useEffect(() => {
    if (!hidden) void refresh();
  }, [hidden, refresh]);

  useEffect(() => {
    if (hidden || (!status && !failure)) return;
    const timer = window.setTimeout(refresh, pollDelay(status, failure !== null));
    return () => window.clearTimeout(timer);
  }, [status, failure, hidden, refresh]);

  return { status, error: failure?.error ?? null, apply, refresh };
}
