import { useEffect, useRef } from 'react';
import { META, type RoomId } from '../game/data';
import { Game } from '../game/engine';
import { render, type View, type Viewport } from '../game/render';
import { buildWave } from '../game/waves';
import { setQuiet } from '../game/audio';
import { W, H, TX, HALF } from '../game/data';

/** A real, self-playing battle drawn with the game renderer behind the menus. */
function makeDemo(): Game {
  const meta = { crowns: 0, upgrades: Object.fromEntries(META.map((m) => [m.id, 0])), best: {}, wins: {}, totalKills: 0, runs: 0 } as never;
  const g = new Game('easy', meta);
  g.wave = 12; // unlock every room for the showcase tower
  g.gold = 1e6;
  const plan: [RoomId, number, string | null][] = [
    ['mint', 2, null], ['barracks', 3, 'knights'], ['archer', 3, 'volley'], ['cannon', 3, 'mortar'],
    ['frost', 3, 'shatter'], ['wizard', 4, 'storm'], ['archer', 4, 'fire'],
  ];
  for (const [type, lvl, spec] of plan) {
    g.build(type);
    const i = g.floors.length - 1;
    for (let k = 1; k < lvl; k++) g.upgrade(i);
    if (spec) g.chooseSpec(i, spec);
  }
  for (const f of g.floors) f.built = 0;
  g.particles = [];
  g.texts = [];
  g.wave = 4;
  g.nextPlan = buildWave(5, 'easy', g.seed);
  g.banner = null;
  return g;
}

function keepAlive(g: Game, dt: number, clock: { t: number; shot: number }) {
  for (const f of g.floors) { f.hp = f.maxHp; f.ruined = false; }
  g.gold = 1e6;
  g.coinFx = [];
  g.banner = null;
  if (g.state === 'perk') g.choosePerk(g.perkChoices[0].id);
  if (g.state === 'build') {
    if (g.wave >= 9) { g.wave = 3; g.nextPlan = buildWave(4, 'easy', g.seed); }
    g.startWave();
  }
  clock.shot -= dt;
  // an occasional royal crossbow shot
  if (clock.shot <= 0) {
    clock.shot = 1.2 + Math.random() * 1.5;
    const e = g.enemies.find((x) => !x.dead);
    if (e) g.clickAt(e.x, e.y - e.size * 1.2);
  }
  for (const l of g.loot) if (l.t > 2.5) g.collect(l);
  g.loot = g.loot.filter((l) => l.life > 0);
}

export default function MenuScene() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current!;
    const ctx = canvas.getContext('2d')!;
    setQuiet(true);
    const g = makeDemo();
    // fast-forward so the battle is already raging when the menu appears
    for (let i = 0; i < 160; i++) { g.update(0.05); keepAlive(g, 0.05, { t: 0, shot: 9 }); }
    const view: View = { hover: -1, selected: -1, targeting: null, mouse: null, ghost: null };
    const clock = { t: 0, shot: 1 };
    let raf = 0;
    let lastLeft = '';
    let last = performance.now();
    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      g.update(dt * 0.85);
      keepAlive(g, dt, clock);
      const dpr = Math.min(1.5, window.devicePixelRatio || 1);
      const cw = Math.round(canvas.clientWidth * dpr);
      const ch = Math.round(canvas.clientHeight * dpr);
      if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; }
      // "cover" camera: fill the screen, ground at the bottom, tower to the left of the menu on wide screens
      const wide = cw > ch * 1.2;
      // the landscape is drawn for whatever is visible, so the camera may pan past the world edges:
      // this keeps the tower in the left part of the screen instead of drifting to the centre on wide screens
      const scale = wide ? (ch / H) * 1.04 : Math.max(cw / W, ch / H) * 1.25; // wide: fit the full height so the tower top never gets cut
      const ox = cw * (wide ? 0.25 : 0.5) - TX * scale;
      const oy = ch - H * scale;
      const vp: Viewport = { scale, ox, oy, cw, ch, dpr };
      // tell the menu where the free space beside the tower starts
      const towerRight = (ox + (TX + HALF + 70) * scale) / dpr;
      const free = canvas.clientWidth - towerRight;
      const left = free >= 460 ? `${Math.round(towerRight)}px` : '20px';
      if (left !== lastLeft) { lastLeft = left; document.documentElement.style.setProperty('--menu-left', left); }
      render(ctx, g, view, vp, now);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => { cancelAnimationFrame(raf); setQuiet(false); document.documentElement.style.removeProperty('--menu-left'); };
  }, []);
  return (
    <div className="backdrop live">
      <canvas ref={ref} className="menu-canvas" />
      <div className="menu-vignette" />
    </div>
  );
}
