import { CargoItem } from '../entities/DrillRig';
import { UpgradeLevels } from './UpgradeConfig';

export type GameMode = 'basic' | 'advanced';

export interface SaveData {
  version: number;
  mode: GameMode;
  cash: number;
  upgradeLevels: UpgradeLevels;
  discoveredRelics: number[];
  cargo: CargoItem[];
  fuel: number | null;
  bestDepth: number;
  muted: boolean;
}

const SAVE_KEY = 'core_driller_save_v1';

export function createDefaultSave(mode: GameMode = 'basic'): SaveData {
  return {
    version: 1,
    mode,
    cash: 0,
    upgradeLevels: {
      drill: 1,
      fuel: 1,
      cargo: 1,
      hull: 1,
      radar: 1,
      weapon: 1,
    },
    discoveredRelics: [],
    cargo: [],
    fuel: null,
    bestDepth: 0,
    muted: false,
  };
}

export class SaveManager {
  public load(): SaveData {
    try {
      const raw = window.localStorage.getItem(SAVE_KEY);
      if (!raw) return createDefaultSave();
      const parsed = JSON.parse(raw) as Partial<SaveData>;
      if (parsed.version !== 1) return createDefaultSave();

      const defaults = createDefaultSave();
      return {
        version: 1,
        mode: parsed.mode === 'advanced' ? 'advanced' : 'basic',
        cash: typeof parsed.cash === 'number' && Number.isFinite(parsed.cash) ? Math.max(0, parsed.cash) : 0,
        upgradeLevels: {
          drill: parsed.upgradeLevels?.drill ?? defaults.upgradeLevels.drill,
          fuel: parsed.upgradeLevels?.fuel ?? defaults.upgradeLevels.fuel,
          cargo: parsed.upgradeLevels?.cargo ?? defaults.upgradeLevels.cargo,
          hull: parsed.upgradeLevels?.hull ?? defaults.upgradeLevels.hull,
          radar: parsed.upgradeLevels?.radar ?? defaults.upgradeLevels.radar,
          weapon: parsed.upgradeLevels?.weapon ?? defaults.upgradeLevels.weapon,
        },
        discoveredRelics: Array.isArray(parsed.discoveredRelics)
          ? parsed.discoveredRelics.filter((id) => typeof id === 'number' && id >= 0 && id < 8)
          : [],
        cargo: Array.isArray(parsed.cargo)
          ? parsed.cargo.filter(
              (c) => c && typeof c.tileId === 'number' && typeof c.value === 'number'
            )
          : [],
        fuel: typeof parsed.fuel === 'number' && Number.isFinite(parsed.fuel) ? Math.max(0, parsed.fuel) : null,
        bestDepth: typeof parsed.bestDepth === 'number' ? Math.max(0, parsed.bestDepth) : 0,
        muted: Boolean(parsed.muted),
      };
    } catch {
      return createDefaultSave();
    }
  }

  public save(data: SaveData): void {
    try {
      window.localStorage.setItem(SAVE_KEY, JSON.stringify(data));
    } catch {
      // Graceful fallback when storage is blocked
    }
  }

  public reset(mode: GameMode = 'basic'): SaveData {
    const fresh = createDefaultSave(mode);
    this.save(fresh);
    return fresh;
  }
}
