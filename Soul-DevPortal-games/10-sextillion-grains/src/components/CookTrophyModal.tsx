import { Flame, Lock, Trophy, X } from 'lucide-react';
import { formatRiceCompact } from '../game/engine/bigNumber.ts';
import { MONUMENTS } from '../game/engine/config.ts';
import { GameEngine, HudSnapshot } from '../game/engine/GameEngine.ts';
import { TrophyViewerCanvas } from './TrophyViewerCanvas.tsx';

interface CookTrophyModalProps {
  engine: GameEngine;
  snap: HudSnapshot;
  onClose: () => void;
  onCooked: () => void;
}

export function CookTrophyModal({ engine, snap, onClose, onCooked }: CookTrophyModalProps) {
  const canCook = snap.eligibleMonuments.length > 0 || snap.totalRice >= 10_000;
  const peak = Math.max(snap.lifetimeRice, snap.totalRice);

  const handleCook = () => {
    const unlocked = engine.cookPile();
    if (unlocked.length >= 0 && canCook) {
      onCooked();
    }
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/65 p-3 backdrop-blur-sm">
      <div className="bamboo-panel flex max-h-[88dvh] w-full max-w-4xl flex-col overflow-hidden rounded-3xl">
        <div className="flex items-center justify-between border-b-2 border-[#5d4037]/50 px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <Trophy className="h-6 w-6 text-[#9e5b00]" />
            <div>
              <h2 className="font-display text-xl font-bold text-[#2b170d]">
                Cook the Pile & 3D Monument Shelf
              </h2>
              <p className="text-xs font-bold text-[#5d3a23]">
                Global Permanent Bonus: {Math.round(snap.permanentMultiplier * 100)}% ({snap.cookCount} Cooks) · Drag 3D trophies to spin!
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="bamboo-btn flex h-9 w-9 items-center justify-center rounded-xl"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="bamboo-scroll flex flex-col gap-4 overflow-y-auto p-4 sm:p-5">
          {/* Monument 3D Grid */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {MONUMENTS.map((m) => {
              const unlocked = snap.unlockedMonuments.includes(m.id);
              const eligible = snap.eligibleMonuments.includes(m.id);
              return (
                <div
                  key={m.id}
                  className={`flex flex-col gap-2 rounded-2xl border-2 p-3 ${
                    unlocked
                      ? 'border-[#9e6200] bg-[#ffeab5]/95'
                      : eligible
                        ? 'border-[#0097a7] bg-[#dffaff]/90'
                        : 'border-[#6e4931] bg-[#f5e3c6]/75'
                  }`}
                >
                  <TrophyViewerCanvas monumentId={m.id} unlocked={unlocked || eligible} />
                  <div className="flex items-center justify-between">
                    <div className="font-display text-sm font-bold text-[#2b170d]">
                      {m.emoji} {m.name}
                    </div>
                    {unlocked ? (
                      <span className="rounded-full bg-[#2ecc71] px-2 py-0.5 text-[10px] font-extrabold text-[#062b16]">
                        OWNED
                      </span>
                    ) : eligible ? (
                      <span className="rounded-full bg-[#00e5ff] px-2 py-0.5 text-[10px] font-extrabold text-[#022b33]">
                        READY!
                      </span>
                    ) : (
                      <span className="flex items-center gap-0.5 rounded-full bg-[#3b261e]/20 px-2 py-0.5 text-[10px] font-bold text-[#4a2b18]">
                        <Lock className="h-3 w-3" /> {formatRiceCompact(m.milestoneRice)}
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] font-semibold text-[#5d3a23]">{m.description}</p>
                </div>
              );
            })}
          </div>

          {/* Cook Action Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-[#6e4931] bg-[#3b261e]/90 p-4 text-[#fff4dc]">
            <div>
              <div className="font-display text-base font-bold">
                Peak Rice Reached: {formatRiceCompact(peak)}
              </div>
              <div className="text-xs font-semibold text-[#f3d7b3]">
                {snap.eligibleMonuments.length > 0
                  ? `Cooking now permanently unlocks ${snap.eligibleMonuments.length} new 3D Monument(s)!`
                  : 'Reach 10K, 10M, 10B, or 10²² grains to unlock permanent 3D Monuments.'}
              </div>
            </div>
            <button
              type="button"
              disabled={!canCook}
              onClick={handleCook}
              className={`bamboo-btn font-display flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-bold ${
                snap.eligibleMonuments.length > 0 ? 'bamboo-btn-active' : ''
              }`}
            >
              <Flame className="h-4 w-4 text-[#8c2d19]" />
              Cook the Pile
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
