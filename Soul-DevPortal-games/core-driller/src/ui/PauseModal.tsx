import React from 'react';
import { Play, Volume2, VolumeX, Home, ArrowUpCircle, Pause } from 'lucide-react';
import { Kbd, Panel, StatTile } from './Panel';

interface PauseModalProps {
  depth: number;
  bestDepth: number;
  cash: number;
  cargoCount: number;
  maxCargo: number;
  relicCount: number;
  muted: boolean;
  onResume: () => void;
  onToggleMute: () => void;
  onReturnToSurface: () => void;
  onMainMenu: () => void;
}

const CONTROLS: [string[], string][] = [
  [['W', 'A', 'S', 'D'], 'Move & drill'],
  [['F'], 'Fire cannon'],
  [['Space'], 'Radar scan'],
  [['E'], 'Enter building'],
  [['Q'], 'Inventory'],
  [['P'], 'Pause'],
];

export const PauseModal: React.FC<PauseModalProps> = ({
  depth,
  bestDepth,
  cash,
  cargoCount,
  maxCargo,
  relicCount,
  muted,
  onResume,
  onToggleMute,
  onReturnToSurface,
  onMainMenu,
}) => (
  <Panel
    size="sm"
    accent="blue"
    icon={<Pause className="h-5 w-5" />}
    title="Paused"
    subtitle={depth === 0 ? 'On the surface' : `${depth}m below the surface`}
    onClose={onResume}
  >
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-3 gap-2">
        <StatTile label="Depth" value={depth === 0 ? '0m' : `-${depth}m`} />
        <StatTile label="Best" value={`-${bestDepth}m`} tone="text-amber-300" />
        <StatTile label="Cash" value={`$${cash.toLocaleString()}`} tone="text-emerald-300" />
        <StatTile label="Cargo" value={`${cargoCount}/${maxCargo}`} tone="text-sky-300" />
        <StatTile label="Relics" value={`${relicCount}/8`} tone="text-yellow-200" />
        <StatTile label="Sound" value={muted ? 'Off' : 'On'} tone={muted ? 'text-zinc-500' : 'text-zinc-100'} />
      </div>

      <button
        onClick={onResume}
        autoFocus
        className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 py-3 text-sm font-bold text-white shadow-lg shadow-blue-600/25 transition hover:bg-blue-500 active:scale-95 cursor-pointer"
      >
        <Play className="h-4 w-4 fill-current" />
        Resume drilling
      </button>

      <div className="grid grid-cols-2 gap-2">
        <button
          onClick={onToggleMute}
          className="flex items-center justify-center gap-2 rounded-xl border border-zinc-800 bg-zinc-900 py-2.5 text-xs font-bold text-zinc-200 transition hover:border-zinc-700 hover:bg-zinc-800 cursor-pointer"
        >
          {muted ? <VolumeX className="h-4 w-4 text-zinc-500" /> : <Volume2 className="h-4 w-4 text-blue-400" />}
          {muted ? 'Turn sound on' : 'Mute sound'}
        </button>
        <button
          onClick={onMainMenu}
          className="flex items-center justify-center gap-2 rounded-xl border border-zinc-800 bg-zinc-900 py-2.5 text-xs font-bold text-zinc-200 transition hover:border-zinc-700 hover:bg-zinc-800 cursor-pointer"
        >
          <Home className="h-4 w-4 text-zinc-400" />
          Title screen
        </button>
      </div>

      {depth > 0 && (
        <button
          onClick={onReturnToSurface}
          className="flex w-full items-center justify-center gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 py-2.5 text-xs font-bold text-amber-200 transition hover:bg-amber-500/20 cursor-pointer"
        >
          <ArrowUpCircle className="h-4 w-4" />
          Tow back to surface (lose 30% of cargo)
        </button>
      )}

      <div className="mt-1 rounded-xl border border-zinc-800 bg-black/30 p-3">
        <div className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-zinc-500">Controls</div>
        <div className="grid grid-cols-1 gap-x-4 gap-y-1.5 sm:grid-cols-2">
          {CONTROLS.map(([keys, label]) => (
            <div key={label} className="flex items-center justify-between gap-2 text-xs text-zinc-300">
              <span className="truncate">{label}</span>
              <span className="flex shrink-0 gap-0.5">
                {keys.map((k) => (
                  <Kbd key={k}>{k}</Kbd>
                ))}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  </Panel>
);
