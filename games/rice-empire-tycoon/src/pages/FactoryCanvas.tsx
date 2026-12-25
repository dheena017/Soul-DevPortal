import { useEffect, useRef, type RefObject } from 'react';
import { Scene } from '../canvas/scene';
import { forget } from '../art/kit';
import { game } from '../store';

interface Props { paused: boolean; onStation: (id: number) => void; onRestaurant: () => void; onMenu: () => void; scene: RefObject<Scene | null> }
/** Runs the game clock and draws the factory. One loop for both. */
export function FactoryCanvas({ paused, onStation, onRestaurant, onMenu, scene }: Props) {
  const ref = useRef<HTMLCanvasElement>(null);
  const live = useRef({ paused, onStation, onRestaurant, onMenu });
  live.current = { paused, onStation, onRestaurant, onMenu };
  useEffect(() => {
    const c = ref.current!, g = c.getContext('2d', { alpha: false })!, sc = new Scene(game);
    scene.current = sc;
    if (import.meta.env.DEV) Object.assign(window, { __scene: sc });
    const off = game.on((e) => sc.hear(e));
    const held = new Set<string>();
    let raf = 0, last = performance.now(), acc = 0, time = 0;
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const dpr = Math.min(1.5, devicePixelRatio || 1), w = c.clientWidth, h = c.clientHeight;
      if (!w || !h) return;
      if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); sc.cam.resize(w, h); }
      const dt = live.current.paused ? 0 : Math.min(0.1, (now - last) / 1000); last = now; acc += dt; time += dt;
      if (held.size === 1) sc.cam.drag((held.has('l') ? 1 : -1) * 1100 * dt);
      while (acc >= 1 / 60) { game.step(1 / 60); acc -= 1 / 60; }
      sc.check();
      // One bad frame must not leave half a picture. Everything is painted fresh for the next one.
      try { sc.draw(g, dpr, dt, time); } catch (e) { g.reset?.(); forget(); if (!failed) console.error('Drawing failed', e); failed = true; }
    };
    let failed = false;
    // Coming back to the tab is when pictures are most often gone.
    const back = () => { if (!document.hidden) sc.check(true); };
    document.addEventListener('visibilitychange', back); window.addEventListener('focus', back); c.addEventListener('contextrestored', forget);
    raf = requestAnimationFrame(frame);

    const fingers = new Map<number, { x: number; y: number }>();
    let moved = 0, pinch = 0;
    const at = (e: PointerEvent | WheelEvent) => { const r = c.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
    const spread = () => { const [a, b] = [...fingers.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
    const press = (e: PointerEvent) => { c.setPointerCapture(e.pointerId); fingers.set(e.pointerId, at(e)); moved = fingers.size > 1 ? 99 : 0; if (fingers.size === 2) pinch = spread(); };
    const move = (e: PointerEvent) => {
      const p = at(e), w = sc.cam.world(p.x, p.y); Object.assign(sc.tool, { x: w.x, y: w.y, over: true });
      const was = fingers.get(e.pointerId);
      if (!was) { c.style.cursor = sc.hit(w.x, w.y) ? 'pointer' : 'grab'; return; }
      fingers.set(e.pointerId, p);
      if (fingers.size === 2) { const d = spread(), [a, b] = [...fingers.values()]; if (pinch) sc.cam.zoomAt((a.x + b.x) / 2, d / pinch); pinch = d; return; }
      moved += Math.hypot(p.x - was.x, p.y - was.y);
      if (moved > 7) sc.cam.drag(p.x - was.x);
    };
    const lift = (e: PointerEvent) => {
      const had = fingers.delete(e.pointerId); pinch = 0;
      if (!had || moved > 7 || e.type === 'pointercancel' || live.current.paused) return;
      const p = at(e), w = sc.cam.world(p.x, p.y);
      if (sc.tool.mode === 'place') { game.placeDecor(sc.tool.id, w.x, w.y); return; }
      const h = sc.hit(w.x, w.y);
      if (!h) { live.current.onStation(0); return; }
      if (h.type === 'visitor') game.tapVisitor(); else if (h.type === 'jam') game.fixJam(); else if (h.type === 'box') game.pickBox(h.box, h.x, h.y); else if (h.type === 'field') { game.harvest(h.k); live.current.onStation(100 + h.k); } else if (h.type === 'unlock') game.upgradePlot(h.k); else if (h.type === 'decor') game.removeDecor(h.i); else if (h.type === 'restaurant') live.current.onRestaurant(); else if (h.type === 'menu') live.current.onMenu();
      else if (h.type === 'station') { game.emit({ type: 'tap' }); live.current.onStation(h.id); }
    };
    // The wheel travels along the line. Ctrl and wheel, or a pinch, zooms.
    const wheel = (e: WheelEvent) => { e.preventDefault(); const p = at(e); if (e.ctrlKey) sc.cam.zoomAt(p.x, Math.exp(-e.deltaY * 0.004)); else sc.cam.drag(-(e.deltaY + e.deltaX) * (e.deltaMode ? 30 : 1)); };
    const steer = (e: KeyboardEvent) => { const d = ({ ArrowLeft: 'l', a: 'l', ArrowRight: 'r', d: 'r' } as Record<string, string>)[e.key]; if (!d || e.target instanceof HTMLInputElement) return; if (e.type === 'keydown' && !e.ctrlKey && !document.querySelector('.shade')) held.add(d); else held.delete(d); };
    const letGo = () => held.clear();
    window.addEventListener('keydown', steer); window.addEventListener('keyup', steer); window.addEventListener('blur', letGo);
    const leave = () => { sc.tool.over = false; };
    c.addEventListener('pointerdown', press); c.addEventListener('pointermove', move); c.addEventListener('pointerup', lift); c.addEventListener('pointercancel', lift); c.addEventListener('pointerleave', leave); c.addEventListener('wheel', wheel, { passive: false });
    return () => { document.removeEventListener('visibilitychange', back); window.removeEventListener('focus', back); cancelAnimationFrame(raf); off(); scene.current = null; c.removeEventListener('wheel', wheel); window.removeEventListener('keydown', steer); window.removeEventListener('keyup', steer); window.removeEventListener('blur', letGo); };
  }, [scene]);
  return <canvas ref={ref} className="fill factory" />;
}
