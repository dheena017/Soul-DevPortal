import { Coin, Plane } from '../art/Icons';
import { ItemIcon } from '../art/ItemArt';
import { RivalFace } from '../art/RivalFace';
import { SuitcaseArt } from '../art/SuitcaseArt';
import { fmt } from '../game/save';
import type { Bag, ItemKind } from '../game/types';

const demoBags: Bag[] = [
  { type: 'trunk', color: '#713f12', accent: '#d4a373', tag: 'first', fragile: false, stickers: [{ shape: 'globe', x: 140, y: 150, color: '#3b82f6', rot: -10 }], ribbon: null, emptyWeight: 6 },
  { type: 'hardshell', color: '#0e7490', accent: '#67e8f9', tag: 'biz', fragile: true, stickers: [{ shape: 'palm', x: 110, y: 120, color: '#f59e0b', rot: 12 }, { shape: 'star', x: 200, y: 160, color: '#ec4899', rot: -8 }], ribbon: '#facc15', emptyWeight: 3 },
  { type: 'duffel', color: '#3f6212', accent: '#a3e635', tag: 'eco', fragile: false, stickers: [], ribbon: null, emptyWeight: 1 },
  { type: 'designer', color: '#57381e', accent: '#e9c46a', tag: 'first', fragile: false, stickers: [], ribbon: '#f43f5e', emptyWeight: 3 },
];

export function TitleScreen({ onPlay, cash, day, hasSave }: { onPlay: () => void; cash: number; day: number; hasSave: boolean }) {
  return (
    <div className="relative w-full h-full overflow-hidden flex flex-col items-center justify-center">
      <div className="absolute inset-0 bg-gradient-to-b from-[#1a2b52] via-[#0d1630] to-[#060a14]" />
      <div className="absolute inset-0 opacity-30" style={{ backgroundImage: 'radial-gradient(#fbbf24 1px, transparent 1px)', backgroundSize: '36px 36px' }} />
      <div className="absolute top-[12%] left-0 right-0">
        <div className="fly-plane">
          <Plane size={36} />
        </div>
      </div>

      <div className="relative flex flex-col items-center gap-2 mb-6">
        <div className="rounded-2xl bg-black/85 border-2 border-[#3b2f12] px-8 py-4 shadow-[0_0_60px_rgba(251,191,36,.15)]">
          <div className="board-text text-4xl md:text-6xl font-black text-center">LOST LUGGAGE</div>
          <div className="board-text text-xl md:text-3xl text-center mt-1 !text-amber-200 tracking-[.5em]">AUCTION</div>
        </div>
      </div>

      {/* bag pile on belt */}
      <div className="relative w-full max-w-[900px] h-[260px]">
        <div className="absolute left-[2%] bottom-6 w-[230px] rotate-[-4deg]">
          <SuitcaseArt bag={demoBags[0]} className="w-full" />
        </div>
        <div className="absolute left-[26%] bottom-10 w-[210px] rotate-[3deg]">
          <SuitcaseArt bag={demoBags[1]} className="w-full" />
        </div>
        <div className="absolute left-[50%] bottom-4 w-[230px] rotate-[-2deg]">
          <SuitcaseArt bag={demoBags[2]} className="w-full" />
        </div>
        <div className="absolute right-[2%] bottom-8 w-[200px] rotate-[5deg]">
          <SuitcaseArt bag={demoBags[3]} className="w-full" xray={3} items={[{ uid: 'a', kind: 'watch', value: 0, x: 120, y: 120, rot: 10 }, { uid: 'b', kind: 'diamond', value: 0, x: 190, y: 150, rot: -12 }, { uid: 'c', kind: 'socks', value: 0, x: 120, y: 175, rot: 20 }]} />
        </div>
        <div className="absolute inset-x-0 bottom-0 h-6 belt moving rounded" />
      </div>

      <div className="relative flex items-end gap-4 mt-2">
        {['mae', 'tony', 'quill', 'chip', 'rosa'].map((id, i) => (
          <div key={id} className="rounded-full bg-[#111a2e] border-2 border-[#22304f] overflow-hidden" style={{ transform: `translateY(${i % 2 ? -8 : 0}px)` }}>
            <RivalFace id={id} mood={(['interested', 'excited', 'neutral', 'win', 'sweat'] as const)[i]} size={64} />
          </div>
        ))}
      </div>

      <button onClick={onPlay} className="btn-3d relative mt-8 rounded-3xl px-14 py-4 bg-gradient-to-b from-amber-300 to-amber-500 border-2 border-amber-100 text-amber-950 text-3xl font-black tracking-wide flex items-center gap-3">
        <svg viewBox="0 0 24 24" width="30" height="30"><path d="M7 4 L20 12 L7 20 Z" fill="#451a03" /></svg>
        {hasSave ? 'CONTINUE' : 'PLAY'}
      </button>
      {hasSave && (
        <div className="relative mt-4 flex gap-3">
          <span className="chip px-3 py-1 flex items-center gap-1.5 font-bold"><Coin size={16} />{fmt(cash)}</span>
          <span className="chip px-3 py-1 font-bold">📅 {day}</span>
        </div>
      )}
    </div>
  );
}

export interface DayLog {
  spent: number;
  earned: number;
  won: number;
  best: { kind: ItemKind; value: number } | null;
}

