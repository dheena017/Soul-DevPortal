import { SuitcaseArt } from '../art/SuitcaseArt';
import { Coin, Plane } from '../art/Icons';
import { SOUND_COLORS, SOUNDS } from '../game/data';
import { fmt } from '../game/save';
import type { Lot, Sound } from '../game/types';
import type { Phase } from '../App';

interface Props {
  lot: Lot | null;
  phase: Phase;
  anim: 'shake' | 'weigh' | null;
  animKey: number;
  xray: number;
  dogSpots: boolean;
  sniffing: boolean;
  lotNo: number;
  airportCode: string;
  asking: number;
  shake: Record<Sound, number> | null;
}

export function Stage({ lot, phase, anim, animKey, xray, dogSpots, sniffing, lotNo, airportCode, asking, shake }: Props) {
  const moving = phase === 'arrive' || phase === 'leave';
  return (
    <div className="panel relative overflow-hidden h-full min-h-[300px]">
      {/* hall backdrop */}
      <div className="absolute inset-0 bg-gradient-to-b from-[#16233f] via-[#0f1930] to-[#0a1222]" />
      <div className="absolute inset-x-0 top-[14%] h-[38%] flex gap-3 px-6 opacity-70">
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="flex-1 rounded-t-[40px] bg-gradient-to-b from-[#1e3a5f] to-[#0f2440] border border-[#2b4a75] relative overflow-hidden">
            <div className="absolute inset-x-0 bottom-0 h-1/3 bg-[#0a1a30]" />
            <div className="absolute left-0 right-0 top-1/2 h-px bg-[#2b4a75]" />
          </div>
        ))}
      </div>
      <div className="absolute top-[20%] left-0 right-0 pointer-events-none">
        <div className="fly-plane opacity-60">
          <Plane size={22} />
        </div>
      </div>

      {/* departure board */}
      <div className="absolute top-3 left-1/2 -translate-x-1/2 flex items-center gap-4 rounded-xl bg-black/80 border border-[#3b2f12] px-5 py-2 shadow-lg z-10">
        <span className="board-text text-sm">LOT</span>
        <span className="board-text text-2xl font-bold">{String(lotNo).padStart(2, '0')}</span>
        <span className="w-px h-6 bg-[#3b2f12]" />
        <span className="board-text text-lg">{airportCode}</span>
        <span className="w-px h-6 bg-[#3b2f12]" />
        <Coin size={18} />
        <span className="board-text text-xl font-bold">{fmt(asking)}</span>
      </div>

      {/* hanging lights */}
      <div className="absolute top-0 left-[18%] w-24 h-40 bg-gradient-to-b from-amber-200/10 to-transparent [clip-path:polygon(40%_0,60%_0,100%_100%,0_100%)]" />
      <div className="absolute top-0 right-[18%] w-24 h-40 bg-gradient-to-b from-amber-200/10 to-transparent [clip-path:polygon(40%_0,60%_0,100%_100%,0_100%)]" />

      {/* spotlight */}
      <div className="absolute left-1/2 bottom-[14%] -translate-x-1/2 w-[70%] h-[30%] rounded-[50%] bg-amber-300/10 blur-2xl" />

      {/* conveyor */}
      <div className="absolute inset-x-0 bottom-0 h-[16%]">
        <div className="absolute inset-x-0 top-0 h-3 bg-[#475569] border-y border-[#0f172a]" />
        <div className={`absolute inset-x-0 top-3 bottom-4 belt ${moving ? 'moving' : ''}`} />
        <div className="absolute inset-x-0 bottom-0 h-4 bg-[#1e293b] flex justify-around items-center">
          {Array.from({ length: 12 }, (_, i) => (
            <span key={i} className="w-3 h-3 rounded-full bg-[#0f172a] border border-[#475569]" />
          ))}
        </div>
      </div>

      {/* bag */}
      {lot && (
        <div className="absolute inset-x-0 bottom-[13%] top-[16%] flex items-end justify-center">
          <div key={lot.id} className={`h-full max-h-[340px] aspect-[300/240] ${phase === 'arrive' ? 'bag-in' : phase === 'leave' ? 'bag-out' : ''}`}>
            <div key={animKey} className={`w-full h-full relative ${anim === 'shake' ? 'bag-shake' : anim === 'weigh' ? 'bag-weigh' : ''}`}>
              <SuitcaseArt bag={lot.bag} items={lot.items} xray={xray} dogSpots={dogSpots} className="w-full h-full drop-shadow-[0_18px_20px_rgba(0,0,0,.5)]" />
              {anim === 'shake' && shake && (
                <div className="absolute inset-0 pointer-events-none">
                  {SOUNDS.filter((s) => shake[s] > 0).map((s, i) => (
                    <span
                      key={s}
                      className="sound-ring absolute rounded-full border-4"
                      style={{ borderColor: SOUND_COLORS[s], left: `${20 + i * 15}%`, top: `${25 + (i % 2) * 25}%`, width: 60 + shake[s] * 14, height: 60 + shake[s] * 14, animationDelay: `${i * 0.12}s` }}
                    />
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {sniffing && (
        <div className="absolute bottom-[14%] left-[8%] w-28 h-28 rounded-full bg-amber-400/10 blur-xl animate-pulse" />
      )}

      {phase === 'nosale' && (
        <div className="absolute inset-0 flex items-center justify-center bg-black/40 fade-in z-20">
          <div className="bubble-in rounded-2xl bg-slate-800 border-4 border-slate-500 px-8 py-4 rotate-[-6deg] board-text text-3xl text-slate-200">
            ✕ {fmt(asking)}
          </div>
        </div>
      )}
    </div>
  );
}
