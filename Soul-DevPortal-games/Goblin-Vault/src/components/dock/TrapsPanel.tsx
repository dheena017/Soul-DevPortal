import React, { useState } from 'react';
import { ArrowUp, Award, Lock, Plus, Trash2 } from 'lucide-react';
import type { FloorState, TrapTypeId } from '../../types/elements';
import type { PersistentGameState } from '../../types/game';
import {
  TRAP_CATALOG,
  TRAP_LIST,
  computeTrapCooldown,
  computeTrapDamage,
  computeTrapDps,
  getTrapBuildCost,
  getTrapUpgradeBaseCost,
} from '../../elements/traps/trapData';
import {
  TRAP_MASTERY_CATALOG,
  computeTrapBestLevels,
  computeTrapMasteryBonuses,
  getNextMasteryTierForTrap,
} from '../../elements/traps/trapMastery';
import {
  FLOOR_BIOMES,
  getBiomeReloadMultiplier,
  getBiomeTrapDamageMultiplier,
} from '../../elements/floors/floorData';
import { TrapIcon } from '../../elements/traps/TrapIcon';
import {
  getAlchemistStatusDurationMult,
  getFloorReloadMultiplier,
  getFloorTrapDamageMultiplier,
} from '../../characters/goblins/goblinData';
import { computeGlobalMultipliers } from '../../progression/prestige/prestigeLogic';
import { resolveBulkPurchase } from '../../utils/math';
import { formatCurrency, formatGold, formatNumber } from '../../utils/format';
import { TrapMasteryView } from './TrapMasteryView';

const TRAP_SLOT_LABELS: Record<TrapTypeId, string> = {
  spike_pit: 'Spike Pit',
  sawblade: 'Sawblade',
  frost_rune: 'Frost',
  flame_brazier: 'Brazier',
  lightning_coil: 'Coil',
  boulder_chute: 'Boulder',
};

type TrapsSubView = 'floor' | 'mastery';

interface TrapsPanelProps {
  state: PersistentGameState;
  floor: FloorState;
  selectedSlotIndex: number;
  pinControls?: boolean;
  onSelectSlot: (slotIndex: number) => void;
  onBuildTrap: (floorIndex: number, slotIndex: number, trapId: TrapTypeId) => void;
  onUpgradeTrap: (floorIndex: number, slotIndex: number) => void;
  onRemoveTrap: (floorIndex: number, slotIndex: number) => void;
}

