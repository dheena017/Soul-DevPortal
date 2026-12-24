import React, { useState } from 'react';
import { Building2, Check, Lock, MapPin, Wrench, X } from 'lucide-react';
import { LOCATIONS } from '../data/Locations';
import { AudioSynth } from '../engine/AudioSynth';
import { HQ_TIERS, TOOL_UPGRADES, type ToolUpgradeId } from '../systems/UpgradeConfig';

interface UpgradeShopProps {
  cash: number;
  upgrades: Record<ToolUpgradeId, number>;
  hqTier: number;
  unlockedLocationIds: string[];
  currentLocationId: string;
  onBuyUpgrade: (id: ToolUpgradeId, cost: number) => void;
  onBuyHqTier: (tier: number, cost: number) => void;
  onUnlockLocation: (locId: string, cost: number) => void;
  onSelectLocation: (locId: string) => void;
  onClose: () => void;
}

export const UpgradeShop: React.FC<UpgradeShopProps> = ({
  cash,
  upgrades,
  hqTier,
  unlockedLocationIds,
  currentLocationId,
  onBuyUpgrade,
  onBuyHqTier,
  onUnlockLocation,
  onSelectLocation,
  onClose,
}) => {
  const [tab, setTab] = useState<'tools' | 'locations' | 'hq'>('tools');

  return (
    <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-md p-3 sm:p-6">
      <div className="w-full max-w-4xl max-h-[90vh] flex flex-col rounded-2xl border border-zinc-800 bg-[#121212]/95 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-zinc-800 flex items-center justify-between">
          <div>
            <h2 className="text-lg sm:text-xl font-black text-white">
              Hunter Outfitter &amp; HQ
            </h2>
            <p className="text-xs text-zinc-400">
              Available Cash:{' '}
              <strong className="text-emerald-400">${cash.toLocaleString()}</strong>
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-lg border border-zinc-800 bg-zinc-900 hover:bg-zinc-800 text-zinc-400 hover:text-white transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tabs */}
        <div className="px-5 pt-3 border-b border-zinc-800 flex gap-2">
          <button
            onClick={() => setTab('tools')}
            className={`px-4 py-2 rounded-t-xl text-xs sm:text-sm font-bold flex items-center gap-1.5 border-b-2 transition cursor-pointer ${
              tab === 'tools'
                ? 'border-blue-500 text-blue-400 bg-zinc-900/60'
                : 'border-transparent text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Wrench className="w-4 h-4" />
            Tools &amp; Bench
          </button>
          <button
            onClick={() => setTab('locations')}
            className={`px-4 py-2 rounded-t-xl text-xs sm:text-sm font-bold flex items-center gap-1.5 border-b-2 transition cursor-pointer ${
              tab === 'locations'
                ? 'border-blue-500 text-blue-400 bg-zinc-900/60'
                : 'border-transparent text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <MapPin className="w-4 h-4" />
            Locations (6)
          </button>
          <button
            onClick={() => setTab('hq')}
            className={`px-4 py-2 rounded-t-xl text-xs sm:text-sm font-bold flex items-center gap-1.5 border-b-2 transition cursor-pointer ${
              tab === 'hq'
                ? 'border-blue-500 text-blue-400 bg-zinc-900/60'
                : 'border-transparent text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Building2 className="w-4 h-4" />
            HQ Evolution
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5">
          {tab === 'tools' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {TOOL_UPGRADES.map((u) => {
                const lvl = upgrades[u.id] ?? 0;
                const isMax = lvl >= u.maxLevel;
                const nextCost = isMax ? 0 : u.costs[lvl];
                const canAfford = !isMax && cash >= nextCost;

                return (
                  <div
                    key={u.id}
                    className="rounded-xl border border-zinc-800 bg-zinc-900/75 p-4 flex flex-col justify-between gap-3"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-sm font-bold text-white">{u.name}</h3>
                        <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-zinc-800 text-blue-400">
                          Lv {lvl}/{u.maxLevel}
                        </span>
                      </div>
                      <p className="text-xs text-zinc-400 mt-1">{u.description}</p>
                      <div className="mt-2 text-[11px] text-zinc-300">
                        Current:{' '}
                        <span className="text-emerald-400 font-semibold">
                          {u.effectLabels[lvl]}
                        </span>
                        {!isMax && (
                          <>
                            {' → '}
                            <span className="text-blue-400 font-semibold">
                              {u.effectLabels[lvl + 1]}
                            </span>
                          </>
                        )}
                      </div>
                    </div>

                    <button
                      disabled={isMax || !canAfford}
                      onClick={() => {
                        AudioSynth.upgradeChime();
                        onBuyUpgrade(u.id, nextCost);
                      }}
                      className={`w-full py-2 rounded-lg text-xs font-bold transition ${
                        isMax
                          ? 'bg-emerald-950/50 text-emerald-400 border border-emerald-500/30 cursor-default'
                          : canAfford
                          ? 'bg-blue-600 hover:bg-blue-500 text-white cursor-pointer'
                          : 'bg-zinc-800 text-zinc-500 cursor-not-allowed'
                      }`}
                    >
                      {isMax ? 'MAXED OUT' : `Upgrade — $${nextCost.toLocaleString()}`}
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {tab === 'locations' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {LOCATIONS.map((loc) => {
                const unlocked = unlockedLocationIds.includes(loc.id);
                const isSelected = currentLocationId === loc.id;
                const canAffordUnlock = cash >= loc.unlockCost;

                return (
                  <div
                    key={loc.id}
                    className={`rounded-xl border p-4 flex flex-col justify-between gap-3 ${
                      isSelected
                        ? 'border-blue-500 bg-blue-950/20'
                        : 'border-zinc-800 bg-zinc-900/75'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-sm font-bold text-white">{loc.name}</h3>
                        <span className="text-[11px] font-semibold text-zinc-400">
                          {loc.entryFee === 0 ? 'Free Entry' : `$${loc.entryFee.toLocaleString()} Entry`}
                        </span>
                      </div>
                      <p className="text-xs text-zinc-400 mt-1">{loc.subtitle}</p>
                      <div className="mt-2 flex flex-wrap gap-1.5 text-[10px]">
                        <span className="px-2 py-0.5 rounded bg-zinc-800 text-zinc-300">
                          Rare {loc.rarityWeights.Rare}%
                        </span>
                        <span className="px-2 py-0.5 rounded bg-purple-950/60 text-purple-300">
                          Epic {loc.rarityWeights.Epic}%
                        </span>
                        <span className="px-2 py-0.5 rounded bg-amber-950/60 text-amber-300">
                          Grail {loc.rarityWeights['Grail Prototype']}%
                        </span>
                      </div>
                    </div>

                    {unlocked ? (
                      <button
                        disabled={isSelected}
                        onClick={() => {
                          AudioSynth.flashlightClick();
                          onSelectLocation(loc.id);
                        }}
                        className={`w-full py-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition ${
                          isSelected
                            ? 'bg-emerald-600/25 border border-emerald-500/40 text-emerald-300 cursor-default'
                            : 'bg-blue-600 hover:bg-blue-500 text-white cursor-pointer'
                        }`}
                      >
                        {isSelected ? (
                          <>
                            <Check className="w-3.5 h-3.5" /> Active Location
                          </>
                        ) : (
                          'Travel Here'
                        )}
                      </button>
                    ) : (
                      <button
                        disabled={!canAffordUnlock}
                        onClick={() => {
                          AudioSynth.upgradeChime();
                          onUnlockLocation(loc.id, loc.unlockCost);
                        }}
                        className={`w-full py-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition ${
                          canAffordUnlock
                            ? 'bg-amber-600 hover:bg-amber-500 text-white cursor-pointer'
                            : 'bg-zinc-800 text-zinc-500 cursor-not-allowed'
                        }`}
                      >
                        <Lock className="w-3.5 h-3.5" />
                        Unlock — ${loc.unlockCost.toLocaleString()}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {tab === 'hq' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {HQ_TIERS.map((tier) => {
                const owned = hqTier >= tier.tier;
                const isNext = hqTier + 1 === tier.tier;
                const canAfford = isNext && cash >= tier.cost;

                return (
                  <div
                    key={tier.tier}
                    className={`rounded-xl border p-4 flex flex-col justify-between gap-3 ${
                      hqTier === tier.tier
                        ? 'border-amber-500/70 bg-amber-950/15'
                        : 'border-zinc-800 bg-zinc-900/75'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-sm font-bold text-white">{tier.name}</h3>
                        <span className="text-[11px] font-bold text-amber-400">
                          {tier.passiveMultiplier}x Museum Coins
                        </span>
                      </div>
                      <p className="text-xs text-zinc-400 mt-1">{tier.subtitle}</p>
                    </div>

                    {owned ? (
                      <div className="w-full py-2 rounded-lg text-center text-xs font-bold bg-emerald-950/50 text-emerald-400 border border-emerald-500/30">
                        {hqTier === tier.tier ? 'CURRENT HQ' : 'OWNED'}
                      </div>
                    ) : (
                      <button
                        disabled={!isNext || !canAfford}
                        onClick={() => {
                          AudioSynth.upgradeChime();
                          onBuyHqTier(tier.tier, tier.cost);
                        }}
                        className={`w-full py-2 rounded-lg text-xs font-bold transition ${
                          isNext && canAfford
                            ? 'bg-amber-600 hover:bg-amber-500 text-white cursor-pointer'
                            : 'bg-zinc-800 text-zinc-500 cursor-not-allowed'
                        }`}
                      >
                        {isNext
                          ? `Upgrade HQ — $${tier.cost.toLocaleString()}`
                          : 'Unlock Previous Tier First'}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
