import type { FloorState, TrapTypeId } from '../../types/elements';
import { TRAP_CATALOG, getTrapBuildCost } from './trapData';

export interface TrapBlueprintDef {
  id: string;
  name: string;
  shortLabel: string;
  synergyHint: string;
  slots: [TrapTypeId | null, TrapTypeId | null, TrapTypeId | null];
  accentColor: string;
}

export const BUILTIN_TRAP_BLUEPRINTS: TrapBlueprintDef[] = [
  {
    id: 'armor_shred',
    name: 'Armor Shred',
    shortLabel: 'Shred',
    synergyHint: 'Sawblade + Spike + Sawblade',
    slots: ['sawblade', 'spike_pit', 'sawblade'],
    accentColor: '#f87171',
  },
  {
    id: 'shatter_trio',
    name: 'Shatter Trio',
    shortLabel: 'Shatter',
    synergyHint: 'Frost + Spike + Boulder/Spike',
    slots: ['frost_rune', 'spike_pit', 'boulder_chute'],
    accentColor: '#38bdf8',
  },
  {
    id: 'overcharge_inferno',
    name: 'Overcharge',
    shortLabel: 'Overcharge',
    synergyHint: 'Flame + Lightning + Frost',
    slots: ['flame_brazier', 'lightning_coil', 'frost_rune'],
    accentColor: '#c084fc',
  },
];

export interface BlueprintApplyPlan {
  placements: { slotIndex: number; trapId: TrapTypeId; cost: number }[];
  totalCost: number;
  skippedLockedCount: number;
  skippedOccupiedCount: number;
  alreadyComplete: boolean;
}

/**
 * Computes which empty trap slots on a floor can be filled by a blueprint
 * given the unlocked floors count. If a blueprint slot's trap isn't unlocked yet,
 * it is skipped cleanly so early-game players can still apply partial presets.
 */
export function planBlueprintApply(
  floor: FloorState,
  slots: (TrapTypeId | null)[],
  unlockedFloorCount: number
): BlueprintApplyPlan {
  const placements: { slotIndex: number; trapId: TrapTypeId; cost: number }[] = [];
  let totalCost = 0;
  let skippedLockedCount = 0;
  let skippedOccupiedCount = 0;

  for (let i = 0; i < Math.min(3, floor.trapSlots.length); i++) {
    const desired = slots[i] ?? null;
    if (!desired) continue;
    const current = floor.trapSlots[i];
    if (current.trapId) {
      skippedOccupiedCount += 1;
      continue;
    }
    const def = TRAP_CATALOG[desired];
    if (!def) continue;
    if (def.unlockFloorIndex >= unlockedFloorCount) {
      skippedLockedCount += 1;
      continue;
    }
    const cost = getTrapBuildCost(def, floor.depthIndex);
    placements.push({ slotIndex: i, trapId: desired, cost });
    totalCost += cost;
  }

  const alreadyComplete = placements.length === 0 && skippedLockedCount === 0;
  return {
    placements,
    totalCost,
    skippedLockedCount,
    skippedOccupiedCount,
    alreadyComplete,
  };
}