export const TrapsPanel: React.FC<TrapsPanelProps> = ({
  state,
  floor,
  selectedSlotIndex,
  pinControls = false,
  onSelectSlot,
  onBuildTrap,
  onUpgradeTrap,
  onRemoveTrap,
}) => {
  const [subView, setSubView] = useState<TrapsSubView>('floor');

  const biome = FLOOR_BIOMES[floor.depthIndex] ?? FLOOR_BIOMES[0];
  const mults = computeGlobalMultipliers(state);
  const masteryBonuses = computeTrapMasteryBonuses(state);
  const trapBestLevels = computeTrapBestLevels(state);
  const floorReloadMult =
    getFloorReloadMultiplier(floor.goblins, mults.goblinUnionMultiplier) *
    getBiomeReloadMultiplier(biome);
  const floorTrapDmgMult = getFloorTrapDamageMultiplier(floor.goblins, mults.goblinUnionMultiplier);
  const alchStatusMult =
    getAlchemistStatusDurationMult(floor.goblins.alchemist ?? 0, mults.goblinUnionMultiplier) *
    mults.statusDurationMultiplier;
  const effectiveDamageMult = mults.damageMultiplier * floorTrapDmgMult;
  const slot = floor.trapSlots[selectedSlotIndex] ?? floor.trapSlots[0];
  const installedDef = slot.trapId ? TRAP_CATALOG[slot.trapId] : null;
  const highestUnlockedFloor = state.floors.length - 1;

  return (
    <div className={pinControls ? 'flex flex-col h-full min-h-0' : 'space-y-3.5'}>
      {/* Pinned Top Controls: Sub-view Switcher & Floor Trap Slots */}
      <div
        className={
          pinControls
            ? 'shrink-0 px-3.5 pt-3 pb-2.5 space-y-2.5 border-b border-[#3A332C]/80 bg-[#1D1A17]'
            : 'space-y-3'
        }
      >
        {/* Sub-view switcher: Floor Traps vs. Trap Mastery */}
        <div
          className="grid grid-cols-2 rounded-md border border-[#3A332C] bg-[#141210] p-0.5 gap-1"
          role="tablist"
          aria-label="Traps management view"
        >
          <button
            type="button"
            role="tab"
            aria-selected={subView === 'floor'}
            onClick={() => setSubView('floor')}
            className={`rounded py-1.5 px-2 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              subView === 'floor'
                ? 'bg-[#26221E] text-[#F5C768]'
                : 'text-[#A89F91] hover:text-[#F4EFE6]'
            }`}
          >
            Floor Traps
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={subView === 'mastery'}
            onClick={() => setSubView('mastery')}
            className={`inline-flex items-center justify-center gap-1.5 rounded py-1.5 px-2 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              subView === 'mastery'
                ? 'bg-[#26221E] text-[#F5C768]'
                : 'text-[#A89F91] hover:text-[#F4EFE6]'
            }`}
          >
            <Award className="h-3.5 w-3.5 shrink-0" />
            <span>Mastery</span>
            <span className="font-mono-nums text-[11px] text-[#2EA06B]">
              {masteryBonuses.unlockedCount}/{masteryBonuses.totalCount}
            </span>
          </button>
        </div>

        {/* 3 Trap Slot Selector pinned when viewing Floor Traps */}
        {subView === 'floor' && (
          <div>
            <div className="text-[11px] font-medium text-[#A89F91] mb-1.5">
              Trap Slots · Floor {floor.depthIndex + 1}
            </div>
            <div className="grid grid-cols-3 gap-2">
              {floor.trapSlots.map((s) => {
                const def = s.trapId ? TRAP_CATALOG[s.trapId] : null;
                const isSelected = s.slotIndex === selectedSlotIndex;
                return (
                  <button
                    key={s.slotIndex}
                    type="button"
                    onClick={() => onSelectSlot(s.slotIndex)}
                    className={`rounded-md border px-2.5 py-2 text-left transition-all cursor-pointer shadow-[inset_0_1px_0_rgba(245,199,104,0.08)] ${
                      isSelected
                        ? 'border-[#E5A93B] bg-[#29231D]'
                        : 'border-[#3A332C] bg-[#171412] hover:border-[#52473D]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[10px] font-mono-nums text-[#A89F91]">
                        S{s.slotIndex + 1}
                      </span>
                      {def ? (
                        <TrapIcon trapId={def.id} className="h-4.5 w-4.5" />
                      ) : (
                        <Plus className="h-3.5 w-3.5 text-[#A89F91]" />
                      )}
                    </div>
                    <div className="mt-1 text-xs font-semibold text-[#F4EFE6] truncate">
                      {def ? TRAP_SLOT_LABELS[def.id] : 'Empty'}
                    </div>
                    <div className="text-[10px] font-mono-nums text-[#E5A93B]">
                      {def ? `Lv.${s.level}` : 'Install'}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Scrollable Body */}
      <div
        className={
          pinControls
            ? 'flex-1 min-h-0 overflow-y-auto px-3.5 py-3 space-y-2.5'
            : 'space-y-3'
        }
      >
        {subView === 'mastery' ? (
          <TrapMasteryView state={state} />
        ) : installedDef ? (
            (() => {
              const baseUpgradeCost = getTrapUpgradeBaseCost(installedDef, floor.depthIndex);
              const plan = resolveBulkPurchase(
                baseUpgradeCost,
                installedDef.costGrowth,
                slot.level,
                state.gold,
                state.settings.buyMultiplier
              );
              const biomeDmgMult = getBiomeTrapDamageMultiplier(biome, installedDef.damageType);
              const currentDmg = computeTrapDamage(
                installedDef,
                slot.level,
                floor.depthIndex,
                effectiveDamageMult * biomeDmgMult
              );
              const nextDmg = computeTrapDamage(
                installedDef,
                slot.level + Math.max(1, plan.levelsToBuy),
                floor.depthIndex,
                effectiveDamageMult * biomeDmgMult
              );
              const currentCd = computeTrapCooldown(
                installedDef,
                slot.level,
                floorReloadMult,
                mults.relicCooldownMultiplier,
                state.frenzyRemaining > 0
              );
              const nextCd = computeTrapCooldown(
                installedDef,
                slot.level + Math.max(1, plan.levelsToBuy),
                floorReloadMult,
                mults.relicCooldownMultiplier,
                state.frenzyRemaining > 0
              );
              const currentDps = computeTrapDps(currentDmg, currentCd);
              const nextDps = computeTrapDps(nextDmg, nextCd);
              const roleSpec =
                installedDef.id === 'frost_rune'
                  ? `AoE · 38% Chill (${(3.4 * alchStatusMult).toFixed(1)}s)`
                  : installedDef.id === 'flame_brazier'
                    ? `AoE · Burn DoT (${(3.5 * alchStatusMult).toFixed(1)}s)`
                    : installedDef.id === 'lightning_coil'
                      ? 'Single · 100% Armor Pierce'
                      : installedDef.id === 'boulder_chute'
                        ? `AoE · ${(0.45 * mults.statusDurationMultiplier).toFixed(2)}s Stun`
                        : installedDef.aoe
                          ? 'AoE · Rapid Cleave'
                          : 'Single · Fast Snap';

              const trapBest = trapBestLevels[installedDef.id];
              const nextMastery = getNextMasteryTierForTrap(installedDef.id, trapBest);
              const unlockedTiers = TRAP_MASTERY_CATALOG[installedDef.id].tiers.filter(
                (t) => trapBest >= t.level
              ).length;
              const nextRatio = nextMastery
                ? Math.min(100, (trapBest / nextMastery.level) * 100)
                : 100;

              return (
                <div className="rounded-lg border border-[#3A332C] bg-[#26221E] p-4 space-y-3 shadow-[inset_0_1px_0_rgba(245,199,104,0.1)]">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="h-10 w-10 shrink-0 rounded-md border border-[#3A332C] bg-[#171412] flex items-center justify-center">
                        <TrapIcon trapId={installedDef.id} className="h-7 w-7" />
                      </div>
                      <div className="min-w-0">
                        <h3 className="font-display text-sm font-bold text-[#F4EFE6] truncate">
                          {installedDef.name}
                        </h3>
                        <p className="text-xs text-[#A89F91] mt-0.5">
                          Level {slot.level} · {installedDef.shortTag}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onRemoveTrap(floor.depthIndex, slot.slotIndex)}
                      title="Dismantle trap for 40% base refund"
                      className="inline-flex items-center gap-1 rounded border border-[#3A332C] px-2 py-1 text-[11px] text-[#A89F91] hover:border-[#D94A38]/60 hover:text-[#F87171] transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Trash2 className="h-3 w-3" />
                      Dismantle
                    </button>
                  </div>

                  <p className="text-xs text-[#D6CEC2] leading-relaxed">
                    {installedDef.description}
                  </p>

                  <div className="grid grid-cols-2 gap-3 border-t border-[#3A332C] pt-3 text-xs">
                    <div>
                      <div className="text-[#A89F91]">Damage / Hit</div>
                      <div className="mt-0.5 font-mono-nums font-semibold text-[#F4EFE6]">
                        {formatGold(currentDmg)}{' '}
                        <span className="text-[#2EA06B]">→ {formatGold(nextDmg)}</span>
                      </div>
                    </div>
                    <div>
                      <div className="text-[#A89F91]">Reload Time</div>
                      <div className="mt-0.5 font-mono-nums font-semibold text-[#F4EFE6]">
                        {currentCd.toFixed(2)}s{' '}
                        <span className="text-[#2EA06B]">→ {nextCd.toFixed(2)}s</span>
                      </div>
                    </div>
                    <div>
                      <div className="text-[#A89F91]">Sustained DPS</div>
                      <div className="mt-0.5 font-mono-nums font-semibold text-[#F5C768]">
                        {formatNumber(currentDps)}{' '}
                        <span className="text-[#2EA06B]">→ {formatNumber(nextDps)}</span>
                      </div>
                    </div>
                    <div>
                      <div className="text-[#A89F91]">Targeting & Role</div>
                      <div className="mt-0.5 font-semibold text-[#D6CEC2] truncate">
                        {roleSpec}
                      </div>
                    </div>
                  </div>

                  {/* Inline Trap Mastery Milestone Progress */}
                  <div className="border-t border-[#3A332C] pt-2.5 space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="text-[#A89F91]">
                        Mastery ·{' '}
                        <span className="font-mono-nums font-semibold text-[#F4EFE6]">
                          {unlockedTiers}/3
                        </span>
                        {nextMastery ? (
                          <span className="font-mono-nums">
                            {' '}
                            · Lv.{trapBest}/{nextMastery.level}
                          </span>
                        ) : (
                          <span className="text-[#2EA06B] font-semibold"> · Mastered</span>
                        )}
                      </span>
                      <button
                        type="button"
                        onClick={() => setSubView('mastery')}
                        className="text-[11px] font-semibold text-[#E5A93B] hover:text-[#F5C768] transition-colors cursor-pointer whitespace-nowrap"
                      >
                        View All
                      </button>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-[#141210] overflow-hidden border border-[#3A332C]/80">
                      <div
                        className="h-full transition-all duration-200"
                        style={{
                          width: `${nextRatio}%`,
                          backgroundColor: nextMastery ? '#E5A93B' : '#2EA06B',
                        }}
                      />
                    </div>
                    <div className="text-[11px] text-[#D6CEC2] truncate">
                      {nextMastery ? (
                        <>
                          Next Lv.{nextMastery.level}:{' '}
                          <span className="text-[#F5C768] font-medium">
                            {nextMastery.effectLabel}
                          </span>
                        </>
                      ) : (
                        <span className="text-[#2EA06B]">
                          All Lv.10, Lv.25, and Lv.50 global passives active.
                        </span>
                      )}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => onUpgradeTrap(floor.depthIndex, slot.slotIndex)}
                    disabled={!plan.canAfford}
                    className={`w-full inline-flex items-center justify-center gap-2 rounded-md px-4 py-2.5 text-xs font-bold transition-colors whitespace-nowrap ${
                      plan.canAfford
                        ? 'bg-[#2EA06B] text-[#141210] hover:bg-[#38B87C] cursor-pointer'
                        : 'border border-[#3A332C] bg-[#1D1A17] text-[#A89F91] cursor-not-allowed'
                    }`}
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                    Upgrade +{plan.levelsToBuy} ·{' '}
                    <span className="font-mono-nums">{formatCurrency(plan.totalCost)}</span>
                  </button>
                </div>
              );
            })()
          ) : (
            /* Empty Slot — Build Catalog with bespoke icons */
            <div className="space-y-2.5">
              <div className="text-xs font-medium text-[#A89F91]">
                Install Trap in Slot {slot.slotIndex + 1}
              </div>
              {TRAP_LIST.map((trap) => {
                const unlocked = highestUnlockedFloor >= trap.unlockFloorIndex;
                const buildCost = getTrapBuildCost(trap, floor.depthIndex);
                const canAfford = unlocked && state.gold >= buildCost;
                const dmgPreview = computeTrapDamage(
                  trap,
                  1,
                  floor.depthIndex,
                  effectiveDamageMult
                );
                const cdPreview = computeTrapCooldown(
                  trap,
                  1,
                  floorReloadMult,
                  mults.relicCooldownMultiplier,
                  state.frenzyRemaining > 0
                );
                const dpsPreview = computeTrapDps(dmgPreview, cdPreview);
                const trapBest = trapBestLevels[trap.id];
                const tiersUnlocked = TRAP_MASTERY_CATALOG[trap.id].tiers.filter(
                  (t) => trapBest >= t.level
                ).length;

                return (
                  <div
                    key={trap.id}
                    className="rounded-lg border border-[#3A332C] bg-[#26221E] p-2.5 space-y-2 shadow-[inset_0_1px_0_rgba(245,199,104,0.06)]"
                  >
                    {/* Header Row: Icon + Title/Tag + Action */}
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <div className="h-8 w-8 shrink-0 rounded-md border border-[#3A332C] bg-[#171412] flex items-center justify-center">
                          <TrapIcon trapId={trap.id} className="h-5 w-5" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-[#F4EFE6] leading-tight truncate">
                            {trap.name}
                          </div>
                          <div className="text-[10px] text-[#A89F91] mt-0.5 truncate">
                            {trap.shortTag}
                            {tiersUnlocked > 0 && (
                              <span className="text-[#2EA06B] font-mono-nums">
                                {' '}
                                · M{tiersUnlocked}/3
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      {unlocked ? (
                        <button
                          type="button"
                          onClick={() => onBuildTrap(floor.depthIndex, slot.slotIndex, trap.id)}
                          disabled={!canAfford}
                          className={`rounded-md px-2.5 py-1.5 text-[11px] font-bold transition-colors whitespace-nowrap shrink-0 ${
                            canAfford
                              ? 'bg-[#E5A93B] text-[#141210] hover:bg-[#F5C768] cursor-pointer'
                              : 'border border-[#3A332C] bg-[#1D1A17] text-[#A89F91] cursor-not-allowed'
                          }`}
                        >
                          Build · <span className="font-mono-nums">{formatCurrency(buildCost)}</span>
                        </button>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded border border-[#3A332C] bg-[#171412] px-2 py-1 text-[10px] text-[#A89F91] whitespace-nowrap shrink-0">
                          <Lock className="h-3 w-3" />
                          F{trap.unlockFloorIndex + 1}
                        </span>
                      )}
                    </div>

                    {/* Full-width Stats & Description */}
                    {unlocked ? (
                      <>
                        <div className="grid grid-cols-3 gap-1.5 rounded-md border border-[#3A332C]/80 bg-[#1B1815] px-2 py-1 text-center">
                          <div>
                            <div className="text-[9px] uppercase tracking-wider text-[#8F8679]">DMG</div>
                            <div className="font-mono-nums text-[11px] font-semibold text-[#F4EFE6]">
                              {formatGold(dmgPreview)}
                            </div>
                          </div>
                          <div className="border-x border-[#3A332C]/70">
                            <div className="text-[9px] uppercase tracking-wider text-[#8F8679]">Reload</div>
                            <div className="font-mono-nums text-[11px] font-semibold text-[#F4EFE6]">
                              {cdPreview.toFixed(2)}s
                            </div>
                          </div>
                          <div>
                            <div className="text-[9px] uppercase tracking-wider text-[#8F8679]">DPS</div>
                            <div className="font-mono-nums text-[11px] font-semibold text-[#F5C768]">
                              {formatNumber(dpsPreview)}
                            </div>
                          </div>
                        </div>
                        <p className="text-[11px] text-[#A89F91] leading-snug line-clamp-2">
                          {trap.description}
                        </p>
                      </>
                    ) : (
                      <p className="border-t border-[#3A332C]/80 pt-1.5 text-[11px] text-[#A89F91]">
                        Unlocks on Floor {trap.unlockFloorIndex + 1}.
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          )}
      </div>
    </div>
  );
};
