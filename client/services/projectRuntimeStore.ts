import { useEffect, useSyncExternalStore } from 'react';
import { API_BASE } from './api';

export type RoleState = 'running' | 'starting' | 'failed' | 'stopped';

export interface RoleRuntime {
  port: number | null;
  state: RoleState;
  /** True when the portal started this process, so the portal may stop it. */
  managed: boolean;
}

export type ProjectRuntime = Partial<Record<'frontend' | 'backend', RoleRuntime>>;

interface RuntimeState {
  /** null until the backend has answered, so the UI never claims a state it does not know. */
  projects: Record<string, ProjectRuntime> | null;
}

let state: RuntimeState = { projects: null };
let timer: number | undefined;
let polling = false;
const listeners = new Set<() => void>();

function setState(next: RuntimeState) {
  state = next;
  listeners.forEach((fn) => fn());
}

async function poll() {
  window.clearTimeout(timer);
  if (polling) return;
  polling = true;
  try {
    if (!document.hidden) {
      const res = await fetch(`${API_BASE}/projects/runtime`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const projects = await res.json();
      if (JSON.stringify(projects) !== JSON.stringify(state.projects)) setState({ projects });
    }
  } catch {
    if (state.projects) setState({ projects: null });
  } finally {
    polling = false;
    if (listeners.size > 0) {
      const starting = Object.values(state.projects || {}).some((p) =>
        Object.values(p).some((role) => role?.state === 'starting')
      );
      timer = window.setTimeout(poll, starting ? 1500 : 8000);
    }
  }
}

function subscribe(fn: () => void) {
  listeners.add(fn);
  if (listeners.size === 1) void poll();
  return () => {
    listeners.delete(fn);
    if (listeners.size === 0) window.clearTimeout(timer);
  };
}

export function useProjectsRuntime(): Record<string, ProjectRuntime> | null {
  const projects = useSyncExternalStore(subscribe, () => state.projects);
  useEffect(() => {
    const onVisible = () => {
      if (!document.hidden) void poll();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, []);
  return projects;
}

export function isRunning(runtime?: ProjectRuntime): boolean {
  return Object.values(runtime || {}).some((role) => role?.state === 'running');
}

/** Reads the state once, right now. Use it before acting; components should use the hook. */
export async function fetchProjectsRuntime(): Promise<Record<string, ProjectRuntime>> {
  const res = await fetch(`${API_BASE}/projects/runtime`);
  if (!res.ok) throw new Error(`The portal backend answered with error ${res.status}.`);
  return res.json();
}

async function sendAction(projectId: string, action: 'start' | 'stop'): Promise<void> {
  const res = await fetch(`${API_BASE}/projects/${encodeURIComponent(projectId)}/${action}`, { method: 'POST' });
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new Error(body?.detail || `The portal backend answered with error ${res.status}.`);
  void poll();
}

export const startProject = (projectId: string) => sendAction(projectId, 'start');
export const stopProject = (projectId: string) => sendAction(projectId, 'stop');

export async function fetchProjectLogs(projectId: string): Promise<Record<string, string>> {
  const res = await fetch(`${API_BASE}/projects/${encodeURIComponent(projectId)}/logs`);
  if (!res.ok) throw new Error(`Could not read the log (error ${res.status}).`);
  return res.json();
}
