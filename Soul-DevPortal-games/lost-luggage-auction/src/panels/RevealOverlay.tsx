import { useEffect, useMemo, useState } from 'react';
import { Coin } from '../art/Icons';
import { ItemIcon } from '../art/ItemArt';
import { RivalFace } from '../art/RivalFace';
import { SuitcaseArt } from '../art/SuitcaseArt';
import { sfx } from '../game/audio';
import { ITEM_MAP, TIER_COLORS } from '../game/data';
import { fmt } from '../game/save';
import type { Lot } from '../game/types';
import { PlayerBadge } from './RivalsPanel';

interface Props {
  lot: Lot;
  paid: number;
  winner: string; // 'you' | rival id
  mult: number;
  onDone: () => void;
}

export function RevealOverlay({ lot, paid, winner, mult, onDone }: Props) {
  const mine = winner === 'you';
  const sorted = useMemo(() => [...lot.items].sort((a, b) => a.value - b.value), [lot]);
  const [shown, setShown] = useState(0);
  const [lidOpen, setLidOpen] = useState(false);

  useEffect(() => {
    const t0 = setTimeout(() => setLidOpen(true), 350);
    return () => clearTimeout(t0);
  }, []);

  useEffect(() => {
    if (!lidOpen || shown >= sorted.length) return;
    const t = setTimeout(() => {
      const tier = ITEM_MAP[sorted[shown].kind].tier;
      if (!sfx.muted) sfx.pop(tier);
      setShown((n) => n + 1);
    }, shown === 0 ? 650 : 420 + ITEM_MAP[sorted[shown].kind].tier * 180);
    return () => clearTimeout(t);
  }, [lidOpen, shown, sorted]);

  const done = shown >= sorted.length;
  const running = sorted.slice(0, shown).reduce((s, it) => s + Math.round(it.value * (mine ? mult : 1)), 0);
  const profit = running - paid;
  const best = sorted[sorted.length - 1];
  const jackpot = done && ITEM_MAP[best.kind].tier >= 3;

  useEffect(() => {
    if (done && mine) {
      if (profit >= 0) sfx.coin();
      else sfx.lose();
    }
  }, [done, mine, profit]);

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-[#030611]/85 backdrop-blur-sm fade-in" />
      {jackpot && (
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none overflow-hidden">
          <div className="shine-spin w-[140vmax] h-[140vmax] opacity-20" style={{ background: 'repeating-conic-gradient(#fbbf24 0 8deg, transparent 8deg 20deg)' }} />
        </div>
      )}
      <div className="relative w-full max-w-[860px] panel p-5 flex flex-col gap-4 bubble-in">
        {/* header: who won */}
        <div className="flex items-center gap-3">
          <div className="w-14 h-14 rounded-full bg-[#0b1222] border-2 border-amber-400 overflow-hidden flex items-center justify-center">
            {mine ? <PlayerBadge size={50} /> : <RivalFace id={winner} mood="win" size={56} />}
          </div>
          <div className="flex items-center gap-2 chip px-3 py-1.5">
            <svg viewBox="0 0 24 24" width="18" height="18"><path d="M3 12 H21 M15 6 L21 12 L15 18" stroke="#f87171" strokeWidth="2.5" fill="none" strokeLinecap="round" strokeLinejoin="round" /></svg>
            <Coin size={18} />
            <span className="font-black text-rose-300 tabular-nums">{fmt(paid)}</span>
          </div>
          <div className="ml-auto flex items-center gap-2 chip px-3 py-1.5">
            <svg viewBox="0 0 24 24" width="18" height="18"><path d="M21 12 H3 M9 6 L3 12 L9 18" stroke="#4ade80" strokeWidth="2.5" fill="none" strokeLinecap="round" strokeLinejoin="round" /></svg>
            <Coin size={18} />
            <span className="font-black text-emerald-300 tabular-nums">{fmt(running)}</span>
          </div>
        </div>

        <div className="flex gap-5 items-center">
          {/* opened bag */}
          <div className="relative w-[220px] shrink-0 hidden sm:block" style={{ perspective: 600 }}>
            <div className={`absolute inset-0 rounded-full blur-2xl transition-opacity duration-700 ${lidOpen ? 'opacity-100' : 'opacity-0'}`} style={{ background: `radial-gradient(circle, ${TIER_COLORS[ITEM_MAP[best.kind].tier]}66, transparent 65%)` }} />
            {lidOpen && (
              <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                <div className="shine-spin w-[130%] aspect-square opacity-25" style={{ background: 'repeating-conic-gradient(#fde68a 0 6deg, transparent 6deg 24deg)', maskImage: 'radial-gradient(circle, #000 20%, transparent 65%)' }} />
              </div>
            )}
            <div className={lidOpen ? 'bag-shake' : ''}>
              <SuitcaseArt bag={lot.bag} className="relative w-full" />
            </div>
          </div>

          {/* items */}
          <div className="flex-1 grid grid-cols-3 sm:grid-cols-4 gap-2.5 min-h-[220px] content-start">
            {sorted.slice(0, shown).map((it) => {
              const def = ITEM_MAP[it.kind];
              const c = TIER_COLORS[def.tier];
              return (
                <div key={it.uid} className="pop-in relative rounded-2xl border-2 p-2 flex flex-col items-center gap-1 overflow-hidden" style={{ borderColor: c, background: `radial-gradient(circle at 50% 35%, ${c}40, #0b1222 70%)` }}>
                  {def.tier >= 2 && <div className="absolute inset-0 shine-spin opacity-30" style={{ background: `repeating-conic-gradient(${c} 0 10deg, transparent 10deg 30deg)` }} />}
                  <div className="relative">
                    <ItemIcon kind={it.kind} size={58} />
                  </div>
                  <div className="relative flex items-center gap-1 text-sm font-black" style={{ color: c }}>
                    <Coin size={13} />
                    {fmt(Math.round(it.value * (mine ? mult : 1)))}
                  </div>
                  {def.tier >= 2 && (
                    <div className="absolute top-1 right-1 flex">
                      {Array.from({ length: def.tier - 1 }, (_, i) => (
                        <span key={i} className="text-[11px]" style={{ color: c }}>★</span>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* result bar */}
        <div className="flex items-center gap-4">
          <div className="flex-1 h-4 rounded-full bg-[#0b1222] border border-[#22304f] relative overflow-hidden">
            <div className="absolute inset-y-0 left-0 bg-gradient-to-r from-emerald-500 to-lime-300 transition-all duration-300" style={{ width: `${Math.min(100, (running / Math.max(paid * 2, running, 1)) * 100)}%` }} />
            <div className="absolute inset-y-0 w-1 bg-rose-400" style={{ left: `${Math.min(100, (paid / Math.max(paid * 2, running, 1)) * 100)}%` }} />
          </div>
          {done && (
            <div className={`bubble-in flex items-center gap-2 rounded-2xl px-4 py-2 border-2 ${profit >= 0 ? 'bg-emerald-500/15 border-emerald-400 text-emerald-300' : 'bg-rose-500/15 border-rose-400 text-rose-300'}`}>
              <span className="text-3xl font-black">{profit >= 0 ? '▲' : '▼'}</span>
              <Coin size={24} />
              <span className="text-3xl font-black tabular-nums">{fmt(Math.abs(profit))}</span>
            </div>
          )}
          <button
            onClick={onDone}
            disabled={!done}
            className="btn-3d rounded-2xl px-6 py-3 bg-gradient-to-b from-amber-300 to-amber-500 border-2 border-amber-100 text-amber-950 font-black text-xl"
          >
            {mine ? (
              <span className="flex items-center gap-2">
                <Coin size={22} /> ➜
              </span>
            ) : (
              '➜'
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
