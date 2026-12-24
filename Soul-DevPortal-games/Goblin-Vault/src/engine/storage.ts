import type { OfflineEarningsReport, PersistentGameState } from '../types/game';
import { GAME_LAYOUTS } from '../types/game';
import {
  createInitialFloor,
  FLOOR_BIOMES,
  getBiomeEffectiveGoldMultiplier,
  getBiomeReloadMultiplier,
  getBiomeTrapDamageMultiplier,
} from '../elements/floors/floorData';
import { createEmptyRelics } from '../elements/loot/relicData';
import { createEmptyPrestigeUpgrades } from '../progression/prestige/prestigeData';
import { computeGlobalMultipliers } from '../progression/prestige/prestigeLogic';
import {
  createEmptyFloorGoblins,
  getFloorGoldMultiplier,
  getFloorReloadMultiplier,
  getFloorTrapDamageMultiplier,
} from '../characters/goblins/goblinData';
import { TRAP_CATALOG, computeTrapDamage } from '../elements/traps/trapData';
import {
  computeTrapBestLevels,
  createEmptyTrapMasteryBestLevels,
} from '../elements/traps/trapMastery';
import { getVaultMaxIntegrity, getWaveBlueprint } from '../progression/waves/waveSystem';

const SAVE_KEY = 'goblin_vault_inc_save_v1';
const TEST_GRANT_KEY = 'goblin_vault_inc_test_grant_v1';
const SAVE_VERSION = 1;
const MIN_OFFLINE_SECONDS = 15;
const MAX_OFFLINE_SECONDS = 12 * 3600; // 12-hour cap
const TEST_START_GOLD = 50_000_000;
const TEST_START_GEMS = 2_500;

export function createDefaultState(): PersistentGameState {
  const wave1 = getWaveBlueprint(1, 1);
  return {
    version: SAVE_VERSION,
    gold: 2000,
    runGold: 0,
    lifetimeGold: 0,
    vaultGems: 0,
    totalGemsEarned: 0,
    prestigeCount: 0,
    waveNumber: 1,
    highestWaveReached: 1,
    wavesClearedTotal: 0,
    vaultIntegrity: getVaultMaxIntegrity(1, 1, 0),
    vaultMaxIntegrity: getVaultMaxIntegrity(1, 1, 0),
    vaultUpgradeLevel: 0,
    tapUpgradeLevel: 0,
    tapOverdriveRemaining: 0,
    autoAdvanceWave: true,
    heroesDefeated: 0,
    runHeroesDefeated: 0,
    bossesDefeated: 0,
    heroesEscaped: 0,
    defenseStreak: 0,
    bestStreak: 0,
    heroesUntilBoss: wave1.raiderCount,
    synergiesTriggered: 0,
    trapsBuiltTotal: 1,
    selectedFloorIndex: 0,
    floors: [createInitialFloor(0, true)],
    prestigeUpgrades: createEmptyPrestigeUpgrades(),
    relics: createEmptyRelics(),
    trapMasteryBestLevels: {
      ...createEmptyTrapMasteryBestLevels(),
      spike_pit: 1,
    },
    defeatedHeroCounts: {
      squire: 0,
      rogue: 0,
      knight: 0,
      cleric: 0,
      mage: 0,
    },
    defeatedBossCounts: {},
    claimedContractIds: [],
    dungeonTheme: 'torchlit',
    frenzyCharge: 0,
    frenzyRemaining: 0,
    goldRushRemaining: 0,
    savedTrapBlueprint: null,
    settings: {
      soundEnabled: true,
      musicEnabled: true,
      vocalsEnabled: true,
      musicVolume: 0.45,
      musicTrackId: 'torchlit_treasury',
      musicMode: 'playlist',
      simSpeed: 1,
      buyMultiplier: 1,
      reducedMotion: false,
      layout: 'classic',
    },
    lastSavedAt: Date.now(),
  };
}

export function hasSavedGame(): boolean {
  try {
    return localStorage.getItem(SAVE_KEY) !== null;
  } catch {
    return false;
  }
}

