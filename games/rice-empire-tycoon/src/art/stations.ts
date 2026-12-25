import { across, box, cyl, down, el, gear, INK, ink, line, path, pipe, poly, rr, shade, star, TAU, type G } from './kit';
import { EXTRA } from './details';
import { drawForm, product } from './products';

/**
 * The 17 stations. (0,0) is the middle of the belt; bodies reach from about y -150 to 50.
 * `still` is drawn once and cached. `move` runs every frame, so it stays small.
 */
export interface StationArt { still: (g: G) => void; move?: (g: G, t: number, on: boolean) => void }

const STEEL = '#b9c6da', BLUE = '#4a8fe0', DARK = '#46536e';
/** Dark in and out openings where the belt enters a machine. */
const mouths = (g: G, w: number) => { for (const s of [-1, 1]) { rr(g, s * w / 2 - 13, -29, 26, 52, 5, '#5d6b88'); rr(g, s * w / 2 - 8, -23, 16, 40, 3, '#262d42', 2); } };
const feet = (g: G, w: number, c = '#f0a92b') => { rr(g, -w / 2, 34, w, 15, 4, c); g.fillStyle = 'rgba(42,33,64,.8)'; for (let x = -w / 2 + 8; x < w / 2 - 14; x += 22) { g.beginPath(); g.moveTo(x, 47); g.lineTo(x + 8, 36); g.lineTo(x + 16, 36); g.lineTo(x + 8, 47); g.fill(); } };
const dial = (g: G, x: number, y: number, r = 9) => { el(g, x, y, r, r, '#fff', 2.5); line(g, [x, y, x + r * 0.5, y - r * 0.5], '#e0402f', 2.5); };
const lamps = (g: G, x: number, y: number, on: boolean, t: number) => ['#6fe06a', '#ffd22e', '#ff6b57'].forEach((c, i) => { g.fillStyle = on && Math.floor(t * 3) % 3 === i ? c : shade(c, -0.5); g.beginPath(); g.arc(x + i * 13, y, 4, 0, TAU); g.fill(); });
const puffs = (g: G, x: number, y: number, t: number, on: boolean, c = '255,255,255') => { if (!on) return; for (let i = 0; i < 4; i++) { const k = (t * 0.55 + i / 4) % 1; g.fillStyle = `rgba(${c},${0.75 * (1 - k)})`; g.beginPath(); g.arc(x + Math.sin(k * 5 + i) * 7, y - k * 58, 6 + k * 13, 0, TAU); g.fill(); } };
const hopperTop = (g: G, x: number, y: number, w: number, c: string, grain: string) => { poly(g, [x - w / 2, y - 34, x + w / 2, y - 34, x + w * 0.18, y, x - w * 0.18, y], across(g, x - w / 2, x + w / 2, c)); el(g, x, y - 34, w / 2, 8, shade(c, -0.35)); el(g, x, y - 36, w / 2 - 6, 6, grain, 2); };
const badge = (g: G, x: number, y: number, form: Parameters<typeof drawForm>[1], r = 1, k = 0.5) => { el(g, x, y, 19, 19, '#fff7e2', 3); g.save(); g.translate(x, y); g.scale(k, k); drawForm(g, form, r); g.restore(); };
const bounce = (t: number, on: boolean, n = 9, h = 2) => (on ? Math.sin(t * n) * h : 0);

function paddy(g: G, x: number, y: number, w: number, h: number): void {
  rr(g, x, y, w, h, 14, '#8a6a3e'); rr(g, x + 7, y + 7, w - 14, h - 14, 9, down(g, y, y + h, '#7fd0e8', '#58b4d8'), 2);
}

