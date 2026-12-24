import React, { useMemo, useState } from 'react';
import {
  Wrench,
  Sparkles,
  Lock,
  ArrowRight,
  RotateCcw,
  Pickaxe,
  Fuel,
  Package,
  Shield,
  Radar,
  Crosshair,
  Cog,
  Shell,
  Crown,
  Clock,
  Gem,
  Compass,
  Flame,
  Sun,
  Coins,
  Tv,
  Star,
  BookOpen,
  Warehouse,
  TrendingUp,
} from 'lucide-react';
import { CargoItem } from '../entities/DrillRig';
import { TILE_META, TileId } from '../world/TileTypes';
import {
  RELICS,
  UPGRADE_DEFS,
  UpgradeKey,
  UpgradeLevels,
  computeStats,
  getRelicMultiplier,
  getUpgradeCost,
} from '../systems/UpgradeConfig';
import { METERS_PER_ROW, TILE_SIZE } from '../world/WorldGenerator';
import { Accent, ACCENT, CashChip, Panel, StatTile } from './Panel';

export type SurfacePanel = 'upgrades' | 'sell' | 'fuel' | 'museum';

interface SurfaceModalProps {
  panel: SurfacePanel;
  cash: number;
  upgradeLevels: UpgradeLevels;
  discoveredRelics: number[];
  cargo: CargoItem[];
  fuel: number;
  maxFuel: number;
  bestDepth: number;
  onChangePanel: (panel: SurfacePanel) => void;
  onBuyUpgrade: (key: UpgradeKey) => void;
  onBuyFuel: (liters: number, cost: number) => void;
  onSellCargo: (multiplier?: number) => void;
  onSellItem: (tileId: TileId) => void;
  onDoubleSellCargo: () => Promise<void>;
  onResetSave: () => void;
  onClose: () => void;
}

const UPGRADE_ICONS: Record<UpgradeKey, React.FC<{ className?: string }>> = {
  drill: Pickaxe,
  fuel: Fuel,
  cargo: Package,
  hull: Shield,
  radar: Radar,
  weapon: Crosshair,
};

const RELIC_ICONS = [Cog, Shell, Crown, Clock, Gem, Compass, Flame, Sun];

const TABS: { id: SurfacePanel; label: string; icon: React.FC<{ className?: string }>; accent: Accent; title: string; subtitle: string }[] = [
  { id: 'upgrades', label: 'Garage', icon: Wrench, accent: 'blue', title: 'Upgrade Garage', subtitle: 'Improve your rig between runs' },
  { id: 'sell', label: 'Sell', icon: Coins, accent: 'emerald', title: 'Ore Exchange', subtitle: 'Turn your cargo into cash' },
  { id: 'fuel', label: 'Fuel', icon: Fuel, accent: 'amber', title: 'Fuel Station', subtitle: '$0.50 per liter' },
  { id: 'museum', label: 'Museum', icon: Sparkles, accent: 'yellow', title: 'Relic Museum', subtitle: 'Every relic adds +10% to ore prices' },
];

/** Where each ore starts appearing (matches WorldGenerator). */
const ORE_GUIDE: { id: TileId; from: number; biome: string }[] = [
  { id: TileId.COAL, from: 0, biome: 'Topsoil' },
  { id: TileId.COPPER, from: 20, biome: 'Topsoil' },
  { id: TileId.IRON, from: 48, biome: 'Topsoil' },
  { id: TileId.SILVER, from: 120, biome: 'Shale' },
  { id: TileId.COBALT, from: 150, biome: 'Shale' },
  { id: TileId.AMBER, from: 190, biome: 'Shale' },
  { id: TileId.SAPPHIRE, from: 260, biome: 'Crystal Rift' },
  { id: TileId.EMERALD, from: 310, biome: 'Crystal Rift' },
  { id: TileId.RUBY, from: 420, biome: 'Magma Core' },
  { id: TileId.AETHERIUM, from: 470, biome: 'Magma Core' },
  { id: TileId.CORE_SHARD, from: 530, biome: 'Magma Core' },
];

