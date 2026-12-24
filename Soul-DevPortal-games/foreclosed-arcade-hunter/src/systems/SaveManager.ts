import type { ToolUpgradeId } from './UpgradeConfig';

export interface SaveState {
  cash: number;
  currentLocationId: string;
  unlockedLocationIds: string[];
  upgrades: Record<ToolUpgradeId, number>;
  hqTier: number;
  museumIds: string[];
  lastCoinClaimAt: number;
  totalLotsWon: number;
  totalProfit: number;
  muted: boolean;
}

const STORAGE_KEY = 'foreclosed_arcade_hunter_save_v1';

export function createDefaultSave(): SaveState {
  return {
    cash: 2500,
    currentLocationId: 'suburban_basements',
    unlockedLocationIds: ['suburban_basements'],
    upgrades: {
      flashlight: 0,
      uvScanner: 0,
      xrayLens: 0,
      drone: 0,
      restorationBench: 0,
    },
    hqTier: 0,
    museumIds: [],
    lastCoinClaimAt: Date.now(),
    totalLotsWon: 0,
    totalProfit: 0,
    muted: false,
  };
}

class SaveManagerClass {
  private memoryFallback: SaveState | null = null;

  public load(): SaveState {
    const defaults = createDefaultSave();
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return defaults;
      const parsed = JSON.parse(raw) as Partial<SaveState>;
      return {
        ...defaults,
        ...parsed,
        upgrades: {
          ...defaults.upgrades,
          ...(parsed.upgrades || {}),
        },
        unlockedLocationIds: Array.isArray(parsed.unlockedLocationIds) && parsed.unlockedLocationIds.length > 0
          ? parsed.unlockedLocationIds
          : defaults.unlockedLocationIds,
        museumIds: Array.isArray(parsed.museumIds) ? parsed.museumIds : [],
      };
    } catch {
      return this.memoryFallback ?? defaults;
    }
  }

  public save(state: SaveState): void {
    this.memoryFallback = state;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Graceful fallback if localStorage is blocked in sandboxed iframe
    }
  }

  public reset(): SaveState {
    const fresh = createDefaultSave();
    this.save(fresh);
    return fresh;
  }
}

export const SaveManager = new SaveManagerClass();
