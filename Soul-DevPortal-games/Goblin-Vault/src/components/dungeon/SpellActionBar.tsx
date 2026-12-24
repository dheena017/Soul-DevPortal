import React from 'react';
import { Coins, Flame, Snowflake, Sparkles } from 'lucide-react';
import type { HudSnapshot, SpellId } from '../../types/game';
import { SPELL_CATALOG, SPELL_ORDER } from '../../progression/spells/spellData';

interface SpellActionBarProps {
  snapshot: HudSnapshot;
  onCastSpell: (spellId: SpellId) => void;
}

const SPELL_ICONS: Record<SpellId, React.ReactNode> = {
  meteor_shower: <Flame className="h-3.5 w-3.5 shrink-0" />,
  deep_freeze: <Snowflake className="h-3.5 w-3.5 shrink-0" />,
  gold_rush: <Coins className="h-3.5 w-3.5 shrink-0" />,
};

export const SpellActionBar: React.FC<SpellActionBarProps> = ({
  snapshot,
  onCastSpell,
}) => {
  const { state, spellCooldowns, caravanNextIn, activeCaravanCount } = snapshot;

  return (
    <div className="border-x border-t border-[#3A332C] bg-[#191613] px-3 sm:px-4 py-2 flex flex-wrap items-center justify-between gap-2">
      {/* Left: 3 Active Dungeon Spells */}
      <div className="flex flex-wrap items-center gap-1.5">
        {SPELL_ORDER.map((spellId) => {
          const def = SPELL_CATALOG[spellId];
          const cd = spellCooldowns[spellId] ?? 0;
          const isReady = cd <= 0;
          const isGoldRushActive = spellId === 'gold_rush' && state.goldRushRemaining > 0;
          const cdPct = isReady ? 0 : Math.min(100, (cd / def.cooldownSec) * 100);

          return (
            <button
              key={spellId}
              type="button"
              onClick={() => onCastSpell(spellId)}
              disabled={!isReady}
              className={`relative overflow-hidden inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-bold transition-all whitespace-nowrap ${
                isGoldRushActive
                  ? 'border-[#FDE047] bg-[#FDE047]/15 text-[#FDE047] cursor-not-allowed'
                  : isReady
                    ? 'border-[#3A332C] bg-[#26221E] text-[#F4EFE6] hover:border-[#E5A93B] hover:text-[#F5C768] cursor-pointer'
                    : 'border-[#3A332C] bg-[#141210] text-[#A89F91] cursor-not-allowed'
              }`}
            >
              {!isReady && (
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-y-0 left-0 bg-[#3A332C]/35"
                  style={{ width: `${cdPct}%` }}
                />
              )}
              <span
                className="relative z-10 inline-flex items-center"
                style={{ color: isReady || isGoldRushActive ? def.accentColor : '#A89F91' }}
              >
                {SPELL_ICONS[spellId]}
              </span>
              <span className="relative z-10">{def.shortName}</span>
              {isGoldRushActive ? (
                <span className="relative z-10 font-mono-nums text-[11px] text-[#FDE047]">
                  {Math.ceil(state.goldRushRemaining)}s
                </span>
              ) : !isReady ? (
                <span className="relative z-10 font-mono-nums text-[11px] text-[#A89F91]">
                  {Math.ceil(cd)}s
                </span>
              ) : (
                <span className="relative z-10 text-[10px] font-semibold uppercase tracking-wide text-[#2EA06B]">
                  Ready
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Right: Golden Caravan Event Countdown / Active Status */}
      <div className="flex items-center gap-1.5 text-[11px] whitespace-nowrap">
        <Sparkles className="h-3.5 w-3.5 text-[#FDE047] shrink-0" />
        {activeCaravanCount > 0 ? (
          <span className="font-semibold text-[#FDE047]">
            Caravan Active (×{activeCaravanCount})
          </span>
        ) : (
          <span className="text-[#A89F91]">
            Next Caravan <span className="font-mono-nums text-[#F4EFE6]">{caravanNextIn}s</span>
          </span>
        )}
      </div>
    </div>
  );
};
