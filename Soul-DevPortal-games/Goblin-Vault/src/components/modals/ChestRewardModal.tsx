import React, { useState } from 'react';
import { Coins, Crown, Gem, PackageOpen } from 'lucide-react';
import type { ChestRewardSummary } from '../../types/progression';
import { RELIC_CATALOG } from '../../elements/loot/relicData';
import { GAME_ASSETS } from '../../assets/assetPaths';
import { formatCurrency } from '../../utils/format';

interface ChestRewardModalProps {
  reward: ChestRewardSummary;
  onClose: () => void;
}

export const ChestRewardModal: React.FC<ChestRewardModalProps> = ({
  reward,
  onClose,
}) => {
  const [imgErr, setImgErr] = useState(false);
  const chestCount = reward.chestCount ?? 1;
  const relicUpgrades =
    reward.relicUpgrades && reward.relicUpgrades.length > 0
      ? reward.relicUpgrades
      : reward.relicId
        ? [{ relicId: reward.relicId, newRank: reward.relicNewRank, levelsGained: 1 }]
        : [];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="chest-modal-title"
    >
      <div className="w-full max-w-md max-h-[90vh] overflow-y-auto rounded-lg border border-[#E5A93B]/60 bg-[#1D1A17] p-6 shadow-2xl text-center">
        <div className="mx-auto h-24 w-24 overflow-hidden rounded-lg border border-[#E5A93B]/60 bg-[#141210] flex items-center justify-center">
          {!imgErr ? (
            <img
              src={GAME_ASSETS.treasureChest}
              alt="Boss Treasure Chest"
              referrerPolicy="no-referrer"
              onError={() => setImgErr(true)}
              className="h-full w-full object-cover"
            />
          ) : (
            <PackageOpen className="h-10 w-10 text-[#E5A93B]" />
          )}
        </div>

        <h2
          id="chest-modal-title"
          className="mt-4 font-display text-xl font-bold text-[#F5C768]"
        >
          {chestCount > 1 ? `All ${chestCount} Boss Chests Opened` : 'Boss Chest Opened'}
        </h2>
        <p className="mt-1 text-xs text-[#A89F91]">
          {chestCount > 1
            ? `Collected ${chestCount} waiting chests · Up to Wave ${reward.waveNumber}`
            : `Plundered from ${reward.bossName} · Wave ${reward.waveNumber}`}
        </p>

        <div className="mt-5 grid grid-cols-2 gap-3 text-left">
          <div className="rounded-md border border-[#3A332C] bg-[#141210] p-3">
            <div className="flex items-center gap-1.5 text-xs text-[#A89F91]">
              <Coins className="h-3.5 w-3.5 text-[#E5A93B]" />
              Bonus Gold
            </div>
            <div className="mt-1 font-mono-nums text-base font-bold text-[#F5C768]">
              +{formatCurrency(reward.goldAwarded)}
            </div>
          </div>

          <div className="rounded-md border border-[#3A332C] bg-[#141210] p-3">
            <div className="flex items-center gap-1.5 text-xs text-[#A89F91]">
              <Gem className="h-3.5 w-3.5 text-[#9B6BFF]" />
              Vault Gems
            </div>
            <div className="mt-1 font-mono-nums text-base font-bold text-[#C084FC]">
              +{reward.gemsAwarded}
            </div>
          </div>
        </div>

        {relicUpgrades.length > 0 && (
          <div className="mt-3 rounded-md border border-[#9B6BFF]/50 bg-[#211B2B] p-3.5 text-left space-y-2.5">
            {relicUpgrades.map((entry) => {
              const relic = RELIC_CATALOG[entry.relicId];
              return (
                <div key={entry.relicId}>
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#F4EFE6]">
                      <Crown className="h-3.5 w-3.5 text-[#9B6BFF] shrink-0" />
                      {relic.name}
                      {entry.levelsGained > 1 && (
                        <span className="font-mono-nums text-[#C084FC]">
                          (+{entry.levelsGained})
                        </span>
                      )}
                    </span>
                    <span className="font-mono-nums text-xs font-bold text-[#C084FC] shrink-0">
                      Rank {entry.newRank}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-[#D6CEC2]">
                    {relic.formatBonus(entry.newRank)} permanently across all Prestiges.
                  </p>
                </div>
              );
            })}
          </div>
        )}

        <div className="mt-5">
          <button
            type="button"
            onClick={onClose}
            className="w-full rounded-md bg-[#E5A93B] px-4 py-2.5 text-sm font-bold text-[#141210] hover:bg-[#F5C768] transition-colors cursor-pointer"
          >
            Claim Loot
          </button>
        </div>
      </div>
    </div>
  );
};