export function saveGameState(state: PersistentGameState): void {
  try {
    const payload: PersistentGameState = {
      ...state,
      version: SAVE_VERSION,
      lastSavedAt: Date.now(),
    };
    localStorage.setItem(SAVE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota errors safely
  }
}

export function clearSavedGame(): void {
  try {
    localStorage.removeItem(SAVE_KEY);
  } catch {
    // Ignore
  }
}

/**
 * Estimates baseline idle Gold/sec from current dungeon floors, traps, and multipliers
 * for reliable offline earnings even right after page reload.
 */
export function estimateBaselineGps(state: PersistentGameState): number {
  const mults = computeGlobalMultipliers(state);
  let powerScore = 0;

  for (const floor of state.floors) {
    const biome = FLOOR_BIOMES[floor.depthIndex] ?? FLOOR_BIOMES[0];
    const floorGoldMult = getFloorGoldMultiplier(
      floor.goblins,
      mults.goblinUnionMultiplier
    );
    const floorDmgMult = getFloorTrapDamageMultiplier(
      floor.goblins,
      mults.goblinUnionMultiplier
    );
    const floorReloadMult =
      getFloorReloadMultiplier(floor.goblins, mults.goblinUnionMultiplier) *
      getBiomeReloadMultiplier(biome);
    const biomeGoldMult = getBiomeEffectiveGoldMultiplier(biome);
    for (const slot of floor.trapSlots) {
      if (!slot.trapId) continue;
      const def = TRAP_CATALOG[slot.trapId];
      const biomeDmgMult = getBiomeTrapDamageMultiplier(biome, def.damageType);
      const dmg = computeTrapDamage(
        def,
        slot.level,
        floor.depthIndex,
        mults.damageMultiplier * floorDmgMult * biomeDmgMult
      );
      const effCd = Math.max(def.minCooldown, def.baseCooldown * floorReloadMult);
      powerScore += (dmg / effCd) * biomeGoldMult * floorGoldMult;
    }
  }

  // Convert sustained trap DPS power into realistic offline gold/sec
  const baseGps = Math.max(2, powerScore * 0.26 * mults.goldMultiplier);
  return Math.round(baseGps * 10) / 10;
}

export function loadGameState(): {
  state: PersistentGameState;
  offlineReport: OfflineEarningsReport | null;
} {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) {
      return { state: createDefaultState(), offlineReport: null };
    }
    const parsed = JSON.parse(raw) as Partial<PersistentGameState>;
    const defaults = createDefaultState();

    const merged: PersistentGameState = {
      ...defaults,
      ...parsed,
      floors:
        Array.isArray(parsed.floors) && parsed.floors.length > 0
          ? parsed.floors.map((f) => ({
              ...f,
              goblins: {
                ...createEmptyFloorGoblins(),
                ...(f.goblins ?? {}),
              },
            }))
          : defaults.floors,
      prestigeUpgrades: {
        ...defaults.prestigeUpgrades,
        ...(parsed.prestigeUpgrades ?? {}),
      },
      relics: {
        ...defaults.relics,
        ...(parsed.relics ?? {}),
      },
      trapMasteryBestLevels: {
        ...createEmptyTrapMasteryBestLevels(),
        ...(parsed.trapMasteryBestLevels ?? {}),
      },
      defeatedHeroCounts: {
        ...defaults.defeatedHeroCounts,
        ...(parsed.defeatedHeroCounts ?? {}),
      },
      defeatedBossCounts: {
        ...(parsed.defeatedBossCounts ?? {}),
      },
      claimedContractIds: Array.isArray(parsed.claimedContractIds)
        ? parsed.claimedContractIds
        : [],
      dungeonTheme: ['torchlit', 'magma', 'frozen', 'emerald'].includes(parsed.dungeonTheme as string)
        ? (parsed.dungeonTheme as 'torchlit' | 'magma' | 'frozen' | 'emerald')
        : 'torchlit',
      settings: {
        ...defaults.settings,
        ...(parsed.settings ?? {}),
      },
    };

    if (!GAME_LAYOUTS.includes(merged.settings.layout)) {
      merged.settings.layout = 'classic';
    }

    // Backfill Trap Mastery records from any already-upgraded installed traps
    merged.trapMasteryBestLevels = computeTrapBestLevels(merged);

    // Backfill legacy saves so players who already defeated heroes/bosses see unlocked Bestiary entries
    const heroSum = Object.values(merged.defeatedHeroCounts).reduce((a, b) => a + b, 0);
    if (heroSum === 0 && merged.heroesDefeated > 0) {
      merged.defeatedHeroCounts.squire = merged.heroesDefeated;
    }
    const bossSum = Object.values(merged.defeatedBossCounts).reduce((a, b) => a + b, 0);
    if (bossSum === 0 && merged.bossesDefeated > 0) {
      merged.defeatedBossCounts.sir_alistair = merged.bossesDefeated;
    }

    merged.highestWaveReached = Math.max(
      merged.waveNumber,
      typeof parsed.highestWaveReached === 'number' ? parsed.highestWaveReached : merged.waveNumber
    );
    merged.vaultUpgradeLevel = Math.max(
      0,
      typeof parsed.vaultUpgradeLevel === 'number' ? Math.floor(parsed.vaultUpgradeLevel) : 0
    );
    merged.tapUpgradeLevel = Math.max(
      0,
      typeof parsed.tapUpgradeLevel === 'number' ? Math.floor(parsed.tapUpgradeLevel) : 0
    );
    merged.tapOverdriveRemaining = Math.max(
      0,
      typeof parsed.tapOverdriveRemaining === 'number' ? parsed.tapOverdriveRemaining : 0
    );
    merged.goldRushRemaining = Math.max(
      0,
      typeof parsed.goldRushRemaining === 'number' ? parsed.goldRushRemaining : 0
    );
    merged.savedTrapBlueprint = Array.isArray(parsed.savedTrapBlueprint)
      ? parsed.savedTrapBlueprint
          .slice(0, 3)
          .map((id) => (typeof id === 'string' && id in TRAP_CATALOG ? (id as keyof typeof TRAP_CATALOG) : null))
      : null;

    const computedMaxIntegrity = getVaultMaxIntegrity(
      merged.floors.length,
      merged.highestWaveReached,
      merged.vaultUpgradeLevel
    );
    merged.vaultMaxIntegrity = computedMaxIntegrity;
    if (typeof parsed.vaultIntegrity !== 'number' || parsed.vaultIntegrity <= 0) {
      merged.vaultIntegrity = computedMaxIntegrity;
    } else {
      merged.vaultIntegrity = Math.min(computedMaxIntegrity, Math.max(1, parsed.vaultIntegrity));
    }
    if (typeof parsed.wavesClearedTotal !== 'number') {
      merged.wavesClearedTotal = Math.max(0, merged.waveNumber - 1);
    }
    if (typeof parsed.autoAdvanceWave !== 'boolean') {
      merged.autoAdvanceWave = true;
    }

    if (merged.selectedFloorIndex >= merged.floors.length) {
      merged.selectedFloorIndex = 0;
    }

    const elapsedSeconds = Math.floor((Date.now() - (merged.lastSavedAt || Date.now())) / 1000);
    if (elapsedSeconds >= MIN_OFFLINE_SECONDS && merged.heroesDefeated > 0) {
      const capped = Math.min(MAX_OFFLINE_SECONDS, elapsedSeconds);
      const gpsRate = estimateBaselineGps(merged);
      const offlineEfficiency = 0.65;
      const goldEarned = Math.max(10, Math.round(gpsRate * capped * offlineEfficiency));
      const estimatedHeroes = Math.max(1, Math.floor(capped / 4.2));
      return {
        state: merged,
        offlineReport: {
          elapsedSeconds: capped,
          goldEarned,
          estimatedHeroes,
          gpsRate: Math.round(gpsRate * offlineEfficiency * 10) / 10,
        },
      };
    }

    return { state: merged, offlineReport: null };
  } catch {
    return { state: createDefaultState(), offlineReport: null };
  }
}
