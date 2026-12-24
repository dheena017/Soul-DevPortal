import React from 'react';
import { Award, Check, Lock } from 'lucide-react';
import type { PersistentGameState } from '../../types/game';
import { TRAP_CATALOG } from '../../elements/traps/trapData';
import {
  TRAP_MASTERY_LEVELS,
  TRAP_MASTERY_TRACKS,
  computeTrapBestLevels,
  computeTrapMasteryBonuses,
} from '../../elements/traps/trapMastery';
import { TrapIcon } from '../../elements/traps/TrapIcon';

interface TrapMasteryViewProps {
  state: PersistentGameState;
}

function computeTrackFillPercent(bestLevel: number): number {
  if (bestLevel <= 0) return 0;
  if (bestLevel <= 10) return (bestLevel / 10) * 33.33;
  if (bestLevel <= 25) return 33.33 + ((bestLevel - 10) / 15) * 33.33;
  if (bestLevel <= 50) return 66.66 + ((bestLevel - 25) / 25) * 33.34;
  return 100;
}

export const TrapMasteryView: React.FC<TrapMasteryViewProps> = ({ state }) => {
  const bestLevels = computeTrapBestLevels(state);
  const bonuses = computeTrapMasteryBonuses(state);
  const highestUnlockedFloor = state.floors.length - 1;

  const activeStats: { label: string; value: string; accent?: string }[] = [];
  if (bonuses.damageBonus > 0) {
    activeStats.push({
      label: 'Trap Damage',
      value: `+${Math.round(bonuses.damageBonus * 100)}%`,
      accent: '#F5C768',
    });
  }
  if (bonuses.goldBonus > 0) {
    activeStats.push({
      label: 'Gold Yield',
      value: `+${Math.round(bonuses.goldBonus * 100)}%`,
      accent: '#F5C768',
    });
  }
  if (bonuses.reloadSpeedBonus > 0) {
    activeStats.push({
      label: 'Reload Speed',
      value: `+${Math.round(bonuses.reloadSpeedBonus * 100)}%`,
      accent: '#38BDF8',
    });
  }
  if (bonuses.critChanceBonus > 0) {
    activeStats.push({
      label: 'Trap Crit Chance',
      value: `+${Math.round(bonuses.critChanceBonus * 100)}%`,
      accent: '#F87171',
    });
  }
  if (bonuses.goblinSpeedBonus > 0) {
    activeStats.push({
      label: 'Goblin Speed',
      value: `+${Math.round(bonuses.goblinSpeedBonus * 100)}%`,
      accent: '#4ADE80',
    });
  }
  if (bonuses.statusDurationBonus > 0) {
    activeStats.push({
      label: 'Status Duration',
      value: `+${Math.round(bonuses.statusDurationBonus * 100)}%`,
      accent: '#7DD3FC',
    });
  }
  if (bonuses.synergyPowerBonus > 0) {
    activeStats.push({
      label: 'Synergy Power',
      value: `+${Math.round(bonuses.synergyPowerBonus * 100)}%`,
      accent: '#C084FC',
    });
  }
  if (bonuses.tapBonus > 0 || bonuses.frenzyChargeBonus > 0) {
    activeStats.push({
      label: 'Tap & Frenzy',
      value: `+${Math.round(Math.max(bonuses.tapBonus, bonuses.frenzyChargeBonus) * 100)}%`,
      accent: '#FB923C',
    });
  }

  return (
    <div className="space-y-3.5">
      {/* Active Global Passives Summary */}
      <div className="rounded-md border border-[#3A332C] bg-[#171412] p-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-[#F4EFE6]">
            <Award className="h-3.5 w-3.5 text-[#E5A93B]" />
            Global Mastery Passives
          </div>
          <span className="font-mono-nums text-[11px] font-semibold text-[#F5C768] whitespace-nowrap">
            {bonuses.unlockedCount} / {bonuses.totalCount} Unlocked
          </span>
        </div>
        <p className="mt-1 text-[11px] text-[#A89F91] leading-snug">
          Reach Level 10, 25, or 50 on any trap to permanently empower every floor—kept across Prestige Rebirths.
        </p>

        {activeStats.length > 0 ? (
          <div className="mt-2.5 grid grid-cols-2 gap-x-3 gap-y-1.5 border-t border-[#3A332C] pt-2.5">
            {activeStats.map((stat) => (
              <div key={stat.label} className="flex items-baseline justify-between gap-2 text-[11px]">
                <span className="text-[#A89F91] truncate">{stat.label}</span>
                <span
                  className="font-mono-nums font-bold shrink-0"
                  style={{ color: stat.accent ?? '#F4EFE6' }}
                >
                  {stat.value}
                </span>
              </div>
            ))}
          </div>
        ) : (
          <div className="mt-2.5 border-t border-[#3A332C] pt-2 text-[11px] text-[#A89F91]">
            No global mastery bonuses unlocked yet. Upgrade your first trap to{' '}
            <span className="font-mono-nums font-semibold text-[#F4EFE6]">Lv.10</span> to activate its first tier.
          </div>
        )}
      </div>

      {/* Per-Trap Mastery Tracks */}
      <div className="space-y-3">
        {TRAP_MASTERY_TRACKS.map((track) => {
          const def = TRAP_CATALOG[track.trapId];
          const bestLevel = bestLevels[track.trapId];
          const unlockedForTrap = track.tiers.filter((t) => bestLevel >= t.level).length;
          const isTrapFloorUnlocked = highestUnlockedFloor >= def.unlockFloorIndex;
          const fillPct = computeTrackFillPercent(bestLevel);

          return (
            <div
              key={track.trapId}
              className="rounded-md border border-[#3A332C] bg-[#26221E] p-3 shadow-[inset_0_1px_0_rgba(245,199,104,0.06)]"
            >
              {/* Trap Header */}
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="h-9 w-9 shrink-0 rounded border border-[#3A332C] bg-[#171412] flex items-center justify-center">
                    <TrapIcon trapId={def.id} className="h-6 w-6" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-[#F4EFE6] truncate">
                      {def.name}
                    </div>
                    <div className="text-[11px] text-[#A89F91] truncate">
                      {track.discipline}
                      {!isTrapFloorUnlocked && (
                        <span> · Unlocks Floor {def.unlockFloorIndex + 1}</span>
                      )}
                    </div>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="font-mono-nums text-xs font-bold text-[#F5C768]">
                    Best Lv.{bestLevel}
                  </div>
                  <div className="font-mono-nums text-[10px] text-[#A89F91]">
                    {unlockedForTrap}/3 Active
                  </div>
                </div>
              </div>

              {/* 3-Checkpoint Progress Bar (Lv.10 / Lv.25 / Lv.50) */}
              <div className="mt-2.5">
                <div className="relative h-1.5 w-full rounded-full bg-[#141210] overflow-hidden border border-[#3A332C]/80">
                  <div
                    className="h-full transition-all duration-200"
                    style={{
                      width: `${fillPct}%`,
                      backgroundColor: unlockedForTrap === 3 ? '#2EA06B' : def.accentColor,
                    }}
                  />
                </div>
                <div className="mt-1 grid grid-cols-3 text-[10px] font-mono-nums">
                  {TRAP_MASTERY_LEVELS.map((milestone, idx) => {
                    const reached = bestLevel >= milestone;
                    const alignClass =
                      idx === 0 ? 'text-left' : idx === 1 ? 'text-center' : 'text-right';
                    return (
                      <span
                        key={milestone}
                        className={`${alignClass} ${
                          reached ? 'text-[#2EA06B] font-semibold' : 'text-[#A89F91]'
                        }`}
                      >
                        Lv.{milestone}
                      </span>
                    );
                  })}
                </div>
              </div>

              {/* Milestone Tiers List */}
              <div className="mt-2.5 divide-y divide-[#3A332C]/70 border-t border-[#3A332C]/70">
                {track.tiers.map((tier) => {
                  const unlocked = bestLevel >= tier.level;
                  return (
                    <div
                      key={tier.level}
                      className="py-2 first:pt-2 last:pb-0 flex items-start justify-between gap-2"
                    >
                      <div className="flex items-start gap-2 min-w-0">
                        <span
                          className={`mt-0.5 shrink-0 ${
                            unlocked ? 'text-[#2EA06B]' : 'text-[#6B6258]'
                          }`}
                          aria-hidden="true"
                        >
                          {unlocked ? (
                            <Check className="h-3.5 w-3.5" />
                          ) : (
                            <Lock className="h-3 w-3" />
                          )}
                        </span>
                        <div className="min-w-0">
                          <div className="flex items-baseline gap-1.5 flex-wrap">
                            <span
                              className={`font-mono-nums text-[11px] font-bold ${
                                unlocked ? 'text-[#F5C768]' : 'text-[#A89F91]'
                              }`}
                            >
                              Lv.{tier.level}
                            </span>
                            <span
                              className={`text-[11px] font-semibold ${
                                unlocked ? 'text-[#F4EFE6]' : 'text-[#A89F91]'
                              }`}
                            >
                              {tier.title}
                            </span>
                          </div>
                          <div
                            className={`text-[11px] mt-0.5 leading-snug ${
                              unlocked ? 'text-[#D6CEC2]' : 'text-[#8C8377]'
                            }`}
                          >
                            {tier.effectLabel}
                          </div>
                        </div>
                      </div>
                      <span
                        className={`text-[10px] font-mono-nums font-semibold shrink-0 whitespace-nowrap mt-0.5 ${
                          unlocked ? 'text-[#2EA06B]' : 'text-[#78716C]'
                        }`}
                      >
                        {unlocked ? 'Active' : `${bestLevel}/${tier.level}`}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
