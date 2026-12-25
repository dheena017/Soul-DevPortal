import { useEffect, useRef } from 'react';
import { box, cyl, ear, INK, line, path, pipe, poly, rr, seeded, sprite, words, type G } from '../art/kit';
import { farmer, sails, siloTall, tree, windmill } from '../art/props';
import { icon } from '../art/icons';
import { drawForm } from '../art/products';

/** The far part of the picture, 1600 by 900, painted once. */
function backdrop(g: G): void {
  const sky = g.createLinearGradient(0, 0, 0, 520); sky.addColorStop(0, '#1f8df0'); sky.addColorStop(0.6, '#7fd0ff'); sky.addColorStop(1, '#d9f3ff'); g.fillStyle = sky; g.fillRect(0, 0, 1600, 900);
  for (const [x, y, s, c] of [[180, 420, 210, '#6fa9e0'], [470, 425, 180, '#85bbea'], [760, 420, 150, '#79b2e6'], [1120, 425, 210, '#6fa9e0'], [1500, 420, 260, '#5b97d6']] as const) path(g, `M${x - s} ${y + 40}Q${x - s * 0.4} ${y - s * 0.55} ${x} ${y - s * 0.62}Q${x + s * 0.4} ${y - s * 0.5} ${x + s} ${y + 40}Z`, c, 0);
  for (const [x, y, w, c] of [[200, 470, 460, '#4faa58'], [900, 480, 560, '#5bb85a'], [1450, 465, 420, '#47a052']] as const) { g.beginPath(); g.ellipse(x, y, w, 62, 0, 0, 7); g.fillStyle = c; g.fill(); }
  // Terraced fields
  const rnd = seeded(9);
  for (const [y, h, a, b] of [[470, 60, '#e8d24a', '#cfb62f'], [520, 80, '#8fd84a', '#6fc036'], [585, 110, '#b9e055', '#93c73a'], [675, 230, '#7fcf45', '#5cb234']] as const) { path(g, `M0 ${y + 16}Q400 ${y - 22} 800 ${y + 8}T1600 ${y + 4}V${y + h + 60}H0Z`, a, 0); for (let i = 0; i < 230; i++) { const x = rnd() * 1600, q = y + 24 + rnd() * h; line(g, [x - 3, q - 9, x, q, x + 4, q - 10], b, 3); } }
  // Factory yard and road
  path(g, 'M1016 664Q1240 612 1600 616V772Q1300 800 1040 742Z', '#c9cfdb', 0); path(g, 'M1600 712Q1260 694 1090 742Q950 790 925 910H1085Q1100 818 1600 800Z', '#7d879e'); for (let i = 0; i < 6; i++) line(g, [1170 + i * 76, 762 - i, 1210 + i * 76, 761 - i], '#fff3c4', 6);
  const put = (x: number, y: number, k: number, f: () => void) => { g.save(); g.translate(x, y); g.scale(k, k); f(); g.restore(); };
  put(1110, 560, 0.9, () => siloTall(g, 190, 70)); put(1215, 580, 1.15, () => siloTall(g, 260, 86)); put(1545, 570, 0.9, () => siloTall(g, 210, 70));
  pipe(g, [1110, 350, 1110, 322, 1160, 322, 1160, 262, 1215, 262], '#b9c6da', 15); pipe(g, [1265, 330, 1300, 330, 1300, 480], '#b9c6da', 15); pipe(g, [1545, 340, 1545, 318, 1470, 318, 1470, 440], '#b9c6da', 13);
  put(1105, 640, 1, () => { box(g, 0, 0, 190, 92, 10, '#dbe2ee'); path(g, 'M-104-88-84-122H84L104-88Z', '#d9483a'); for (const x of [-62, -22]) rr(g, x - 15, -64, 30, 26, 2, '#4fa9ea', 3); rr(g, 24, -58, 44, 58, 2, '#5b6d90'); });
  put(1390, 650, 1, () => { box(g, 0, 0, 270, 190, 0, '#eef2f8'); path(g, 'M-154-182 0-292 154-182 130-168 0-262-130-168Z', '#d9483a'); poly(g, [-120, -186, 0, -262, 120, -186], '#eef2f8', 0); rr(g, -78, -218, 156, 118, 8, '#fff3d6', 4); ear(g, -34, -158, 48, 0.5, '#f5bd28', 1.5); ear(g, -26, -158, 38, 0.78, '#f5bd28', 1.5); words(g, 'RICE', 0, -147, 34, '#6b3a1c', '', 0); words(g, 'FACTORY', 0, -118, 27, '#6b3a1c', '', 0); path(g, 'M-150-78-130-102H130L150-78Z', '#d9483a'); rr(g, -84, -74, 128, 74, 3, '#2f3850'); for (const x of [84, 110]) rr(g, x - 10, -62, 20, 30, 2, '#4fa9ea', 2.5); for (let i = 0; i < 3; i++) { g.save(); g.translate(-54 + i * 32, -20); g.scale(0.7, 0.7); drawForm(g, 'bag', i + 1); g.restore(); } });
  put(1545, 652, 1, () => { cyl(g, 0, 0, 84, 90, '#d3dcea'); });
  put(118, 498, 1.05, () => windmill(g)); put(212, 505, 0.8, () => { box(g, 0, 0, 110, 44, 6, '#f4e6cc'); path(g, 'M-68-40-44-80H44L68-40Z', '#d9534a'); });
  for (const [x, y, k] of [[30, 512, 1], [280, 512, 0.8], [330, 508, 0.7], [500, 506, 0.7], [1012, 606, 0.8], [1590, 660, 1.2], [1575, 705, 1], [1035, 520, 0.7]]) put(x, y, k, () => tree(g, '#4fae45'));
  for (let x = -10; x < 520; x += 74) rr(g, x, 616 + x * 0.05, 17, 92, 4, '#a4622c', 4); for (const o of [22, 56]) { line(g, [-10, 616 + o, 525, 643 + o], INK, 18); line(g, [-10, 616 + o, 525, 643 + o], '#c17c3a', 10); }
}
const cloud = (g: G, x: number, y: number, k: number) => { g.save(); g.translate(x, y); g.scale(k, k); g.fillStyle = '#fff'; for (const [a, b, r] of [[-60, 6, 30], [-22, -14, 42], [30, -8, 36], [68, 10, 26]]) { g.beginPath(); g.arc(a, b, r, 0, 7); g.fill(); } g.fillRect(-62, 8, 130, 28); g.fillStyle = '#d7ecfb'; g.fillRect(-56, 26, 118, 10); g.restore(); };

