import { X } from 'lucide-react';
import type { ReactNode } from 'react';
import { AirportArt, Coin, Lock, UpgradeArt } from '../art/Icons';
import { ItemIcon } from '../art/ItemArt';
import { AIRPORTS, ITEMS, TIER_COLORS, UPGRADES } from '../game/data';
import { fmt } from '../game/save';
import type { SaveData, UpgradeId } from '../game/types';
import type { DrawerId } from './TopBar';

function Shell({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return (
    <div className="fixed inset-0 z-40 flex justify-end">
      <div className="absolute inset-0 bg-black/55 fade-in" onClick={onClose} />
      <div className="drawer-in relative w-full max-w-[520px] h-full panel !rounded-none !rounded-l-3xl flex flex-col">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#22304f]">
          <span className="board-text text-lg font-bold">{title}</span>
          <button onClick={onClose} className="w-10 h-10 rounded-xl bg-[#0b1222] border border-[#22304f] flex items-center justify-center hover:border-slate-400">
            <X size={20} />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto scroll-thin p-5">{children}</div>
      </div>
    </div>
  );
}

function Pips({ level, max, color }: { level: number; max: number; color: string }) {
  return (
    <div className="flex gap-1">
      {Array.from({ length: max }, (_, i) => (
        <span key={i} className="w-5 h-2 rounded-full" style={{ background: i < level ? color : '#1e293b', boxShadow: i < level ? `0 0 6px ${color}` : 'none' }} />
      ))}
    </div>
  );
}

interface Props {
  open: DrawerId | null;
  save: SaveData;
  onClose: () => void;
  onBuy: (id: UpgradeId) => void;
  onUnlock: (idx: number) => void;
  onTravel: (idx: number) => void;
  canTravel: boolean;
  onReset: () => void;
}

export function Drawers({ open, save, onClose, onBuy, onUnlock, onTravel, canTravel, onReset }: Props) {
  if (!open) return null;

  if (open === 'shop') {
    return (
      <Shell title="SHOP" onClose={onClose}>
        <div className="grid grid-cols-2 gap-3">
          {UPGRADES.map((u) => {
            const lvl = save.upgrades[u.id];
            const maxed = lvl >= u.costs.length;
            const cost = maxed ? 0 : u.costs[lvl];
            const afford = save.cash >= cost;
            return (
              <div key={u.id} className="rounded-2xl bg-[#0b1222] border border-[#22304f] p-3 flex flex-col items-center gap-2" style={{ boxShadow: lvl > 0 ? `inset 0 0 30px ${u.color}22` : undefined }}>
                <div className="w-20 h-20 rounded-2xl flex items-center justify-center" style={{ background: `radial-gradient(circle, ${u.color}44, transparent 70%)` }}>
                  <UpgradeArt id={u.id} size={60} />
                </div>
                <span className="text-sm font-bold text-slate-200">{u.name}</span>
                <Pips level={lvl} max={u.costs.length} color={u.color} />
                <button
                  disabled={maxed || !afford}
                  onClick={() => onBuy(u.id)}
                  className="btn-3d w-full mt-1 rounded-xl py-2 flex items-center justify-center gap-1.5 font-black text-amber-950 bg-gradient-to-b from-amber-300 to-amber-500 border border-amber-200"
                >
                  {maxed ? '★ MAX' : (
                    <>
                      <Coin size={18} />
                      {fmt(cost)}
                    </>
                  )}
                </button>
              </div>
            );
          })}
        </div>
        <button onClick={onReset} className="mt-8 mx-auto block text-xs text-slate-500 hover:text-rose-400 underline">
          reset save
        </button>
      </Shell>
    );
  }

  if (open === 'airports') {
    return (
      <Shell title="AIRPORTS" onClose={onClose}>
        <div className="flex flex-col gap-3">
          {AIRPORTS.map((ap, i) => {
            const unlocked = save.unlocked.includes(i);
            const here = save.airport === i;
            return (
              <div key={ap.code} className={`rounded-2xl border p-3 flex items-center gap-4 ${here ? 'bg-amber-500/10 border-amber-400' : 'bg-[#0b1222] border-[#22304f]'}`}>
                <div className="relative shrink-0">
                  <AirportArt idx={i} size={140} />
                  {!unlocked && (
                    <div className="absolute inset-0 rounded-[10px] bg-black/60 flex items-center justify-center">
                      <Lock size={32} />
                    </div>
                  )}
                </div>
                <div className="flex-1 flex flex-col gap-1.5">
                  <span className="board-text text-xl font-bold">{ap.code}</span>
                  <div className="flex items-center gap-1 text-sm text-slate-300">
                    <svg viewBox="0 0 24 24" width="16" height="16"><path d="M5 20 L19 6 M14 4 L20 10" stroke="#fbbf24" strokeWidth="3" strokeLinecap="round" /></svg>
                    <Coin size={14} />
                    <span className="font-bold">{fmt(ap.minBid)}</span>
                  </div>
                  <div className="flex gap-0.5">
                    {[0, 1, 2, 3].map((t) => (
                      <span key={t} className="w-4 h-4 rounded-sm" style={{ background: TIER_COLORS[t], opacity: 0.25 + ap.rarity[t] * 2.5 }} />
                    ))}
                  </div>
                  {here ? (
                    <span className="text-2xl">📍</span>
                  ) : unlocked ? (
                    <button disabled={!canTravel} onClick={() => onTravel(i)} className="btn-3d self-start rounded-xl px-4 py-1.5 bg-sky-500 border border-sky-200 text-white font-black flex items-center gap-1">
                      ✈
                    </button>
                  ) : (
                    <button disabled={save.cash < ap.cost} onClick={() => onUnlock(i)} className="btn-3d self-start rounded-xl px-4 py-1.5 bg-gradient-to-b from-amber-300 to-amber-500 border border-amber-200 text-amber-950 font-black flex items-center gap-1">
                      <Coin size={16} />
                      {fmt(ap.cost)}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </Shell>
    );
  }

  const rare = ITEMS.filter((i) => i.tier >= 1);
  const found = rare.filter((i) => (save.collection[i.kind] ?? 0) > 0).length;
  return (
    <Shell title="COLLECTION" onClose={onClose}>
      <div className="flex items-center gap-3 mb-4">
        <div className="flex-1 h-3 rounded-full bg-[#0b1222] overflow-hidden border border-[#22304f]">
          <div className="h-full bg-gradient-to-r from-violet-500 to-amber-400" style={{ width: `${(found / rare.length) * 100}%` }} />
        </div>
        <span className="font-black text-slate-200 tabular-nums">
          {found}/{rare.length}
        </span>
      </div>
      <div className="grid grid-cols-4 gap-2.5">
        {rare.map((it) => {
          const n = save.collection[it.kind] ?? 0;
          return (
            <div key={it.kind} className="relative aspect-square rounded-2xl border-2 flex items-center justify-center" style={{ borderColor: n ? TIER_COLORS[it.tier] : '#1e293b', background: n ? `radial-gradient(circle, ${TIER_COLORS[it.tier]}33, #0b1222 70%)` : '#0b1222' }} title={n ? it.name : '?'}>
              <div style={{ filter: n ? 'none' : 'brightness(0) opacity(0.35)' }}>
                <ItemIcon kind={it.kind} size={54} />
              </div>
              {n > 0 && <span className="absolute -top-2 -right-2 min-w-6 h-6 px-1 rounded-full bg-[#0f172a] border-2 text-xs font-black flex items-center justify-center" style={{ borderColor: TIER_COLORS[it.tier], color: TIER_COLORS[it.tier] }}>{n}</span>}
            </div>
          );
        })}
      </div>
      <div className="mt-6 grid grid-cols-3 gap-2 text-center">
        <div className="rounded-xl bg-[#0b1222] border border-[#22304f] p-3">
          <div className="text-2xl">🧳</div>
          <div className="font-black text-slate-100">{save.stats.won}</div>
        </div>
        <div className="rounded-xl bg-[#0b1222] border border-[#22304f] p-3">
          <div className="text-2xl">📈</div>
          <div className={`font-black ${save.stats.profit >= 0 ? 'text-emerald-300' : 'text-rose-400'}`}>{fmt(save.stats.profit)}</div>
        </div>
        <div className="rounded-xl bg-[#0b1222] border border-[#22304f] p-3 flex flex-col items-center">
          {save.stats.bestKind ? <ItemIcon kind={save.stats.bestKind} size={30} /> : <div className="text-2xl">🏆</div>}
          <div className="font-black text-amber-300">{fmt(save.stats.bestFind)}</div>
        </div>
      </div>
    </Shell>
  );
}