export function DaySummary({ day, log, onNext }: { day: number; log: DayLog; onNext: () => void }) {
  const profit = log.earned - log.spent;
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-[#030611]/85 backdrop-blur-sm fade-in" />
      <div className="relative w-full max-w-[520px] panel p-6 flex flex-col items-center gap-5 bubble-in">
        <div className="rounded-xl bg-black/80 border border-[#3b2f12] px-6 py-2 flex items-center gap-3">
          <span className="text-2xl">🌙</span>
          <span className="board-text text-3xl font-black">{day}</span>
        </div>
        <div className="grid grid-cols-3 gap-3 w-full">
          <div className="rounded-2xl bg-[#0b1222] border border-[#22304f] p-3 flex flex-col items-center gap-1">
            <svg viewBox="0 0 24 24" width="28" height="28"><path d="M3 12 H21 M15 6 L21 12 L15 18" stroke="#f87171" strokeWidth="2.5" fill="none" strokeLinecap="round" strokeLinejoin="round" /></svg>
            <span className="font-black text-rose-300 text-lg">{fmt(log.spent)}</span>
          </div>
          <div className="rounded-2xl bg-[#0b1222] border border-[#22304f] p-3 flex flex-col items-center gap-1">
            <svg viewBox="0 0 24 24" width="28" height="28"><path d="M21 12 H3 M9 6 L3 12 L9 18" stroke="#4ade80" strokeWidth="2.5" fill="none" strokeLinecap="round" strokeLinejoin="round" /></svg>
            <span className="font-black text-emerald-300 text-lg">{fmt(log.earned)}</span>
          </div>
          <div className="rounded-2xl bg-[#0b1222] border border-[#22304f] p-3 flex flex-col items-center gap-1">
            <span className="text-2xl">🧳</span>
            <span className="font-black text-slate-100 text-lg">{log.won}</span>
          </div>
        </div>
        {log.best && (
          <div className="rounded-2xl border-2 border-amber-400/60 bg-amber-500/10 px-5 py-3 flex items-center gap-4">
            <span className="text-2xl">🏆</span>
            <ItemIcon kind={log.best.kind} size={56} />
            <span className="flex items-center gap-1 text-xl font-black text-amber-300"><Coin size={20} />{fmt(log.best.value)}</span>
          </div>
        )}
        <div className={`flex items-center gap-2 text-5xl font-black ${profit >= 0 ? 'text-emerald-300' : 'text-rose-400'}`}>
          {profit >= 0 ? '▲' : '▼'}
          <Coin size={40} />
          {fmt(Math.abs(profit))}
        </div>
        <button onClick={onNext} className="btn-3d rounded-2xl px-10 py-3 bg-gradient-to-b from-amber-300 to-amber-500 border-2 border-amber-100 text-amber-950 font-black text-2xl flex items-center gap-2">
          ☀ ➜
        </button>
      </div>
    </div>
  );
}

export function PauseMenu({ muted, onResume, onHome, onMute }: { muted: boolean; onResume: () => void; onHome: () => void; onMute: () => void }) {
  const canExit = window.history.length > 1;
  const tile = 'btn-3d flex flex-col items-center justify-center gap-2 rounded-3xl border-2 w-[130px] h-[130px]';
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-[#030611]/80 backdrop-blur-sm fade-in" onClick={onResume} />
      <div className="relative panel p-6 flex flex-col items-center gap-6 bubble-in">
        <div className="rounded-xl bg-black/80 border border-[#3b2f12] px-6 py-2 flex items-center gap-3">
          <svg viewBox="0 0 24 24" width="26" height="26"><rect x="5" y="4" width="5" height="16" rx="1.5" fill="#fbbf24" /><rect x="14" y="4" width="5" height="16" rx="1.5" fill="#fbbf24" /></svg>
          <span className="board-text text-2xl font-black">PAUSED</span>
        </div>
        <div className="flex flex-wrap justify-center gap-4">
          <button onClick={onResume} className={`${tile} bg-gradient-to-b from-emerald-400 to-emerald-600 border-emerald-200 text-emerald-950`}>
            <svg viewBox="0 0 24 24" width="54" height="54"><path d="M7 4 L20 12 L7 20 Z" fill="currentColor" /></svg>
            <span className="font-black text-lg">RESUME</span>
          </button>
          <button onClick={onHome} className={`${tile} bg-gradient-to-b from-amber-300 to-amber-500 border-amber-100 text-amber-950`}>
            <svg viewBox="0 0 24 24" width="54" height="54"><path d="M3 11 L12 3 L21 11 V21 H15 V15 H9 V21 H3 Z" fill="currentColor" /></svg>
            <span className="font-black text-lg">HOME</span>
          </button>
          <button onClick={onMute} className={`${tile} bg-[#1e293b] border-[#334155] text-slate-200`}>
            {muted ? (
              <svg viewBox="0 0 24 24" width="54" height="54"><path d="M3 9 H7 L12 4 V20 L7 15 H3 Z" fill="currentColor" /><path d="M16 9 L22 15 M22 9 L16 15" stroke="#f87171" strokeWidth="2.5" strokeLinecap="round" /></svg>
            ) : (
              <svg viewBox="0 0 24 24" width="54" height="54"><path d="M3 9 H7 L12 4 V20 L7 15 H3 Z" fill="currentColor" /><path d="M16 8 Q19 12 16 16 M18.5 5 Q24 12 18.5 19" fill="none" stroke="#4ade80" strokeWidth="2" strokeLinecap="round" /></svg>
            )}
            <span className="font-black text-lg">SOUND</span>
          </button>
          {canExit && (
            <button onClick={() => window.history.back()} className={`${tile} bg-gradient-to-b from-rose-400 to-rose-600 border-rose-200 text-rose-950`}>
              <svg viewBox="0 0 24 24" width="54" height="54"><path d="M4 3 H14 V21 H4 Z" fill="currentColor" opacity="0.5" /><path d="M10 12 H22 M18 8 L22 12 L18 16" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
              <span className="font-black text-lg">EXIT</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
