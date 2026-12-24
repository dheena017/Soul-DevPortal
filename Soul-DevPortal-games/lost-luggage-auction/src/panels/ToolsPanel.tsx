import type { ReactNode } from 'react';
import { Coin, DogArt, Lock, Paw, PeekToken, ScaleDial, ScaleIcon, ShakeIcon, SoundGlyph, WandIcon } from '../art/Icons';
import { ItemIcon } from '../art/ItemArt';
import { SOUND_COLORS, SOUNDS, UPGRADES } from '../game/data';
import { fmt } from '../game/save';
import type { LotItem, Sound, UpgradeId } from '../game/types';

interface Props {
  enabled: boolean;
  tokens: number;
  maxTokens: number;
  levels: Record<UpgradeId, number>;
  shake: Record<Sound, number> | null;
  scale: number | null;
  xraySeen: LotItem[] | null;
  dog: number | null;
  sniffing: boolean;
  onShake: () => void;
  onScale: () => void;
  onXray: () => void;
  onXrayReplay: () => void;
  onDog: () => void;
  onShop: () => void;
}

function ToolCard({ icon, color, onClick, disabled, used, locked, lockCost, onLocked, children }: {
  icon: ReactNode; color: string; onClick: () => void; disabled: boolean; used: boolean; locked?: boolean; lockCost?: number; onLocked?: () => void; children: ReactNode;
}) {
  return (
    <div className="relative rounded-2xl bg-[#0b1222] border border-[#22304f] p-2.5 flex items-center gap-3 min-h-[92px]">
      <button
        onClick={locked ? onLocked : onClick}
        disabled={!locked && (disabled || used)}
        className="btn-3d relative shrink-0 w-[72px] h-[72px] rounded-2xl flex items-center justify-center border-2"
        style={{ background: `radial-gradient(circle at 35% 30%, ${color}55, #0f172a 75%)`, borderColor: used ? '#334155' : color }}
      >
        {icon}
        {!locked && !used && (
          <span className="absolute -top-2 -right-2">
            <PeekToken size={22} />
          </span>
        )}
        {used && <span className="absolute -top-2 -right-2 w-6 h-6 rounded-full bg-emerald-500 border-2 border-[#0b1222] text-[13px] font-black text-white flex items-center justify-center">✓</span>}
      </button>
      <div className="flex-1 min-w-0 flex items-center justify-center">{children}</div>
      {locked && (
        <button onClick={onLocked} className="absolute inset-0 rounded-2xl bg-[#070b16]/80 backdrop-blur-[1px] flex items-center justify-center gap-2 hover:bg-[#070b16]/70 transition">
          <Lock size={26} />
          <span className="chip flex items-center gap-1 px-2.5 py-1 text-sm font-bold text-amber-300">
            <Coin size={16} />
            {fmt(lockCost ?? 0)}
          </span>
        </button>
      )}
    </div>
  );
}

export function ToolsPanel(p: Props) {
  const xrayCost = UPGRADES.find((u) => u.id === 'xray')!.costs[0];
  const dogCost = UPGRADES.find((u) => u.id === 'dog')!.costs[0];
  const off = !p.enabled || p.tokens <= 0;
  const blur = p.levels.xray === 1 ? 'blur(2px)' : p.levels.xray === 2 ? 'blur(0.6px)' : 'none';

  return (
    <div className="panel h-full p-3 flex flex-col gap-2.5 overflow-y-auto scroll-thin">
      <div className="flex items-center justify-between px-1">
        <span className="board-text text-xs">INSPECT</span>
        <div className="flex gap-1">
          {Array.from({ length: p.maxTokens }, (_, i) => (
            <PeekToken key={i} size={22} used={i >= p.tokens} />
          ))}
        </div>
      </div>

      {/* SHAKE */}
      <ToolCard icon={<ShakeIcon size={46} />} color="#3b82f6" onClick={p.onShake} disabled={off} used={p.shake !== null}>
        <div className="flex items-end gap-1.5 h-[70px]">
          {SOUNDS.map((s) => {
            const v = p.shake?.[s] ?? 0;
            return (
              <div key={s} className="flex flex-col items-center gap-1">
                <div className="w-5 h-[48px] rounded-md bg-[#111a2e] border border-[#22304f] flex flex-col-reverse gap-[2px] p-[2px]">
                  {Array.from({ length: 4 }, (_, i) => (
                    <span key={i} className="flex-1 rounded-sm transition-all duration-500" style={{ background: i < v ? SOUND_COLORS[s] : 'transparent', boxShadow: i < v ? `0 0 6px ${SOUND_COLORS[s]}` : 'none', transitionDelay: `${i * 80}ms` }} />
                  ))}
                </div>
                <SoundGlyph s={s} size={16} />
              </div>
            );
          })}
        </div>
      </ToolCard>

      {/* SCALE */}
      <ToolCard icon={<ScaleIcon size={46} />} color="#a3e635" onClick={p.onScale} disabled={off} used={p.scale !== null}>
        <ScaleDial value={p.scale} size={128} />
      </ToolCard>

      {/* XRAY */}
      <ToolCard
        icon={<WandIcon size={46} />}
        color="#22d3ee"
        onClick={p.onXray}
        disabled={off}
        used={p.xraySeen !== null}
        locked={p.levels.xray === 0}
        lockCost={xrayCost}
        onLocked={p.onShop}
      >
        {p.xraySeen ? (
          <button onClick={p.onXrayReplay} disabled={!p.enabled} className="grid grid-cols-4 gap-1 rounded-lg bg-[#020c1b] border border-cyan-900 p-1.5 hover:border-cyan-500 transition">
            {p.xraySeen.map((it) => (
              <div key={it.uid} className="w-9 h-9 flex items-center justify-center" style={{ filter: `grayscale(1) brightness(1.9) sepia(1) hue-rotate(140deg) saturate(4) ${blur === 'none' ? '' : blur}` }}>
                <ItemIcon kind={it.kind} size={30} />
              </div>
            ))}
          </button>
        ) : (
          <div className="grid grid-cols-4 gap-1 opacity-40">
            {Array.from({ length: 8 }, (_, i) => (
              <div key={i} className="w-9 h-9 rounded-md border border-dashed border-cyan-800" />
            ))}
          </div>
        )}
      </ToolCard>

      {/* DOG */}
      <ToolCard
        icon={<DogArt size={60} sniffing={p.sniffing} alert={(p.dog ?? 0) > 0} />}
        color="#f59e0b"
        onClick={p.onDog}
        disabled={off}
        used={p.dog !== null}
        locked={p.levels.dog === 0}
        lockCost={dogCost}
        onLocked={p.onShop}
      >
        <div className="flex flex-wrap gap-1 justify-center max-w-[150px]">
          {p.dog === null
            ? Array.from({ length: 3 }, (_, i) => <Paw key={i} size={26} on={false} />)
            : p.dog === 0
              ? <span className="text-3xl opacity-60">💤</span>
              : Array.from({ length: p.dog }, (_, i) => (
                  <span key={i} className="pop-in" style={{ animationDelay: `${i * 0.15}s` }}>
                    <Paw size={28} />
                  </span>
                ))}
        </div>
      </ToolCard>
    </div>
  );
}
