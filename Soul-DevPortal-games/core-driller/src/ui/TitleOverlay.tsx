import React, { useEffect, useState } from 'react';
import { Kbd } from './Panel';
import { Play, Compass, ArrowDown, Sparkles, DoorOpen, Package, RotateCcw, Volume2, VolumeX } from 'lucide-react';

interface TitleOverlayProps {
  hasSave: boolean;
  cash: number;
  bestDepth: number;
  relicCount: number;
  muted: boolean;
  onToggleMute: () => void;
  onContinue: () => void;
  onNewGame: () => void;
}

export const TitleOverlay: React.FC<TitleOverlayProps> = ({
  hasSave,
  cash,
  bestDepth,
  relicCount,
  muted,
  onToggleMute,
  onContinue,
  onNewGame,
}) => {
  const [confirmNew, setConfirmNew] = useState(false);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.code === 'Enter') {
        e.preventDefault();
        if (hasSave) onContinue();
        else onNewGame();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [hasSave, onContinue, onNewGame]);

  return (
    <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#09090b]/92 p-6 backdrop-blur-md">
      {/* Subtle cobalt radial glow */}
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_38%,rgba(37,99,235,0.16),transparent_58%)]" />

      <button
        onClick={onToggleMute}
        aria-label={muted ? 'Unmute audio' : 'Mute audio'}
        className="absolute right-4 top-4 z-20 flex h-10 w-10 items-center justify-center rounded-full border border-zinc-800 bg-[#121212]/90 text-zinc-300 transition hover:border-zinc-700 hover:text-white cursor-pointer"
      >
        {muted ? <VolumeX className="h-4 w-4 text-zinc-500" /> : <Volume2 className="h-4 w-4" />}
      </button>

      <div className="relative z-10 flex w-full max-w-lg flex-col items-center text-center">
        <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-blue-500/30 bg-blue-500/10 px-3.5 py-1 text-xs font-semibold uppercase tracking-widest text-blue-400">
          <Sparkles className="h-3.5 w-3.5" />
          Subterranean Mining Rig
        </div>

        <h1 className="text-5xl sm:text-6xl font-black tracking-tighter text-white">
          CORE <span className="text-[#2563EB]">DRILLER</span>
        </h1>
        <p className="mt-2.5 max-w-md text-sm text-zinc-400">
          Drill deep across 4 underground biomes, fill your cargo bag, and upgrade your rig at the surface.
        </p>

        {/* Primary Action Buttons */}
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          {hasSave ? (
            <>
              <button
                onClick={onContinue}
                className="inline-flex items-center gap-2.5 rounded-xl bg-[#2563EB] px-7 py-3.5 text-base font-bold text-white shadow-xl shadow-blue-600/30 transition hover:bg-blue-500 active:scale-95 cursor-pointer"
              >
                <Play className="h-5 w-5 fill-current" />
                CONTINUE
              </button>

              {!confirmNew ? (
                <button
                  onClick={() => setConfirmNew(true)}
                  className="inline-flex items-center gap-2 rounded-xl border border-zinc-700 bg-[#18181b] px-5 py-3.5 text-sm font-bold text-zinc-200 transition hover:bg-zinc-800 cursor-pointer"
                >
                  <RotateCcw className="h-4 w-4" />
                  New Game
                </button>
              ) : (
                <div className="flex items-center gap-2 rounded-xl border border-red-500/40 bg-red-500/10 px-3 py-2">
                  <button
                    onClick={() => {
                      setConfirmNew(false);
                      onNewGame();
                    }}
                    className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-red-500 cursor-pointer"
                  >
                    Confirm Reset
                  </button>
                  <button
                    onClick={() => setConfirmNew(false)}
                    className="px-2 text-xs font-semibold text-zinc-300 hover:text-white cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              )}
            </>
          ) : (
            <button
              onClick={() => onNewGame()}
              className="inline-flex items-center gap-2.5 rounded-xl bg-[#2563EB] px-8 py-4 text-base font-bold text-white shadow-xl shadow-blue-600/30 transition hover:bg-blue-500 active:scale-95 cursor-pointer"
            >
              <Play className="h-5 w-5 fill-current" />
              START DRILLING
            </button>
          )}
        </div>

        {/* Saved Progress Summary */}
        {hasSave && (
          <div className="mt-4 flex items-center gap-4 rounded-xl border border-zinc-800 bg-[#121212]/90 px-4 py-2 font-mono text-xs text-zinc-300">
            <span>
              Cash: <strong className="text-emerald-400">${cash.toLocaleString()}</strong>
            </span>
            <span className="text-zinc-700">•</span>
            <span>
              Depth: <strong className="text-amber-400">-{bestDepth}m</strong>
            </span>
            <span className="text-zinc-700">•</span>
            <span>
              Relics: <strong className="text-blue-400">{relicCount}/8</strong>
            </span>
          </div>
        )}

        {/* Controls */}
        <div className="mt-7 grid w-full grid-cols-2 gap-2.5 text-left sm:grid-cols-4">
          {[
            { icon: ArrowDown, color: 'text-blue-400', keys: ['W', 'A', 'S', 'D'], label: 'Drill & fly' },
            { icon: DoorOpen, color: 'text-emerald-400', keys: ['E'], label: 'Enter buildings' },
            { icon: Compass, color: 'text-indigo-400', keys: ['Space', 'F'], label: 'Radar & cannon' },
            { icon: Package, color: 'text-amber-400', keys: ['Q'], label: 'Inventory' },
          ].map(({ icon: Icon, color, keys, label }) => (
            <div key={label} className="flex flex-col gap-2 rounded-xl border border-zinc-800/80 bg-[#121214]/90 p-3">
              <Icon className={`h-4 w-4 ${color}`} />
              <div className="flex flex-wrap gap-1">
                {keys.map((k) => (
                  <Kbd key={k}>{k}</Kbd>
                ))}
              </div>
              <div className="text-xs text-zinc-400">{label}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
