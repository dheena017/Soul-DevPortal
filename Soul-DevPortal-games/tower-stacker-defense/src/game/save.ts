import type { DiffId } from './data';
import type { RunSnapshot } from './engine';

export interface MetaSave {
  crowns: number;
  upgrades: Record<string, number>;
  best: Partial<Record<DiffId, number>>;
  wins: Partial<Record<DiffId, number>>;
  totalKills: number;
  runs: number;
}

const META_KEY = 'tsd_meta_v1';
const RUN_KEY = 'tsd_run_v1';

export function loadMeta(): MetaSave {
  try {
    const raw = localStorage.getItem(META_KEY);
    if (raw) {
      const m = JSON.parse(raw) as Partial<MetaSave>;
      return { crowns: 0, upgrades: {}, best: {}, wins: {}, totalKills: 0, runs: 0, ...m };
    }
  } catch { /* corrupt save: start fresh */ }
  return { crowns: 0, upgrades: {}, best: {}, wins: {}, totalKills: 0, runs: 0 };
}

export function saveMeta(m: MetaSave) {
  localStorage.setItem(META_KEY, JSON.stringify(m));
}

export function loadRun(): RunSnapshot | null {
  try {
    const raw = localStorage.getItem(RUN_KEY);
    return raw ? (JSON.parse(raw) as RunSnapshot) : null;
  } catch {
    return null;
  }
}

export function saveRun(s: RunSnapshot) {
  localStorage.setItem(RUN_KEY, JSON.stringify(s));
}

export function clearRun() {
  localStorage.removeItem(RUN_KEY);
}