function swatch(id: TileId): string {
  const m = TILE_META[id];
  return m.isOre ? m.accentColor : m.color;
}

export const SurfaceModal: React.FC<SurfaceModalProps> = (props) => {
  const { panel, cash, bestDepth, onChangePanel, onResetSave, onClose } = props;
  const [confirmReset, setConfirmReset] = useState(false);
  const tab = TABS.find((t) => t.id === panel)!;
  const TabIcon = tab.icon;

  const toolbar = (
    <div className="flex gap-1 overflow-x-auto px-3 py-2 sm:px-4" role="tablist">
      {TABS.map((t, i) => {
        const Icon = t.icon;
        const active = t.id === panel;
        return (
          <button
            key={t.id}
            role="tab"
            aria-selected={active}
            onClick={() => onChangePanel(t.id)}
            className={`flex shrink-0 items-center gap-2 rounded-lg border px-3 py-2 text-sm font-bold transition cursor-pointer ${
              active
                ? `${ACCENT[t.accent].soft} ${ACCENT[t.accent].text}`
                : 'border-transparent text-zinc-400 hover:bg-zinc-800/70 hover:text-zinc-100'
            }`}
          >
            <Icon className="h-4 w-4" />
            {t.label}
            <span className="hidden font-mono text-[10px] text-zinc-500 sm:inline">{i + 1}</span>
          </button>
        );
      })}
    </div>
  );

  const footer = (
    <>
      <div className="flex min-w-0 items-center gap-3 text-xs text-zinc-400">
        <span className="font-mono">
          Best depth <strong className="text-amber-300">-{bestDepth}m</strong>
        </span>
        {!confirmReset ? (
          <button
            onClick={() => setConfirmReset(true)}
            className="inline-flex items-center gap-1 text-zinc-500 transition hover:text-red-400 cursor-pointer"
          >
            <RotateCcw className="h-3 w-3" />
            Reset save
          </button>
        ) : (
          <span className="flex items-center gap-2">
            <span className="text-red-300">Erase all progress?</span>
            <button
              onClick={() => {
                onResetSave();
                setConfirmReset(false);
              }}
              className="rounded-md bg-red-600 px-2 py-1 font-semibold text-white hover:bg-red-500 cursor-pointer"
            >
              Erase
            </button>
            <button onClick={() => setConfirmReset(false)} className="text-zinc-300 hover:text-white cursor-pointer">
              Cancel
            </button>
          </span>
        )}
      </div>
      <button
        onClick={onClose}
        className={`shrink-0 rounded-lg px-5 py-2 text-sm font-bold shadow-lg transition active:scale-95 cursor-pointer ${ACCENT[tab.accent].button}`}
      >
        Done
      </button>
    </>
  );

  return (
    <Panel
      size="lg"
      accent={tab.accent}
      icon={<TabIcon className="h-5 w-5" />}
      title={tab.title}
      subtitle={tab.subtitle}
      headerRight={<CashChip cash={cash} />}
      toolbar={toolbar}
      footer={footer}
      onClose={onClose}
    >
      {panel === 'upgrades' && <GarageTab {...props} />}
      {panel === 'sell' && <SellTab {...props} />}
      {panel === 'fuel' && <FuelTab {...props} />}
      {panel === 'museum' && <MuseumTab {...props} />}
    </Panel>
  );
};

