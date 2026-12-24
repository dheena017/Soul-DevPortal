import React, { useEffect } from 'react';
import { Flashlight, Sparkles, Trophy, Zap } from 'lucide-react';

interface TitleOverlayProps {
  onStart: () => void;
  hasSave: boolean;
  cash: number;
  museumCount: number;
}

export const TitleOverlay: React.FC<TitleOverlayProps> = ({
  onStart,
  hasSave,
  cash,
  museumCount,
}) => {
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.code === 'Enter' || e.code === 'Space') {
        e.preventDefault();
        onStart();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [onStart]);

  return (
    <div className="absolute inset-0 z-40 flex items-center justify-center bg-black/80 backdrop-blur-md p-4">
      <div className="w-full max-w-xl rounded-2xl border border-zinc-800 bg-[#121212]/95 p-7 shadow-2xl text-center">
        <div className="inline-flex items-center gap-2 rounded-full border border-blue-500/30 bg-blue-500/10 px-3 py-1 text-xs font-semibold tracking-wider text-blue-400 uppercase mb-4">
          <Zap className="w-3.5 h-3.5" />
          Retro Storage Auction &amp; Inspection
        </div>

        <h1 className="text-3xl sm:text-5xl font-black tracking-tight text-white mb-3">
          FORECLOSED
          <span className="block text-transparent bg-clip-text bg-gradient-to-r from-blue-400 via-purple-400 to-emerald-400">
            ARCADE HUNTER
          </span>
        </h1>

        <p className="text-sm text-zinc-400 max-w-md mx-auto mb-6 leading-relaxed">
          Sweep pitch-black storage units with your Flashlight &amp; UV Scanner. Spot bootleg fakes, outbid rival collectors, restore damaged CRTs, and build a 60-machine Arcade Museum.
        </p>

        <div className="grid grid-cols-3 gap-2.5 mb-6 text-left">
          <div className="rounded-xl border border-zinc-800 bg-zinc-900/70 p-3">
            <Flashlight className="w-4 h-4 text-amber-400 mb-1.5" />
            <div className="text-xs font-bold text-zinc-100">12s Peek</div>
            <div className="text-[11px] text-zinc-400">Space / Right-Click to toggle UV</div>
          </div>
          <div className="rounded-xl border border-zinc-800 bg-zinc-900/70 p-3">
            <Sparkles className="w-4 h-4 text-purple-400 mb-1.5" />
            <div className="text-xs font-bold text-zinc-100">Live Bidding</div>
            <div className="text-[11px] text-zinc-400">Read rival bluffs &amp; tells</div>
          </div>
          <div className="rounded-xl border border-zinc-800 bg-zinc-900/70 p-3">
            <Trophy className="w-4 h-4 text-emerald-400 mb-1.5" />
            <div className="text-xs font-bold text-zinc-100">60-Cab Vault</div>
            <div className="text-[11px] text-zinc-400">Restore &amp; earn passive coins</div>
          </div>
        </div>

        {hasSave && (
          <div className="mb-5 flex items-center justify-center gap-4 text-xs text-zinc-400">
            <span>
              Saved Bankroll:{' '}
              <strong className="text-emerald-400">${cash.toLocaleString()}</strong>
            </span>
            <span>•</span>
            <span>
              Museum:{' '}
              <strong className="text-blue-400">{museumCount}/60</strong>
            </span>
          </div>
        )}

        <button
          onClick={onStart}
          className="w-full sm:w-auto px-10 py-3.5 rounded-xl bg-blue-600 hover:bg-blue-500 active:scale-[0.98] text-white font-bold text-base tracking-wide transition cursor-pointer animate-pulse-glow"
        >
          {hasSave ? 'CONTINUE HUNT' : 'OPEN FIRST UNIT'}
        </button>

        <div className="mt-3 text-[11px] text-zinc-500">
          Press <kbd className="px-1.5 py-0.5 rounded bg-zinc-800 text-zinc-300">Enter</kbd> or{' '}
          <kbd className="px-1.5 py-0.5 rounded bg-zinc-800 text-zinc-300">Space</kbd> to start
        </div>
      </div>
    </div>
  );
};
