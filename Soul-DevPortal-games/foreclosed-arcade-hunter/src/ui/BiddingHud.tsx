import React from 'react';
import { Gavel, SkipForward } from 'lucide-react';
import type { AuctionSnapshot } from '../systems/AuctionEngine';

interface BiddingHudProps {
  snapshot: AuctionSnapshot;
  playerCash: number;
  unitNumber: number;
  onBid: (increment: number) => void;
  onPass: () => void;
}

export const BiddingHud: React.FC<BiddingHudProps> = ({
  snapshot,
  playerCash,
  unitNumber,
  onBid,
  onPass,
}) => {
  const { currentBid, highestBidder, highestBidderName, gavelTimeLeft, gavelStage, rivals } =
    snapshot;

  const isPlayerLeading = highestBidder === 'player';
  const progressPct = Math.max(0, Math.min(100, (gavelTimeLeft / 5.0) * 100));
  const circumference = 2 * Math.PI * 24;
  const strokeDashoffset = circumference * (1 - progressPct / 100);

  const stageLabel =
    gavelStage === 'sold'
      ? 'SOLD!'
      : gavelStage === 'twice'
      ? 'GOING TWICE!'
      : gavelStage === 'once'
      ? 'GOING ONCE!'
      : 'BIDDING OPEN';

  const stageColor =
    gavelStage === 'twice'
      ? 'text-red-400'
      : gavelStage === 'once'
      ? 'text-amber-400'
      : 'text-blue-400';

  const canOpenBid = highestBidder === null && playerCash >= currentBid;

  return (
    <div className="absolute inset-x-0 bottom-0 z-30 p-3 sm:p-5 pointer-events-none">
      <div className="max-w-4xl mx-auto flex flex-col gap-3 pointer-events-auto">
        {/* Rivals Row */}
        <div className="grid grid-cols-3 gap-2 sm:gap-3">
          {rivals.map((r) => {
            const isLeader = highestBidder === r.def.id;
            return (
              <div
                key={r.def.id}
                className={`relative rounded-xl border px-3 py-2.5 backdrop-blur-md transition ${
                  r.isOut
                    ? 'border-zinc-800/70 bg-zinc-950/75 opacity-55'
                    : isLeader
                    ? 'border-amber-500/70 bg-[#121212]/95 shadow-lg shadow-amber-500/10'
                    : 'border-zinc-800 bg-[#121212]/90'
                }`}
              >
                {/* Reaction Bubble */}
                {r.bubbleText && (
                  <div
                    className={`absolute -top-7 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-bold shadow-md border ${
                      r.mood === 'bluffing'
                        ? 'bg-purple-950/95 border-purple-500/60 text-purple-200'
                        : r.mood === 'sweating'
                        ? 'bg-amber-950/95 border-amber-500/60 text-amber-200'
                        : r.mood === 'out'
                        ? 'bg-zinc-900 border-zinc-700 text-zinc-400'
                        : 'bg-blue-950/95 border-blue-500/60 text-blue-200'
                    }`}
                  >
                    {r.bubbleText}
                  </div>
                )}

                <div className="flex items-center gap-2.5">
                  <div
                    className="w-9 h-9 rounded-lg flex items-center justify-center text-lg shrink-0 border border-zinc-700 bg-zinc-900"
                    style={{ borderColor: isLeader ? r.def.accentColor : undefined }}
                  >
                    {r.def.avatarEmoji}
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-zinc-100 truncate">
                      {r.def.name}
                    </div>
                    <div className="text-[10px] text-zinc-400 truncate">
                      {r.isOut ? 'Out of bidding' : isLeader ? 'High Bidder' : r.def.title}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Main Bidding Bar */}
        <div className="rounded-2xl border border-zinc-800 bg-[#121212]/95 backdrop-blur-md p-3.5 sm:p-4 shadow-2xl flex flex-col sm:flex-row items-center justify-between gap-4">
          {/* Left: Current Bid & Gavel Timer Ring */}
          <div className="flex items-center gap-4 w-full sm:w-auto justify-between sm:justify-start">
            <div className="relative w-14 h-14 shrink-0 flex items-center justify-center">
              <svg className="w-14 h-14 -rotate-90" viewBox="0 0 56 56">
                <circle
                  cx="28"
                  cy="28"
                  r="24"
                  fill="none"
                  stroke="#27272a"
                  strokeWidth="4"
                />
                <circle
                  cx="28"
                  cy="28"
                  r="24"
                  fill="none"
                  stroke={
                    gavelStage === 'twice'
                      ? '#ef4444'
                      : gavelStage === 'once'
                      ? '#eab308'
                      : '#2563eb'
                  }
                  strokeWidth="4"
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  strokeDashoffset={strokeDashoffset}
                  className="transition-all duration-100"
                />
              </svg>
              <Gavel className="w-5 h-5 text-zinc-200 absolute" />
            </div>

            <div>
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                  Unit #{unitNumber}
                </span>
                <span className={`text-[11px] font-black uppercase tracking-wider ${stageColor}`}>
                  {stageLabel} ({gavelTimeLeft.toFixed(1)}s)
                </span>
              </div>
              <div className="text-2xl sm:text-3xl font-black text-white tabular-nums">
                ${currentBid.toLocaleString()}
              </div>
              <div className="text-xs text-zinc-400">
                Leader:{' '}
                <span
                  className={
                    isPlayerLeading
                      ? 'text-emerald-400 font-bold'
                      : 'text-amber-300 font-semibold'
                  }
                >
                  {highestBidderName}
                </span>
              </div>
            </div>
          </div>

          {/* Right: Quick Bid Buttons */}
          <div className="flex flex-wrap items-center justify-end gap-2 w-full sm:w-auto">
            {canOpenBid && (
              <button
                onClick={() => onBid(0)}
                className="px-3.5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs sm:text-sm transition cursor-pointer"
              >
                Bid ${currentBid.toLocaleString()}
              </button>
            )}

            {[100, 500, 2000].map((inc) => {
              const disabled = isPlayerLeading || playerCash < currentBid + inc;
              return (
                <button
                  key={inc}
                  disabled={disabled}
                  onClick={() => onBid(inc)}
                  className={`px-3.5 py-2.5 rounded-xl font-bold text-xs sm:text-sm transition cursor-pointer ${
                    disabled
                      ? 'bg-zinc-800/70 text-zinc-500 cursor-not-allowed'
                      : 'bg-blue-600 hover:bg-blue-500 active:scale-95 text-white shadow-md shadow-blue-600/20'
                  }`}
                >
                  +${inc.toLocaleString()}
                </button>
              );
            })}

            <button
              onClick={onPass}
              className="px-3.5 py-2.5 rounded-xl border border-zinc-700 bg-zinc-900 hover:bg-zinc-800 text-zinc-300 font-semibold text-xs sm:text-sm flex items-center gap-1.5 transition cursor-pointer"
            >
              <SkipForward className="w-3.5 h-3.5" />
              Pass
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
