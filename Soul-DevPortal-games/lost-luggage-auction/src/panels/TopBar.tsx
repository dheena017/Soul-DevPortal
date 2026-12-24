import { BookOpen, Menu, Plane as PlaneIcon, ShoppingBag, Volume2, VolumeX } from 'lucide-react';
import { Coin } from '../art/Icons';
import { LOTS_PER_DAY } from '../game/data';
import { fmt } from '../game/save';

export type DrawerId = 'shop' | 'airports' | 'collection';

interface Props {
  cash: number;
  cashDelta: { amount: number; key: number } | null;
  day: number;
  lotIndex: number;
  airportCode: string;
  muted: boolean;
  shopAlert: boolean;
  onDrawer: (d: DrawerId) => void;
  onMute: () => void;
  onHome: () => void;
}

function MiniBag({ state }: { state: 'done' | 'now' | 'todo' }) {
  const fill = state === 'done' ? '#f59e0b' : state === 'now' ? '#fde68a' : '#1e293b';
  return (
    <svg viewBox="0 0 20 20" width="20" height="20" className={state === 'now' ? 'animate-pulse' : ''}>
      <path d="M7 5 V3 H13 V5" fill="none" stroke={state === 'todo' ? '#334155' : '#92400e'} strokeWidth="1.8" />
      <rect x="3" y="5" width="14" height="12" rx="2.5" fill={fill} stroke={state === 'todo' ? '#334155' : '#92400e'} strokeWidth="1.5" />
    </svg>
  );
}

export function TopBar(p: Props) {
  const navBtn = 'btn-3d relative w-12 h-12 rounded-xl bg-[#111a2e] border border-[#22304f] flex items-center justify-center text-slate-200 hover:border-amber-400/60';
  return (
    <div className="panel flex items-center gap-3 px-3 py-2">
      <button onClick={p.onHome} className="btn-3d shrink-0 w-12 h-12 rounded-xl bg-gradient-to-b from-amber-400 to-amber-600 border border-amber-200 flex items-center justify-center text-amber-950" title="Menu">
        <Menu size={24} strokeWidth={2.75} />
      </button>
      <div className="flex items-center gap-2 shrink-0">
        <svg viewBox="0 0 32 32" width="34" height="34">
          <rect x="4" y="9" width="24" height="19" rx="4" fill="#f59e0b" stroke="#78350f" strokeWidth="2" />
          <path d="M11 9 V5 H21 V9" fill="none" stroke="#78350f" strokeWidth="2.5" />
          <path d="M4 15 H28" stroke="#78350f" strokeWidth="2" />
          <circle cx="23" cy="22" r="5" fill="#0f172a" stroke="#22d3ee" strokeWidth="2" />
          <path d="M26.5 25.5 L30 29" stroke="#22d3ee" strokeWidth="2.5" strokeLinecap="round" />
        </svg>
        <span className="board-text text-sm font-bold hidden xl:block">LOST LUGGAGE</span>
      </div>

      <div className="flex items-center gap-3 mx-auto">
        <div className="chip flex items-center gap-2 px-3 py-1.5">
          <svg viewBox="0 0 20 20" width="18" height="18">
            <rect x="2" y="4" width="16" height="14" rx="2" fill="#1e293b" stroke="#94a3b8" strokeWidth="1.5" />
            <rect x="2" y="4" width="16" height="4" fill="#ef4444" />
            <path d="M6 2 V6 M14 2 V6" stroke="#94a3b8" strokeWidth="1.5" />
          </svg>
          <span className="font-black text-slate-100 tabular-nums">{p.day}</span>
        </div>
        <div className="chip flex items-center gap-1 px-3 py-1.5">
          {Array.from({ length: LOTS_PER_DAY }, (_, i) => (
            <MiniBag key={i} state={i < p.lotIndex ? 'done' : i === p.lotIndex ? 'now' : 'todo'} />
          ))}
        </div>
        <div className="chip px-3 py-1.5 board-text text-sm font-bold">{p.airportCode}</div>
      </div>

      <div className="relative flex items-center gap-2 rounded-xl bg-gradient-to-b from-[#1f2a10] to-[#121a08] border border-[#3f6212] px-4 py-1.5">
        <Coin size={26} />
        <span className="text-2xl font-black text-lime-200 tabular-nums">{fmt(p.cash)}</span>
        {p.cashDelta && (
          <span key={p.cashDelta.key} className={`float-up absolute right-2 -top-1 text-lg font-black ${p.cashDelta.amount >= 0 ? 'text-emerald-300' : 'text-rose-400'}`}>
            {p.cashDelta.amount >= 0 ? '+' : ''}
            {fmt(p.cashDelta.amount)}
          </span>
        )}
      </div>

      <div className="flex items-center gap-2">
        <button className={navBtn} onClick={() => p.onDrawer('shop')} title="Shop">
          <ShoppingBag size={22} />
          {p.shopAlert && <span className="absolute -top-1 -right-1 w-3.5 h-3.5 rounded-full bg-rose-500 border-2 border-[#0c1324] animate-pulse" />}
        </button>
        <button className={navBtn} onClick={() => p.onDrawer('airports')} title="Airports">
          <PlaneIcon size={22} />
        </button>
        <button className={navBtn} onClick={() => p.onDrawer('collection')} title="Collection">
          <BookOpen size={22} />
        </button>
        <button className={navBtn} onClick={p.onMute} title="Sound">
          {p.muted ? <VolumeX size={22} /> : <Volume2 size={22} />}
        </button>
      </div>
    </div>
  );
}
