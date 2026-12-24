import { API_BASE } from './api';

export type LaptopKind = 'app' | 'folder' | 'project' | 'settings' | 'power' | 'control';

export interface LaptopItem {
  id: string;
  kind: LaptopKind;
  title: string;
  category: string;
  risky: boolean;
}

export interface LaptopCatalog {
  items: LaptopItem[];
  /** Set when part of the list is missing or the computer is not supported. */
  message: string;
}

export type RunReply =
  | { status: 'done'; message: string }
  | { status: 'confirm'; question: string; token: string; expiresIn: number };

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}/laptop${path}`, init);
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(typeof body?.detail === 'string' ? body.detail : `The portal backend answered ${res.status}.`);
  }
  return res.json();
}

export const fetchLaptopItems = (refresh = false) =>
  request<LaptopCatalog>(`/items${refresh ? '?refresh=true' : ''}`);

const post = (body: unknown): RequestInit => ({ method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

/** Runs a plain phrase such as "volume 30" or "next song". Empty when it is something else. */
export const runLaptopPhrase = (text: string) => request<{ message: string }>('/say', post({ text: text.slice(0, 200) })).then((r) => r.message);

export const fetchRobotRunning = () => request<{ running: boolean }>('/robot').then((r) => r.running);

export const launchRobot = (spawn?: { x: number; y: number }) =>
  request<{ running: boolean; launched: boolean }>('/robot/launch', post(spawn ? { x: Math.round(spawn.x), y: Math.round(spawn.y) } : {}));

export const stopRobot = () =>
  request<{ running: boolean; stopped: boolean }>('/robot/stop', post({}));

export const runLaptopItem = (id: string, token?: string) =>
  request<RunReply>('/run', post(token ? { id, token } : { id }));

/** Asks the server to run an item the user has already confirmed on screen, and returns the result message. */
export async function runConfirmed(id: string): Promise<string> {
  const first = await runLaptopItem(id);
  if (first.status === 'done') return first.message;
  const second = await runLaptopItem(id, first.token);
  if (second.status !== 'done') throw new Error('The confirmation was not accepted. Try again.');
  return second.message;
}
