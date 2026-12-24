import type { TrapTypeId } from '../../types/elements';
import type { PersistentGameState } from '../../types/game';
import { TRAP_LIST } from './trapData';

export const TRAP_MASTERY_LEVELS = [10, 25, 50] as const;
export type TrapMasteryLevel = (typeof TRAP_MASTERY_LEVELS)[number];

export interface TrapMasteryBonusValues {
  damageBonus?: number;
  goldBonus?: number;
  reloadSpeedBonus?: number;
  critChanceBonus?: number;
  goblinSpeedBonus?: number;
  statusDurationBonus?: number;
  synergyPowerBonus?: number;
  tapBonus?: number;
  frenzyChargeBonus?: number;
}

export interface TrapMasteryTier {
  level: TrapMasteryLevel;
  title: string;
  effectLabel: string;
  bonuses: TrapMasteryBonusValues;
}

export interface TrapMasteryTrack {
  trapId: TrapTypeId;
  discipline: string;
  tiers: readonly [TrapMasteryTier, TrapMasteryTier, TrapMasteryTier];
}

export interface AggregatedTrapMasteryBonuses {
  damageBonus: number;
  goldBonus: number;
  reloadSpeedBonus: number;
  critChanceBonus: number;
  goblinSpeedBonus: number;
  statusDurationBonus: number;
  synergyPowerBonus: number;
  tapBonus: number;
  frenzyChargeBonus: number;
  unlockedCount: number;
  totalCount: number;
}

export const TRAP_MASTERY_CATALOG: Record<TrapTypeId, TrapMasteryTrack> = {
  spike_pit: {
    trapId: 'spike_pit',
    discipline: 'Impaling Precision',
    tiers: [
      {
        level: 10,
        title: 'Honed Barbs',
        effectLabel: '+15% Global Trap Damage',
        bonuses: { damageBonus: 0.15 },
      },
      {
        level: 25,
        title: 'Heartseeker Springs',
        effectLabel: '+6% Global Trap Crit Chance',
        bonuses: { critChanceBonus: 0.06 },
      },
      {
        level: 50,
        title: 'Obsidian Impale',
        effectLabel: '+35% Global Trap Damage · +8% Crit Chance',
        bonuses: { damageBonus: 0.35, critChanceBonus: 0.08 },
      },
    ],
  },
  sawblade: {
    trapId: 'sawblade',
    discipline: 'Clockwork Velocity',
    tiers: [
      {
        level: 10,
        title: 'Oiled Bearings',
        effectLabel: '+8% Global Trap Reload Speed',
        bonuses: { reloadSpeedBonus: 0.08 },
      },
      {
        level: 25,
        title: 'Goblin Flywheels',
        effectLabel: '+20% Global Goblin Work Speed',
        bonuses: { goblinSpeedBonus: 0.2 },
      },
      {
        level: 50,
        title: 'Perpetual Ripper',
        effectLabel: '+15% Reload Speed · +25% Global Trap Damage',
        bonuses: { reloadSpeedBonus: 0.15, damageBonus: 0.25 },
      },
    ],
  },
  frost_rune: {
    trapId: 'frost_rune',
    discipline: 'Permafrost Control',
    tiers: [
      {
        level: 10,
        title: 'Deep Rime Etching',
        effectLabel: '+25% Global Status Duration',
        bonuses: { statusDurationBonus: 0.25 },
      },
      {
        level: 25,
        title: 'Brittle Resonance',
        effectLabel: '+20% Global Synergy Combo Power',
        bonuses: { synergyPowerBonus: 0.2 },
      },
      {
        level: 50,
        title: 'Glacial Vault Seal',
        effectLabel: '+40% Status Duration · +25% Global Gold Yield',
        bonuses: { statusDurationBonus: 0.4, goldBonus: 0.25 },
      },
    ],
  },
  flame_brazier: {
    trapId: 'flame_brazier',
    discipline: 'Smelting Greed',
    tiers: [
      {
        level: 10,
        title: 'Crucible Draft',
        effectLabel: '+20% Global Gold Yield',
        bonuses: { goldBonus: 0.2 },
      },
      {
        level: 25,
        title: 'Dragonfire Coals',
        effectLabel: '+25% Global Trap Damage',
        bonuses: { damageBonus: 0.25 },
      },
      {
        level: 50,
        title: 'Molten Mint',
        effectLabel: '+45% Global Gold Yield · +35% Synergy Power',
        bonuses: { goldBonus: 0.45, synergyPowerBonus: 0.35 },
      },
    ],
  },
  lightning_coil: {
    trapId: 'lightning_coil',
    discipline: 'Arcane Overdrive',
    tiers: [
      {
        level: 10,
        title: 'Copper Capacitors',
        effectLabel: '+10% Global Trap Reload Speed',
        bonuses: { reloadSpeedBonus: 0.1 },
      },
      {
        level: 25,
        title: 'Storm Dynamo',
        effectLabel: '+30% Tap Strike & Frenzy Charge',
        bonuses: { tapBonus: 0.3, frenzyChargeBonus: 0.3 },
      },
      {
        level: 50,
        title: 'Aether Conduit',
        effectLabel: '+40% Global Trap Damage · +15% Reload Speed',
        bonuses: { damageBonus: 0.4, reloadSpeedBonus: 0.15 },
      },
    ],
  },
  boulder_chute: {
    trapId: 'boulder_chute',
    discipline: 'Siege Dominion',
    tiers: [
      {
        level: 10,
        title: 'Reinforced Winches',
        effectLabel: '+30% Global Trap Damage',
        bonuses: { damageBonus: 0.3 },
      },
      {
        level: 25,
        title: 'Gilded Monoliths',
        effectLabel: '+35% Global Gold Yield',
        bonuses: { goldBonus: 0.35 },
      },
      {
        level: 50,
        title: 'Tectonic Sovereign',
        effectLabel: '+60% Global Trap Damage · +50% Global Gold Yield',
        bonuses: { damageBonus: 0.6, goldBonus: 0.5 },
      },
    ],
  },
};

