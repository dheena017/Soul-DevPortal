import { Bot, X } from 'lucide-react';
import { formatRiceCompact } from '../game/engine/bigNumber.ts';
import { GameEngine, HudSnapshot } from '../game/engine/GameEngine.ts';

interface AutoWorkerModalProps {
  engine: GameEngine;
  snap: HudSnapshot;
  onClose: () => void;
  onChanged: () => void;
}

export function AutoWorkerModal({ engine, snap, onClose, onChanged }: AutoWorkerModalProps) {
  const scooperCost = engine.getAutoScooperCost();
  const dropperCost = engine.getAutoDropperCost();

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/60 p-3 backdrop-blur-sm">
      <div className="bamboo-panel flex w-full max-w-lg flex-col overflow-hidden rounded-3xl">
        <div className="flex items-center justify-between border-b-2 border-[#5d4037]/50 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <Bot className="h-6 w-6 text-[#1e5c8f]" />
            <div>
              <h2 className="font-display text-xl font-bold text-[#2b170d]">
                Hire Auto-Workers
              </h2>
              <p className="text-xs font-bold text-[#5d3a23]">
                Current Auto Output: +{formatRiceCompact(snap.autoPerSecond)} / sec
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

        <div className="flex flex-col gap-3 p-5">
          <div className="flex items-center justify-between gap-3 rounded-2xl border-2 border-[#6e4931] bg-[#f5e3c6]/85 p-4">
            <div>
              <div className="font-display text-base font-bold text-[#2b170d]">
                🤖 Auto-Scooper · Lv.{snap.autoScooperLevel}
              </div>
              <div className="text-xs font-semibold text-[#5d3a23]">
                Increases rice load carried by every 3D hauler moving left to right.
              </div>
            </div>
            <button
              type="button"
              disabled={snap.totalRice < scooperCost}
              onClick={() => {
                if (engine.buyAutoWorker('scooper')) onChanged();
              }}
              className="bamboo-btn bamboo-btn-emerald shrink-0 rounded-xl px-4 py-2 text-xs font-extrabold"
            >
              Hire · {formatRiceCompact(scooperCost)}
            </button>
          </div>

          <div className="flex items-center justify-between gap-3 rounded-2xl border-2 border-[#6e4931] bg-[#f5e3c6]/85 p-4">
            <div>
              <div className="font-display text-base font-bold text-[#2b170d]">
                🚚 Auto-Dropper · Lv.{snap.autoDropperLevel}
              </div>
              <div className="text-xs font-semibold text-[#5d3a23]">
                Adds faster delivery trips and parallel 3D workers pouring non-stop.
              </div>
            </div>
            <button
              type="button"
              disabled={snap.totalRice < dropperCost}
              onClick={() => {
                if (engine.buyAutoWorker('dropper')) onChanged();
              }}
              className="bamboo-btn bamboo-btn-emerald shrink-0 rounded-xl px-4 py-2 text-xs font-extrabold"
            >
              Hire · {formatRiceCompact(dropperCost)}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
