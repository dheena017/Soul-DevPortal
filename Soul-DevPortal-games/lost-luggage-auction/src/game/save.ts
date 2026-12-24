import type { SaveData } from './types';

const KEY = 'lost-luggage-auction-v1';

export const DEFAULT_SAVE: SaveData = {
  cash: 250,
  day: 1,
  airport: 0,
  unlocked: [0],
  upgrades: { xray: 0, dog: 0, scale: 0, tokens: 0, ears: 0, appraiser: 0 },
  collection: {},
  stats: { won: 0, profit: 0, bestFind: 0, bestKind: null },
  muted: false,
};

export function loadSave(): SaveData {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return structuredClone(DEFAULT_SAVE);
    const parsed = JSON.parse(raw) as Partial<SaveData>;
    return {
      ...structuredClone(DEFAULT_SAVE),
      ...parsed,
      upgrades: { ...DEFAULT_SAVE.upgrades, ...(parsed.upgrades ?? {}) },
      stats: { ...DEFAULT_SAVE.stats, ...(parsed.stats ?? {}) },
    };
  } catch {
    return structuredClone(DEFAULT_SAVE);
  }
}

export function writeSave(s: SaveData) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* storage full or blocked */
  }
}

export function clearSave() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
}

export const fmt = (n: number) => {
  const a = Math.abs(n);
  const s = a >= 1e6 ? `${(a / 1e6).toFixed(a >= 1e7 ? 0 : 1)}M` : a >= 1e4 ? `${(a / 1e3).toFixed(a >= 1e5 ? 0 : 1)}K` : Math.round(a).toLocaleString();
  return (n < 0 ? '-' : '') + s;
};
