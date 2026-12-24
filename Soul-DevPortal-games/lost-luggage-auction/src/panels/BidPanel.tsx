import { Coin, Gavel } from '../art/Icons';
import { RivalFace } from '../art/RivalFace';
import { fmt } from '../game/save';
import type { Phase } from '../App';
import { PlayerBadge } from './RivalsPanel';

interface Props {
  phase: Phase;
  asking: number;
  bid: number;
  leader: string | null;
  timeLeft: number; // ms
  timeMax: number;
  incs: [number, number, number];
  cash: number;
  onOpen: () => void;
  onSkip: () => void;
  onBid: (inc: number) => void;
  onPass: () => void;
}

export function BidPanel(p: Props) {
  const bidding = p.phase === 'bidding';
  const inspect = p.phase === 'inspect';
  const frac = Math.max(0, p.timeLeft / p.timeMax);
  const pips = bidding ? (frac < 0.12 ? 2 : frac < 0.34 ? 1 : frac < 0.67 ? 0 : -1) : -1;
  const R = 34;
  const C = 2 * Math.PI * R;
  const nextBase = p.leader ? p.bid : p.bid - p.incs[0];
  const youLead = p.leader === 'you';
  const walletUse = Math.min(1, (bidding ? p.bid : p.asking) / Math.max(1, p.cash));

  return (
    <div className="panel h-full px-3 py-3 flex items-center gap-3">
      {/* current bid */}
      <div className="flex items-center gap-3 shrink-0">
        <div className="shrink-0 w-14 h-14 rounded-full bg-[#0b1222] border-2 border-[#22304f] flex items-center justify-center overflow-hidden">
          {p.leader === 'you' ? <PlayerBadge size={46} /> : p.leader ? <RivalFace id={p.leader} mood="win" size={56} /> : <Gavel size={34} />}
        </div>
        <div className="flex flex-col">
          <div key={p.bid} className={`flex items-center gap-2 ${bidding ? 'bump' : ''}`}>
            <Coin size={26} />
            <span className={`text-3xl xl:text-4xl font-black tabular-nums tracking-tight ${youLead ? 'text-emerald-300' : 'text-amber-300'}`}>{fmt(bidding ? p.bid : p.asking)}</span>
          </div>
          <div className="h-1.5 mt-1 w-28 rounded-full bg-[#0b1222] overflow-hidden">
            <div className={`h-full transition-all ${walletUse > 0.8 ? 'bg-red-500' : walletUse > 0.5 ? 'bg-amber-400' : 'bg-emerald-400'}`} style={{ width: `${walletUse * 100}%` }} />
          </div>
        </div>
      </div>

      {/* timer / gavel */}
      <div className="flex-1 flex items-center justify-center">
        {inspect ? (
          <button onClick={p.onOpen} className="btn-3d group relative flex items-center gap-3 rounded-2xl bg-gradient-to-b from-amber-400 to-amber-600 border-2 border-amber-200 px-6 py-3 text-amber-950">
            <Gavel size={44} className="group-hover:-rotate-12 transition-transform" />
            <span className="text-2xl font-black tracking-wide">BID</span>
          </button>
        ) : (
          <div className="relative w-[84px] h-[84px]">
            <svg viewBox="0 0 84 84" className="w-full h-full -rotate-90">
              <circle cx="42" cy="42" r={R} fill="#0b1222" stroke="#1e293b" strokeWidth="8" />
              <circle cx="42" cy="42" r={R} fill="none" stroke={frac < 0.34 ? '#ef4444' : frac < 0.67 ? '#f59e0b' : '#22c55e'} strokeWidth="8" strokeLinecap="round" strokeDasharray={C} strokeDashoffset={bidding ? C * (1 - frac) : C} style={{ transition: 'stroke-dashoffset .1s linear, stroke .3s' }} />
            </svg>
            <div className="absolute inset-0 flex items-center justify-center">
              <Gavel size={34} className={bidding && frac < 0.34 ? 'animate-bounce' : 'opacity-60'} />
            </div>
            <div className="absolute -bottom-3 left-1/2 -translate-x-1/2 flex gap-1.5">
              {[0, 1, 2].map((i) => (
                <span key={i} className={`w-3 h-3 rounded-full border-2 border-[#0b1222] transition ${i <= pips ? 'bg-red-500 shadow-[0_0_8px_#ef4444]' : 'bg-slate-700'}`} />
              ))}
            </div>
          </div>
        )}
      </div>

      {/* actions */}
      <div className="flex items-center gap-1.5 shrink-0">
        {inspect ? (
          <button onClick={p.onSkip} className="btn-3d w-14 h-16 rounded-2xl bg-[#1e293b] border-2 border-[#334155] flex items-center justify-center hover:border-slate-400" title="Skip">
            <svg viewBox="0 0 24 24" width="30" height="30">
              <path d="M4 6 L12 12 L4 18 Z M12 6 L20 12 L12 18 Z" fill="#94a3b8" />
            </svg>
          </button>
        ) : (
          <>
            {p.incs.map((inc, i) => {
              const target = nextBase + inc;
              const can = bidding && !youLead && target <= p.cash;
              const cols = ['from-sky-400 to-sky-600 border-sky-200', 'from-violet-400 to-violet-600 border-violet-200', 'from-rose-400 to-rose-600 border-rose-200'][i];
              return (
                <button key={inc} onClick={() => p.onBid(inc)} disabled={!can} className={`btn-3d w-[68px] h-16 rounded-2xl bg-gradient-to-b ${cols} border-2 flex flex-col items-center justify-center text-white`}>
                  <span className="text-lg font-black leading-none">+{fmt(inc)}</span>
                  <span className="flex items-center gap-0.5 text-[11px] font-bold opacity-90 mt-1">
                    <Coin size={11} />
                    {fmt(target)}
                  </span>
                </button>
              );
            })}
            <button onClick={p.onPass} disabled={!bidding || youLead} className="btn-3d w-14 h-16 rounded-2xl bg-[#1e293b] border-2 border-[#334155] flex items-center justify-center" title="Pass">
              <svg viewBox="0 0 24 24" width="30" height="30">
                <path d="M6 22 V3" stroke="#cbd5e1" strokeWidth="2.5" strokeLinecap="round" />
                <path d="M6 4 H19 L16 8 L19 12 H6 Z" fill="#f8fafc" />
              </svg>
            </button>
          </>
        )}
      </div>
    </div>
  );
}
