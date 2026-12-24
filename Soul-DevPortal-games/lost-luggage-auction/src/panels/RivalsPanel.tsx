import type { JSX } from 'react';
import { RivalFace } from '../art/RivalFace';
import { Coin, Eye, Mask } from '../art/Icons';
import { RIVAL_MAP } from '../game/data';
import { fmt } from '../game/save';
import type { Mood } from '../game/types';

export interface RivalView {
  id: string;
  mood: Mood;
  lastBid: number | null;
  leading: boolean;
}

export interface BidEntry {
  who: string; // 'you' or rival id
  amount: number;
  key: number;
}

const BUBBLE: Record<Mood, { bg: string; icon: JSX.Element }> = {
  thinking: { bg: '#334155', icon: <text x="12" y="17" textAnchor="middle" fontSize="15" fontWeight="900" fill="#fff">?</text> },
  bored: { bg: '#475569', icon: <text x="12" y="17" textAnchor="middle" fontSize="11" fontWeight="900" fill="#cbd5e1">Zz</text> },
  neutral: { bg: '#334155', icon: <path d="M6 12 h2 M11 12 h2 M16 12 h2" stroke="#fff" strokeWidth="2.5" strokeLinecap="round" /> },
  interested: { bg: '#0d9488', icon: <path d="M12 19 L5 12 A3.5 3.5 0 0 1 12 7 A3.5 3.5 0 0 1 19 12 Z" fill="#fff" /> },
  excited: { bg: '#d97706', icon: <path d="M12 3 L14 9 L20 9.5 L15.5 13.5 L17 20 L12 16.5 L7 20 L8.5 13.5 L4 9.5 L10 9 Z" fill="#fff" /> },
  sweat: { bg: '#0369a1', icon: <path d="M12 4 Q18 12 18 15 A6 6 0 0 1 6 15 Q6 12 12 4 Z" fill="#fff" /> },
  fold: { bg: '#7f1d1d', icon: <path d="M7 20 V4 M7 5 H17 L14 8.5 L17 12 H7" stroke="#fff" strokeWidth="2" fill="#fff" strokeLinejoin="round" /> },
  win: { bg: '#a16207', icon: <path d="M4 17 L5 7 L9.5 11 L12 5 L14.5 11 L19 7 L20 17 Z" fill="#fff" /> },
};

function MoodBubble({ mood }: { mood: Mood }) {
  const b = BUBBLE[mood];
  return (
    <svg key={mood} viewBox="0 0 24 24" width="30" height="30" className="bubble-in drop-shadow">
      <circle cx="12" cy="12" r="11" fill={b.bg} stroke="#0f172a" strokeWidth="1.5" />
      {b.icon}
    </svg>
  );
}

export function PlayerBadge({ size = 28 }: { size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size}>
      <circle cx="12" cy="12" r="11" fill="#f59e0b" stroke="#0f172a" strokeWidth="1.5" />
      <circle cx="12" cy="9.5" r="4" fill="#fff7ed" />
      <path d="M5 19 Q12 11 19 19" fill="#fff7ed" />
    </svg>
  );
}

export function RivalsPanel({ rivals, history, bump }: { rivals: RivalView[]; history: BidEntry[]; bump: number }) {
  return (
    <div className="panel h-full p-3 flex flex-col gap-2.5 overflow-hidden">
      <div className="px-1">
        <span className="board-text text-xs">RIVALS</span>
      </div>
      {rivals.map((r) => {
        const def = RIVAL_MAP[r.id];
        const acc = def.accuracy < 0.2 ? 3 : def.accuracy < 0.4 ? 2 : 1;
        const bluff = def.bluff >= 0.3 ? 3 : def.bluff >= 0.15 ? 2 : def.bluff > 0 ? 1 : 0;
        return (
          <div
            key={r.id}
            className={`relative rounded-2xl border p-2 flex items-center gap-2.5 transition-all duration-300 ${r.leading ? 'bg-amber-500/15 border-amber-400 shadow-[0_0_18px_rgba(251,191,36,.25)]' : r.mood === 'fold' ? 'bg-[#0b1222] border-[#22304f] opacity-55' : 'bg-[#0b1222] border-[#22304f]'}`}
          >
            <div key={`${r.id}-${bump}`} className="relative shrink-0 bump">
              <div className="rounded-full bg-gradient-to-b from-[#1e293b] to-[#0f172a] border-2 border-[#334155] overflow-hidden">
                <RivalFace id={r.id} mood={r.mood} size={74} />
              </div>
              <span className="absolute -top-1 -right-2">
                <MoodBubble mood={r.mood} />
              </span>
            </div>
            <div className="flex-1 min-w-0 flex flex-col gap-1">
              <span className="text-sm font-bold text-slate-200 truncate">{def.name}</span>
              <div className="flex gap-0.5">
                {[0, 1, 2].map((i) => (
                  <Eye key={i} size={15} on={i < acc} />
                ))}
              </div>
              <div className="flex gap-0.5">
                {[0, 1, 2].map((i) => (
                  <Mask key={i} size={15} on={i < bluff} />
                ))}
              </div>
            </div>
            {r.lastBid !== null && (
              <div key={r.lastBid} className="bubble-in chip px-2 py-1 flex items-center gap-1 text-sm font-black text-amber-300">
                <Coin size={14} />
                {fmt(r.lastBid)}
              </div>
            )}
          </div>
        );
      })}

      <div className="flex-1 min-h-0 rounded-2xl bg-[#0b1222] border border-[#22304f] p-2 overflow-hidden flex flex-col">
        {history.length === 0 && (
          <div className="flex-1 flex items-center justify-center opacity-15">
            <svg viewBox="0 0 48 48" width="64" height="64"><rect x="20" y="20" width="6" height="26" rx="2" fill="#fbbf24" transform="rotate(-40 23 33)" /><rect x="8" y="6" width="26" height="14" rx="4" fill="#fbbf24" transform="rotate(-40 21 13)" /></svg>
          </div>
        )}
        <div className="flex flex-col gap-1 overflow-hidden">
          {history.slice(-8).reverse().map((h, i) => (
            <div key={h.key} className={`flex items-center gap-2 rounded-lg px-2 py-1 ${i === 0 ? 'bg-amber-500/15 pop-in' : ''}`} style={{ opacity: 1 - i * 0.11 }}>
              {h.who === 'you' ? <PlayerBadge size={24} /> : <div className="rounded-full overflow-hidden bg-slate-800"><RivalFace id={h.who} mood="neutral" size={24} /></div>}
              <span className="flex-1 h-px bg-[#22304f]" />
              <Coin size={14} />
              <span className={`text-sm font-bold tabular-nums ${h.who === 'you' ? 'text-amber-300' : 'text-slate-300'}`}>{fmt(h.amount)}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
