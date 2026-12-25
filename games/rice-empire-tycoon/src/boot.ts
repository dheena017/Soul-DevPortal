import { ICON_NAMES } from './art/icons';
import { Scene } from './canvas/scene';
import { MACHINES, WORLD } from './canvas/layout';
import { warmIcon, warmMachine } from './components/Art';
import { DECOR } from './data/world';
import { RECIPES } from './data/recipes';
import { paintTitle } from './pages/TitleCanvas';
import { game } from './store';

const el = document.getElementById('boot');
const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
/** The next drawn frame. A hidden tab draws none and slows its timers down, so nothing waits there. */
const frame = () => document.hidden ? Promise.resolve() : new Promise<void>((r) => { const id = setTimeout(r, 120); requestAnimationFrame(() => { clearTimeout(id); r(); }); });

function show(k: number): void {
  if (!el) return;
  const n = Math.round(k * 100);
  el.style.setProperty('--p', k.toFixed(3)); el.classList.toggle('half', k >= 0.5); el.setAttribute('aria-valuenow', String(n));
  el.querySelector('.say')!.textContent = `Loading ${n}%`;
}

/** Every picture the game needs, one small job each, so nothing has to be painted during play. */
function jobs(): (() => void)[] {
  const list: (() => void)[] = [paintTitle];
  for (const n of [...ICON_NAMES, ...RECIPES.map((r) => `r${r.id}`), ...DECOR.map((d) => `d-${d.id}`)]) list.push(() => warmIcon(n));
  for (const id of MACHINES) list.push(() => warmMachine(id));
  // Walks the camera along the whole factory once, drawing off screen.
  const w = innerWidth, h = innerHeight, dpr = Math.min(1.5, devicePixelRatio || 1);
  if (w && h) {
    const c = document.createElement('canvas'); c.width = Math.round(w * dpr); c.height = Math.round(h * dpr);
    const g = c.getContext('2d', { alpha: false })!, sc = new Scene(game);
    sc.cam.resize(w, h);
    const start = sc.cam.x, step = Math.min(700, (w / sc.cam.zoom) * 0.9);
    for (let x = 0; x < WORLD.w; x += step) list.push(() => { sc.cam.x = x; sc.draw(g, dpr, 0, 0); });
    list.push(() => { game.viewX = start; c.width = c.height = 0; });
  }
  return list;
}

/** Gets everything ready behind the loading screen, then opens the title screen. */
export async function boot(open: () => void): Promise<void> {
  const from = performance.now();
  // Signs are painted into pictures once, so the fonts must be ready first.
  await Promise.race([Promise.all(['20px "Lilita One"', '600 20px "Fredoka Variable"', '700 20px "Fredoka Variable"'].map((f) => document.fonts.load(f))), wait(2500)]).catch(() => undefined);
  el?.classList.add('type');
  show(0.05); await frame();
  const list = jobs();
  let last = performance.now();
  for (let i = 0; i < list.length; i++) {
    // One bad picture must not keep the game shut. It is painted again when it is needed.
    try { list[i](); } catch (e) { console.warn('Loading step failed', e); }
    if (performance.now() - last > 40) { show(0.05 + 0.9 * ((i + 1) / list.length)); await frame(); last = performance.now(); }
  }
  // A very fast start would only flash, so the bowl gets time to reach the Rice House.
  for (let k = 0.95; performance.now() - from < 1100; await wait(60)) show(k = Math.min(0.99, k + 0.005));
  open(); await frame(); show(1); await wait(340);
  if (!el) return;
  el.dataset.done = '1'; el.classList.add('bye'); setTimeout(() => el.remove(), 500);
}
