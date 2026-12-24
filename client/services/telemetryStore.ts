import { useEffect, useSyncExternalStore } from 'react';
import { fetchBackendHealthStatus, fetchSystemSummary } from './api';
import { SystemLiveSummary } from '../types';

export interface TelemetryStoreState {
  isBackendLive: boolean;
  /** 0 until the backend answers its health check, which names the port really in use. */
  backendPort: number;
  liveTelemetry: SystemLiveSummary | null;
}

let state: TelemetryStoreState = {
  isBackendLive: false,
  backendPort: 0,
  liveTelemetry: null,
};

const listeners = new Set<() => void>();
let subscribersCount = 0;
let healthTimer: number | undefined;
let liveTimer: number | undefined;
let healthPolling = false;
let livePolling = false;

function emit() {
  listeners.forEach((fn) => fn());
}

/**
 * Each poll runs once at a time, however many components start it. A second start while a request was
 * still waiting used to create another endless loop.
 */
async function pollHealth() {
  if (healthPolling || subscribersCount <= 0) return;
  window.clearTimeout(healthTimer);
  healthPolling = true;
  let delay = 5000;
  try {
    if (!document.hidden) {
      const health = await fetchBackendHealthStatus();
      delay = health.live ? 15000 : 5000;
      const backendPort = health.port || state.backendPort;
      if (state.isBackendLive !== health.live || state.backendPort !== backendPort) {
        state = { ...state, isBackendLive: health.live, backendPort };
        emit();
      }
      if (health.live && liveTimer === undefined) void pollLive();
    }
  } finally {
    healthPolling = false;
    healthTimer = subscribersCount > 0 ? window.setTimeout(pollHealth, delay) : undefined;
  }
}

async function pollLive() {
  if (livePolling || subscribersCount <= 0) return;
  window.clearTimeout(liveTimer);
  liveTimer = undefined;
  if (!state.isBackendLive) return; // pollHealth starts this again when the backend answers
  livePolling = true;
  try {
    if (!document.hidden) {
      const snap = await fetchSystemSummary();
      if (snap && subscribersCount > 0) {
        state = { ...state, liveTelemetry: snap };
        emit();
      }
    }
  } finally {
    livePolling = false;
    liveTimer = subscribersCount > 0 ? window.setTimeout(pollLive, 6000) : undefined;
  }
}

function startPolling() {
  if (healthTimer === undefined) void pollHealth();
  if (state.isBackendLive && liveTimer === undefined) void pollLive();
}

function stopPolling() {
  if (healthTimer !== undefined) {
    window.clearTimeout(healthTimer);
    healthTimer = undefined;
  }
  if (liveTimer !== undefined) {
    window.clearTimeout(liveTimer);
    liveTimer = undefined;
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  subscribersCount += 1;
  if (subscribersCount === 1) startPolling();
  return () => {
    listeners.delete(listener);
    subscribersCount = Math.max(0, subscribersCount - 1);
    if (subscribersCount === 0) stopPolling();
  };
}

function getSnapshot(): TelemetryStoreState {
  return state;
}

/**
 * Shared subscription hook keeping backend health & telemetry polling outside App root state,
 * preventing page-wide React re-renders every few seconds while Header and GlobalStatusBar stay synced.
 */
export function useSharedTelemetry(enabled = true): TelemetryStoreState {
  const snap = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  useEffect(() => {
    if (!enabled) return;
    startPolling();
  }, [enabled]);
  return snap;
}
