import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Coins,
  Landmark,
  Sparkles,
  Tv,
  Wrench,
} from 'lucide-react';
import { RARITY_COLORS } from '../data/CabinetCatalog';
import { AudioSynth } from '../engine/AudioSynth';
import type { LotItem } from '../systems/LotGenerator';
import { PortalAdapter } from '../systems/PortalAdapter';
import { getRestoreMultiplier } from '../systems/UpgradeConfig';

interface RevealModalProps {
  items: LotItem[];
  paidPrice: number;
  museumIds: string[];
  restorationBenchLevel: number;
  onResolveItem: (uid: string, decision: 'sold' | 'museum', finalValue: number) => void;
  onRestoreItem: (uid: string, restoredValue: number) => void;
  onFinishLot: (doubleBonusAmount: number) => void;
}

export const RevealModal: React.FC<RevealModalProps> = ({
  items,
  paidPrice,
  museumIds,
  restorationBenchLevel,
  onResolveItem,
  onRestoreItem,
  onFinishLot,
}) => {
  const [restoringUid, setRestoringUid] = useState<string | null>(null);
  const [restorePoints, setRestorePoints] = useState<Array<{ id: number; x: number; y: number; done: boolean }>>([]);
  const [restoreTimeLeft, setRestoreTimeLeft] = useState<number>(5.0);
  const [doubledClaimed, setDoubledClaimed] = useState(false);
  const [adLoading, setAdLoading] = useState(false);

  const pendingItems = items.filter((it) => it.decision === 'pending');
  const allResolved = pendingItems.length === 0;

  const totalSoldCash = items
    .filter((it) => it.decision === 'sold')
    .reduce((sum, it) => sum + (it.restored ? it.restoredValue : it.trueValue), 0);

  const museumAddedCount = items.filter((it) => it.decision === 'museum').length;
  const netProfit = totalSoldCash - paidPrice;

  // Restoration mini-game timer
  useEffect(() => {
    if (!restoringUid) return;
    const interval = setInterval(() => {
      setRestoreTimeLeft((prev) => {
        if (prev <= 0.1) {
          clearInterval(interval);
          setRestoringUid(null);
          AudioSynth.crtStatic();
          return 0;
        }
        return prev - 0.1;
      });
    }, 100);
    return () => clearInterval(interval);
  }, [restoringUid]);

  const startRestoration = (item: LotItem) => {
    setRestoringUid(item.uid);
    setRestoreTimeLeft(5.0);
    setRestorePoints([
      { id: 1, x: 22 + Math.random() * 16, y: 28 + Math.random() * 20, done: false },
      { id: 2, x: 46 + Math.random() * 16, y: 52 + Math.random() * 22, done: false },
      { id: 3, x: 66 + Math.random() * 16, y: 26 + Math.random() * 24, done: false },
    ]);
    AudioSynth.crtStatic();
  };

  const handlePointClick = (pointId: number) => {
    if (!restoringUid) return;
    AudioSynth.solderSizzle();
    setRestorePoints((prev) => {
      const next = prev.map((p) => (p.id === pointId ? { ...p, done: true } : p));
      if (next.every((p) => p.done)) {
        const target = items.find((i) => i.uid === restoringUid);
        if (target) {
          const mult = getRestoreMultiplier(restorationBenchLevel);
          const newVal = Math.round(target.spec.baseValue * mult * 0.5 * 2); // baseValue * mult
          onRestoreItem(target.uid, Math.round(target.spec.baseValue * (mult / 2) * 2));
          // Cleanly: damaged is ~0.45-0.5x baseValue, restored becomes baseValue * (mult/2) -> at level 0 (2.0x) = 1.0x -> 2x damaged!
          const actualRestoredVal = Math.round(target.trueValue * mult);
          onRestoreItem(target.uid, actualRestoredVal);
          AudioSynth.upgradeChime();
          void newVal;
        }
        setTimeout(() => setRestoringUid(null), 180);
      }
      return next;
    });
  };

  const handleDoublePayoutAd = async () => {
    if (doubledClaimed || adLoading || totalSoldCash <= 0) return;
    setAdLoading(true);
    const ok = await PortalAdapter.requestRewardedAd('double_lot_payout');
    setAdLoading(false);
    if (ok) {
      setDoubledClaimed(true);
      AudioSynth.cashRegisterChime();
      onFinishLot(totalSoldCash);
    }
  };

  const restoringItem = restoringUid ? items.find((i) => i.uid === restoringUid) : null;

  return (
    <div className="absolute inset-0 z-40 flex items-center justify-center bg-black/75 backdrop-blur-md p-3 sm:p-6">
      <div className="w-full max-w-4xl max-h-[90vh] flex flex-col rounded-2xl border border-zinc-800 bg-[#121212]/95 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-zinc-800 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg sm:text-xl font-black text-white">
              Unit Tear-Down &amp; Appraisal
            </h2>
            <p className="text-xs text-zinc-400">
              Paid <strong className="text-zinc-200">${paidPrice.toLocaleString()}</strong> •{' '}
              Sold Cash:{' '}
              <strong className="text-emerald-400">${totalSoldCash.toLocaleString()}</strong> •{' '}
              Museum:{' '}
              <strong className="text-blue-400">{museumAddedCount}</strong>
            </p>
          </div>
          <div
            className={`px-3 py-1.5 rounded-lg text-xs font-bold border ${
              netProfit >= 0
                ? 'bg-emerald-950/50 border-emerald-500/40 text-emerald-400'
                : 'bg-red-950/50 border-red-500/40 text-red-400'
            }`}
          >
            Net: {netProfit >= 0 ? '+' : ''}${netProfit.toLocaleString()}
          </div>
        </div>

        {/* Restoration Mini-Game Overlay */}
        {restoringItem ? (
          <div className="p-6 flex-1 flex flex-col items-center justify-center gap-4">
            <div className="text-center">
              <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-400 mb-1">
                <Wrench className="w-4 h-4" /> Quick Restoration ({restoreTimeLeft.toFixed(1)}s)
              </div>
              <h3 className="text-lg font-bold text-white">
                Click all 3 glowing solder joints on {restoringItem.spec.name}!
              </h3>
            </div>

            <div className="relative w-full max-w-md h-56 rounded-xl border-2 border-zinc-700 bg-zinc-950 overflow-hidden shadow-inner">
              {/* PCB Traces Background */}
              <div
                className="absolute inset-0 opacity-25"
                style={{
                  backgroundImage:
                    'radial-gradient(#22c55e 1px, transparent 1px), linear-gradient(to right, #14532d 1px, transparent 1px)',
                  backgroundSize: '20px 20px',
                }}
              />
              {restorePoints.map((pt) => (
                <button
                  key={pt.id}
                  disabled={pt.done}
                  onClick={() => handlePointClick(pt.id)}
                  style={{ left: `${pt.x}%`, top: `${pt.y}%` }}
                  className={`absolute -translate-x-1/2 -translate-y-1/2 w-11 h-11 rounded-full flex items-center justify-center font-bold text-xs transition cursor-pointer ${
                    pt.done
                      ? 'bg-emerald-500/30 border-2 border-emerald-400 text-emerald-300 scale-90'
                      : 'bg-amber-500 hover:bg-amber-400 border-2 border-yellow-200 text-zinc-950 animate-pulse shadow-lg shadow-amber-500/50'
                  }`}
                >
                  {pt.done ? '✓' : '⚡'}
                </button>
              ))}
            </div>
          </div>
        ) : (
          /* Item List */
          <div className="flex-1 overflow-y-auto p-4 sm:p-5 grid grid-cols-1 sm:grid-cols-2 gap-3">
            {items.map((item) => {
              const rStyle = RARITY_COLORS[item.spec.rarity];
              const isFake = item.condition === 'Bootleg Fake';
              const isDamaged =
                item.condition === 'Fried Motherboard' || item.condition === 'Water Damaged';
              const canRestore = isDamaged && !item.restored && item.decision === 'pending';
              const currentVal = item.restored ? item.restoredValue : item.trueValue;
              const alreadyInMuseum = museumIds.includes(item.spec.id);

              return (
                <div
                  key={item.uid}
                  className={`rounded-xl border p-3.5 flex flex-col justify-between gap-3 transition ${
                    item.decision !== 'pending'
                      ? 'border-zinc-800/60 bg-zinc-900/40 opacity-70'
                      : isFake
                      ? 'border-red-500/40 bg-red-950/15'
                      : 'border-zinc-800 bg-zinc-900/80'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span
                          className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full border"
                          style={{
                            color: rStyle.text,
                            borderColor: rStyle.border,
                            backgroundColor: rStyle.bg,
                          }}
                        >
                          {item.spec.rarity}
                        </span>
                        <span className="text-[11px] text-zinc-500">
                          {item.spec.year}
                        </span>
                      </div>
                      <h4 className="text-sm font-bold text-white mt-1">
                        {item.spec.name}
                      </h4>
                    </div>

                    <div className="text-right shrink-0">
                      <div className="text-sm font-black text-emerald-400">
                        ${currentVal.toLocaleString()}
                      </div>
                      {item.restored && (
                        <div className="text-[10px] font-bold text-amber-400">
                          MINT RESTORED
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Condition Badge */}
                  <div className="flex items-center gap-2 text-xs">
                    {isFake ? (
                      <span className="inline-flex items-center gap-1 text-red-400 font-semibold">
                        <AlertTriangle className="w-3.5 h-3.5" />
                        Bootleg Fake — {item.spec.fakeClue}
                      </span>
                    ) : item.restored ? (
                      <span className="inline-flex items-center gap-1 text-emerald-400 font-semibold">
                        <Sparkles className="w-3.5 h-3.5" />
                        Mint Restored (2x Value!)
                      </span>
                    ) : isDamaged ? (
                      <span className="inline-flex items-center gap-1 text-amber-400 font-semibold">
                        <Tv className="w-3.5 h-3.5" />
                        {item.condition}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-emerald-400 font-semibold">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Intact PCB
                      </span>
                    )}
                  </div>

                  {/* Action Buttons */}
                  {item.decision === 'pending' ? (
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      {canRestore && (
                        <button
                          onClick={() => startRestoration(item)}
                          className="flex-1 px-2.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white font-bold text-xs flex items-center justify-center gap-1 transition cursor-pointer"
                        >
                          <Wrench className="w-3.5 h-3.5" />
                          Restore (5s)
                        </button>
                      )}
                      <button
                        onClick={() => {
                          if (isFake) AudioSynth.fakeBuzzer();
                          else AudioSynth.cashRegisterChime();
                          onResolveItem(item.uid, 'sold', currentVal);
                        }}
                        className="flex-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center justify-center gap-1 transition cursor-pointer"
                      >
                        <Coins className="w-3.5 h-3.5" />
                        Sell
                      </button>
                      {!isFake && (
                        <button
                          onClick={() => {
                            AudioSynth.museumCoinDrop();
                            onResolveItem(item.uid, 'museum', currentVal);
                          }}
                          className="flex-1 px-2.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs flex items-center justify-center gap-1 transition cursor-pointer"
                        >
                          <Landmark className="w-3.5 h-3.5" />
                          {alreadyInMuseum ? 'Museum (Dup)' : 'Museum ★'}
                        </button>
                      )}
                    </div>
                  ) : (
                    <div className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                      {item.decision === 'sold' ? 'Sold for Cash' : 'Sent to Museum'}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-zinc-800 bg-zinc-950/80 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-zinc-400">
            {allResolved
              ? 'All items processed! Ready for the next unit.'
              : `${pendingItems.length} item${pendingItems.length === 1 ? '' : 's'} remaining`}
          </div>

          <div className="flex items-center gap-2.5">
            {allResolved && totalSoldCash > 0 && !doubledClaimed && (
              <button
                disabled={adLoading}
                onClick={handleDoublePayoutAd}
                className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-bold text-xs sm:text-sm transition cursor-pointer"
              >
                {adLoading ? 'Loading Bonus...' : '2x Lot Payout (Ad Bonus)'}
              </button>
            )}

            <button
              disabled={!allResolved}
              onClick={() => onFinishLot(0)}
              className={`px-5 py-2 rounded-xl font-bold text-xs sm:text-sm transition ${
                allResolved
                  ? 'bg-blue-600 hover:bg-blue-500 text-white cursor-pointer'
                  : 'bg-zinc-800 text-zinc-500 cursor-not-allowed'
              }`}
            >
              NEXT UNIT →
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
