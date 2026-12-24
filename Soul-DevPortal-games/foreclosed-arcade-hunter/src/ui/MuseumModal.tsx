import React from 'react';
import { Coins, Landmark, Lock, X } from 'lucide-react';
import { CABINET_CATALOG, RARITY_COLORS } from '../data/CabinetCatalog';
import { AudioSynth } from '../engine/AudioSynth';
import { HQ_TIERS } from '../systems/UpgradeConfig';

interface MuseumModalProps {
  museumIds: string[];
  hqTier: number;
  pendingCoins: number;
  onCollectCoins: () => void;
  onClose: () => void;
}

export const MuseumModal: React.FC<MuseumModalProps> = ({
  museumIds,
  hqTier,
  pendingCoins,
  onCollectCoins,
  onClose,
}) => {
  const hq = HQ_TIERS[hqTier] ?? HQ_TIERS[0];
  const basePerMin = CABINET_CATALOG.filter((c) => museumIds.includes(c.id)).reduce(
    (sum, c) => sum + c.passiveIncomePerMin,
    0
  );
  const effectivePerMin = Math.round(basePerMin * hq.passiveMultiplier);

  return (
    <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-md p-3 sm:p-6">
      <div className="w-full max-w-5xl max-h-[90vh] flex flex-col rounded-2xl border border-zinc-800 bg-[#121212]/95 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-zinc-800 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-600/20 border border-blue-500/40 flex items-center justify-center text-blue-400">
              <Landmark className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg sm:text-xl font-black text-white">
                Personal Arcade Museum ({museumIds.length}/60)
              </h2>
              <p className="text-xs text-zinc-400">
                {hq.name} ({hq.passiveMultiplier}x) • Earning{' '}
                <strong className="text-amber-400">
                  ${effectivePerMin.toLocaleString()}/min
                </strong>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              disabled={pendingCoins <= 0}
              onClick={() => {
                AudioSynth.cashRegisterChime();
                onCollectCoins();
              }}
              className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold flex items-center gap-1.5 transition ${
                pendingCoins > 0
                  ? 'bg-amber-500 hover:bg-amber-400 text-zinc-950 cursor-pointer shadow-lg shadow-amber-500/20'
                  : 'bg-zinc-800 text-zinc-500 cursor-not-allowed'
              }`}
            >
              <Coins className="w-4 h-4" />
              Collect Passive Coins (${pendingCoins.toLocaleString()})
            </button>

            <button
              onClick={onClose}
              className="p-2 rounded-lg border border-zinc-800 bg-zinc-900 hover:bg-zinc-800 text-zinc-400 hover:text-white transition cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Progress Bar */}
        <div className="px-5 py-2.5 bg-zinc-950/70 border-b border-zinc-800/70">
          <div className="w-full h-2 rounded-full bg-zinc-800 overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-blue-500 via-purple-500 to-amber-400 transition-all duration-300"
              style={{ width: `${(museumIds.length / CABINET_CATALOG.length) * 100}%` }}
            />
          </div>
        </div>

        {/* 60-Slot Collector Grid */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
          {CABINET_CATALOG.map((cab) => {
            const owned = museumIds.includes(cab.id);
            const rStyle = RARITY_COLORS[cab.rarity];

            return (
              <div
                key={cab.id}
                className={`rounded-xl border p-3 flex flex-col justify-between gap-2 transition ${
                  owned
                    ? 'bg-zinc-900/90'
                    : 'border-zinc-800/60 bg-zinc-950/80 opacity-60'
                }`}
                style={{
                  borderColor: owned ? rStyle.border : undefined,
                  boxShadow: owned ? `0 0 14px -6px ${rStyle.glow}` : undefined,
                }}
              >
                <div className="flex items-center justify-between gap-1">
                  <span
                    className="text-[9px] font-bold uppercase px-1.5 py-0.5 rounded border"
                    style={{
                      color: owned ? rStyle.text : '#71717a',
                      borderColor: owned ? rStyle.border : '#27272a',
                      backgroundColor: owned ? rStyle.bg : 'transparent',
                    }}
                  >
                    {cab.rarity}
                  </span>
                  <span className="text-[10px] text-zinc-500">
                    {owned ? cab.year : '????'}
                  </span>
                </div>

                <div className="flex items-center gap-2 my-1">
                  <div
                    className="w-7 h-7 rounded-md shrink-0 flex items-center justify-center border border-zinc-700"
                    style={{
                      backgroundColor: owned ? cab.primaryColor : '#18181b',
                    }}
                  >
                    {!owned ? (
                      <Lock className="w-3.5 h-3.5 text-zinc-600" />
                    ) : (
                      <span
                        className="w-3 h-3 rounded-sm"
                        style={{ backgroundColor: cab.screenColor }}
                      />
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-zinc-100 truncate">
                      {owned ? cab.name : 'Undiscovered'}
                    </div>
                    <div className="text-[10px] text-zinc-400 truncate">
                      {owned
                        ? `+$${Math.round(cab.passiveIncomePerMin * hq.passiveMultiplier)}/m`
                        : cab.shape.toUpperCase()}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
