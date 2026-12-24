import type { PersistentGameState } from '../../types/game';
import { createInitialFloor } from '../../elements/floors/floorData';
import {
  computeTrapBestLevels,
  computeTrapMasteryBonuses,
} from '../../elements/traps/trapMastery';
import { getVaultMaxIntegrity, getWaveBlueprint } from '../waves/waveSystem';
import { GOLD_RUSH_MULTIPLIER } from '../spells/spellData';
import { PRESTIGE_GOLD_THRESHOLD, UNSPENT_GEM_BONUS } from './prestigeData';

export interface GlobalMultipliers {
  goldMultiplier: number;
  damageMultiplier: number;
  goblinUnionMultiplier: number;
  goblinSpeedMultiplier: number;
  relicCooldownMultiplier: number;
  tapMultiplier: number;
  unspentGemBonus: number;
  masteryCritBonus: number;
  statusDurationMultiplier: number;
  synergyPowerMultiplier: number;
  frenzyChargeMultiplier: number;
}

export function computePendingPrestigeGems(runGold: number, gildedBossLevel: number): number {
  if (runGold < PRESTIGE_GOLD_THRESHOLD) return 0;
  const raw = Math.floor(Math.sqrt(runGold / PRESTIGE_GOLD_THRESHOLD) * 2.2);
  const bonus = 1 + gildedBossLevel * 0.15;
  return Math.max(1, Math.floor(raw * bonus));
}

export function computeGlobalMultipliers(state: PersistentGameState): GlobalMultipliers {
  const mastery = computeTrapMasteryBonuses(state);
  const unspentGemBonus = 1 + state.vaultGems * UNSPENT_GEM_BONUS;
  const relicGold = 1 + (state.relics.greed_chalice ?? 0) * 0.18;
  const relicDmg = 1 + (state.relics.whetstone_of_spite ?? 0) * 0.15;
  const relicGoblinSpeed = 1 + (state.relics.goblin_whistle ?? 0) * 0.14;
  const baseRelicCooldown = Math.max(
    0.55,
    1 - (state.relics.clockwork_gear ?? 0) * 0.06
  );
  const relicCooldownMultiplier = Math.max(
    0.38,
    baseRelicCooldown / (1 + mastery.reloadSpeedBonus)
  );
  const relicTap = 1 + (state.relics.obsidian_idol ?? 0) * 0.25;

  const prestigeDmg = 1 + (state.prestigeUpgrades.obsidian_blueprints ?? 0) * 0.35;
  const goblinUnionMultiplier = 1 + (state.prestigeUpgrades.goblin_union ?? 0) * 0.25;
  const frenzyMult = state.frenzyRemaining > 0 ? 2 : 1;
  const goldRushMult = state.goldRushRemaining > 0 ? GOLD_RUSH_MULTIPLIER : 1;

  return {
    goldMultiplier:
      unspentGemBonus * relicGold * (1 + mastery.goldBonus) * frenzyMult * goldRushMult,
    damageMultiplier: unspentGemBonus * relicDmg * prestigeDmg * (1 + mastery.damageBonus),
    goblinUnionMultiplier,
    goblinSpeedMultiplier:
      relicGoblinSpeed *
      (1 + mastery.goblinSpeedBonus) *
      (state.frenzyRemaining > 0 ? 1.35 : 1),
    relicCooldownMultiplier,
    tapMultiplier: unspentGemBonus * relicTap * prestigeDmg * (1 + mastery.tapBonus),
    unspentGemBonus,
    masteryCritBonus: mastery.critChanceBonus,
    statusDurationMultiplier: 1 + mastery.statusDurationBonus,
    synergyPowerMultiplier: 1 + mastery.synergyPowerBonus,
    frenzyChargeMultiplier: 1 + mastery.frenzyChargeBonus,
  };
}

export function applyPrestigeRebirth(
  state: PersistentGameState,
  gemMultiplier = 1
): PersistentGameState {
  const baseGems = computePendingPrestigeGems(
    state.runGold,
    state.prestigeUpgrades.gilded_bosses ?? 0
  );
  if (baseGems <= 0) return state;

  const earnedGems = Math.max(baseGems, Math.round(baseGems * (gemMultiplier > 1 ? gemMultiplier : 1)));
  const startGold = 2000 + (state.prestigeUpgrades.starting_treasury ?? 0) * 500;
  const maxIntegrity = getVaultMaxIntegrity(1, 1, 0);
  const wave1 = getWaveBlueprint(1, 1);

  return {
    ...state,
    gold: startGold,
    runGold: 0,
    vaultGems: state.vaultGems + earnedGems,
    totalGemsEarned: state.totalGemsEarned + earnedGems,
    prestigeCount: state.prestigeCount + 1,
    waveNumber: 1,
    vaultIntegrity: maxIntegrity,
    vaultMaxIntegrity: maxIntegrity,
    vaultUpgradeLevel: 0,
    tapUpgradeLevel: 0,
    tapOverdriveRemaining: 0,
    runHeroesDefeated: 0,
    defenseStreak: 0,
    heroesUntilBoss: wave1.raiderCount,
    selectedFloorIndex: 0,
    floors: [createInitialFloor(0, true)],
    trapMasteryBestLevels: computeTrapBestLevels(state),
    frenzyCharge: 25,
    frenzyRemaining: 0,
    goldRushRemaining: 0,
    lastSavedAt: Date.now(),
  };
}