export const TRAP_MASTERY_TRACKS: TrapMasteryTrack[] = TRAP_LIST.map(
  (trap) => TRAP_MASTERY_CATALOG[trap.id]
);

export const TOTAL_TRAP_MASTERY_MILESTONES = TRAP_MASTERY_TRACKS.length * TRAP_MASTERY_LEVELS.length;

export function createEmptyTrapMasteryBestLevels(): Record<TrapTypeId, number> {
  return {
    spike_pit: 0,
    sawblade: 0,
    frost_rune: 0,
    flame_brazier: 0,
    lightning_coil: 0,
    boulder_chute: 0,
  };
}

/**
 * Computes the highest level reached for each trap type by combining persisted
 * mastery records with any currently installed traps across all floors.
 */
export function computeTrapBestLevels(
  state: Pick<PersistentGameState, 'floors' | 'trapMasteryBestLevels'>
): Record<TrapTypeId, number> {
  const best = createEmptyTrapMasteryBestLevels();
  if (state.trapMasteryBestLevels) {
    for (const trap of TRAP_LIST) {
      best[trap.id] = Math.max(0, Math.floor(state.trapMasteryBestLevels[trap.id] ?? 0));
    }
  }
  for (const floor of state.floors) {
    for (const slot of floor.trapSlots) {
      if (slot.trapId && slot.level > best[slot.trapId]) {
        best[slot.trapId] = slot.level;
      }
    }
  }
  return best;
}

export function getTrapBestLevel(
  state: Pick<PersistentGameState, 'floors' | 'trapMasteryBestLevels'>,
  trapId: TrapTypeId
): number {
  let maxLevel = Math.max(0, Math.floor(state.trapMasteryBestLevels?.[trapId] ?? 0));
  for (const floor of state.floors) {
    for (const slot of floor.trapSlots) {
      if (slot.trapId === trapId && slot.level > maxLevel) {
        maxLevel = slot.level;
      }
    }
  }
  return maxLevel;
}

export function getNextMasteryTierForTrap(
  trapId: TrapTypeId,
  bestLevel: number
): TrapMasteryTier | null {
  const track = TRAP_MASTERY_CATALOG[trapId];
  return track.tiers.find((tier) => bestLevel < tier.level) ?? null;
}

export function getUnlockedMasteryTiersInRange(
  trapId: TrapTypeId,
  previousBestLevel: number,
  newBestLevel: number
): TrapMasteryTier[] {
  const track = TRAP_MASTERY_CATALOG[trapId];
  return track.tiers.filter(
    (tier) => previousBestLevel < tier.level && newBestLevel >= tier.level
  );
}

export function computeTrapMasteryBonuses(
  state: Pick<PersistentGameState, 'floors' | 'trapMasteryBestLevels'>
): AggregatedTrapMasteryBonuses {
  const bestLevels = computeTrapBestLevels(state);
  const totals: AggregatedTrapMasteryBonuses = {
    damageBonus: 0,
    goldBonus: 0,
    reloadSpeedBonus: 0,
    critChanceBonus: 0,
    goblinSpeedBonus: 0,
    statusDurationBonus: 0,
    synergyPowerBonus: 0,
    tapBonus: 0,
    frenzyChargeBonus: 0,
    unlockedCount: 0,
    totalCount: TOTAL_TRAP_MASTERY_MILESTONES,
  };

  for (const track of TRAP_MASTERY_TRACKS) {
    const level = bestLevels[track.trapId];
    for (const tier of track.tiers) {
      if (level >= tier.level) {
        totals.unlockedCount += 1;
        totals.damageBonus += tier.bonuses.damageBonus ?? 0;
        totals.goldBonus += tier.bonuses.goldBonus ?? 0;
        totals.reloadSpeedBonus += tier.bonuses.reloadSpeedBonus ?? 0;
        totals.critChanceBonus += tier.bonuses.critChanceBonus ?? 0;
        totals.goblinSpeedBonus += tier.bonuses.goblinSpeedBonus ?? 0;
        totals.statusDurationBonus += tier.bonuses.statusDurationBonus ?? 0;
        totals.synergyPowerBonus += tier.bonuses.synergyPowerBonus ?? 0;
        totals.tapBonus += tier.bonuses.tapBonus ?? 0;
        totals.frenzyChargeBonus += tier.bonuses.frenzyChargeBonus ?? 0;
      }
    }
  }

  return totals;
}
