import React, { useMemo } from 'react';
import {
  Award,
  BookOpen,
  Coins,
  Flame,
  Gem,
  PackageOpen,
  Settings,
  Shield,
  Sparkles,
  Swords,
} from 'lucide-react';
import type { HeroArchetypeId } from '../../types/characters';
import type { HudSnapshot } from '../../types/game';
import { getLayoutOption } from './layoutOptions';
import { ALL_BESTIARY_ENTRIES } from '../../characters/heroes/bestiaryData';
import { computeGlobalMultipliers } from '../../progression/prestige/prestigeLogic';
import {
  getFloorReloadMultiplier,
  getFloorTrapDamageMultiplier,
} from '../../characters/goblins/goblinData';
import {
  TRAP_CATALOG,
  computeTrapCooldown,
  computeTrapDamage,
} from '../../elements/traps/trapData';
import {
  FLOOR_BIOMES,
  getBiomeReloadMultiplier,
  getBiomeTrapDamageMultiplier,
} from '../../elements/floors/floorData';
import { getWaveBlueprint } from '../../progression/waves/waveSystem';
import { formatCurrency, formatNumber } from '../../utils/format';

interface TopHudBarProps {
  snapshot: HudSnapshot;
  isMobileView: boolean;
  onOpenWaveIntel: () => void;
  onOpenPrestige: () => void;
  onOpenBestiary: () => void;
  onOpenSettings: () => void;
  onOpenContracts: () => void;
  onOpenAllChests: () => void;
  onCycleLayout?: () => void;
}

