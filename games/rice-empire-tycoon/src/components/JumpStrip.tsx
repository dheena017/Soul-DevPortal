import type { RefObject } from 'react';
import { LEGS, ORDER, spot, WORLD } from '../canvas/layout';
import type { Scene } from '../canvas/scene';
import { station } from '../data/stations';
import { useGame } from '../store';

const TINT = ['', '#f2d27a', '#a9d2ff', '#d3bcff', '#ffcf6a'];
/** The whole line in one row: tap a stop to travel there. The white frame is what you see now. */
export function JumpStrip({ scene }: { scene: RefObject<Scene | null> }) {
  const g = useGame(), cam = scene.current?.cam;
  const half = cam ? cam.w / 2 / cam.zoom : 400;
  // The farm holds the first one or two stops, so the strip is not to scale there.
  const first = LEGS[0], farm = ORDER.includes(2) ? 2 : 1, pct = (x: number) => Math.max(0, Math.min(100, ((x < first ? (x / first) * farm : farm + (x - first) / (LEGS[1] - first)) / ORDER.length) * 100));
  const left = cam ? pct(cam.x - half) : 0, right = cam ? pct(cam.x + half) : 20;
  const go = (x: number) => { if (cam) cam.glide(Math.min(WORLD.w, Math.max(0, x))); };
  return (
    <nav className="strip" aria-label="Factory line">
      <button aria-label="Go left" onClick={() => go((cam?.x ?? 0) - half * 1.5)}>‹</button>
      <div className="stops">{ORDER.map((id, i) => { const d = station(id), best = g.best === id || (id === 1 && g.best >= 100 && g.best < 200);
        const state = g.jam?.station === d.id ? 'jam' : !g.s.stations[id] ? 'shut' : best ? 'slow' : '';
        return <button key={d.id} className={state} style={{ ['--c' as string]: TINT[d.tier] }} title={d.name} aria-label={d.name} onClick={() => go(spot(d.id).x)}><i>{i + 1}</i></button>;
      })}<span className="view" style={{ left: `${left}%`, width: `${Math.max(3, right - left)}%` }} /></div>
      <button aria-label="Go right" onClick={() => go((cam?.x ?? 0) + half * 1.5)}>›</button>
    </nav>
  );
}
