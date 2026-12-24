import React, { useState } from 'react';
import { Coins, Gem, Play, Settings } from 'lucide-react';
import { GAME_ASSETS } from '../../assets/assetPaths';
import { TrapIcon } from '../../elements/traps/TrapIcon';

interface TitleScreenProps {
  hasSave: boolean;
  onStartGame: () => void;
  onOpenSettings: () => void;
}

const FLOATING_EMBERS = [
  { left: '8%', bottom: '12%', size: 3, dur: '6.5s', delay: '0s' },
  { left: '16%', bottom: '20%', size: 2.5, dur: '8.2s', delay: '1.4s' },
  { left: '28%', bottom: '10%', size: 3.5, dur: '7.4s', delay: '2.6s' },
  { left: '42%', bottom: '8%', size: 2.5, dur: '9.1s', delay: '0.8s' },
  { left: '58%', bottom: '14%', size: 3, dur: '6.9s', delay: '3.2s' },
  { left: '72%', bottom: '18%', size: 3.5, dur: '7.8s', delay: '1.1s' },
  { left: '84%', bottom: '12%', size: 2.5, dur: '8.5s', delay: '2.1s' },
  { left: '92%', bottom: '22%', size: 3, dur: '6.4s', delay: '0.4s' },
];

export const TitleScreen: React.FC<TitleScreenProps> = ({
  hasSave,
  onStartGame,
  onOpenSettings,
}) => {
  const [imgFailed, setImgFailed] = useState(false);
  const [imgLoaded, setImgLoaded] = useState(false);
  const [foremanErr, setForemanErr] = useState(false);
  const [chestErr, setChestErr] = useState(false);

  return (
    <div className="relative min-h-dvh w-full overflow-x-hidden overflow-y-auto bg-[#141210] flex items-center justify-center px-4 sm:px-6 py-14 sm:py-10">
      {/* Top-right Settings control */}
      <div className="absolute top-4 right-4 sm:top-5 sm:right-6 z-20">
        <button
          type="button"
          onClick={onOpenSettings}
          aria-label="Open Dungeon Settings"
          className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#4E4237]/80 bg-[#191613]/82 px-3 text-xs font-semibold text-[#EDE5D8] backdrop-blur-md shadow-[0_8px_20px_rgba(0,0,0,0.45)] hover:border-[#E5A93B]/65 hover:text-[#F5C768] transition-colors cursor-pointer whitespace-nowrap"
        >
          <Settings className="h-4 w-4 text-[#E5A93B] shrink-0" />
          <span className="hidden sm:inline">Settings</span>
        </button>
      </div>
      {/* Clipped backdrop layer so breathing scale animation cannot overflow or trigger scrollbars */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        {/* Torchlit Dungeon Vault Illustrated Backdrop — vibrant, smooth fade-in on load */}
        {!imgFailed ? (
          <img
            src={GAME_ASSETS.titleDungeonVault}
            alt="Torchlit underground goblin dungeon vault entrance"
            referrerPolicy="no-referrer"
            onLoad={() => setImgLoaded(true)}
            onError={() => setImgFailed(true)}
            className={`absolute inset-0 h-full w-full object-cover object-center contrast-[1.06] saturate-[1.08] animate-title-breathe will-change-transform transition-opacity duration-500 ${
              imgLoaded ? 'opacity-85' : 'opacity-0'
            }`}
          />
        ) : (
          <div className="absolute inset-0 bg-gradient-to-b from-[#251E17] via-[#1A1512] to-[#141210]" />
        )}

        {/* Sculpted vignette + warm torchlight bloom so artwork details shine while keeping AA contrast */}
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(ellipse 72% 62% at 50% 42%, rgba(20, 17, 14, 0.42) 0%, rgba(18, 15, 13, 0.72) 64%, rgba(12, 10, 9, 0.94) 100%)',
          }}
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(circle at 50% 34%, rgba(245, 169, 59, 0.16) 0%, rgba(217, 74, 56, 0.05) 38%, rgba(0, 0, 0, 0) 68%)',
          }}
        />
        <div className="absolute inset-x-0 bottom-0 h-44 bg-gradient-to-t from-[#120F0D] via-[#120F0D]/75 to-transparent" />

        {/* Rising golden torch embers */}
        <div className="absolute inset-0 overflow-hidden" aria-hidden="true">
          {FLOATING_EMBERS.map((ember, idx) => (
            <span
              key={idx}
              className="absolute rounded-full bg-[#F5C768] shadow-[0_0_8px_rgba(245,169,59,0.85)] animate-ember-rise"
              style={
                {
                  left: ember.left,
                  bottom: ember.bottom,
                  width: `${ember.size}px`,
                  height: `${ember.size}px`,
                  '--ember-dur': ember.dur,
                  '--ember-delay': ember.delay,
                } as React.CSSProperties
              }
            />
          ))}
        </div>
      </div>

      {/* Main Content */}
      <div className="relative z-10 w-full max-w-4xl text-center">
        <div className="inline-flex items-center gap-2 sm:gap-3 text-[11px] sm:text-xs font-semibold tracking-[0.2em] sm:tracking-[0.24em] text-[#F5C768] uppercase mb-2.5 sm:mb-3 drop-shadow">
          <span className="h-px w-6 sm:w-8 bg-gradient-to-r from-transparent to-[#E5A93B]" aria-hidden="true" />
          Underground Dungeon Tycoon
          <span className="h-px w-6 sm:w-8 bg-gradient-to-l from-transparent to-[#E5A93B]" aria-hidden="true" />
        </div>

        <h1 className="font-display text-4xl sm:text-6xl lg:text-7xl font-extrabold tracking-wide text-balance bg-gradient-to-b from-[#FFF8E1] via-[#F5C768] to-[#C88424] bg-clip-text text-transparent drop-shadow-[0_6px_22px_rgba(0,0,0,0.85)]">
          Goblin Vault Inc.
        </h1>

        <p className="mt-3 sm:mt-4 mx-auto max-w-xl text-sm sm:text-lg text-[#EDE5D8] leading-relaxed drop-shadow-[0_2px_10px_rgba(0,0,0,0.9)]">
          Heroes march down looking for glory. Build dungeon traps, hire goblin crews, collect dropped gold, and defend your vault.
        </p>

        {/* Primary Engraved Gold CTA */}
        <div className="mt-6 sm:mt-8 flex items-center justify-center">
          <button
            type="button"
            onClick={onStartGame}
            className="inline-flex items-center gap-2.5 rounded-lg border border-[#FEF08A]/50 bg-gradient-to-b from-[#F5C768] to-[#D4922A] px-8 sm:px-9 py-3.5 sm:py-4 text-base font-bold text-[#141210] shadow-[0_10px_32px_rgba(229,169,59,0.38),inset_0_1px_0_rgba(255,252,235,0.75)] transition-all duration-150 hover:brightness-105 hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F5C768] whitespace-nowrap cursor-pointer"
          >
            <Play className="h-5 w-5 fill-current" />
            {hasSave ? 'Continue Dungeon' : 'Start Dungeon'}
          </button>
        </div>

        {/* 3-Column Illustrated Pillar Cards */}
        <div className="mt-8 sm:mt-12 grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4 text-left">
          <div className="rounded-lg bg-[#191613]/82 backdrop-blur-md border border-[#4E4237]/80 p-5 shadow-[0_12px_28px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(245,199,104,0.14)]">
            <div className="flex items-center gap-1.5 mb-3">
              <div className="h-9 w-9 rounded-md border border-[#3A332C] bg-[#141210] flex items-center justify-center">
                <TrapIcon trapId="frost_rune" className="h-6 w-6" />
              </div>
              <div className="h-9 w-9 rounded-md border border-[#3A332C] bg-[#141210] flex items-center justify-center">
                <TrapIcon trapId="flame_brazier" className="h-6 w-6" />
              </div>
              <div className="h-9 w-9 rounded-md border border-[#3A332C] bg-[#141210] flex items-center justify-center">
                <TrapIcon trapId="lightning_coil" className="h-6 w-6" />
              </div>
            </div>
            <h2 className="font-display text-sm font-bold text-[#F5C768]">
              Synergistic Traps
            </h2>
            <p className="mt-1.5 text-xs text-[#C9BFA9] leading-relaxed">
              Pair Frost Runes with Spikes for Shatter bursts, or Flame Braziers with Lightning Coils for Overcharge blasts.
            </p>
          </div>

          <div className="rounded-lg bg-[#191613]/82 backdrop-blur-md border border-[#4E4237]/80 p-5 shadow-[0_12px_28px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(245,199,104,0.14)]">
            <div className="h-10 w-10 mb-3 overflow-hidden rounded-md border border-[#E5A93B]/45 bg-[#141210] flex items-center justify-center">
              {!foremanErr ? (
                <img
                  src={GAME_ASSETS.goblinForeman}
                  alt="Goblin Foreman"
                  referrerPolicy="no-referrer"
                  onError={() => setForemanErr(true)}
                  className="h-full w-full object-cover"
                />
              ) : (
                <Coins className="h-5 w-5 text-[#2EA06B]" />
              )}
            </div>
            <h2 className="font-display text-sm font-bold text-[#F5C768]">
              Goblin Crews
            </h2>
            <p className="mt-1.5 text-xs text-[#C9BFA9] leading-relaxed">
              Hire Mechanics to cut reload timers, Scavengers to multiply loot, and Enforcers to bash passing heroes.
            </p>
          </div>

          <div className="rounded-lg bg-[#191613]/82 backdrop-blur-md border border-[#4E4237]/80 p-5 shadow-[0_12px_28px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(245,199,104,0.14)]">
            <div className="h-10 w-10 mb-3 overflow-hidden rounded-md border border-[#9B6BFF]/50 bg-[#141210] flex items-center justify-center">
              {!chestErr ? (
                <img
                  src={GAME_ASSETS.treasureChest}
                  alt="Boss Treasure Chest"
                  referrerPolicy="no-referrer"
                  onError={() => setChestErr(true)}
                  className="h-full w-full object-cover"
                />
              ) : (
                <Gem className="h-5 w-5 text-[#9B6BFF]" />
              )}
            </div>
            <h2 className="font-display text-sm font-bold text-[#F5C768]">
              Boss Chests & Prestige
            </h2>
            <p className="mt-1.5 text-xs text-[#C9BFA9] leading-relaxed">
              Slay named Boss Heroes for persistent Relics, earn offline gold while away, and prestige for Vault Gems.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
