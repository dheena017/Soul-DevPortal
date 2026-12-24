import React from 'react';
import { ArrowUp, Crosshair, Shield } from 'lucide-react';
import type { PersistentGameState } from '../../types/game';
import {
  TAP_UPGRADE_CONFIG,
  VAULT_UPGRADE_CONFIG,
  getTapCritChance,
  getVaultBreachShield,
} from '../../progression/vault/vaultUpgradeData';
import { getVaultMaxIntegrity } from '../../progression/waves/waveSystem';
import { computeTapPower } from '../../engine/simulation';
import { resolveBulkPurchase } from '../../utils/math';
import { formatCurrency, formatGold } from '../../utils/format';

interface VaultPanelProps {
  state: PersistentGameState;
  onUpgradeVault: () => void;
  onUpgradeTapPower: () => void;
}

export const VaultPanel: React.FC<VaultPanelProps> = ({
  state,
  onUpgradeVault,
  onUpgradeTapPower,
}) => {
  const vaultPlan = resolveBulkPurchase(
    VAULT_UPGRADE_CONFIG.baseCost,
    VAULT_UPGRADE_CONFIG.costGrowth,
    state.vaultUpgradeLevel,
    state.gold,
    state.settings.buyMultiplier
  );
  const nextVaultLevel = state.vaultUpgradeLevel + Math.max(1, vaultPlan.levelsToBuy);
  const currentMaxHp = getVaultMaxIntegrity(
    state.floors.length,
    state.highestWaveReached,
    state.vaultUpgradeLevel
  );
  const nextMaxHp = getVaultMaxIntegrity(
    state.floors.length,
    state.highestWaveReached,
    nextVaultLevel
  );
  const currentShieldPct = Math.round(getVaultBreachShield(state.vaultUpgradeLevel) * 100);
  const nextShieldPct = Math.round(getVaultBreachShield(nextVaultLevel) * 100);
  const integrityPct = Math.max(
    0,
    Math.min(100, (state.vaultIntegrity / Math.max(1, currentMaxHp)) * 100)
  );

  const tapPlan = resolveBulkPurchase(
    TAP_UPGRADE_CONFIG.baseCost,
    TAP_UPGRADE_CONFIG.costGrowth,
    state.tapUpgradeLevel,
    state.gold,
    state.settings.buyMultiplier
  );
  const nextTapLevel = state.tapUpgradeLevel + Math.max(1, tapPlan.levelsToBuy);
  const currentTapDmg = computeTapPower(state);
  const nextTapDmg = computeTapPower(state, nextTapLevel);
  const currentTapCritPct = Math.round(getTapCritChance(state.tapUpgradeLevel) * 100);
  const nextTapCritPct = Math.round(getTapCritChance(nextTapLevel) * 100);
  const overdriveActive = state.tapOverdriveRemaining > 0;

  return (
    <div className="space-y-4">
      <p className="text-xs text-[#A89F91] leading-relaxed">
        Upgrade your Vault Door fortification and manual Tap Strike power using Gold.
      </p>

      {/* Vault Fortification Card */}
      <div className="rounded-lg border border-[#3A332C] bg-[#26221E] p-4 space-y-3 shadow-[inset_0_1px_0_rgba(245,199,104,0.08)]">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="h-10 w-10 shrink-0 rounded-md border border-[#2EA06B]/50 bg-[#15241D] flex items-center justify-center">
              <Shield className="h-5 w-5 text-[#4ADE80]" />
            </div>
            <div className="min-w-0">
              <h3 className="font-display text-sm font-bold text-[#F4EFE6] truncate">
                Vault Fortification
              </h3>
              <p className="text-xs text-[#A89F91] mt-0.5 font-mono-nums">
                Level {state.vaultUpgradeLevel} · HP {state.vaultIntegrity}/{currentMaxHp}
              </p>
            </div>
          </div>
        </div>

        {/* Vault HP Integrity Meter */}
        <div className="h-1.5 w-full rounded-full bg-[#141210] overflow-hidden border border-[#3A332C]/80">
          <div
            className="h-full transition-all duration-200"
            style={{
              width: `${integrityPct}%`,
              backgroundColor: integrityPct <= 30 ? '#F87171' : '#2EA06B',
            }}
          />
        </div>

        <div className="grid grid-cols-2 gap-3 border-t border-[#3A332C] pt-3 text-xs">
          <div>
            <div className="text-[#A89F91]">Max Vault HP</div>
            <div className="mt-0.5 font-mono-nums font-semibold text-[#F4EFE6]">
              {currentMaxHp}{' '}
              <span className="text-[#2EA06B]">→ {nextMaxHp}</span>
            </div>
          </div>
          <div>
            <div className="text-[#A89F91]">Gold Breach Shield</div>
            <div className="mt-0.5 font-mono-nums font-semibold text-[#F4EFE6]">
              -{currentShieldPct}%{' '}
              <span className="text-[#2EA06B]">→ -{nextShieldPct}%</span>
            </div>
          </div>
        </div>

        <div className="pt-1">
          <button
            type="button"
            onClick={onUpgradeVault}
            disabled={!vaultPlan.canAfford}
            className={`w-full inline-flex items-center justify-center gap-2 rounded-md px-4 py-2.5 text-xs font-bold transition-colors whitespace-nowrap ${
              vaultPlan.canAfford
                ? 'bg-[#2EA06B] text-[#141210] hover:bg-[#38B87C] cursor-pointer'
                : 'border border-[#3A332C] bg-[#1D1A17] text-[#A89F91] cursor-not-allowed'
            }`}
          >
            <ArrowUp className="h-3.5 w-3.5" />
            Fortify +{vaultPlan.levelsToBuy} ·{' '}
            <span className="font-mono-nums">{formatCurrency(vaultPlan.totalCost)}</span>
          </button>
        </div>
      </div>

      {/* Tap Strike Power Card */}
      <div className="rounded-lg border border-[#3A332C] bg-[#26221E] p-4 space-y-3 shadow-[inset_0_1px_0_rgba(245,199,104,0.08)]">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="h-10 w-10 shrink-0 rounded-md border border-[#E5A93B]/50 bg-[#292014] flex items-center justify-center">
              <Crosshair className="h-5 w-5 text-[#F5C768]" />
            </div>
            <div className="min-w-0">
              <h3 className="font-display text-sm font-bold text-[#F4EFE6] truncate">
                Tap Strike Power
              </h3>
              <p className="text-xs text-[#A89F91] mt-0.5 font-mono-nums">
                Level {state.tapUpgradeLevel}
                {overdriveActive && (
                  <span className="text-[#F97316] font-semibold">
                    {' '}
                    · 2x Surge {Math.ceil(state.tapOverdriveRemaining)}s
                  </span>
                )}
              </p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 border-t border-[#3A332C] pt-3 text-xs">
          <div>
            <div className="text-[#A89F91]">Damage / Tap</div>
            <div className="mt-0.5 font-mono-nums font-semibold text-[#F5C768]">
              {formatGold(currentTapDmg)}{' '}
              <span className="text-[#2EA06B]">→ {formatGold(nextTapDmg)}</span>
            </div>
          </div>
          <div>
            <div className="text-[#A89F91]">2x Tap Crit Chance</div>
            <div className="mt-0.5 font-mono-nums font-semibold text-[#F4EFE6]">
              {currentTapCritPct}%{' '}
              <span className="text-[#2EA06B]">→ {nextTapCritPct}%</span>
            </div>
          </div>
        </div>

        <div className="pt-1">
          <button
            type="button"
            onClick={onUpgradeTapPower}
            disabled={!tapPlan.canAfford}
            className={`w-full inline-flex items-center justify-center gap-2 rounded-md px-4 py-2.5 text-xs font-bold transition-colors whitespace-nowrap ${
              tapPlan.canAfford
                ? 'bg-[#E5A93B] text-[#141210] hover:bg-[#F5C768] cursor-pointer'
                : 'border border-[#3A332C] bg-[#1D1A17] text-[#A89F91] cursor-not-allowed'
            }`}
          >
            <ArrowUp className="h-3.5 w-3.5" />
            Upgrade +{tapPlan.levelsToBuy} ·{' '}
            <span className="font-mono-nums">{formatCurrency(tapPlan.totalCost)}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
