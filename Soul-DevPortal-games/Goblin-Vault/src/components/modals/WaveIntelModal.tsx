import React from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Crown,
  FastForward,
  Repeat,
  Flame,
  Gem,
  Shield,
  Swords,
  X,
} from 'lucide-react';
import type { HudSnapshot } from '../../types/game';
import {
  getUpcomingWaveForecast,
  getWaveBlueprint,
} from '../../progression/waves/waveSystem';
import { computeBossHp } from '../../characters/heroes/bossData';
import { HERO_ARCHETYPES } from '../../characters/heroes/heroData';
import { computeGlobalMultipliers } from '../../progression/prestige/prestigeLogic';
import { formatCurrency, formatGold, formatNumber } from '../../utils/format';

interface WaveIntelModalProps {
  snapshot: HudSnapshot;
  onSelectWave: (waveNumber: number) => void;
  onToggleAutoAdvance: () => void;
  onStartNextWaveNow: () => void;
  onClose: () => void;
}

function formatMultiplier(val: number): string {
  if (val >= 100) return formatNumber(val);
  if (val >= 10) return val.toFixed(1);
  return val.toFixed(2);
}

export const WaveIntelModal: React.FC<WaveIntelModalProps> = ({
  snapshot,
  onSelectWave,
  onToggleAutoAdvance,
  onStartNextWaveNow,
  onClose,
}) => {
  const { state } = snapshot;
  const mults = computeGlobalMultipliers(state);
  const current = getWaveBlueprint(state.waveNumber, state.floors.length);
  const forecast = getUpcomingWaveForecast(state.waveNumber, state.floors.length, 6);
  const bossHp = Math.round(
    computeBossHp(current.bossDef, state.waveNumber, state.floors.length) *
      current.modifier.hpMult
  );
  const clearGoldPreview = Math.round(current.clearGoldBonus * mults.goldMultiplier);
  const integrityPct = Math.max(
    0,
    Math.min(100, (state.vaultIntegrity / Math.max(1, state.vaultMaxIntegrity)) * 100)
  );

  const canStepBack = state.waveNumber > 1;
  const canStepForward = state.waveNumber < state.highestWaveReached;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
      <div className="w-full max-w-2xl max-h-[88vh] flex flex-col rounded-lg border border-[#3A332C] bg-[#1D1A17] shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-[#3A332C] bg-[#171412] px-5 py-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="h-9 w-9 shrink-0 rounded-md border border-[#E5A93B]/45 bg-[#26221E] flex items-center justify-center">
              <Swords className="h-4 w-4 text-[#F5C768]" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-base font-bold text-[#F4EFE6] truncate">
                Wave Command &amp; Siege Forecast
              </h2>
              <p className="text-xs text-[#A89F91]">
                Highest Reached: <strong className="font-mono-nums text-[#F5C768]">Wave {state.highestWaveReached}</strong>
                {' · '}
                Cleared: <strong className="font-mono-nums text-[#F4EFE6]">{state.wavesClearedTotal}</strong>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Wave Command"
            className="rounded-md border border-[#3A332C] bg-[#26221E] p-1.5 text-[#A89F91] hover:text-[#F4EFE6] transition-colors cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Vault Integrity Status */}
          <div className="rounded-lg border border-[#3A332C] bg-[#171412] p-4 flex flex-col justify-between gap-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="inline-flex items-center gap-1.5 font-semibold text-[#F4EFE6]">
                  <Shield className="h-4 w-4 text-[#2EA06B]" />
                  Vault Integrity
                </span>
                <span className="font-mono-nums font-bold text-[#F4EFE6]">
                  {state.vaultIntegrity} / {state.vaultMaxIntegrity} HP
                </span>
              </div>

              <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#141210] border border-[#2B2621]">
                <div
                  className="h-full transition-all duration-200"
                  style={{
                    width: `${integrityPct}%`,
                    backgroundColor:
                      integrityPct <= 30
                        ? '#EF4444'
                        : integrityPct <= 60
                          ? '#F59E0B'
                          : '#2EA06B',
                  }}
                />
              </div>

              <p className="text-[11px] text-[#A89F91] leading-snug">
                Raiders deal <strong className="text-[#F4EFE6]">1 HP</strong> on breach, Elites{' '}
                <strong className="text-[#F5C768]">2 HP</strong>, Bosses{' '}
                <strong className="text-[#F87171]">3 HP</strong>. Clearing a wave restores{' '}
                <strong className="text-[#2EA06B]">+2 HP</strong>; advancing waves and excavating
                reaching a new wave adds <strong className="text-[#F5C768]">+2 Max HP</strong>, and excavating a floor
                repairs <strong className="text-[#2EA06B]">+3 HP</strong>. If the vault falls, your goblins
                retreat 3 waves and lose 25% of their gold, but keep every floor, trap and upgrade.
              </p>
            </div>

            {/* Wave Controls */}
            <div className="rounded-lg border border-[#3A332C] bg-[#171412] p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#F4EFE6]">Wave Controls</span>
                <span className="text-[11px] text-[#A89F91]">
                  {state.autoAdvanceWave
                    ? 'Auto-Advance: moves to the next wave after each boss'
                    : 'Farm Mode: repeats this wave for safe gold'}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={!canStepBack}
                  onClick={() => onSelectWave(state.waveNumber - 1)}
                  className="inline-flex items-center gap-1 rounded-md border border-[#3A332C] bg-[#26221E] px-2.5 py-1.5 text-xs font-semibold text-[#F4EFE6] hover:border-[#E5A93B]/60 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                  Wave {Math.max(1, state.waveNumber - 1)}
                </button>
                <span className="font-mono-nums text-sm font-bold text-[#F5C768] px-1">
                  W{state.waveNumber}
                </span>
                <button
                  type="button"
                  disabled={!canStepForward}
                  onClick={() => onSelectWave(state.waveNumber + 1)}
                  className="inline-flex items-center gap-1 rounded-md border border-[#3A332C] bg-[#26221E] px-2.5 py-1.5 text-xs font-semibold text-[#F4EFE6] hover:border-[#E5A93B]/60 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                >
                  Wave {state.waveNumber + 1}
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
                {canStepForward && (
                  <button
                    type="button"
                    onClick={() => onSelectWave(state.highestWaveReached)}
                    className="inline-flex items-center gap-1 rounded-md border border-[#3A332C] bg-[#26221E] px-2.5 py-1.5 text-xs font-semibold text-[#F5C768] hover:border-[#E5A93B]/60 cursor-pointer"
                  >
                    <FastForward className="h-3.5 w-3.5" />
                    Frontier (W{state.highestWaveReached})
                  </button>
                )}
                <div className="flex-1" />
                <button
                  type="button"
                  onClick={onToggleAutoAdvance}
                  aria-pressed={!state.autoAdvanceWave}
                  className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                    state.autoAdvanceWave
                      ? 'border-[#3A332C] bg-[#26221E] text-[#D6CEC2] hover:border-[#E5A93B]/60'
                      : 'border-[#E5A93B]/70 bg-[#E5A93B]/15 text-[#F5C768]'
                  }`}
                >
                  <Repeat className="h-3.5 w-3.5" />
                  {state.autoAdvanceWave ? 'Auto-Advance' : 'Farm Mode'}
                </button>
                {snapshot.waveStatus.phase === 'INTERMISSION' && (
                  <button
                    type="button"
                    onClick={onStartNextWaveNow}
                    className="inline-flex items-center gap-1 rounded-md bg-[#2EA06B] px-2.5 py-1.5 text-xs font-bold text-[#141210] hover:bg-[#38B87C] cursor-pointer"
                  >
                    <FastForward className="h-3.5 w-3.5" />
                    {state.autoAdvanceWave ? 'Start Next Wave' : 'Repeat Now'}
                  </button>
                )}
              </div>
            </div>

            {/* Current Wave Tactical Blueprint */}
          <div className="rounded-lg border border-[#3A332C] bg-[#26221E] p-4 space-y-3.5">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-display text-sm font-bold text-[#F4EFE6]">
                    Wave {current.waveNumber}: {current.modifier.name}
                  </span>
                  <span
                    className="font-mono-nums text-xs font-bold"
                    style={{ color: current.modifier.accentColor }}
                  >
                    {formatMultiplier(current.hpMultiplier)}x HP
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-[#D6CEC2]">{current.modifier.description}</p>
              </div>
              <div className="text-right text-xs font-mono-nums">
                <div className="text-[#A89F91]">Wave Clear Bounty</div>
                <div className="font-bold text-[#F5C768]">
                  +{formatCurrency(clearGoldPreview)}
                  {current.clearGemBonus > 0 && (
                    <span className="ml-1.5 text-[#C084FC]">+{current.clearGemBonus} Gems</span>
                  )}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 border-t border-[#3A332C] pt-3 text-xs">
              <div>
                <div className="text-[#A89F91]">Raider Squad</div>
                <div className="mt-0.5 font-mono-nums font-bold text-[#F4EFE6]">
                  {current.raiderCount} Heroes + Boss
                </div>
              </div>
              <div>
                <div className="text-[#A89F91]">Armor / Speed</div>
                <div className="mt-0.5 font-mono-nums font-bold text-[#F4EFE6]">
                  +{Math.round(current.armorBonus * 100)}% / {current.speedMultiplier.toFixed(2)}x
                </div>
              </div>
              <div>
                <div className="text-[#A89F91]">Veteran Elites</div>
                <div className="mt-0.5 font-mono-nums font-bold text-[#F5C768]">
                  {Math.round(current.eliteChance * 100)}% Chance
                </div>
              </div>
              <div>
                <div className="text-[#A89F91]">Wave Boss</div>
                <div className="mt-0.5 font-semibold text-[#F87171] truncate">
                  {current.bossDef.name} ({formatGold(bossHp)} HP)
                </div>
              </div>
            </div>

            <div className="border-t border-[#3A332C] pt-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#A89F91]">
              <div>
                Invader Roster:{' '}
                <span className="text-[#D6CEC2]">
                  {current.eligibleHeroIds.map((id) => HERO_ARCHETYPES[id].name).join(' · ')}
                </span>
              </div>
              <div className="text-[#2EA06B] font-semibold">
                Zero-Breach Clear: +25% Perfect Bonus
              </div>
            </div>
          </div>

          {/* Upcoming 6-Wave Escalation Roadmap */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-xs font-semibold text-[#F4EFE6] inline-flex items-center gap-1.5">
                <Flame className="h-3.5 w-3.5 text-[#E5A93B]" />
                Upcoming Wave Escalation
              </h3>
              <span className="text-[11px] text-[#A89F91]">
                +38% Hero HP &amp; +57% Boss HP/wave · +50% Tier Surge every 5 waves
              </span>
            </div>

            <div className="rounded-lg border border-[#3A332C] overflow-hidden">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#171412] text-[11px] text-[#A89F91] border-b border-[#3A332C]">
                  <tr>
                    <th className="px-3 py-2 font-semibold">Wave</th>
                    <th className="px-3 py-2 font-semibold">Modifier</th>
                    <th className="px-3 py-2 font-semibold text-right">Enemy HP</th>
                    <th className="px-3 py-2 font-semibold">Wave Boss</th>
                    <th className="px-3 py-2 font-semibold text-right">Clear Bounty</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#2B2621]">
                  {forecast.map((w) => {
                    const isCurrent = w.waveNumber === state.waveNumber;
                    const bountyGp = Math.round(w.clearGoldBonus * mults.goldMultiplier);
                    return (
                      <tr
                        key={w.waveNumber}
                        className={
                          isCurrent
                            ? 'bg-[#2A231B]'
                            : w.isMilestoneWave
                              ? 'bg-[#261816]/70'
                              : 'bg-[#1D1A17]'
                        }
                      >
                        <td className="px-3 py-2 font-mono-nums font-bold text-[#F4EFE6] whitespace-nowrap">
                          W{w.waveNumber}
                          {isCurrent && (
                            <span className="ml-1.5 text-[10px] font-semibold text-[#F5C768]">
                              NOW
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-2 whitespace-nowrap">
                          <span
                            className="font-semibold"
                            style={{ color: w.modifier.accentColor }}
                          >
                            {w.modifier.name}
                          </span>
                        </td>
                        <td className="px-3 py-2 text-right font-mono-nums font-semibold text-[#F87171] whitespace-nowrap">
                          {formatMultiplier(w.hpMultiplier)}x
                        </td>
                        <td className="px-3 py-2 text-[#D6CEC2] truncate max-w-[160px]">
                          <span className="inline-flex items-center gap-1">
                            {w.isMilestoneWave && (
                              <Crown className="h-3 w-3 text-[#F5C768] shrink-0" />
                            )}
                            {w.bossDef.name}
                          </span>
                        </td>
                        <td className="px-3 py-2 text-right font-mono-nums whitespace-nowrap">
                          <span className="text-[#F5C768]">{formatCurrency(bountyGp)}</span>
                          {w.clearGemBonus > 0 && (
                            <span className="ml-1.5 inline-flex items-center gap-0.5 text-[#C084FC] font-bold">
                              +{w.clearGemBonus}
                              <Gem className="h-3 w-3" />
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