export const TopHudBar: React.FC<TopHudBarProps> = ({
  snapshot,
  isMobileView,
  onOpenWaveIntel,
  onOpenPrestige,
  onOpenBestiary,
  onOpenSettings,
  onCycleLayout,
  onOpenContracts,
  onOpenAllChests,
}) => {
  const {
    state,
    gps,
    pendingPrestigeGems,
    claimableContractCount,
    unopenedChestCount,
  } = snapshot;

  const { totalDps, goldMult } = useMemo(() => {
    const mults = computeGlobalMultipliers(state);
    const frenzyActive = state.frenzyRemaining > 0;
    let dps = 0;

    for (const floor of state.floors) {
      const biome = FLOOR_BIOMES[floor.depthIndex] ?? FLOOR_BIOMES[0];
      const floorReloadMult =
        getFloorReloadMultiplier(floor.goblins, mults.goblinUnionMultiplier) *
        getBiomeReloadMultiplier(biome);
      const floorTrapDmgMult = getFloorTrapDamageMultiplier(
        floor.goblins,
        mults.goblinUnionMultiplier
      );
      for (const slot of floor.trapSlots) {
        if (!slot.trapId) continue;
        const def = TRAP_CATALOG[slot.trapId];
        const biomeDmgMult = getBiomeTrapDamageMultiplier(biome, def.damageType);
        const dmg = computeTrapDamage(
          def,
          slot.level,
          floor.depthIndex,
          mults.damageMultiplier * floorTrapDmgMult * biomeDmgMult
        );
        const cd = computeTrapCooldown(
          def,
          slot.level,
          floorReloadMult,
          mults.relicCooldownMultiplier,
          frenzyActive
        );
        dps += dmg / Math.max(0.2, cd);
      }
    }

    return {
      totalDps: Math.round(dps * 10) / 10,
      goldMult: mults.goldMultiplier,
    };
  }, [state]);

  const discoveredBestiary = useMemo(() => {
    let count = 0;
    for (const entry of ALL_BESTIARY_ENTRIES) {
      const kills =
        entry.kind === 'boss'
          ? state.defeatedBossCounts[entry.id] ?? 0
          : state.defeatedHeroCounts[entry.id as HeroArchetypeId] ?? 0;
      if (kills > 0) count += 1;
    }
    return count;
  }, [state.defeatedHeroCounts, state.defeatedBossCounts]);


  const frenzyActive = state.frenzyRemaining > 0;
  const waveBlueprint = getWaveBlueprint(state.waveNumber, state.floors.length);
  const waveHpLabel =
    waveBlueprint.hpMultiplier >= 100
      ? formatNumber(waveBlueprint.hpMultiplier)
      : waveBlueprint.hpMultiplier >= 10
        ? waveBlueprint.hpMultiplier.toFixed(1)
        : waveBlueprint.hpMultiplier.toFixed(2);
  const integrityLow = state.vaultIntegrity <= Math.max(2, Math.floor(state.vaultMaxIntegrity * 0.3));

  if (isMobileView) {
    return (
      <header
        className={`sticky top-0 z-30 w-full border-b transition-colors duration-200 backdrop-blur-md ${
          frenzyActive
            ? 'border-[#D94A38]/70 bg-[#241412]/95'
            : 'border-[#332D27] bg-[#181512]/95'
        }`}
      >
        <div className="flex h-12 w-full items-center justify-between gap-2 px-3">
          {/* Left: Compact Emblem + Gold + Gems */}
          <div className="flex items-center gap-2 min-w-0">
            <div
              className={`h-7 w-7 shrink-0 rounded-md border flex items-center justify-center ${
                frenzyActive
                  ? 'border-[#D94A38]/70 bg-[#2C1815]'
                  : 'border-[#E5A93B]/40 bg-[#221E1A]'
              }`}
              aria-hidden="true"
            >
              <Flame
                className={`h-3.5 w-3.5 ${frenzyActive ? 'text-[#F87171]' : 'text-[#F5C768]'}`}
              />
            </div>

            <div className="flex items-center gap-2.5 min-w-0">
              <div className="flex items-center gap-1 min-w-0">
                <Coins className="h-3.5 w-3.5 text-[#E5A93B] shrink-0" />
                <span className="font-mono-nums text-xs font-bold text-[#F5C768] truncate">
                  {formatCurrency(state.gold)}
                </span>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <Gem className="h-3.5 w-3.5 text-[#A78BFA] shrink-0" />
                <span className="font-mono-nums text-xs font-semibold text-[#F4EFE6]">
                  {formatNumber(state.vaultGems)}
                </span>
              </div>
            </div>
          </div>

          {/* Right: Contextual Alert + Compact Controls */}
          <div className="flex items-center gap-1.5 shrink-0">
            {unopenedChestCount > 0 && (
              <button
                type="button"
                onClick={onOpenAllChests}
                aria-label={`Open ${unopenedChestCount} boss chests`}
                className="inline-flex h-8 items-center gap-1 rounded-md bg-[#E5A93B] px-2 text-[11px] font-bold text-[#141210] cursor-pointer"
              >
                <PackageOpen className="h-3.5 w-3.5" />
                <span className="font-mono-nums">{unopenedChestCount}</span>
              </button>
            )}

            <button
              type="button"
              onClick={onOpenSettings}
              aria-label="Settings"
              className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-[#332D27] bg-[#211D19] text-[#C8BFB2] hover:border-[#52473D] hover:text-[#F4EFE6] transition-colors cursor-pointer"
            >
              <Settings className="h-3.5 w-3.5" />
            </button>

          </div>
        </div>
      </header>
    );
  }

  return (
    <header
      className={`sticky top-0 z-30 w-full border-b transition-colors duration-200 backdrop-blur-md ${
        frenzyActive
          ? 'border-[#D94A38]/70 bg-[#241412]/95 shadow-[0_6px_20px_rgba(217,74,56,0.18)]'
          : 'border-[#332D27] bg-[#181512]/95 shadow-[0_6px_20px_rgba(0,0,0,0.4)]'
      }`}
    >
      <div className="flex h-14 w-full items-center justify-between gap-2.5 px-3 lg:px-4">
        {/* Left: Brand Identity */}
        <div className="flex items-center gap-2.5 shrink-0">
          <div
            className={`h-8 w-8 rounded-md border flex items-center justify-center transition-colors ${
              frenzyActive
                ? 'border-[#D94A38]/70 bg-[#2C1815]'
                : 'border-[#E5A93B]/40 bg-[#221E1A]'
            }`}
            aria-hidden="true"
          >
            <Flame
              className={`h-4 w-4 ${frenzyActive ? 'text-[#F87171]' : 'text-[#F5C768]'}`}
            />
          </div>
          <span className="font-display text-sm sm:text-base font-bold tracking-wide text-[#F4EFE6] whitespace-nowrap">
            Goblin Vault Inc.
          </span>
        </div>

        {/* Center: Clean Horizontal Telemetry Strip */}
        <div className="flex items-center gap-3.5 lg:gap-5 min-w-0">
          {/* Gold Treasury */}
          <div
            className="flex items-center gap-2 whitespace-nowrap"
            title={`Vault Treasury · Earning ${formatNumber(gps)} GP/s · Sweep or click coins for 100% GP`}
          >
            <Coins className="h-4 w-4 text-[#E5A93B] shrink-0" />
            <div className="flex items-baseline gap-1.5">
              <span className="font-mono-nums text-sm lg:text-[15px] font-bold text-[#F5C768] leading-none">
                {formatCurrency(state.gold)}
              </span>
              <span className="hidden sm:inline font-mono-nums text-[11px] text-[#9A9184]">
                +{formatNumber(gps)}/s
              </span>
            </div>
          </div>

          <span className="hidden md:block h-4 w-px bg-[#332D27]" aria-hidden="true" />

          {/* Total Trap DPS */}
          <div
            className="hidden md:flex items-center gap-1.5 whitespace-nowrap"
            title="Combined sustained trap DPS across all excavated floors"
          >
            <Swords className="h-3.5 w-3.5 text-[#F87171] shrink-0" />
            <span className="font-mono-nums text-xs font-semibold text-[#F4EFE6]">
              {formatNumber(totalDps)}
            </span>
            <span className="text-[11px] text-[#9A9184]">DPS</span>
          </div>

          <span className="hidden sm:block h-4 w-px bg-[#332D27]" aria-hidden="true" />

          {/* Vault Gems & Global Gold Multiplier */}
          <div
            className="hidden sm:flex items-center gap-1.5 whitespace-nowrap"
            title={`Vault Gems · Global gold multiplier: ${goldMult.toFixed(2)}x`}
          >
            <Gem className="h-3.5 w-3.5 text-[#A78BFA] shrink-0" />
            <span className="font-mono-nums text-xs font-semibold text-[#F4EFE6]">
              {formatNumber(state.vaultGems)}
            </span>
            <span className="hidden xl:inline font-mono-nums text-[11px] text-[#9A9184]">
              {goldMult.toFixed(1)}x
            </span>
          </div>

          <span className="hidden lg:block h-4 w-px bg-[#332D27]" aria-hidden="true" />

          {/* Interactive Wave Command & Vault Integrity */}
          <button
            type="button"
            onClick={onOpenWaveIntel}
            className="hidden lg:inline-flex h-8 items-center gap-2 rounded-md border border-[#332D27] bg-[#211D19] px-2.5 text-xs hover:border-[#E5A93B]/55 hover:bg-[#27221D] transition-colors whitespace-nowrap cursor-pointer"
            title={`Wave Command & Siege Forecast · ${waveBlueprint.tierName} · ${waveBlueprint.modifier.name} (${waveHpLabel}x HP)`}
          >
            <span className="font-mono-nums font-bold text-[#F4EFE6]">
              Wave {state.waveNumber}
            </span>
            <span className="font-mono-nums font-semibold text-[#F87171]">
              {waveHpLabel}x
            </span>
            <span className="h-3 w-px bg-[#3A332C]" aria-hidden="true" />
            <span
              className={`inline-flex items-center gap-1 font-mono-nums font-semibold ${
                integrityLow ? 'text-[#F87171]' : 'text-[#2EA06B]'
              }`}
            >
              <Shield className="h-3.5 w-3.5" />
              {state.vaultIntegrity}/{state.vaultMaxIntegrity}
            </span>
          </button>
        </div>

        {/* Right: Uniform-Height Controls & Action Group */}
        <div className="flex items-center gap-2 shrink-0">
          {/* Contextual Alert CTA (Collect All Boss Chests or Claimable Contract) */}
          {unopenedChestCount > 0 ? (
            <button
              type="button"
              onClick={onOpenAllChests}
              title={
                unopenedChestCount > 1
                  ? `Collect all ${unopenedChestCount} waiting Boss Treasure Chests in one click`
                  : 'Open waiting Boss Treasure Chest'
              }
              className="inline-flex h-8 items-center gap-1.5 rounded-md bg-[#E5A93B] px-2.5 text-xs font-bold text-[#141210] hover:bg-[#F5C768] transition-colors whitespace-nowrap cursor-pointer"
            >
              <PackageOpen className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">
                {unopenedChestCount > 1 ? 'Open All' : 'Chest'}
              </span>
              <span className="font-mono-nums">({unopenedChestCount})</span>
            </button>
          ) : claimableContractCount > 0 ? (
            <button
              type="button"
              onClick={onOpenContracts}
              title="Jump to claimable Milestone Contracts"
              className="inline-flex h-8 items-center gap-1.5 rounded-md bg-[#2EA06B] px-2.5 text-xs font-bold text-[#141210] hover:bg-[#38B87C] transition-colors whitespace-nowrap cursor-pointer"
            >
              <Award className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Claim</span>
              <span className="font-mono-nums">({claimableContractCount})</span>
            </button>
          ) : null}

          {/* Bestiary */}
          <button
            type="button"
            onClick={onOpenBestiary}
            title="Open Enemy Bestiary (Lore, Stats, Trap Weaknesses & Loot)"
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[#332D27] bg-[#211D19] px-2.5 text-xs font-semibold text-[#D6CEC2] hover:border-[#E5A93B]/55 hover:text-[#F4EFE6] transition-colors whitespace-nowrap cursor-pointer"
          >
            <BookOpen className="h-3.5 w-3.5 text-[#E5A93B]" />
            <span className="hidden 2xl:inline">Bestiary</span>
            <span className="font-mono-nums text-[11px] text-[#9A9184]">
              {discoveredBestiary}/{ALL_BESTIARY_ENTRIES.length}
            </span>
          </button>


          {/* Prestige */}
          <button
            type="button"
            onClick={onOpenPrestige}
            className={`inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              pendingPrestigeGems > 0
                ? 'bg-[#9B6BFF] text-[#141210] hover:bg-[#B28DFF]'
                : 'border border-[#332D27] bg-[#211D19] text-[#D6CEC2] hover:border-[#9B6BFF]/60 hover:text-[#F4EFE6]'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span className="hidden xl:inline">Prestige</span>
            {pendingPrestigeGems > 0 && (
              <span className="font-mono-nums font-bold">+{pendingPrestigeGems}</span>
            )}
          </button>

          {/* Layout switcher */}
          {onCycleLayout && (() => {
            const opt = getLayoutOption(snapshot.state.settings.layout);
            const LayoutIcon = opt.icon;
            return (
              <button
                type="button"
                onClick={onCycleLayout}
                aria-label={`Screen layout: ${opt.label}. Click to switch (L)`}
                className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[#332D27] bg-[#211D19] px-2.5 text-xs font-semibold text-[#D6CEC2] hover:border-[#E5A93B]/55 hover:text-[#F4EFE6] transition-colors whitespace-nowrap cursor-pointer"
              >
                <LayoutIcon className="h-3.5 w-3.5 text-[#E5A93B]" />
                <span className="hidden xl:inline">{opt.label}</span>
              </button>
            );
          })()}

          {/* Settings */}
          <button
            type="button"
            onClick={onOpenSettings}
            title="Settings & Career Ledger"
            aria-label="Settings"
            className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-[#332D27] bg-[#211D19] text-[#C8BFB2] hover:border-[#52473D] hover:text-[#F4EFE6] transition-colors cursor-pointer"
          >
            <Settings className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </header>
  );
};
