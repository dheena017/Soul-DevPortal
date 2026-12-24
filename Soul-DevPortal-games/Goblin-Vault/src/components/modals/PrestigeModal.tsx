import React, { useState } from 'react';
import { Gem, RotateCcw, Sparkles, X } from 'lucide-react';
import type { PersistentGameState } from '../../types/game';
import type { PrestigeUpgradeId } from '../../types/progression';
import {
  PRESTIGE_GOLD_THRESHOLD,
  PRESTIGE_UPGRADE_LIST,
} from '../../progression/prestige/prestigeData';
import { computePendingPrestigeGems } from '../../progression/prestige/prestigeLogic';
import { geometricSeriesCost } from '../../utils/math';
import { formatCurrency } from '../../utils/format';

interface PrestigeModalProps {
  state: PersistentGameState;
  onBuyUpgrade: (upgradeId: PrestigeUpgradeId) => void;
  onTriggerRebirth: () => void;
  onClose: () => void;
}

export const PrestigeModal: React.FC<PrestigeModalProps> = ({
  state,
  onBuyUpgrade,
  onTriggerRebirth,
  onClose,
}) => {
  const [confirming, setConfirming] = useState(false);
  const pendingGems = computePendingPrestigeGems(
    state.runGold,
    state.prestigeUpgrades.gilded_bosses ?? 0
  );

  const progressPct = Math.max(
    0,
    Math.min(100, (state.runGold / Math.max(1, PRESTIGE_GOLD_THRESHOLD)) * 100)
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="prestige-modal-title"
    >
      <div className="w-full max-w-2xl max-h-[92vh] flex flex-col rounded-lg border border-[#3A332C] bg-[#1D1A17] shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#3A332C] px-5 py-3.5 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="h-8 w-8 shrink-0 rounded-md border border-[#9B6BFF]/45 bg-[#211B2B] flex items-center justify-center">
              <Sparkles className="h-4 w-4 text-[#C084FC]" />
            </div>
            <div className="min-w-0">
              <h2
                id="prestige-modal-title"
                className="font-display text-base font-bold text-[#F4EFE6] leading-tight"
              >
                Prestige Vault
              </h2>
              <p className="text-[11px] text-[#A89F91] truncate">
                Relics &amp; Gem Upgrades kept permanently
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close prestige modal"
            className="rounded p-1.5 text-[#A89F91] hover:bg-[#26221E] hover:text-[#F4EFE6] cursor-pointer shrink-0"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="overflow-y-auto p-5 space-y-4">
          {/* Collapse & Rebuild Section */}
          <div className="rounded-lg border border-[#9B6BFF]/40 bg-[#1B1624] px-4 py-3.5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <Gem className="h-5 w-5 text-[#C084FC] shrink-0" />
                {pendingGems > 0 ? (
                  <div className="font-mono-nums text-base font-bold text-[#C084FC]">
                    +{pendingGems} Gems
                  </div>
                ) : (
                  <div className="font-mono-nums text-sm font-semibold text-[#F5C768]">
                    {formatCurrency(Math.max(0, PRESTIGE_GOLD_THRESHOLD - state.runGold))}
                  </div>
                )}
              </div>

              {pendingGems > 0 && !confirming && (
                <button
                  type="button"
                  onClick={() => setConfirming(true)}
                  className="inline-flex items-center gap-1.5 rounded-md bg-[#9B6BFF] px-4 py-2 text-xs font-bold text-[#141210] hover:bg-[#B28DFF] transition-colors whitespace-nowrap cursor-pointer shrink-0"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Rebuild
                </button>
              )}

              {pendingGems > 0 && confirming && (
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setConfirming(false)}
                    className="rounded-md border border-[#3A332C] bg-[#26221E] px-3 py-1.5 text-xs font-semibold text-[#D6CEC2] hover:text-[#F4EFE6] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onTriggerRebirth();
                      setConfirming(false);
                      onClose();
                    }}
                    className="rounded-md bg-[#D94A38] px-3.5 py-1.5 text-xs font-bold text-[#F4EFE6] hover:bg-[#EA5B49] cursor-pointer whitespace-nowrap"
                  >
                    Rebuild (+{pendingGems})
                  </button>
                </div>
              )}
            </div>

            {pendingGems <= 0 && (
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#120F18]">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#9B6BFF] to-[#F5C768] transition-all duration-200"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            )}
          </div>

          {/* Permanent Gem Upgrades Shop */}
          <div>
            <div className="flex items-center justify-between gap-2 mb-2.5">
              <h3 className="font-display text-xs font-bold tracking-wide text-[#F4EFE6]">
                Gem Upgrades
              </h3>
              <span className="inline-flex items-center gap-1.5 font-mono-nums text-xs font-semibold text-[#C084FC]">
                <Gem className="h-3.5 w-3.5" />
                {state.vaultGems} Available
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {PRESTIGE_UPGRADE_LIST.map((upg, index) => {
                const level = state.prestigeUpgrades[upg.id] ?? 0;
                const maxed = level >= upg.maxLevel;
                const cost = maxed
                  ? 0
                  : geometricSeriesCost(upg.baseGemCost, upg.costGrowth, level, 1);
                const canAfford = !maxed && state.vaultGems >= cost;
                const isOddLastCard =
                  PRESTIGE_UPGRADE_LIST.length % 2 === 1 &&
                  index === PRESTIGE_UPGRADE_LIST.length - 1;

                return (
                  <div
                    key={upg.id}
                    className={`rounded-md border border-[#3A332C] bg-[#26221E] p-3 flex gap-2.5 ${
                      isOddLastCard
                        ? 'sm:col-span-2 flex-col sm:flex-row sm:items-center sm:justify-between'
                        : 'flex-col justify-between'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-baseline justify-between sm:justify-start gap-2">
                        <span className="text-xs font-bold text-[#F4EFE6] truncate">
                          {upg.name}
                        </span>
                        <span className="font-mono-nums text-[11px] text-[#A89F91] shrink-0 sm:ml-auto">
                          Lv.{level}/{upg.maxLevel}
                        </span>
                      </div>
                      <div className="mt-1 font-mono-nums text-[11px] text-[#C084FC]">
                        {upg.effectFormat(level)}
                        {!maxed && (
                          <span className="text-[#2EA06B]">
                            {' '}
                            → {upg.effectFormat(level + 1)}
                          </span>
                        )}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => onBuyUpgrade(upg.id)}
                      disabled={!canAfford}
                      className={`rounded px-3.5 py-1.5 text-xs font-bold transition-colors whitespace-nowrap shrink-0 ${
                        isOddLastCard ? 'w-full sm:w-auto sm:min-w-[148px]' : 'w-full'
                      } ${
                        maxed
                          ? 'border border-[#3A332C] bg-[#171412] text-[#2EA06B] cursor-default'
                          : canAfford
                            ? 'bg-[#9B6BFF] text-[#141210] hover:bg-[#B28DFF] cursor-pointer'
                            : 'border border-[#3A332C] bg-[#1D1A17] text-[#A89F91] cursor-not-allowed'
                      }`}
                    >
                      {maxed ? 'Maxed Out' : `Upgrade · ${cost} Gems`}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
