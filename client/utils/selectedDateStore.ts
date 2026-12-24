import { useCallback, useEffect, useState } from 'react';
import { getLocalTodayIso, parseIsoDateLocal } from './dateUtilities';

const SELECTED_DATE_STORAGE_KEY = 'soul-everyday-selected-date-v1';
const SELECTED_DATE_SYNC_EVENT = 'soul-selected-date-sync';

interface SelectedDateDetail {
  date: string;
  sourceId: symbol;
}

function readStoredSelectedDate(): string {
  const today = getLocalTodayIso();
  if (typeof window === 'undefined') return today;
  try {
    const raw = window.localStorage.getItem(SELECTED_DATE_STORAGE_KEY);
    if (raw && parseIsoDateLocal(raw)) return raw;
  } catch {
    // ignore storage errors
  }
  return today;
}

/**
 * Shared selected-date state (YYYY-MM-DD) synchronized across GlobalStatusBar,
 * EverydayUtilitiesPage, and all daily Everyday tabs via localStorage + CustomEvent.
 */
export function useSelectedDate(): [
  string,
  (next: string | ((prev: string) => string)) => void,
  () => void,
] {
  const [selectedDate, setSelectedDateState] = useState<string>(readStoredSelectedDate);
  const [sourceId] = useState<symbol>(() => Symbol('selected-date-hook'));

  useEffect(() => {
    const onSync = (e: Event) => {
      const detail = (e as CustomEvent<SelectedDateDetail>).detail;
      if (!detail || detail.sourceId === sourceId) return;
      if (parseIsoDateLocal(detail.date)) {
        setSelectedDateState(detail.date);
      }
    };
    const onStorage = (e: StorageEvent) => {
      if (e.key === SELECTED_DATE_STORAGE_KEY && e.newValue && parseIsoDateLocal(e.newValue)) {
        setSelectedDateState(e.newValue);
      }
    };
    window.addEventListener(SELECTED_DATE_SYNC_EVENT, onSync);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(SELECTED_DATE_SYNC_EVENT, onSync);
      window.removeEventListener('storage', onStorage);
    };
  }, [sourceId]);

  const setSelectedDate = useCallback(
    (updater: string | ((prev: string) => string)) => {
      setSelectedDateState((prev) => {
        const candidate = typeof updater === 'function' ? updater(prev) : updater;
        const resolved = parseIsoDateLocal(candidate) ? candidate : getLocalTodayIso();
        try {
          window.localStorage.setItem(SELECTED_DATE_STORAGE_KEY, resolved);
        } catch {
          // ignore storage errors
        }
        window.dispatchEvent(
          new CustomEvent<SelectedDateDetail>(SELECTED_DATE_SYNC_EVENT, {
            detail: { date: resolved, sourceId },
          })
        );
        return resolved;
      });
    },
    [sourceId]
  );

  const resetToToday = useCallback(() => {
    setSelectedDate(getLocalTodayIso());
  }, [setSelectedDate]);

  return [selectedDate, setSelectedDate, resetToToday];
}
