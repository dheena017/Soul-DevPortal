import React, { useMemo, useState } from 'react';
import { Package, ArrowUpDown, Trash2, Info } from 'lucide-react';
import { CargoItem } from '../entities/DrillRig';
import { getRelicMultiplier } from '../systems/UpgradeConfig';
import { TILE_META, TileId } from '../world/TileTypes';
import { Kbd, Panel, StatTile } from './Panel';

interface InventoryModalProps {
  cargo: CargoItem[];
  maxCargo: number;
  discoveredRelics: number[];
  onDropItem: (tileId: TileId) => void;
  onClose: () => void;
}

type SortKey = 'value' | 'count' | 'name';
const SORT_LABEL: Record<SortKey, string> = { value: 'Value', count: 'Count', name: 'Name' };

export const InventoryModal: React.FC<InventoryModalProps> = ({ cargo, maxCargo, discoveredRelics, onDropItem, onClose }) => {
  const [sortBy, setSortBy] = useState<SortKey>('value');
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
    const list = Array.from(map.values());
    if (sortBy === 'count') return list.sort((a, b) => b.count - a.count);
    if (sortBy === 'name') return list.sort((a, b) => TILE_META[a.tileId].name.localeCompare(TILE_META[b.tileId].name));
    return list.sort((a, b) => b.totalValue - a.totalValue);
  }, [cargo, sortBy]);

  const total = Math.round(cargo.reduce((acc, i) => acc + i.value, 0) * multiplier);
  const fillPct = Math.max(0, Math.min(100, (cargo.length / maxCargo) * 100));
  const full = cargo.length >= maxCargo;
  const best = grouped.length ? Math.max(...grouped.map((g) => TILE_META[g.tileId].value)) : 0;

  const toolbar = (
    <div className="flex items-center gap-3 px-4 py-2.5 sm:px-5">
      <div className="flex-1">
        <div className="mb-1 flex justify-between text-[11px] font-semibold">
          <span className={full ? 'text-red-300' : 'text-zinc-400'}>{full ? 'Bag full — drop cheap ore or head up to sell' : 'Bag capacity'}</span>
          <span className="font-mono text-zinc-300">
            {cargo.length}/{maxCargo}
          </span>
        </div>
        <div className="h-2 overflow-hidden rounded-full bg-zinc-800">
          <div
            className={`h-full transition-all duration-200 ${full ? 'bg-red-500' : fillPct > 75 ? 'bg-amber-500' : 'bg-blue-500'}`}
            style={{ width: `${fillPct}%` }}
          />
        </div>
      </div>
      <button
        onClick={() => setSortBy((s) => (s === 'value' ? 'count' : s === 'count' ? 'name' : 'value'))}
        className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-800/80 px-2.5 py-1.5 text-xs font-semibold text-zinc-300 transition hover:bg-zinc-700 cursor-pointer"
        title="Change sort order"
      >
        <ArrowUpDown className="h-3.5 w-3.5" />
        {SORT_LABEL[sortBy]}
      </button>
    </div>
  );

  return (
    <Panel
      size="md"
      accent="blue"
      icon={<Package className="h-5 w-5" />}
      title="Inventory"
      subtitle={`${grouped.length} ore type${grouped.length === 1 ? '' : 's'}`}
      headerRight={
        <span className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 font-mono text-sm font-bold text-emerald-300">
          ~${total.toLocaleString()}
        </span>
      }
      toolbar={toolbar}
      onClose={onClose}
      footer={
        <>
          <span className="flex items-center gap-1.5 text-xs text-zinc-500">
            <Kbd>Q</Kbd> toggle · sell at the Ore Exchange
          </span>
          <button
            onClick={onClose}
            className="rounded-lg bg-blue-600 px-5 py-2 text-sm font-bold text-white shadow-lg shadow-blue-600/25 transition hover:bg-blue-500 active:scale-95 cursor-pointer"
          >
            Done
          </button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <div className="grid grid-cols-3 gap-2">
          <StatTile label="Est. value" value={`$${total.toLocaleString()}`} tone="text-emerald-300" />
          <StatTile label="Free slots" value={Math.max(0, maxCargo - cargo.length)} tone={full ? 'text-red-300' : 'text-zinc-100'} />
          <StatTile label="Relic bonus" value={`x${multiplier.toFixed(1)}`} tone="text-yellow-200" />
        </div>

        {grouped.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-zinc-800 bg-zinc-900/40 py-12 text-center">
            <Package className="h-10 w-10 text-zinc-600" />
            <span className="text-sm font-bold text-zinc-300">Nothing collected yet</span>
            <span className="text-xs text-zinc-500">Dig through ore tiles to fill your bag.</span>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {grouped.map((e) => {
              const m = TILE_META[e.tileId];
              const unit = Math.round(m.value * multiplier);
              const val = Math.round(e.totalValue * multiplier);
              const isBest = m.value === best && grouped.length > 1;
              return (
                <div
                  key={e.tileId}
                  className={`flex items-center gap-3 rounded-xl border px-3 py-2.5 ${
                    isBest ? 'border-emerald-500/35 bg-emerald-500/[0.05]' : 'border-zinc-800 bg-zinc-900/60'
                  }`}
                >
                  <span
                    className="relative h-9 w-9 shrink-0 rounded-lg border border-white/15"
                    style={{ backgroundColor: m.isOre ? m.accentColor : m.color }}
                  >
                    <span className="absolute -bottom-1.5 -right-1.5 rounded bg-black/85 px-1 font-mono text-[10px] font-bold text-white">
                      {e.count}
                    </span>
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-bold text-zinc-100">{m.name}</div>
                    <div className="font-mono text-[11px] text-zinc-500">${unit} each</div>
                  </div>
                  <span className="font-mono text-sm font-bold text-emerald-300">${val.toLocaleString()}</span>
                  <button
                    onClick={() => onDropItem(e.tileId)}
                    title={`Drop one ${m.name} to free a slot`}
                    aria-label={`Drop one ${m.name}`}
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-zinc-500 transition hover:bg-red-500/15 hover:text-red-300 cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              );
            })}
          </div>
        )}
        {grouped.length > 0 && (
          <div className="flex items-center gap-1.5 text-[11px] text-zinc-500">
            <Info className="h-3.5 w-3.5" />
            The bin drops one item, handy when your bag is full and you find something better.
          </div>
        )}
      </div>
    </Panel>
  );
};
