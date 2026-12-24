import React, { useState } from 'react';
import { Clock, Coins } from 'lucide-react';
import type { OfflineEarningsReport } from '../../types/game';
import { formatCurrency, formatDuration, formatGold, formatNumber } from '../../utils/format';
import { GAME_ASSETS } from '../../assets/assetPaths';

interface OfflineEarningsModalProps {
  report: OfflineEarningsReport;
  onCollect: () => void;
}

export const OfflineEarningsModal: React.FC<OfflineEarningsModalProps> = ({
  report,
  onCollect,
}) => {
  const [imgErr, setImgErr] = useState(false);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="offline-modal-title"
    >
      <div className="w-full max-w-md rounded-lg border border-[#3A332C] bg-[#1D1A17] p-6 shadow-2xl">
        <div className="flex items-center gap-3.5">
          <div className="h-14 w-14 shrink-0 overflow-hidden rounded-md border border-[#E5A93B]/50 bg-[#141210] flex items-center justify-center">
            {!imgErr ? (
              <img
                src={GAME_ASSETS.goblinForeman}
                alt="Goblin Foreman"
                referrerPolicy="no-referrer"
                onError={() => setImgErr(true)}
                className="h-full w-full object-cover"
              />
            ) : (
              <Clock className="h-6 w-6 text-[#E5A93B]" />
            )}
          </div>
          <div>
            <h2
              id="offline-modal-title"
              className="font-display text-lg font-bold text-[#F4EFE6]"
            >
              Welcome Back, Boss
            </h2>
            <p className="text-xs text-[#A89F91] mt-0.5">
              Your goblins kept the traps running while you were away.
            </p>
          </div>
        </div>

        <div className="mt-5 rounded-md border border-[#3A332C] bg-[#141210] p-4 space-y-2.5 text-xs">
          <div className="flex items-center justify-between">
            <span className="text-[#A89F91]">Time Away</span>
            <span className="font-mono-nums font-semibold text-[#F4EFE6]">
              {formatDuration(report.elapsedSeconds)}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-[#A89F91]">Estimated Heroes Defeated</span>
            <span className="font-mono-nums font-semibold text-[#F4EFE6]">
              {formatGold(report.estimatedHeroes)}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-[#A89F91]">Offline Yield Rate</span>
            <span className="font-mono-nums font-semibold text-[#F4EFE6]">
              {formatNumber(report.gpsRate)} GP/s
            </span>
          </div>
          <div className="border-t border-[#3A332C] pt-2.5 flex items-center justify-between text-sm">
            <span className="font-semibold text-[#F4EFE6]">Total Gold Collected</span>
            <span className="inline-flex items-center gap-1.5 font-mono-nums font-bold text-[#F5C768]">
              <Coins className="h-4 w-4 text-[#E5A93B]" />+{formatCurrency(report.goldEarned)}
            </span>
          </div>
        </div>

        <div className="mt-5">
          <button
            type="button"
            onClick={onCollect}
            className="w-full rounded-md bg-[#E5A93B] px-4 py-2.5 text-sm font-bold text-[#141210] hover:bg-[#F5C768] transition-colors cursor-pointer"
          >
            Collect Gold
          </button>
        </div>
      </div>
    </div>
  );
};
