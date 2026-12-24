import React from 'react';
import { ArrowRight, Crosshair, Hammer, Users, X } from 'lucide-react';
import type { PersistentGameState } from '../../types/game';
import { countFloorGoblins } from '../../characters/goblins/goblinData';

interface QuickStartHintProps {
  state: PersistentGameState;
  onJumpToTrapSlot: () => void;
  onJumpToGoblins: () => void;
  onDismiss: () => void;
}

/**
 * Minimal first-minute onboarding cue (auto-hides permanently once the player
 * completes the 3 core actions: strike a hero, build a 2nd trap, hire a goblin).
 */
export const QuickStartHint: React.FC<QuickStartHintProps> = ({
  state,
  onJumpToTrapSlot,
  onJumpToGoblins,
  onDismiss,
}) => {
  const totalGoblins = state.floors.reduce(
    (sum, f) => sum + countFloorGoblins(f.goblins),
    0
  );

  // Auto-hide once first-minute onboarding is complete or wave 1 is cleared
  if (
    state.wavesClearedTotal > 0 ||
    (state.heroesDefeated >= 1 && state.trapsBuiltTotal >= 2 && totalGoblins >= 1)
  ) {
    return null;
  }

  let stepLabel = '1/3';
  let text = 'Tap heroes to strike & collect dropped gold coins.';
  let icon = <Crosshair className="h-3.5 w-3.5 text-[#F5C768] shrink-0" />;
  let ctaLabel: string | null = null;
  let onCta: (() => void) | null = null;

  if (state.heroesDefeated >= 1 && state.trapsBuiltTotal < 2) {
    stepLabel = '2/3';
    text = 'Build a 2nd trap (Frost Rune pairs with Spike Pit!).';
    icon = <Hammer className="h-3.5 w-3.5 text-[#38BDF8] shrink-0" />;
    ctaLabel = 'Build Trap';
    onCta = onJumpToTrapSlot;
  } else if (state.heroesDefeated >= 1 && totalGoblins < 1) {
    stepLabel = '3/3';
    text = 'Hire a Goblin worker to boost trap speed & loot.';
    icon = <Users className="h-3.5 w-3.5 text-[#4ADE80] shrink-0" />;
    ctaLabel = 'Hire Goblin';
    onCta = onJumpToGoblins;
  }

  return (
    <div className="mb-2.5 flex items-center justify-between gap-2 rounded-md border border-[#E5A93B]/45 bg-[#221D16] px-3 py-1.5 text-xs">
      <div className="flex items-center gap-2 min-w-0">
        {icon}
        <span className="font-mono-nums font-bold text-[#F5C768] shrink-0">
          {stepLabel}
        </span>
        <span className="text-[#EDE5D8] truncate">{text}</span>
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        {ctaLabel && onCta && (
          <button
            type="button"
            onClick={onCta}
            className="inline-flex items-center gap-1 rounded bg-[#E5A93B] px-2.5 py-1 text-[11px] font-bold text-[#141210] hover:bg-[#F5C768] transition-colors whitespace-nowrap cursor-pointer"
          >
            <span>{ctaLabel}</span>
            <ArrowRight className="h-3 w-3" />
          </button>
        )}
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss quick start hint"
          className="rounded p-1 text-[#A89F91] hover:bg-[#2F2820] hover:text-[#F4EFE6] cursor-pointer"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
};
