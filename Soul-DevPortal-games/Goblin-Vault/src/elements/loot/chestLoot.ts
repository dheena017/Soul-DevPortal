import type { BossChestDrop } from '../../types/elements';
import type { ChestRewardSummary, RelicId } from '../../types/progression';
import { RELIC_LIST } from './relicData';

/**
 * Generates rewards when the player opens a dropped Boss Treasure Chest.
 * Guarantees gold + vault gems and rolls a permanent Relic rank-up.
 */
export function rollBossChestReward(
  chest: BossChestDrop,
  currentRelics: Record<RelicId, number>,
  bossLuckLevel: number
): ChestRewardSummary {
  const luckMult = 1.5 + bossLuckLevel * 0.4;
  const goldAwarded = Math.round(chest.goldBonus * 0.45 * luckMult);
  const gemsAwarded = Math.max(3, Math.round(chest.gemBonus * (1.2 + bossLuckLevel * 0.3)));

  // High chance (75% + luck) to grant a permanent Relic rank-up; always favors lowest-rank relics slightly
  const relicChance = Math.min(1, 0.78 + bossLuckLevel * 0.08);
  let relicId: RelicId | null = null;
  let relicNewRank = 0;

  if (Math.random() <= relicChance) {
    const sorted = [...RELIC_LIST].sort(
      (a, b) => (currentRelics[a.id] ?? 0) - (currentRelics[b.id] ?? 0)
    );
    const pool = sorted.slice(0, 3);
    const picked = pool[Math.floor(Math.random() * pool.length)];
    relicId = picked.id;
    relicNewRank = (currentRelics[relicId] ?? 0) + 1;
  }

  return {
    bossName: chest.bossName,
    waveNumber: chest.waveNumber,
    goldAwarded,
    gemsAwarded,
    relicId,
    relicNewRank,
  };
}
