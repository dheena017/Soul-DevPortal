import { API_BASE } from './api';

export interface LocalModel {
  name: string;
  size: number;
  use: 'chat' | 'code' | 'reasoning';
  license: string;
  about: string;
  installed: boolean;
  level: 'light' | 'medium' | 'large' | 'huge';
  /** 'tight' fits only after closing other apps. */
  fit: 'good' | 'tight' | 'too_big';
}

export interface ModelJob {
  name: string;
  state: 'waiting' | 'downloading' | 'done' | 'failed';
  done: number;
  total: number;
  error: string;
}

export interface LocalModelsReply {
  state: 'ready' | 'stopped' | 'missing';
  problem: string;
  /** The local model in use, also kept while an online AI is selected. */
  selected: string;
  models: LocalModel[];
  jobs: ModelJob[];
  memory_total: number;
  memory_free: number;
  disk_free: number;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}/assistant/models${path}`, init);
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(typeof body?.detail === 'string' ? body.detail : `The portal backend answered ${res.status}.`);
  }
  return res.json();
}

const send = (path: string, name: string) =>
  request<{ ok: boolean }>(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name }),
  });

export const fetchLocalModels = () => request<LocalModelsReply>('');
export const installLocalModel = (name: string) => send('/install', name);
export const cancelLocalModel = (name: string) => send('/cancel', name);
export const removeLocalModel = (name: string) => send('/remove', name);