/* ------------------------------------------------------------------ GARAGE */
const GarageTab: React.FC<SurfaceModalProps> = ({ cash, upgradeLevels, onBuyUpgrade }) => {
  const stats = computeStats(upgradeLevels);
  // Suggest the cheapest upgrade the player can afford right now
  const suggested = useMemo(() => {
    let best: UpgradeKey | null = null;
    let bestCost = Infinity;
    for (const def of UPGRADE_DEFS) {
      const c = getUpgradeCost(def.key, upgradeLevels[def.key]);
      if (c <= cash && c < bestCost) {
        best = def.key;
        bestCost = c;
      }
    }
    return best;
  }, [cash, upgradeLevels]);

  const totalLevels = UPGRADE_DEFS.reduce((acc, d) => acc + upgradeLevels[d.key], 0);
  const maxLevels = UPGRADE_DEFS.reduce((acc, d) => acc + d.maxLevel, 0);

  return (
    <div className="flex flex-col gap-4">
      {/* Rig overview */}
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
        <StatTile label="Drill" value={`T${stats.drillTier} · ${stats.drillSpeed.toFixed(1)}x`} tone="text-blue-300" />
        <StatTile label="Fuel" value={`${stats.maxFuel}L`} tone="text-amber-300" />
        <StatTile label="Cargo" value={`${stats.maxCargo} slots`} tone="text-sky-300" />
        <StatTile label="Hull" value={`${stats.maxHull} HP`} tone="text-emerald-300" />
        <StatTile label="Radar" value={`${stats.radarRadius.toFixed(1)}m`} tone="text-indigo-300" />
        <StatTile label="Cannon" value={`${stats.weaponDamage} dmg`} tone="text-rose-300" />
      </div>
      <div className="flex items-center gap-3 text-xs text-zinc-400">
        <TrendingUp className="h-4 w-4 text-blue-400" />
        Rig progress
        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-zinc-800">
          <div className="h-full rounded-full bg-blue-500" style={{ width: `${(totalLevels / maxLevels) * 100}%` }} />
        </div>
        <span className="font-mono text-zinc-300">
          {totalLevels}/{maxLevels}
        </span>
      </div>

      {/* Upgrade cards */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {UPGRADE_DEFS.map((def) => {
          const level = upgradeLevels[def.key];
          const isMax = level >= def.maxLevel;
          const cost = getUpgradeCost(def.key, level);
          const canAfford = !isMax && cash >= cost;
          const Icon = UPGRADE_ICONS[def.key];
          const isSuggested = suggested === def.key;

          return (
            <div
              key={def.key}
              className={`flex flex-col gap-3 rounded-xl border p-3.5 transition ${
                isSuggested ? 'border-blue-500/50 bg-blue-500/[0.06]' : 'border-zinc-800 bg-zinc-900/60'
              }`}
            >
              <div className="flex items-start gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-blue-500/30 bg-blue-500/10 text-blue-300">
                  <Icon className="h-5 w-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-zinc-100">{def.name}</span>
                    <span className="rounded bg-zinc-800 px-1.5 py-0.5 font-mono text-[10px] font-bold text-zinc-300">
                      LV {level}/{def.maxLevel}
                    </span>
                    {isSuggested && (
                      <span className="inline-flex items-center gap-1 rounded bg-blue-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                        <Star className="h-2.5 w-2.5 fill-current" />
                        Best buy
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-xs leading-snug text-zinc-400">{def.description}</p>
                </div>
              </div>

              <div className="flex items-center gap-1">
                {Array.from({ length: def.maxLevel }).map((_, i) => (
                  <div key={i} className={`h-1.5 flex-1 rounded-full ${i < level ? 'bg-blue-500' : 'bg-zinc-800'}`} />
                ))}
              </div>

              <div className="flex items-center justify-between gap-3">
                <div className="flex min-w-0 items-center gap-1.5 font-mono text-xs">
                  <span className="truncate text-zinc-300">{def.formatStat(level)}</span>
                  {!isMax && (
                    <>
                      <ArrowRight className="h-3 w-3 shrink-0 text-zinc-500" />
                      <span className="truncate font-bold text-emerald-300">{def.formatStat(level + 1)}</span>
                    </>
                  )}
                </div>
                <button
                  onClick={() => onBuyUpgrade(def.key)}
                  disabled={!canAfford}
                  title={isMax ? 'Fully upgraded' : canAfford ? 'Buy upgrade' : `Need $${(cost - cash).toLocaleString()} more`}
                  className={`min-w-[96px] shrink-0 rounded-lg px-3 py-2 font-mono text-sm font-bold transition ${
                    isMax
                      ? 'border border-zinc-700 bg-zinc-800/60 text-zinc-500'
                      : canAfford
                      ? 'bg-blue-600 text-white shadow-md shadow-blue-600/25 hover:bg-blue-500 active:scale-95 cursor-pointer'
                      : 'border border-zinc-800 bg-zinc-900 text-zinc-500 cursor-not-allowed'
                  }`}
                >
                  {isMax ? 'MAX' : `$${cost.toLocaleString()}`}
                </button>
              </div>
              {!isMax && !canAfford && (
                <div className="-mt-1 text-right font-mono text-[10px] text-zinc-500">
                  need ${(cost - cash).toLocaleString()} more
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};

/* -------------------------------------------------------------------- SELL */
const SellTab: React.FC<SurfaceModalProps> = ({ cargo, discoveredRelics, onSellCargo, onSellItem, onDoubleSellCargo }) => {
  const [adLoading, setAdLoading] = useState(false);
  const [showGuide, setShowGuide] = useState(false);
  const multiplier = getRelicMultiplier(discoveredRelics);

  const grouped = useMemo(() => {
    const map = new Map<TileId, { tileId: TileId; count: number; totalValue: number }>();
    for (const item of cargo) {
      const e = map.get(item.tileId);
      if (e) {
        e.count++;
        e.totalValue += item.value;
      } else map.set(item.tileId, { tileId: item.tileId, count: 1, totalValue: item.value });
    }
    return Array.from(map.values()).sort((a, b) => b.totalValue - a.totalValue);
  }, [cargo]);

  const base = cargo.reduce((acc, i) => acc + i.value, 0);
  const total = Math.round(base * multiplier);

  return (
    <div className="grid h-full grid-cols-1 gap-4 lg:grid-cols-[1fr_280px]">
      <div className="flex min-w-0 flex-col gap-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-zinc-200">Your cargo</h3>
          <button
            onClick={() => setShowGuide((s) => !s)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-800/70 px-2.5 py-1 text-xs font-semibold text-zinc-300 transition hover:bg-zinc-700 cursor-pointer"
          >
            <BookOpen className="h-3.5 w-3.5" />
            {showGuide ? 'Hide ore guide' : 'Ore price guide'}
          </button>
        </div>

        {showGuide && (
          <div className="overflow-hidden rounded-xl border border-zinc-800">
            <table className="w-full text-left text-xs">
              <thead className="bg-zinc-900 text-[10px] uppercase tracking-wider text-zinc-500">
                <tr>
                  <th className="px-3 py-2">Ore</th>
                  <th className="px-3 py-2">Found from</th>
                  <th className="px-3 py-2">Drill</th>
                  <th className="px-3 py-2 text-right">Price</th>
                </tr>
              </thead>
              <tbody>
                {ORE_GUIDE.map((o) => {
                  const m = TILE_META[o.id];
                  return (
                    <tr key={o.id} className="border-t border-zinc-800/80">
                      <td className="px-3 py-1.5">
                        <span className="inline-flex items-center gap-2 font-semibold text-zinc-200">
                          <span className="h-3 w-3 rounded-sm border border-white/20" style={{ backgroundColor: swatch(o.id) }} />
                          {m.name}
                        </span>
                      </td>
                      <td className="px-3 py-1.5 font-mono text-zinc-400">
                        {o.from}m <span className="text-zinc-600">· {o.biome}</span>
                      </td>
                      <td className="px-3 py-1.5 font-mono text-zinc-400">T{m.minTier}</td>
                      <td className="px-3 py-1.5 text-right font-mono font-bold text-emerald-300">
                        ${Math.round(m.value * multiplier)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {grouped.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-zinc-800 bg-zinc-900/40 py-12 text-center">
            <Package className="h-10 w-10 text-zinc-600" />
            <span className="text-sm font-bold text-zinc-300">Cargo bay is empty</span>
            <span className="text-xs text-zinc-500">Drill down and collect ore, then come back here to sell.</span>
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            {grouped.map((e) => {
              const m = TILE_META[e.tileId];
              const unit = Math.round(m.value * multiplier);
              const val = Math.round(e.totalValue * multiplier);
              const share = base > 0 ? (e.totalValue / base) * 100 : 0;
              return (
                <div key={e.tileId} className="flex items-center gap-3 rounded-xl border border-zinc-800 bg-zinc-900/60 px-3 py-2.5">
                  <span className="h-8 w-8 shrink-0 rounded-lg border border-white/15" style={{ backgroundColor: swatch(e.tileId) }} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="truncate text-sm font-bold text-zinc-100">{m.name}</span>
                      <span className="rounded bg-zinc-800 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-zinc-300">×{e.count}</span>
                    </div>
                    <div className="mt-1 flex items-center gap-2">
                      <div className="h-1 flex-1 overflow-hidden rounded-full bg-zinc-800">
                        <div className="h-full bg-emerald-500/70" style={{ width: `${share}%` }} />
                      </div>
                      <span className="font-mono text-[10px] text-zinc-500">${unit}/ea</span>
                    </div>
                  </div>
                  <button
                    onClick={() => onSellItem(e.tileId)}
                    title={`Sell all ${m.name}`}
                    className="min-w-[84px] shrink-0 rounded-lg border border-emerald-500/35 bg-emerald-500/15 px-2.5 py-1.5 font-mono text-xs font-bold text-emerald-300 transition hover:bg-emerald-500 hover:text-zinc-950 active:scale-95 cursor-pointer"
                  >
                    +${val.toLocaleString()}
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Summary */}
      <div className="flex flex-col gap-3 lg:sticky lg:top-0 lg:self-start">
        <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/[0.06] p-4">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-emerald-300/80">Total value</div>
          <div className="mt-1 font-mono text-3xl font-black text-emerald-300">${total.toLocaleString()}</div>
          <div className="mt-3 flex flex-col gap-1.5 text-xs">
            <div className="flex justify-between text-zinc-400">
              <span>Items</span>
              <span className="font-mono text-zinc-200">{cargo.length}</span>
            </div>
            <div className="flex justify-between text-zinc-400">
              <span>Base price</span>
              <span className="font-mono text-zinc-200">${base.toLocaleString()}</span>
            </div>
            <div className="flex justify-between text-zinc-400">
              <span>Relic bonus</span>
              <span className="font-mono text-yellow-200">x{multiplier.toFixed(1)}</span>
            </div>
          </div>
        </div>
        <button
          onClick={() => onSellCargo(1)}
          disabled={cargo.length === 0}
          className="flex items-center justify-center gap-2 rounded-xl bg-emerald-500 py-3.5 text-sm font-extrabold text-zinc-950 shadow-lg shadow-emerald-500/20 transition hover:bg-emerald-400 active:scale-95 disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
        >
          <Coins className="h-4 w-4" />
          Sell all · ${total.toLocaleString()}
        </button>
        <button
          onClick={async () => {
            setAdLoading(true);
            await onDoubleSellCargo();
            setAdLoading(false);
          }}
          disabled={adLoading || cargo.length === 0}
          className="flex items-center justify-center gap-2 rounded-xl border border-blue-500/40 bg-blue-600/90 py-3 text-sm font-bold text-white transition hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
        >
          <Tv className="h-4 w-4" />
          {adLoading ? 'Loading…' : `Watch ad · 2x ($${(total * 2).toLocaleString()})`}
        </button>
      </div>
    </div>
  );
};

/* -------------------------------------------------------------------- FUEL */
const FuelTab: React.FC<SurfaceModalProps> = ({ cash, fuel, maxFuel, upgradeLevels, onBuyFuel }) => {
  const stats = computeStats(upgradeLevels);
  const missing = Math.max(0, maxFuel - fuel);
  const isFull = missing < 0.5;
  const pct = Math.max(0, Math.min(100, (fuel / maxFuel) * 100));
  const price = (l: number) => (l > 0.5 ? Math.max(1, Math.round(l * 0.5)) : 0);

  // Rough round-trip reach: half the tank down (drilling ~1.4L/tile), half back up (thrusting)
  const litersPerRowDown = 1.4 * stats.thrusterBurnMult + 0.3;
  const litersPerRowUp = (TILE_SIZE / 270) * 6.5 * stats.thrusterBurnMult;
  const reachFor = (liters: number) => Math.round((liters / (litersPerRowDown + litersPerRowUp)) * METERS_PER_ROW);

  const options = [10, 25, 50]
    .map((l) => Math.min(l, missing))
    .filter((l, i, arr) => l > 0.5 && arr.indexOf(l) === i)
    .map((l) => ({ liters: l, cost: price(l), label: `+${Math.ceil(l)}L` }));
  const needsEmergency = fuel < 25 && cash < price(Math.min(25, missing));

  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-[220px_1fr]">
      {/* Tank gauge */}
      <div className="flex flex-col items-center gap-3 rounded-xl border border-zinc-800 bg-zinc-900/60 p-4">
        <div className="relative h-48 w-24 overflow-hidden rounded-2xl border-2 border-zinc-700 bg-zinc-950">
          <div
            className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-amber-600 to-amber-400 transition-all duration-300"
            style={{ height: `${pct}%` }}
          />
          {[25, 50, 75].map((m) => (
            <div key={m} className="absolute inset-x-0 border-t border-dashed border-white/15" style={{ bottom: `${m}%` }} />
          ))}
          <div className="absolute inset-0 flex items-center justify-center font-mono text-lg font-black text-white drop-shadow">
            {Math.round(pct)}%
          </div>
        </div>
        <div className="font-mono text-sm font-bold text-amber-300">
          {Math.floor(fuel)} / {maxFuel}L
        </div>
      </div>

      <div className="flex flex-col gap-3">
        <div className="grid grid-cols-2 gap-2">
          <StatTile label="Reach now (round trip)" value={`~${reachFor(fuel)}m`} tone="text-amber-300" />
          <StatTile label="Reach on full tank" value={`~${reachFor(maxFuel)}m`} tone="text-zinc-100" />
          <StatTile label="Thruster burn" value={`${(6.5 * stats.thrusterBurnMult).toFixed(1)} L/s`} />
          <StatTile label="Cost to fill" value={isFull ? '—' : `$${price(missing)}`} tone="text-emerald-300" />
        </div>

        {isFull ? (
          <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 py-4 text-center text-sm font-bold text-emerald-300">
            Tank is full — ready to drill
          </div>
        ) : (
          <>
            <div className="grid grid-cols-3 gap-2">
              {options.map((o) => (
                <button
                  key={o.label}
                  onClick={() => onBuyFuel(o.liters, o.cost)}
                  disabled={cash < o.cost}
                  className="flex flex-col items-center gap-0.5 rounded-xl border border-zinc-700 bg-zinc-900 py-3 font-bold text-zinc-100 transition hover:border-amber-500/60 hover:bg-amber-500/10 active:scale-95 disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
                >
                  <span className="text-sm">{o.label}</span>
                  <span className="font-mono text-xs text-amber-300">${o.cost}</span>
                </button>
              ))}
            </div>
            <button
              onClick={() => onBuyFuel(missing, price(missing))}
              disabled={cash < price(missing)}
              className="flex items-center justify-between rounded-xl bg-amber-500 px-4 py-3.5 text-sm font-extrabold text-zinc-950 shadow-lg shadow-amber-500/20 transition hover:bg-amber-400 active:scale-95 disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
            >
              <span className="flex items-center gap-2">
                <Fuel className="h-4 w-4" />
                Fill tank (+{Math.ceil(missing)}L)
              </span>
              <span className="font-mono">${price(missing)}</span>
            </button>
          </>
        )}

        {needsEmergency && (
          <button
            onClick={() => onBuyFuel(25 - fuel, 0)}
            className="rounded-xl border border-amber-500/40 bg-amber-500/15 py-3 text-sm font-bold text-amber-200 transition hover:bg-amber-500/25 cursor-pointer"
          >
            Out of cash? Free emergency top-up to 25L
          </button>
        )}
      </div>
    </div>
  );
};

/* ------------------------------------------------------------------ MUSEUM */
const MuseumTab: React.FC<SurfaceModalProps> = ({ discoveredRelics, bestDepth }) => {
  const multiplier = getRelicMultiplier(discoveredRelics);
  const found = discoveredRelics.length;
  const next = RELICS.find((r) => !discoveredRelics.includes(r.id));

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        <div className="flex flex-col gap-2 rounded-xl border border-yellow-400/25 bg-yellow-400/[0.06] p-3 sm:col-span-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-yellow-200">Collection</span>
            <span className="font-mono font-bold text-yellow-200">{found}/8</span>
          </div>
          <div className="flex gap-1">
            {RELICS.map((r) => (
              <div
                key={r.id}
                className="h-2 flex-1 rounded-full"
                style={{ backgroundColor: discoveredRelics.includes(r.id) ? r.color : '#27272a' }}
              />
            ))}
          </div>
          <div className="text-xs text-zinc-400">
            {next ? (
              <>
                Next relic: buried around <strong className="text-zinc-200">{next.depthHint}</strong>
                {bestDepth < parseInt(next.depthHint.replace(/\D/g, ''), 10) && ' — deeper than you have been'}
              </>
            ) : (
              'Collection complete — you found every relic!'
            )}
          </div>
        </div>
        <StatTile label="Sell bonus" value={`x${multiplier.toFixed(1)} (+${Math.round((multiplier - 1) * 100)}%)`} tone="text-yellow-200" />
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {RELICS.map((relic) => {
          const has = discoveredRelics.includes(relic.id);
          const Icon = RELIC_ICONS[relic.id] ?? Sparkles;
          return (
            <div
              key={relic.id}
              className={`flex flex-col items-center gap-2 rounded-xl border p-3.5 text-center transition ${
                has ? 'border-zinc-700 bg-zinc-900/70' : 'border-zinc-800/70 bg-black/30'
              }`}
            >
              <div
                className="flex h-14 w-14 items-center justify-center rounded-2xl border"
                style={{
                  backgroundColor: has ? `${relic.color}1e` : '#121214',
                  borderColor: has ? `${relic.color}66` : '#27272a',
                  boxShadow: has ? `0 0 22px ${relic.color}40` : undefined,
                }}
              >
                {has ? (
                  <span style={{ color: relic.color }}>
                    <Icon className="h-7 w-7" />
                  </span>
                ) : (
                  <Lock className="h-5 w-5 text-zinc-600" />
                )}
              </div>
              <div className="flex min-h-[3.5rem] flex-col items-center gap-1">
                <span className={`text-xs font-bold leading-tight ${has ? 'text-zinc-100' : 'text-zinc-500'}`}>
                  {has ? relic.name : 'Undiscovered'}
                </span>
                <span className="text-[10px] leading-snug text-zinc-500">
                  {has ? relic.lore : `Buried ${relic.depthHint}`}
                </span>
              </div>
              <span
                className={`rounded-md px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                  has ? 'bg-yellow-400/15 text-yellow-200' : 'bg-zinc-800 text-zinc-500'
                }`}
              >
                {has ? '+10% sell' : relic.depthHint}
              </span>
            </div>
          );
        })}
      </div>
      <div className="flex items-center gap-2 text-xs text-zinc-500">
        <Warehouse className="h-3.5 w-3.5" />
        Discovered relics glow in the museum's front window on the surface.
      </div>
    </div>
  );
};
