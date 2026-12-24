import { Play, Trophy } from 'lucide-react';

interface TitleScreenProps {
  hasSave: boolean;
  monumentsCount: number;
  onStart: () => void;
  onOpenTrophies: () => void;
}

export function TitleScreen({ hasSave, monumentsCount, onStart, onOpenTrophies }: TitleScreenProps) {
  return (
    <div className="fixed inset-0 z-50 flex flex-col items-center justify-end overflow-hidden bg-[#120b1f]">
      {/* Official Hero Key Art */}
      <img
        src="/images/title-cover.jpg"
        alt="10 Sextillion Grains — One Grain at a Time"
        className="absolute inset-0 h-full w-full object-cover object-center opacity-95"
      />
      {/* Gentle bottom vignette for crisp button contrast */}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#1a0f08]/95 via-[#1a0f08]/20 to-transparent" />

      <div className="relative z-10 mb-10 flex flex-col items-center gap-4 px-6 text-center">
        <div className="flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={onStart}
            className="bamboo-btn bamboo-btn-active font-display flex items-center gap-2.5 rounded-2xl px-10 py-4 text-2xl font-bold tracking-wide text-[#3b2104]"
          >
            <Play className="h-6 w-6 fill-current" />
            {hasSave ? 'CONTINUE' : 'PLAY 3D'}
          </button>

          <button
            type="button"
            onClick={onOpenTrophies}
            className="bamboo-btn font-display flex items-center gap-2 rounded-2xl px-6 py-4 text-lg font-bold"
          >
            <Trophy className="h-5 w-5 text-[#7a4200]" />
            TROPHIES ({monumentsCount}/4)
          </button>
        </div>

        <p className="rounded-full bg-black/45 px-5 py-1.5 text-sm font-bold tracking-wide text-[#faf0dc] backdrop-blur-sm">
          Drag rice across 8 scales · Table → Copper Pot → Cargo Ship → The Rice Moon (10²²)
        </p>
      </div>
    </div>
  );
}