export const paintTitle = () => sprite('title', 1600, 900, 0, 0, 1, backdrop);

export function TitleCanvas() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current!; const g = c.getContext('2d')!; let raf = 0;
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const t = calm ? 1 : now / 1000, dpr = Math.min(1.5, devicePixelRatio || 1), w = c.clientWidth, h = c.clientHeight;
      if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); }
      const k = Math.max(w / 1600, h / 900), tall = w / h < 0.78;
      g.setTransform(dpr * k, 0, 0, dpr * k, dpr * (tall ? w * 0.5 - 800 * k : (w - 1600 * k) / 2), dpr * (h - 900 * k));
      g.drawImage(paintTitle(), 0, 0, 1600, 900);
      for (const [x, y, s, v] of [[300, 180, 0.9, 7], [980, 120, 0.7, 5], [1350, 170, 1, 8], [700, 260, 0.55, 4]]) cloud(g, ((x + t * v + 160) % 1920) - 160, y, s);
      for (let i = 0; i < 3; i++) { const x = 230 + i * 54 + Math.sin(t * 0.3) * 60, y = 210 + i * 14, f = Math.sin(t * 5 + i) * 7; g.beginPath(); g.moveTo(x - 17, y - f); g.quadraticCurveTo(x - 7, y - 9, x, y); g.quadraticCurveTo(x + 7, y - 9, x + 17, y - f); g.lineWidth = 4; g.strokeStyle = '#fff'; g.stroke(); }
      g.save(); g.translate(118, 380); sails(g, t * 0.45, 92); g.restore();
      for (let i = 0; i < 4; i++) { const q = (t * 0.16 + i / 4) % 1; g.fillStyle = `rgba(255,255,255,${0.8 * (1 - q)})`; g.beginPath(); g.arc(1160 + q * 46, 255 - q * 92, 12 + q * 24, 0, 7); g.fill(); }
      const tx = 1230 + Math.sin(t * 0.22) * 190, dir = Math.cos(t * 0.22) < 0 ? -1 : 1; g.save(); g.translate(tx, 768 + Math.sin(t * 20) * 0.8); g.scale(dir * 2.6, 2.6); g.translate(0, -26); icon(g, 'tractor'); g.restore();
      // Keep the farmer whole when the window is narrower than the picture
      const wide = w / k, fk = tall ? 0.72 : Math.min(1.34, Math.max(0.8, (wide - 440) / 860)), fx = tall ? 800 : 800 - wide / 2 + 232 * fk;
      g.save(); g.translate(fx, tall ? 850 : 812); g.scale(fk, fk); farmer(g, t); g.restore();
      // Rice in front, swaying
      for (let i = 0; i < 62; i++) { const x = i * 26.5 - 6 + ((i * 37) % 17), y = 912 + ((i * 53) % 26), sw = Math.sin(t * 1.3 + i * 0.5) * 6; const q = 70 + ((i * 29) % 42); for (const d of [-14, 0, 13]) { line(g, [x, y, x + d * 0.5 + sw * 0.4, y - q * 0.55, x + d * 1.5 + sw, y - q], INK, 9); line(g, [x, y, x + d * 0.5 + sw * 0.4, y - q * 0.55, x + d * 1.5 + sw, y - q], ['#4c9f2e', '#6cc23c', '#86d64c'][(i + d + 14) % 3], 5); } if (i % 2) { const s = sprite(`te${i % 6}`, 130, 130, 60, 118, 1, (e) => ear(e, 0, 0, 92, i % 4 === 1 ? 0.45 : -0.4, '#ffcf33', 2)); g.drawImage(s, x - 60 + sw * 0.5, y - 134); } }
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, []);
  return <canvas ref={ref} className="fill" />;
}