const BODY: Record<number, StationArt> = {
  1: {
    still: (g) => { paddy(g, -128, -142, 256, 88); paddy(g, -128, 30, 256, 46); rr(g, -26, -36, 52, 66, 6, '#b9793a'); for (let i = 0; i < 4; i++) line(g, [-22, -26 + i * 15, 22, -26 + i * 15], '#8d5a2a', 2); },
    move: (g, t) => {
      for (let row = 0; row < 4; row++) for (let i = 0; i < 11; i++) {
        const x = -112 + i * 22 + (row % 2) * 6, y = row < 3 ? -104 + row * 21 : 64;
        const sway = Math.sin(t * 1.6 + i * 0.6 + row) * 3;
        const c = (i + row) % 3 ? '#69c33a' : '#8edb4c';
        g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x - 5, y - 14, x - 10 + sway, y - 21); g.moveTo(x, y); g.lineTo(x + sway, y - 27); g.moveTo(x, y); g.quadraticCurveTo(x + 5, y - 14, x + 10 + sway, y - 20);
        g.lineWidth = 6; g.strokeStyle = '#2f7a2a'; g.lineCap = 'round'; g.stroke(); g.lineWidth = 3; g.strokeStyle = c; g.stroke();
      }
    },
  },
  2: {
    still: (g) => { rr(g, -96, -122, 192, 66, 12, '#8fa0b8'); rr(g, -88, -114, 176, 50, 8, '#54b8ea', 2); box(g, 62, 44, 58, 92, 14, '#c9b08a'); path(g, 'M24-46 62-92 100-46Z', '#d9534a'); rr(g, 50, -10, 24, 38, 3, '#7a4c26'); rr(g, -84, -30, 100, 70, 8, '#8fa0b8'); rr(g, -76, -22, 84, 58, 5, '#3f9fd6', 2); },
    move: (g, t, on) => {
      g.save(); g.translate(-34, -48); g.rotate(on ? t * 0.9 : 0);
      g.beginPath(); g.arc(0, 0, 58, 0, TAU); ink(g, 15); ink(g, 9, '#a4682f');
      for (let i = 0; i < 8; i++) { g.save(); g.rotate((i * TAU) / 8); line(g, [0, 0, 0, -56], INK, 9); line(g, [0, 0, 0, -56], '#c58a48', 4); rr(g, -12, -70, 24, 13, 2, '#8a5426', 2.5); g.restore(); }
      el(g, 0, 0, 10, 10, '#ffd257'); g.restore();
      g.fillStyle = '#e6f8ff'; for (let i = 0; i < 6; i++) { const k = (t * 1.4 + i / 6) % 1; g.beginPath(); g.arc(-34 - 50 + i * 6 + k * 16, 24 - Math.sin(k * Math.PI) * 20, 4, 0, TAU); g.fill(); }
    },
  },
  4: {
    still: (g) => { box(g, 0, 44, 214, 30, 78, '#c98a4c', '#e6b06a'); path(g, 'M-94 5Q-86-58-40-52T30-56T94 4Z', '#f1c550'); g.fillStyle = '#d9a433'; for (let i = 0; i < 60; i++) { const x = ((i * 61) % 170) - 85, y = ((i * 29) % 42) - 40; g.beginPath(); g.ellipse(x, y, 4, 2, i, 0, TAU); g.fill(); } for (const x of [-72, 72]) { rr(g, x - 34, -138, 68, 66, 7, '#dbe5f3'); el(g, x, -105, 26, 26, '#5d6b88'); } },
    move: (g, t, on) => {
      for (const x of [-72, 72]) { g.save(); g.translate(x, -105); g.rotate(on ? t * 11 : 0); for (let i = 0; i < 4; i++) { g.rotate(TAU / 4); path(g, 'M0 0Q14-22 2-24Q-10-20 0 0Z', '#e9f1fb', 2); } el(g, 0, 0, 6, 6, '#ffd257', 2.5); g.restore(); }
      const x = Math.sin(t * 1.2) * 50; pipe(g, [x, -22, x + 30, -76], '#8a5426', 5); line(g, [x - 22, -20, x + 22, -20], INK, 9); line(g, [x - 21, -20, x + 21, -20], '#b9793a', 4);
      puffs(g, 0, -56, t * 0.6, on, '255,248,220');
    },
  },
  5: {
    still: (g) => { mouths(g, 146); box(g, 0, 40, 124, 84, 16, '#7f93b6'); rr(g, -46, -26, 92, 42, 5, '#33405e'); feet(g, 140); rr(g, 38, 6, 16, 22, 3, '#ffd257', 2); },
    move: (g, t, on) => {
      const s = bounce(t, on, 22, 3);
      for (const x of [-46, 46]) { line(g, [x, -46, x + s, -72], INK, 9); line(g, [x, -46, x + s, -72], '#ffd257', 4); }
      g.save(); g.translate(s, 0); poly(g, [-74, -106, 74, -106, 58, -68, -58, -68], across(g, -70, 70, '#aebdd4')); poly(g, [-66, -103, 66, -103, 60, -92, -60, -92], '#e0b252', 2); g.restore();
      if (on) for (let i = 0; i < 9; i++) { const k = (t * 0.9 + i / 9) % 1; const x = (i - 4) * 13 + (i - 4) * k * 9; g.fillStyle = i % 2 ? '#e8c06a' : '#c89344'; g.save(); g.translate(x, -108 - Math.sin(k * Math.PI) * 42); g.rotate(k * 6 + i); g.beginPath(); g.ellipse(0, 0, 5, 2.4, 0, 0, TAU); g.fill(); g.restore(); }
      for (let i = 0; i < 3; i++) gear(g, -28 + i * 28, -5, 12, i % 2 ? '#ffd257' : STEEL, (i % 2 ? -1 : 1) * (on ? t * 3 : 0));
    },
  },
  6: {
    still: (g) => { mouths(g, 150); box(g, 0, 40, 128, 96, 18, BLUE); rr(g, -48, -44, 96, 66, 8, '#e9f1fc'); feet(g, 144); hopperTop(g, 0, -72, 78, STEEL, '#c08a4c'); rr(g, 46, -52, 12, 44, 3, '#ffd257', 2); dial(g, -52, 27, 8); },
    move: (g, t, on) => {
      rr(g, -40, -36, 80, 34, 16, down(g, -36, -2, '#f7fbff', '#9fb0c8')); g.save(); g.beginPath(); g.roundRect(-40, -36, 80, 34, 16); g.clip(); for (let i = 0; i < 6; i++) { const x = -52 + ((i * 20 + (on ? t * 38 : 0)) % 110); line(g, [x, -2, x + 13, -36], '#5d9ae6', 5); } g.restore();
      g.beginPath(); g.roundRect(-40, -36, 80, 34, 16); ink(g);
      if (on) { g.fillStyle = '#fff'; for (let i = 0; i < 5; i++) { const k = (t * 1.5 + i / 5) % 1; g.beginPath(); g.ellipse(-12 + i * 6, k * 17, 4, 2, i, 0, TAU); g.fill(); } }
      lamps(g, 4, 29, on, t);
    },
  },
  7: {
    still: (g) => { mouths(g, 150); cyl(g, 0, 32, 142, 40, '#8d95a6', '#aab2c0', 0.14); path(g, 'M-26 12h52l10 24h-72Z', '#d9b27c'); path(g, 'M-20 22Q0 6 20 22Z', '#fff', 2); },
    move: (g, t, on) => {
      const y = bounce(t, on, 18, 1); g.save(); g.translate(0, y);
      cyl(g, 0, -22, 116, 34, '#b4bccb', '#d6dce7', 0.14);
      const a = on ? t * 2 : 0.6; for (let i = 0; i < 6; i++) { const q = a + (i * TAU) / 6; line(g, [Math.cos(q) * 16, -56 + Math.sin(q) * 5, Math.cos(q) * 50, -56 + Math.sin(q) * 14], '#8d95a6', 3); }
      hopperTop(g, 0, -60, 46, '#c98a4c', '#fffdf3');
      const hx = Math.cos(a) * 50, hy = -56 + Math.sin(a) * 14; pipe(g, [hx, hy, hx, hy - 30], '#a4622c', 7); el(g, hx, hy - 34, 8, 7, '#e0524a'); g.restore();
      if (on) { g.fillStyle = 'rgba(255,255,255,.85)'; for (let i = 0; i < 6; i++) { const k = (t + i / 6) % 1; g.beginPath(); g.arc(Math.sin(i * 4) * 60, -18 + k * 24, 4 * (1 - k) + 1, 0, TAU); g.fill(); } }
    },
  },
  8: {
    still: (g) => { for (const x of [-44, 44]) { line(g, [x - 24, 44, x - 24, -20], INK, 10); line(g, [x - 24, 44, x - 24, -20], STEEL, 5); line(g, [x + 24, 44, x + 24, -20], INK, 10); line(g, [x + 24, 44, x + 24, -20], STEEL, 5); poly(g, [x - 34, -28, x + 34, -28, x + 9, 12, x - 9, 12], across(g, x - 34, x + 34, '#a9b8d0')); cyl(g, x, -28, 70, 74, '#d2dceb'); path(g, `M${x - 37}-100Q${x}-150 ${x + 37}-100Q${x}-84 ${x - 37}-100Z`, '#4a8fe0'); badge(g, x, -64, 'flour'); } pipe(g, [-9, -112, 9, -112], STEEL, 9); },
    move: (g, t) => { for (const x of [-44, 44]) { rr(g, x + 21, -92, 9, 58, 3, '#33405e', 2); const h = 30 + Math.sin(t * 0.5 + x) * 16; g.fillStyle = '#fff3cf'; g.fillRect(x + 23.5, -37 - h, 4, h); } },
  },
  9: {
    still: (g) => { mouths(g, 150); box(g, 0, 40, 134, 50, 14, '#c9643f'); rr(g, -34, -2, 68, 28, 6, '#3a2430'); feet(g, 144); cyl(g, 0, -20, 116, 66, '#c8d3e4', '#eef4fb', 0.17); for (const s of [-1, 1]) { g.beginPath(); g.ellipse(s * 62, -56, 8, 14, 0, 0, TAU); ink(g, 9); ink(g, 4, '#8d98ae'); } dial(g, 0, -46, 13); el(g, 0, -86, 48, 14, '#fffdf4', 2.5); },
    move: (g, t, on) => { for (let i = 0; i < 5; i++) { const h = on ? 12 + Math.sin(t * 13 + i * 2) * 5 : 4; path(g, `M${-26 + i * 13 - 6} 24q0-${h} 6-${h + 6}q6 6 6 ${h + 6}Z`, i % 2 ? '#ffd22e' : '#ff8a2c', 0); } if (on) for (let i = 0; i < 4; i++) { const k = (t * 1.6 + i / 4) % 1; el(g, -30 + i * 20, -86 + Math.sin(i * 9) * 5, 7 * k + 1, 4 * k + 1, '#fff', 1.5); } puffs(g, -18, -98, t, on); puffs(g, 20, -98, t + 0.5, on); },
  },
  10: {
    still: (g) => { mouths(g, 156); box(g, 0, 40, 134, 84, 16, '#5a7fc0'); feet(g, 148); hopperTop(g, -28, -58, 70, STEEL, '#fff8e6'); rr(g, 10, -98, 50, 54, 6, '#8fb2e8'); gear(g, 36, -72, 17, '#ffd257'); rr(g, -52, -34, 104, 14, 4, '#dfe8f5'); badge(g, 46, 18, 'dish', 6, 0.46); },
    move: (g, t, on) => { gear(g, 36, -72, 17, '#ffd257', on ? t * 3 : 0); const p = on ? (t * 24) % 12 : 0; for (let i = 0; i < 9; i++) { const x = -46 + i * 9; g.beginPath(); g.moveTo(x, -20); for (let y = 0; y <= 44; y += 11) g.quadraticCurveTo(x + (Math.floor((y + p) / 11) % 2 ? 4 : -4), -20 + y + 5, x, -20 + y + 11 - 3); g.lineWidth = 6; g.strokeStyle = '#c79a52'; g.stroke(); g.lineWidth = 3.5; g.strokeStyle = '#fff2cf'; g.stroke(); } },
  },
  11: {
    still: (g) => { mouths(g, 156); box(g, 0, 42, 144, 34, 26, '#b9793a'); for (const x of [-44, 44]) { el(g, x, 30, 21, 21, '#8a5426'); el(g, x, 30, 8, 8, '#ffd257', 2.5); for (let i = 0; i < 6; i++) { const a = (i * TAU) / 6; line(g, [x + Math.cos(a) * 9, 30 + Math.sin(a) * 9, x + Math.cos(a) * 18, 30 + Math.sin(a) * 18], '#d9a05c', 4); } } },
    move: (g, t, on) => {
      const k = on ? (t * 0.8) % 1 : 0.9, kick = k < 0.18 ? (0.18 - k) * 70 : 0;
      g.save(); g.translate(-6, -42); g.rotate(-0.42); g.translate(-kick, 0);
      path(g, 'M-58-30H40L56-37V37L40 30H-58Q-82 0-58-30Z', down(g, -34, 34, '#c4cfdf', '#66748f')); for (const x of [-38, 6, 38]) rr(g, x - 5, -34, 10, 68, 3, '#e0524a', 2.5); el(g, 56, 0, 11, 36, '#2b3147'); el(g, -70, 0, 9, 9, '#ffd257'); g.restore();
      if (on && k < 0.75) for (let i = 0; i < 11; i++) { const q = k * 1.2, vx = 38 + ((i * 17) % 60), vy = -78 - ((i * 31) % 50); el(g, 48 + vx * q, -66 + vy * q + 120 * q * q, 6.5, 5.5, i % 2 ? '#fffaf0' : '#ffe7ad', 2); }
      if (k < 0.16) star(g, 52, -68, 30 * (1 - k * 3), '#ffd22e', 2.5, 9, 0.6);
    },
  },
  12: {
    still: (g) => { mouths(g, 156); box(g, 0, 40, 140, 50, 56, '#a9b6cb', '#d4deec'); rr(g, -58, -60, 116, 44, 8, '#f0aa1e'); feet(g, 148); dial(g, -46, 14); rr(g, -26, 5, 76, 18, 4, '#5d6b88', 2); poly(g, [-64, -140, 64, -140, 44, -112, -44, -112], across(g, -64, 64, STEEL)); for (const x of [-60, 60]) line(g, [x, -112, x, -64], '#6d7890', 5); },
    move: (g, t, on) => { g.save(); g.beginPath(); g.roundRect(-58, -60, 116, 44, 8); g.clip(); for (let i = 0; i < 12; i++) { const k = on ? (t * 1.4 + i * 0.27) % 1 : 0.3; el(g, -50 + ((i * 41) % 100), -52 + ((i * 17) % 32), 5 * k + 1, 3.5 * k + 1, '#ffe07a', 0); } g.restore(); for (let i = 0; i < 4; i++) { g.save(); g.translate(-36 + i * 24, -38 + bounce(t + i, on, 5, 3)); g.scale(0.42, 0.42); drawForm(g, 'dish', 9); g.restore(); } puffs(g, -14, -66, t, on, '255,244,214'); puffs(g, 24, -66, t + 0.4, on, '255,244,214'); lamps(g, -14, 14, on, t); },
  },
  13: {
    still: (g) => { mouths(g, 150); box(g, 0, 40, 134, 46, 16, '#7ec3e8'); feet(g, 144, '#5fb4e8'); for (const x of [-46, 46]) { rr(g, x - 7, -128, 14, 118, 4, STEEL); } rr(g, -62, -146, 124, 24, 6, '#4a8fe0'); badge(g, 0, 18, 'dish', 11, 0.46); },
    move: (g, t, on) => { const k = on ? (Math.sin(t * 3) + 1) / 2 : 0; rr(g, -11, -124, 22, 26 + k * 22, 3, '#dfe8f5'); rr(g, -40, -100 + k * 22, 80, 18, 5, '#ffd257'); cyl(g, 0, -14, 74, 40, '#fff', '#fff', 0.14); rr(g, -32, -44, 64, 16, 4, '#7ec3e8', 2); if (on) for (const s of [-1, 1]) { g.fillStyle = '#fff'; for (let i = 0; i < 3; i++) { const q = (t * 1.5 + i / 3) % 1; g.beginPath(); g.ellipse(s * (40 + q * 8), -40 + q * 34, 3, 5, 0, 0, TAU); g.fill(); } } },
  },
  14: {
    still: (g) => { mouths(g, 156); box(g, 0, 40, 140, 118, 18, '#e8dcc6', '#fff4de'); for (let r = 0; r < 4; r++) for (let i = 0; i < 5; i++) rr(g, -64 + i * 26 + (r % 2) * 8, -72 + r * 12, 22, 9, 2, '#d9c7a6', 0); path(g, 'M-46 26V-14Q-46-48 0-48T46-14V26Z', '#4a2c28'); feet(g, 148); rr(g, 34, -128, 22, 40, 3, '#c9643f'); badge(g, -44, -84, 'dish', 13, 0.46); },
    move: (g, t, on) => { const f = on ? 0.72 + Math.sin(t * 9) * 0.12 : 0.25; path(g, 'M-36 24V-12Q-36-38 0-38T36-12V24Z', `rgba(255,140,40,${f})`, 0); for (let i = 0; i < 5; i++) { const h = on ? 16 + Math.sin(t * 11 + i * 1.7) * 6 : 3; path(g, `M${-30 + i * 13} 24q-1-${h} 5-${h + 8}q7 8 5 ${h + 8}Z`, i % 2 ? '#ffd22e' : '#ff7a2c', 0); } rr(g, -34, 0, 68, 5, 2, '#8d98ae', 2); for (const x of [-18, 4, 24]) { g.save(); g.translate(x, -7); g.scale(0.42, 0.42); drawForm(g, 'dish', x === 4 ? 14 : 13); g.restore(); } puffs(g, 45, -132, t * 0.8, on, '225,228,236'); },
  },
  15: {
    still: (g) => { path(g, 'M-78 46V-70Q-78-112-38-112H38Q78-112 78-70V46H44V-54Q44-72 28-72H-28Q-44-72-44-54V46Z', across(g, -78, 78, '#dbe5f3')); rr(g, -34, -132, 68, 26, 6, DARK); rr(g, -26, -126, 52, 14, 3, '#6ff0b0', 2); for (const s of [-1, 1]) rr(g, s * 61 - 9, -40, 18, 50, 4, '#4a8fe0'); feet(g, 164); },
    move: (g, t, on) => { const x = on ? Math.sin(t * 4) * 34 : 0; path(g, `M-6-72H6L${x + 16} 16H${x - 16}Z`, 'rgba(255,70,80,.4)', 0); line(g, [x - 16, 16, x + 16, 16], '#ff3f55', 4); rr(g, -14, -76, 28, 15, 4, '#33405e'); el(g, 0, -61, 6, 4, '#ff5566', 2); g.strokeStyle = '#17603f'; g.lineWidth = 2.5; g.beginPath(); for (let i = 0; i <= 12; i++) g.lineTo(-24 + i * 4, -119 + (on ? Math.sin(i * 1.4 + t * 8) * 4 : 0)); g.stroke(); },
  },
  16: {
    still: (g) => { mouths(g, 156); box(g, 0, 40, 138, 40, 14, '#8a5fd0'); feet(g, 148); for (const x of [-52, 52]) rr(g, x - 9, -46, 18, 50, 4, '#6a48b0'); hopperTop(g, 38, -98, 48, '#ffd257', '#e0402f'); },
    move: (g, t, on) => { g.save(); g.translate(0, -48); g.rotate(-0.13); rr(g, -66, -42, 132, 76, 20, down(g, -42, 34, '#eef3fb', '#8e9cb6')); g.save(); g.beginPath(); g.roundRect(-66, -42, 132, 76, 20); g.clip(); for (let i = 0; i < 5; i++) { const y = -52 + ((i * 24 + (on ? t * 46 : 0)) % 110); line(g, [-66, y, 66, y + 16], '#ff9a4c', 6); } g.restore(); for (const x of [-42, 42]) rr(g, x - 6, -44, 12, 80, 4, '#ffd257', 2.5); g.restore(); if (on) for (let i = 0; i < 12; i++) { const k = (t * 1.2 + i / 12) % 1; g.fillStyle = ['#e0402f', '#ffb21e', '#3f9d55'][i % 3]; g.beginPath(); g.arc(-60 + Math.sin(i * 5) * 16 - k * 8, -22 + k * 46, 3, 0, TAU); g.fill(); } },
  },
  17: {
    still: (g) => { mouths(g, 156); box(g, 0, 40, 136, 104, 20, '#5fb8a6'); rr(g, -50, -52, 100, 62, 8, '#e3fbf4'); rr(g, -42, -44, 84, 46, 5, '#3a6e78', 2); feet(g, 148); rr(g, 46, -104, 40, 32, 5, DARK); rr(g, 51, -99, 30, 20, 3, '#8ff0d8', 2); cyl(g, -36, -78, 44, 28, '#fff', '#dfe8f5', 0.2); lamps(g, 14, 24, true, 0); },
    move: (g, t, on) => { const k = on ? (t * 0.9) % 1 : 0.5; g.save(); g.beginPath(); g.rect(-42, -44, 84, 46); g.clip(); for (let i = -1; i < 2; i++) { g.save(); g.translate(i * 48 + k * 48, -14); g.scale(0.6, 0.6); drawForm(g, 'bag', 1 + ((i + 6) * 5) % 25); g.restore(); } g.restore(); const p = on ? Math.max(0, Math.sin(k * TAU)) * 18 : 0; rr(g, -26, -52, 52, 10 + p, 3, '#ffd257'); lamps(g, 14, 24, on, t); },
  },
  18: {
    still: (g) => { box(g, 0, 44, 170, 16, 66, '#7d8aa6', '#b4bfd2'); for (let i = 0; i < 3; i++) box(g, -52 + (i % 2) * 42, 8 - Math.floor(i / 2) * 32, 40, 30, 10, '#c88a4a', '#e6b678', 3); cyl(g, 48, 26, 52, 20, '#46536e'); feet(g, 170); },
    move: (g, t, on) => { const k = on ? Math.sin(t * 1.8) : 0.4; const ex = 28 - k * 12, ey = -78 - k * 12, hx = -26 + k * 30, hy = -58 - Math.abs(k) * 26; pipe(g, [48, 6, ex, ey], '#f5a623', 17); pipe(g, [ex, ey, hx, hy], '#f5a623', 13); for (const [x, y] of [[48, 4], [ex, ey]]) { el(g, x, y, 11, 11, '#e9eef7'); el(g, x, y, 4, 4, INK, 0); } line(g, [hx - 13, hy + 8, hx + 13, hy + 8], INK, 9); line(g, [hx - 13, hy + 8, hx - 13, hy + 18], INK, 6); line(g, [hx + 13, hy + 8, hx + 13, hy + 18], INK, 6); if (k < 0.3) { g.save(); g.translate(hx, hy + 24); g.scale(0.62, 0.62); drawForm(g, 'crate', 1); g.restore(); } },
  },
};
/** Every machine with its small parts behind and in front of it. */
export const ART: Record<number, StationArt> = Object.fromEntries(Object.entries(BODY).map(([id, a]) => { const more = EXTRA[Number(id)]; return [id, more ? { ...a, still: (g: G) => { more.back?.(g); a.still(g); more.front?.(g); } } : a]; }));
export const plateColor = ['', '#e8c98d', '#cddcf0', '#d8ccf2', '#f2dc9a'];
export const drawProduct = product;
