import React, { useState } from 'react';
import {
  CheckCircle2,
  Crosshair,
  FastForward,
  PackageOpen,
  PlayCircle,
  Repeat,
  Shield,
  ShieldAlert,
  Swords,
} from 'lucide-react';
import type { HudSnapshot } from '../../types/game';
import { getWaveBlueprint } from '../../progression/waves/waveSystem';
import { computeTapPower, getDefenseStreakBonus } from '../../engine/simulation';
import { GAME_ASSETS } from '../../assets/assetPaths';
import { formatCurrency, formatGold, formatNumber } from '../../utils/format';

interface DungeonHeaderBarProps {
  snapshot: HudSnapshot;
  onOpenWaveIntel: () => void;
  onOpenVaultTab?: () => void;
  onToggleAutoAdvance: () => void;
  onStartNextWaveNow: () => void;
  onWatchAdRepairVault?: () => void;
  adBusy?: boolean;
}

/**
 * Fixed-height (64px) top combat banner above the dungeon canvas.
 * Active wave, Boss Encounter, and Wave Clear Intermission states all share the exact
 * same dimensions and 2-row structure so phase transitions never cause a layout shift.
 */
export const DungeonHeaderBar: React.FC<DungeonHeaderBarProps> = ({
  snapshot,
  onOpenWaveIntel,
  onOpenVaultTab,
  onToggleAutoAdvance,
  onStartNextWaveNow,
  onWatchAdRepairVault,
  adBusy = false,
}) => {
  const [bossImgErr, setBossImgErr] = useState(false);
  const [foremanImgErr, setForemanImgErr] = useState(false);

  const { state, activeBoss, waveStatus, unopenedChestCount } = snapshot;
  const tapPower = computeTapPower(state);
  const streakBonusPct = Math.round(getDefenseStreakBonus(state.defenseStreak) * 100);
  const blueprint = getWaveBlueprint(state.waveNumber, state.floors.length);
  const waveHpText =
    blueprint.hpMultiplier >= 100
      ? formatNumber(blueprint.hpMultiplier)
      : blueprint.hpMultiplier >= 10
        ? blueprint.hpMultiplier.toFixed(1)
        : blueprint.hpMultiplier.toFixed(2);

  const isBoss = Boolean(activeBoss);
  const isIntermission = !isBoss && waveStatus.phase === 'INTERMISSION';
  const bossHpPct = activeBoss
    ? Math.max(0, Math.min(100, (activeBoss.hp / activeBoss.maxHp) * 100))
    : 0;
  const bossEnraged = isBoss && bossHpPct > 0 && bossHpPct < 35;

  const totalRaiders = Math.max(1, waveStatus.totalRaiders);
  const waveProgressPct = Math.max(
    0,
    Math.min(100, (waveStatus.defeatedRaiders / totalRaiders) * 100)
  );
  const intermissionPct = Math.max(
    0,
    Math.min(100, ((3.5 - waveStatus.intermissionRemaining) / 3.5) * 100)
  );
  const integrityLow =
    state.vaultIntegrity <= Math.max(2, Math.floor(state.vaultMaxIntegrity * 0.3));

  return (
    <div
      className={`mb-2.5 sm:mb-3 h-14 sm:h-16 shrink-0 flex items-center gap-2.5 sm:gap-3.5 rounded-lg border px-2.5 sm:px-4 transition-colors duration-200 overflow-hidden ${
        isBoss
          ? 'border-[#D94A38]/70 bg-[#261816] shadow-[inset_0_1px_0_rgba(248,113,113,0.14)]'
          : isIntermission
            ? 'border-[#2EA06B]/70 bg-[#15241D] shadow-[inset_0_1px_0_rgba(46,160,107,0.16)]'
            : 'border-[#3A332C] bg-[#1D1A17] shadow-[inset_0_1px_0_rgba(245,199,104,0.08)]'
      }`}
    >
      {/* Fixed Portrait Slot */}
      <div
        className={`h-9 w-9 sm:h-10 sm:w-10 shrink-0 overflow-hidden rounded-md border bg-[#141210] flex items-center justify-center ${
          isBoss
            ? 'border-[#D94A38]/70'
            : isIntermission
              ? 'border-[#2EA06B]/70'
              : 'border-[#3A332C]'
        }`}
      >
        {isBoss ? (
          !bossImgErr ? (
            <img
              src={GAME_ASSETS.bossPaladin}
              alt={activeBoss!.name}
              referrerPolicy="no-referrer"
              onError={() => setBossImgErr(true)}
              className="h-full w-full object-cover"
            />
          ) : (
            <ShieldAlert className="h-5 w-5 text-[#D94A38]" />
          )
        ) : isIntermission ? (
          <CheckCircle2 className="h-5 w-5 text-[#2EA06B]" />
        ) : !foremanImgErr ? (
          <img
            src={GAME_ASSETS.goblinForeman}
            alt="Goblin Foreman"
            referrerPolicy="no-referrer"
            onError={() => setForemanImgErr(true)}
            className="h-full w-full object-cover"
          />
        ) : (
          <Swords className="h-5 w-5 text-[#E5A93B]" />
        )}
      </div>

      {/* Fixed 2-Row Telemetry + Bar Area */}
      <div className="min-w-0 flex-1 flex flex-col justify-center gap-1.5">
        {isBoss && activeBoss ? (
          <>
            <div className="flex items-baseline justify-between gap-3">
              <div className="flex items-baseline gap-2 min-w-0">
                <span className="font-display text-sm font-bold text-[#F5C768] truncate">
                  {activeBoss.name}
                </span>
                <span className="text-xs text-[#D6CEC2] truncate hidden sm:inline">
                  Wave {state.waveNumber} · {activeBoss.title} · Floor {activeBoss.floorIndex + 1}
                </span>
                {bossEnraged && (
                  <span className="font-mono-nums text-[11px] font-bold text-[#F87171] whitespace-nowrap shrink-0">
                    ENRAGED
                  </span>
                )}
              </div>
              <span className="font-mono-nums text-xs font-semibold text-[#F4EFE6] whitespace-nowrap shrink-0">
                HP: {formatGold(activeBoss.hp)} / {formatGold(activeBoss.maxHp)}
              </span>
            </div>

            <div className="h-2 w-full overflow-hidden rounded-full bg-[#141210]">
              <div
                className={`h-full transition-all duration-100 ${
                  bossEnraged ? 'bg-[#EF4444]' : 'bg-[#D94A38]'
                }`}
                style={{ width: `${bossHpPct}%` }}
              />
            </div>
          </>
        ) : isIntermission ? (
          <>
            <div className="flex items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2 min-w-0">
                <span className="font-display font-bold text-[#4ADE80] whitespace-nowrap shrink-0">
                  Wave {waveStatus.lastWaveClear?.waveCleared ?? state.waveNumber} Cleared!
                </span>
                {waveStatus.lastWaveClear && (
                  <span className="font-mono-nums text-[#F5C768] truncate">
                    +{formatCurrency(waveStatus.lastWaveClear.goldBonus)}
                    {waveStatus.lastWaveClear.gemBonus > 0
                      ? ` · +${waveStatus.lastWaveClear.gemBonus} Gems`
                      : ''}
                    {waveStatus.lastWaveClear.perfectDefense ? ' · Perfect!' : ''}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <span className="hidden sm:inline font-mono-nums text-[11px] text-[#A89F91] whitespace-nowrap">
                  {state.autoAdvanceWave
                    ? `Wave ${state.waveNumber + 1}`
                    : `Repeat W${state.waveNumber}`}{' '}
                  in {Math.ceil(waveStatus.intermissionRemaining)}s
                </span>
                <button
                  type="button"
                  onClick={onStartNextWaveNow}
                  className="inline-flex items-center gap-1 rounded bg-[#2EA06B] px-2.5 py-0.5 text-[11px] font-bold text-[#141210] hover:bg-[#38B87C] transition-colors cursor-pointer whitespace-nowrap"
                >
                  <FastForward className="h-3 w-3" />
                  {state.autoAdvanceWave ? `Start W${state.waveNumber + 1}` : 'Repeat Now'}
                </button>
              </div>
            </div>

            <div className="h-2 w-full overflow-hidden rounded-full bg-[#141210]">
              <div
                className="h-full bg-[#2EA06B] transition-all duration-100"
                style={{ width: `${intermissionPct}%` }}
              />
            </div>
          </>
        ) : (
          <>
            <div className="flex items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 min-w-0 text-[#A89F91]">
                <button
                  type="button"
                  onClick={onOpenWaveIntel}
                  className="font-mono-nums font-semibold text-[#F4EFE6] hover:text-[#F5C768] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  title={`${blueprint.tierName} · ${blueprint.modifier.name}: ${blueprint.modifier.description} — Click for Wave Command`}
                >
                  W{state.waveNumber}{' '}
                  <span style={{ color: blueprint.modifier.accentColor }}>
                    {blueprint.modifier.shortLabel}
                  </span>{' '}
                  <span className="text-[#F87171]">({waveHpText}x)</span>
                </button>
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={onOpenVaultTab}
                  className={`inline-flex items-center gap-1 font-mono-nums font-semibold hover:underline whitespace-nowrap shrink-0 cursor-pointer ${
                    integrityLow ? 'text-[#F87171]' : 'text-[#2EA06B]'
                  }`}
                  title="Vault Integrity HP — Click to upgrade Vault Fortification"
                >
                  <Shield className="h-3.5 w-3.5" />
                  {state.vaultIntegrity}/{state.vaultMaxIntegrity}
                </button>
                <span className="hidden sm:inline" aria-hidden="true">
                  ·
                </span>
                <button
                  type="button"
                  onClick={onOpenVaultTab}
                  className="hidden sm:inline-flex items-center gap-1 text-[#F4EFE6] font-semibold hover:text-[#F5C768] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  title="Manual Tap Strike Power — Click to upgrade Tap Strike"
                >
                  <Crosshair className="h-3.5 w-3.5 text-[#E5A93B]" />
                  <strong className="font-mono-nums text-[#F5C768]">
                    {formatGold(tapPower)}
                  </strong>
                  {state.tapOverdriveRemaining > 0 && (
                    <span className="font-mono-nums text-[10px] text-[#F97316]">2x</span>
                  )}
                </button>
                <span className="hidden xl:inline" aria-hidden="true">
                  ·
                </span>
                <span
                  className="hidden xl:inline truncate"
                  title="Consecutive heroes stopped without a Vault Breach (+5% GP every 5 kills, up to +50%)"
                >
                  Streak:{' '}
                  <strong
                    className={`font-mono-nums ${
                      streakBonusPct > 0 ? 'text-[#2EA06B]' : 'text-[#F4EFE6]'
                    }`}
                  >
                    {state.defenseStreak}
                    {streakBonusPct > 0 ? ` (+${streakBonusPct}%)` : ''}
                  </strong>
                </span>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {integrityLow && onWatchAdRepairVault && (
                  <button
                    type="button"
                    disabled={adBusy}
                    onClick={onWatchAdRepairVault}
                    title="Watch a short ad to restore Vault Integrity to 100% HP"
                    className="inline-flex items-center gap-1 rounded bg-[#2EA06B] px-2 py-0.5 text-[10px] font-bold text-[#F4EFE6] hover:bg-[#38B67B] disabled:opacity-60 transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <PlayCircle className="h-3 w-3" />
                    Ad · Heal
                  </button>
                )}

                <button
                  type="button"
                  onClick={onToggleAutoAdvance}
                  title={
                    state.autoAdvanceWave
                      ? 'Auto-Advance ON: advances to the next wave on Boss defeat. Click to lock and Farm this wave.'
                      : 'Farm Mode ON: repeats current wave for gold farming. Click to resume Auto-Advance.'
                  }
                  className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    state.autoAdvanceWave
                      ? 'border-[#3A332C] bg-[#26221E] text-[#D6CEC2] hover:border-[#E5A93B]/60'
                      : 'border-[#E5A93B]/70 bg-[#E5A93B]/15 text-[#F5C768]'
                  }`}
                >
                  <Repeat className="h-2.5 w-2.5" />
                  {state.autoAdvanceWave ? 'Auto' : 'Farm'}
                </button>

                {unopenedChestCount > 0 ? (
                  <span className="inline-flex items-center gap-1 font-semibold text-[#F5C768] whitespace-nowrap">
                    <PackageOpen className="h-3.5 w-3.5 text-[#9B6BFF]" />
                    {unopenedChestCount} Chest{unopenedChestCount > 1 ? 's' : ''}
                  </span>
                ) : (
                  <span className="font-mono-nums text-[#A89F91] whitespace-nowrap">
                    Raiders{' '}
                    <strong className="text-[#F4EFE6]">
                      {Math.min(waveStatus.defeatedRaiders, totalRaiders)}/{totalRaiders}
                    </strong>
                  </span>
                )}
              </div>
            </div>

            <div
              className="h-2 w-full overflow-hidden rounded-full bg-[#141210]"
              aria-label={`Wave raider progress ${waveStatus.defeatedRaiders} of ${totalRaiders}`}
            >
              <div
                className="h-full bg-[#E5A93B] transition-all duration-150"
                style={{ width: `${waveProgressPct}%` }}
              />
            </div>
          </>
        )}
      </div>
    </div>
  );
};
