import { across, box, down, ear, el, ink, line, path, rr, shade, star, TAU, type G } from './kit';

/** Everything that rides the belt. Each drawing is centred on (0,0) and about 56 wide. Small details carry no outline, so they stay clear at every size. */
const dots = (g: G, list: readonly (readonly [number, number])[], c: string, r = 1.6) => { g.fillStyle = c; for (const [x, y] of list) { g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); } };
const grain = (g: G, x: number, y: number, a: number, c: string, k = 1) => { g.fillStyle = c; g.beginPath(); g.ellipse(x, y, 3.4 * k, 1.5 * k, a, 0, TAU); g.fill(); };
/** A soft highlight along the upper left. */
const shine = (g: G, x: number, y: number, rx: number, ry: number, a = -0.5) => { g.fillStyle = 'rgba(255,255,255,.55)'; g.beginPath(); g.ellipse(x, y, rx, ry, a, 0, TAU); g.fill(); };
const leaf = (g: G, x: number, y: number, a: number, k = 1, c = '#58b04b') => { g.save(); g.translate(x, y); g.rotate(a); g.scale(k, k); path(g, 'M0 0Q5-9 0-15Q-5-9 0 0Z', c, 1.8); line(g, [0, -2, 0, -11], shade(c, -0.3), 1); g.restore(); };

function heap(g: G, colors: readonly string[]): void {
  path(g, 'M-26 14C-24 2-14-14 0-15S24 2 26 14Q0 22-26 14Z', down(g, -15, 18, shade(colors[0], 0.2), shade(colors[0], -0.12)));
  for (let i = 0; i < 34; i++) { const x = ((i * 37) % 45) - 22, top = 13 - 26 * Math.sqrt(1 - (x / 27) ** 2), y = top + 3 + ((i * 23) % 20) * (14 - top) / 24; grain(g, x, y, i * 1.3, i % 4 ? shade(colors[i % colors.length], i % 2 ? -0.22 : 0.3) : shade(colors[i % colors.length], -0.35), 0.9); }
  for (const [x, a] of [[-27, 0.3], [27, -0.4], [21, 0.2]]) grain(g, x, 18, a, shade(colors[0], -0.1));
}
/** Bowl with a rim, a painted band and a foot. `wave` picks the pattern. */
function bowl(g: G, c: string, fill: () => void, wave = 0): void {
  rr(g, -10, 19, 20, 6, 2, shade(c, -0.3), 2.5);
  fill();
  path(g, 'M-26 0H26C25 14 14 22 0 22S-25 14-26 0Z', across(g, -26, 26, c));
  rr(g, -27, -2, 54, 5, 2.5, shade(c, 0.45), 2);
  g.save(); g.clip(new Path2D('M-25 3H25C24 13 14 21 0 21S-24 13-25 3Z'));
  if (wave === 1) for (let x = -22; x <= 22; x += 9) star(g, x, 10, 3.6, '#fff', 0, 4, 0.4);
  else if (wave === 2) { g.beginPath(); for (let x = -26; x <= 26; x++) g.lineTo(x, 10 + (Math.floor((x + 26) / 5) % 2 ? 2.4 : -2.4)); g.lineWidth = 2; g.strokeStyle = shade(c, 0.65); g.stroke(); }
  else { g.beginPath(); for (let x = -26; x <= 26; x++) g.lineTo(x, 9.5 + Math.sin(x * 0.55) * 2.6); g.lineWidth = 2.2; g.strokeStyle = shade(c, 0.65); g.stroke(); line(g, [-24, 15.5, 24, 15.5], shade(c, 0.45), 1.6); }
  g.restore();
  shine(g, -19, 8, 1.8, 4.6, 0.3);
}
/** Mound of cooked rice. Several colours give a mixed rice. */
const riceDome = (g: G, c: string | readonly string[] = '#fffdf4', h = 20) => {
  const list = typeof c === 'string' ? [c] : c;
  path(g, `M-23 1C-24-${h * 0.6}-13-${h} 0-${h}S24-${h * 0.6} 23 1Z`, down(g, -h, 2, shade(list[0], 0.3), shade(list[0], -0.1)));
  for (let i = 0; i < 27; i++) { const x = ((i * 17) % 41) - 20, top = -h * Math.sqrt(1 - (x / 24) ** 2), y = top + 3 + ((i * 7) % 11) / 11 * (-top - 3); const q = list[i % list.length]; grain(g, x, y, i * 1.1, list.length > 1 ? shade(q, i % 2 ? 0 : 0.2) : shade(q, i % 3 ? -0.13 : -0.26), 0.85); }
  shine(g, -9, -h * 0.72, 4.5, 2);
};
/** Shallow tray of loose rice, for kinds that are dried rather than cooked. */
function tray(g: G, c: readonly string[], more?: () => void): void {
  path(g, 'M-28 4H28L23 21Q0 25-23 21Z', across(g, -28, 28, '#b9793a'));
  path(g, 'M-24 6C-20-8-10-15 1-15S21-7 24 6Z', down(g, -15, 6, shade(c[0], 0.25), shade(c[0], -0.12)));
  for (let i = 0; i < 28; i++) { const x = ((i * 17) % 41) - 20, top = 6 - 20 * Math.sqrt(1 - (x / 25) ** 2), y = top + 3 + (((i * 7) % 11) / 11) * (3 - top); grain(g, x, y, i * 1.4, shade(c[i % c.length], i % 3 ? -0.2 : 0.35)); }
  more?.();
  rr(g, -29, 3, 58, 5, 2.5, '#dba766', 2); for (const y of [13, 18]) line(g, [-22, y, 22, y], '#8d5a2a', 1.4); for (const x of [-14, 0, 14]) line(g, [x, 9, x * 0.9, 21], '#8d5a2a', 1.4);
}
/** Tied cloth sack with a painted label. */
function sack(g: G, cloth: string, powder: string, label: () => void): void {
  path(g, 'M-20-10Q0-18 20-10Q29 8 20 23Q0 26-20 23Q-29 8-20-10Z', across(g, -25, 25, cloth));
  path(g, 'M-20-10Q-12-27 0-23T20-10Q0-2-20-10Z', down(g, -25, -4, shade(powder, 0.35), powder));
  dots(g, [[-9, -13], [-2, -17], [6, -13], [11, -11], [2, -9]], shade(powder, -0.2), 1.3);
  path(g, 'M-21-10Q0-1 21-10Q22-5 20-4Q0 5-20-4Q-22-5-21-10Z', shade(cloth, 0.35), 2);
  g.strokeStyle = shade(cloth, -0.22); g.lineWidth = 1.5; for (const x of [-15, 15]) { g.beginPath(); g.moveTo(x, 0); g.quadraticCurveTo(x * 1.35, 10, x, 20); g.stroke(); }
  el(g, 0, 11, 10.5, 9.5, '#fff7e2', 2); label();
  grain(g, -24, 23, 0, shade(powder, -0.1)); grain(g, 25, 22, 0.4, shade(powder, -0.1));
}
/** Baking mix: a printed box with the finished cake on it. */
function mix(g: G, c: string, stripe: string, food: () => void): void {
  path(g, 'M20-22 27-17V20L20 25Z', shade(c, -0.35)); path(g, 'M-22-22-15-27H27L20-22Z', shade(c, 0.4));
  rr(g, -22, -22, 42, 47, 2, across(g, -22, 20, c));
  g.fillStyle = stripe; g.fillRect(-20.5, -17, 39, 7); for (let x = -18; x < 18; x += 6) { g.fillStyle = 'rgba(255,255,255,.75)'; g.fillRect(x, -17, 3, 7); }
  el(g, -1, 6, 16, 14, '#fff7e2', 2); g.save(); g.beginPath(); g.ellipse(-1, 6, 15, 13, 0, 0, TAU); g.clip(); food(); g.restore();
  shine(g, -18, 2, 1.4, 10, 0);
}
function bottle(g: G, x: number, liquid: string, label: string, mark?: () => void): void {
  rr(g, x - 5.5, -27, 11, 8, 2, down(g, -27, -19, shade(label, 0.3), label)); for (const d of [-2.5, 0.5, 3.5]) line(g, [x + d, -25, x + d, -21], shade(label, -0.3), 1);
  path(g, `M${x - 5}-19h10v6q6 4 6 10v21q0 4-4 4h-14q-4 0-4-4v-21q0-6 6-10Z`, across(g, x - 11, x + 11, liquid));
  g.fillStyle = 'rgba(255,255,255,.7)'; g.fillRect(x - 8.5, -5, 2, 5);
  g.fillStyle = label; g.fillRect(x - 9.5, 1, 19, 13); g.fillStyle = shade(label, 0.5); g.fillRect(x - 9.5, 1, 19, 1.8); g.fillRect(x - 9.5, 12.2, 19, 1.8);
  if (mark) mark(); else { el(g, x, 7.5, 4.2, 3.2, '#fff', 0); grain(g, x - 1, 7.5, -0.5, '#e5b02c', 0.7); grain(g, x + 1.5, 7, 0.6, '#e5b02c', 0.7); }
}
function pack(g: G, c: string, inner: () => void): void {
  path(g, 'M-20-24 20-24 23 24-23 24Z', across(g, -22, 22, c));
  g.fillStyle = shade(c, -0.25); g.fillRect(-19, -23, 38, 5); g.fillRect(-21, 19, 42, 4); g.fillStyle = 'rgba(255,255,255,.35)'; for (let x = -18; x < 18; x += 4) { g.fillRect(x, -23, 1.6, 5); g.fillRect(x, 19, 1.6, 4); }
  path(g, 'M-21-12Q0-4 21-12L21.5-6Q0 2-21.5-6Z', shade(c, 0.5), 0);
  el(g, 0, 3, 15, 13.5, '#fff7e0', 2);
  g.save(); g.translate(0, 3); g.scale(0.44, 0.44); inner(); g.restore();
  shine(g, -17, 0, 1.6, 9, 0.05);
}
/** Tangle of noodles: strands over and under each other. */
const nest = (g: G, c: string, wide: number) => { for (let i = 0; i < 9; i++) { g.beginPath(); g.ellipse((i - 4) * 3.7, -5 + (i % 3) * 3 - 2, 11 - (i % 2) * 3, 9 - (i % 3), i * 0.9, 0, TAU); ink(g, wide + 2.2); ink(g, wide, i % 3 ? c : shade(c, 0.4)); } };
const cookie = (g: G, x: number, y: number) => { el(g, x, y + 1, 13, 11, '#b9763a'); el(g, x, y - 1, 11.6, 9.4, down(g, y - 10, y + 8, '#f6c884', '#dc9c50'), 0); dots(g, [[x - 5, y - 4], [x + 4, y - 5], [x + 2, y + 3], [x - 3, y + 4], [x + 7, y + 1]], '#6a3a1c', 2); dots(g, [[x - 5.6, y - 4.7], [x + 3.4, y - 5.7], [x + 1.4, y + 2.3]], '#b77a4c', 0.7); dots(g, [[x - 8, y], [x, y - 1], [x + 7, y - 4]], '#fff3cf', 0.9); };
/** One curved crisp. */
const chip = (g: G, x: number, y: number, a: number, c: string, spice = '#c2492a') => { g.save(); g.translate(x, y); g.rotate(a); path(g, 'M0-14Q15-7 15 6Q8 13 0 9Q-8 13-15 6Q-15-7 0-14Z', down(g, -14, 11, shade(c, 0.4), c), 2.5); path(g, 'M-12 6Q-6 9.5 0 5.5Q6 9.5 12 6Q8 11 0 7.5Q-8 11-12 6Z', shade(c, -0.22), 0); g.strokeStyle = shade(c, -0.2); g.lineWidth = 1.3; for (const d of [-6, 0, 6]) { g.beginPath(); g.moveTo(d * 0.5, -8); g.quadraticCurveTo(d, -2, d * 1.2, 3); g.stroke(); } dots(g, [[-7, 0], [4, -6], [8, 1], [-2, -8], [1, 2]], spice, 1.2); g.restore(); };
const puff = (g: G, c: string) => { for (const [x, y, r] of [[-14, 6, 10], [12, 7, 11], [0, 9, 10], [-7, -6, 10], [8, -6, 10], [0, -14, 7]]) { el(g, x, y, r, r * 0.9, c, 2.5); g.strokeStyle = shade(c, -0.25); g.lineWidth = 1.5; g.beginPath(); g.arc(x + 1, y + 1, r * 0.5, 0.2, 2); g.stroke(); shine(g, x - r * 0.35, y - r * 0.4, r * 0.28, r * 0.18); } dots(g, [[-9, 1], [5, 2], [13, 2], [-2, -10], [-17, 8]], '#d9502e', 1.1); };
const mochi = (g: G, x: number, y: number, c: string, fill: string) => { el(g, x, y, 14, 12, down(g, y - 12, y + 12, shade(c, 0.35), shade(c, -0.12))); path(g, `M${x + 3} ${y + 10}Q${x + 1} ${y} ${x + 12} ${y + 1}Q${x + 12} ${y + 8} ${x + 3} ${y + 10}Z`, fill, 1.6); dots(g, [[x - 7, y + 2], [x - 2, y - 7], [x + 5, y - 5], [x - 5, y + 7]], 'rgba(255,255,255,.8)', 1); shine(g, x - 6, y - 5, 4, 2.2); };
const steam = (g: G) => { g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = 2.2; g.lineCap = 'round'; for (const x of [-8, 1, 10]) { g.beginPath(); g.moveTo(x, -21); g.quadraticCurveTo(x - 4, -24, x, -26); g.quadraticCurveTo(x + 3, -28, x, -30); g.stroke(); } };

const DRAW: Record<number, (g: G) => void> = {
  1: (g) => bowl(g, '#3f7fd6', () => { riceDome(g); steam(g); }),
  2: (g) => bowl(g, '#8a5a34', () => { riceDome(g, '#d2a064'); leaf(g, 9, -13, 0.7, 0.8); }, 2),
  3: (g) => bowl(g, '#e2703a', () => { riceDome(g, '#ffd96b'); star(g, 10, -17, 4.5, '#fff', 0, 4, 0.3); }, 1),
  4: (g) => { path(g, 'M0-23C10-19 25 5 25 14Q25 22 16 22H-16Q-25 22-25 14C-25 5-10-19 0-23Z', down(g, -22, 22, '#ffffff', '#ece6d2')); for (let i = 0; i < 24; i++) { const y = -15 + ((i * 11) % 31), x = (((i * 13) % 21) / 10 - 1) * (y + 20) * 0.5; grain(g, x, y, i * 1.2, i % 3 ? '#ddd4bb' : '#fff', 0.8); } rr(g, -11, 3, 22, 19, 2, down(g, 3, 22, '#3b7452', '#1f4531'), 2.5); for (const x of [-6, 0, 6]) line(g, [x, 6, x, 19], 'rgba(255,255,255,.16)', 1.4); dots(g, [[-6, -8], [2, -13], [7, -5], [-1, -4]], '#3a3340', 1); },
  5: (g) => sack(g, '#f3e3c0', '#ffffff', () => ear(g, -1, 18, 13, 0.25, '#e5b02c', 0)),
  6: (g) => bowl(g, '#c8423a', () => { nest(g, '#fff3d6', 2); leaf(g, 5, -11, 0.9, 0.7); for (const s of [-1, 1]) line(g, [-4 + s * 2.5, -8, 20 + s * 2, -27], '#7a4422', 2.6); }, 2),
  7: (g) => { bowl(g, '#2f9d74', () => { nest(g, '#f0b45a', 4.4); path(g, 'M-17-9Q-16-18-7-17Q-10-13-9-8Q-13-5-17-9Z', '#ff8a5c', 2); for (const d of [0, 3]) line(g, [-14 + d, -14 + d * 0.3, -12 + d, -9], '#ffd2ba', 1.3); path(g, 'M8-19a9 9 0 0 1 11 9Z', '#c9e86a', 2); line(g, [12, -15, 18, -11], '#fff', 1.2); dots(g, [[-3, -14], [2, -9], [5, -13], [-6, -4]], '#a05a2c', 1.6); }); },
  8: (g) => { for (const [y, x] of [[13, 0], [3, 2], [-7, -1]]) { rr(g, x - 24, y - 6, 48, 13, 6.5, down(g, y - 6, y + 7, '#fff3cf', '#e8cd92')); for (let i = 0; i < 9; i++) el(g, x - 19 + i * 4.8, y + (i % 2 ? 2 : -1.5), 2.3, 1.7, i % 3 ? '#fffbe8' : '#d3ac66', 0, i); } leaf(g, 14, -12, 1, 0.7); dots(g, [[-12, -9], [-5, -10], [3, -9], [9, -10]], '#3a2f28', 1); },
  9: (g) => { chip(g, -12, 9, -0.4, '#f0b23c', '#fff'); chip(g, 13, 9, 0.45, '#e29a2c', '#fff'); chip(g, 0, -8, 0.05, '#ffc84d', '#fff'); for (const [x, y] of [[-20, -8], [18, -10], [-13, -14], [22, -2]]) { g.fillStyle = '#fff'; g.fillRect(x, y, 2.6, 2.6); } },
  10: (g) => pack(g, '#ef7f33', () => puff(g, '#ffe9ad')),
  11: (g) => { bottle(g, -11, '#ffffff', '#3f8be0'); bottle(g, 12, '#ffffff', '#3f8be0'); },
  12: (g) => { bottle(g, -11, '#fff0cf', '#a0622f', () => star(g, -11, 7.5, 5, '#fff3c9', 0, 5, 0.45)); bottle(g, 12, '#fff0cf', '#a0622f', () => star(g, 12, 7.5, 5, '#fff3c9', 0, 5, 0.45)); path(g, 'M-8 21q7-11 14-1q-7 7-14 1Z', '#c98645', 2); line(g, [-5, 20.5, 3, 19.5], '#8d5526', 1.2); path(g, 'M7 24q5-8 11-1q-6 5-11 1Z', '#dba062', 2); },
  13: (g) => { path(g, 'M-26 16V-2Q-30-17-14-17H14Q30-17 26-2V16Q0 22-26 16Z', down(g, -17, 18, '#eba955', '#b86a2a')); path(g, 'M-20 11V-2Q-22-11-10-11H10Q22-11 20-2V11Q0 15-20 11Z', down(g, -11, 13, '#fff6df', '#f3d9a8'), 2); dots(g, [[-13, -4], [-6, 2], [0, -5], [6, 4], [12, -2], [-10, 8], [3, 8], [14, 6], [-2, -1]], '#e2bd80', 1.7); for (const x of [-13, 0, 13]) line(g, [x - 3, -15, x + 3, -13], '#ffe2a4', 2.2); shine(g, -20, -12, 3, 1.6); },
  14: (g) => { cookie(g, -12, 8); cookie(g, 13, 8); cookie(g, 0, -8); },
  15: (g) => { mochi(g, -12, 8, '#9bcf6a', '#7a3a2c'); mochi(g, 13, 8, '#ffc4d2', '#e23c5a'); mochi(g, 0, -7, '#b9dd84', '#7a3a2c'); leaf(g, 6, -17, 0.8, 0.6); },
  16: (g) => bowl(g, '#e0912c', () => { riceDome(g, '#ffe08a'); for (const [x, y, c] of [[14, -5, '#58b04b'], [-15, -5, '#ef6a4a'], [-18, -1, '#58b04b'], [17, -1, '#ef6a4a'], [10, -14, '#58b04b'], [-12, -12, '#ef6a4a']] as const) el(g, x, y, 2.6, 2.3, c, 1); path(g, 'M-13-11Q-14-19-4-19Q3-23 9-17Q14-11 7-7Q0-2-6-6Q-12-5-13-11Z', '#fff', 2.3); el(g, -1, -13, 5, 4.4, down(g, -18, -8, '#ffcf3e', '#ff9d1a'), 1.8); shine(g, -2.6, -14.6, 1.6, 1); }, 2),
  17: (g) => bowl(g, '#3a3c5a', () => { riceDome(g, '#f28a4e'); for (const [x, y] of [[-15, -5], [15, -4], [-6, -4], [8, -4]]) { el(g, x, y, 3.4, 2.4, '#8a2f1e', 1.4); } path(g, 'M-12-9Q-2-27 13-16Q2-16-3-6Q-9-3-12-9Z', '#e0291f', 2.3); shine(g, -2, -16, 4, 1.2, -0.6); line(g, [12, -16, 18, -22], '#4d9c36', 3.6); path(g, 'M17-9q-1-8 4-12q5 5 2 12Z', '#ff8a2c', 1.6); }, 1),
  18: (g) => { path(g, 'M-20-8H20L14 21Q0 25-14 21Z', across(g, -20, 20, '#dbeeff')); g.save(); g.clip(new Path2D('M-19-7H19L13 20Q0 24-13 20Z')); g.fillStyle = '#fff4d8'; g.fillRect(-20, -6, 40, 10); g.fillStyle = '#e8586a'; g.fillRect(-20, 4, 40, 5); g.fillStyle = '#fff4d8'; g.fillRect(-20, 9, 40, 14); for (let i = 0; i < 10; i++) grain(g, -13 + ((i * 11) % 27), 12 + ((i * 5) % 9), i, '#e6d6ac', 0.7); g.restore(); path(g, 'M-20-8Q-14-22 0-19T20-8Q0 0-20-8Z', '#fffaf0'); el(g, 0, -17, 5.5, 5.2, '#e23c4d', 2.3); shine(g, -1.6, -19, 1.6, 1); g.strokeStyle = '#4d9c36'; g.lineWidth = 2; g.beginPath(); g.moveTo(1, -21); g.quadraticCurveTo(4, -27, 9, -27); g.stroke(); dots(g, [[-10, -9], [-6, -12], [9, -10], [12, -8]], '#b06a3a', 1.1); line(g, [-15, -3, -11, 16], 'rgba(255,255,255,.75)', 2.6); },
  19: (g) => { rr(g, -28, 11, 56, 6, 3, '#c98d52'); for (const x of [-20, 14]) rr(g, x, 16, 7, 7, 1, '#8d5a2a', 2.2); line(g, [-24, 13, 22, 13], '#e4b27a', 1.4); for (const [x, c, k] of [[-18, '#ff8b5e', 0], [0, '#ffd24d', 1], [18, '#ff5f6d', 0]] as const) { if (k) { rr(g, x - 9, 0, 18, 11, 5, '#fffdf4', 2.2); path(g, `M${x - 10} 3Q${x}-11 ${x + 10} 3Z`, c, 2.2); rr(g, x - 2.5, -4, 5, 14, 1, '#263d34', 0); } else { rr(g, x - 8.5, -7, 17, 18, 4, across(g, x - 9, x + 9, '#2f4d41')); el(g, x, -7, 8, 5, '#fff', 2); el(g, x, -7, 4, 2.6, c, 0); dots(g, [[x - 6, -7], [x + 6, -7], [x - 3, -10], [x + 3, -4]], '#ddd6c2', 0.9); } } path(g, 'M7-14q5-6 10 0q-5 4-10 0Z', '#ffb0a0', 1.5); leaf(g, -5, -7, -0.4, 0.8); },
  20: (g) => { for (const [x, y] of [[-3, 11], [5, -4]]) { g.save(); g.translate(x, y); g.rotate(-0.3); rr(g, -23, -8, 44, 17, 8, down(g, -8, 9, '#fff2cf', '#ecca8c')); line(g, [-15, -1, 8, -1], '#7dbb55', 4.4); line(g, [-9, 3, 13, 3], '#f0855c', 3.4); line(g, [-13, 5.5, 3, 5.5], '#a05ac0', 2.2); el(g, 21, 0.5, 5, 8, '#fff7e2', 2); dots(g, [[20, -3], [22, 1], [20, 4]], '#7dbb55', 1.5); line(g, [-17, -5, 12, -5], 'rgba(255,255,255,.75)', 2); g.restore(); } el(g, 18, 16, 8, 5.5, '#8a2f1e', 2.2); shine(g, 16, 15, 2.6, 1.2); },
  21: (g) => { path(g, 'M-23 0C-20-16-9-24 0-24S20-16 23 0Q0 8-23 0Z', down(g, -24, 2, '#ffd257', '#f39a1e')); for (let i = 0; i < 24; i++) { const x = ((i * 13) % 37) - 18, top = -23 * Math.sqrt(1 - (x / 24) ** 2); grain(g, x, top + 4 + ((i * 5) % 11) / 11 * (-top - 4), i * 1.3, ['#fff', '#ffe9a0', '#f2851e', '#d9402e'][i % 4], 0.85); } for (const [x, y] of [[-10, -8], [9, -11], [1, -18]]) el(g, x, y, 3.2, 2.4, '#c98645', 1.4, x); leaf(g, -3, -20, -0.5, 0.75); leaf(g, 2, -20, 0.6, 0.75); path(g, 'M-28-1Q0 9 28-1Q25 21 0 22T-28-1Z', across(g, -28, 28, '#e2a72e')); line(g, [-20, 9, -7, 13, 7, 13, 20, 9], '#fff0b8', 1.8); for (const x of [-13, 0, 13]) el(g, x, x ? 11.5 : 14, 2.6, 2.6, ['#e23c4d', '#3f8be0', '#e23c4d'][(x + 13) / 13], 1.3); rr(g, -9, 20, 18, 5, 2, '#b57f1c', 2.2); },
  22: (g) => { path(g, 'M-6-27h9v9q9 5 9 14v18q0 7-6 7h-15q-6 0-6-7v-18q0-9 9-14Z', across(g, -16, 12, '#7fb6d8')); rr(g, -7.5, -28, 12, 5, 2, '#c98d52', 2.2); g.fillStyle = '#fff'; g.fillRect(-14.4, -2, 25, 16); el(g, -2, 6, 5, 5, '#d9402e', 0); g.strokeStyle = '#37546a'; g.lineWidth = 1.5; for (const x of [-11, 7]) { g.beginPath(); g.moveTo(x, 1); g.lineTo(x, 11); g.stroke(); } line(g, [-11, -7, -11, -4], '#fff', 2.4); path(g, 'M12 9h15l-2 12h-11Z', across(g, 12, 27, '#f4f0e6'), 2.4); el(g, 19.5, 9.4, 6.4, 2, '#cdeaf7', 1.5); path(g, 'M-26 22q6-6 10 0q-5 4-10 0Z', '#ffb7c9', 1.6); path(g, 'M-24 13q5-5 9 0q-5 4-9 0Z', '#ffd0dc', 1.6); },
  23: (g) => { chip(g, -12, 9, -0.4, '#f7c021', '#3a241c'); chip(g, 13, 9, 0.45, '#ffdb5a', '#3a241c'); chip(g, 0, -8, 0.05, '#ffe98c', '#3a241c'); for (const [x, y] of [[-13, 5], [2, -11], [14, 6]]) { el(g, x, y, 3.8, 3, '#4a2f25', 1.4); dots(g, [[x - 1, y - 0.8]], '#8a6450', 0.9); } star(g, 18, -16, 7, '#fff', 2, 4, 0.35); star(g, -18, -12, 4.5, '#fff6c0', 1.4, 4, 0.35); },
  24: (g) => { rr(g, -19, -24, 38, 48, 6, across(g, -19, 19, '#c9d3e4')); g.fillStyle = '#e0402f'; g.fillRect(-17.6, 15, 35, 5); g.fillStyle = '#8b99b5'; for (let x = -16; x < 17; x += 4) g.fillRect(x, -22, 1.6, 5); path(g, 'M0-15Q11-4 8 9H-8Q-11-4 0-15Z', '#fff', 2.3); path(g, 'M0-15Q5-10 6.6-5H-6.6Q-5-10 0-15Z', '#e0402f', 1.6); el(g, 0, 1, 3.8, 3.8, '#46a7ee', 2); path(g, 'M-8 3-13 11-7 9ZM8 3 13 11 7 9Z', '#3f6fb8', 1.8); path(g, 'M-4 10h8l-4 9Z', '#ff8a2c', 1.8); dots(g, [[-13, -11], [13, -8], [-14, -2], [14, 2]], '#fff', 1.3); shine(g, -15, -2, 1.5, 12, 0); },
  25: (g) => bowl(g, '#6a48c8', () => { riceDome(g, ['#cdb6ff', '#8ff0ff', '#ffd0f0']); star(g, -10, -9, 6.5, '#ffe169', 1.8); star(g, 10, -10, 5.6, '#8ff0ff', 1.8); star(g, 1, -19, 6, '#ff9bd2', 1.8); dots(g, [[-20, -14], [20, -15], [-13, -21], [14, -22]], '#fff', 1.3); }, 1),
  // Finer kinds of husked, dried, polished and ground rice
  26: (g) => bowl(g, '#b98a58', () => { riceDome(g, ['#b8432f', '#d8694a', '#9c2f26']); leaf(g, 9, -13, 0.7, 0.8); }, 2),
  27: (g) => bowl(g, '#d9b04a', () => { riceDome(g, ['#4a3560', '#6a4a86', '#2f2342']); el(g, 0, -20, 3.4, 3.2, '#ff8ab0', 1.6); for (let i = 0; i < 5; i++) { const a = (i * TAU) / 5; el(g, Math.cos(a) * 5, -20 + Math.sin(a) * 4, 3, 2.6, '#ffc4d8', 1.2); } el(g, 0, -20, 2, 2, '#ffd257', 0); }, 1),
  28: (g) => bowl(g, '#5b7d3a', () => { riceDome(g, ['#8a5a34', '#3a2c28', '#e2bc78', '#b8432f']); path(g, 'M4-15Q4-25 13-25T21-15Q12-12 4-15Z', '#d9593c', 2); dots(g, [[9, -20], [14, -18], [16, -21]], '#fff', 1.4); rr(g, 10, -15, 5, 8, 2, '#fff3da', 1.8); leaf(g, -9, -14, -0.6, 0.8); }),
  29: (g) => tray(g, ['#ffe08a', '#f6b94a'], () => { for (const [x, y, a] of [[-12, -4, 0.4], [0, -10, -0.3], [11, -4, 0.7], [-2, 0, 1.2]]) el(g, x, y, 5, 3.2, '#fff0b8', 1.4, a); el(g, 17, -17, 6.5, 6.5, '#ffd22e', 1.8); for (let i = 0; i < 8; i++) { const a = (i * TAU) / 8; line(g, [17 + Math.cos(a) * 8.5, -17 + Math.sin(a) * 8.5, 17 + Math.cos(a) * 11, -17 + Math.sin(a) * 11], '#ff9d1a', 1.8); } }),
  30: (g) => { tray(g, ['#b9763a', '#8a5230', '#dc9c50'], () => { for (const [x, a] of [[-7, 0.35], [7, -0.35]]) { g.save(); g.translate(x, -6); g.rotate(a); rr(g, -3, -9, 6, 15, 2, '#d9a467', 1.8); el(g, 0, -9, 3, 1.8, '#f3d9a8', 1.3); g.restore(); } }); g.strokeStyle = 'rgba(120,120,140,.65)'; g.lineWidth = 3; g.lineCap = 'round'; for (const x of [-9, 6]) { g.beginPath(); g.moveTo(x, -17); g.bezierCurveTo(x - 6, -21, x + 6, -24, x, -29); g.stroke(); } },
  31: (g) => { tray(g, ['#ffb41e', '#ffd75a', '#f2851e'], () => { g.strokeStyle = '#d4281e'; g.lineWidth = 1.8; g.lineCap = 'round'; for (const [x, y] of [[-12, -3], [-2, -10], [8, -5], [2, -1], [14, 0]]) { g.beginPath(); g.moveTo(x - 4, y); g.quadraticCurveTo(x, y - 4, x + 4, y + 1); g.stroke(); } for (const a of [-0.7, 0, 0.7]) { g.save(); g.translate(0, -13); g.rotate(a); path(g, 'M0 0Q6-8 0-15Q-6-8 0 0Z', '#a77bf0', 1.7); g.restore(); } el(g, 0, -14, 2.2, 2.2, '#ffd22e', 1.2); }); star(g, 21, -13, 4.5, '#fff', 1.4, 4, 0.35); },
  32: (g) => bowl(g, '#59b88a', () => { riceDome(g, '#ffffff'); for (const [x, y, k] of [[9, -16, 1], [-11, -11, 0.75]]) { for (let i = 0; i < 5; i++) { const a = (i * TAU) / 5 - 1.5; el(g, x + Math.cos(a) * 4.4 * k, y + Math.sin(a) * 4 * k, 3 * k, 2.6 * k, '#fff', 1.4); } el(g, x, y, 2 * k, 2 * k, '#ffd22e', 0); } leaf(g, 14, -9, 1.5, 0.6); }, 2),
  33: (g) => { path(g, 'M-23 0C-21-14-10-21 0-21S21-14 23 0Z', down(g, -21, 0, '#fffef8', '#f0e6c8')); for (let i = 0; i < 26; i++) { const x = ((i * 13) % 39) - 19, top = -20 * Math.sqrt(1 - (x / 23) ** 2); grain(g, x, top + 3 + ((i * 5) % 11) / 11 * (-top - 3), i * 0.9, i % 4 ? '#d8cba4' : '#fff', 1.25); } path(g, 'M-28-1Q0 7 28-1Q24 20 0 21T-28-1Z', across(g, -28, 28, '#8f4fd0')); line(g, [-24, 6, -8, 10, 8, 10, 24, 6], '#ffd257', 2); for (const x of [-12, 0, 12]) star(g, x, x ? 13.5 : 15.5, 3.2, '#ffd257', 0, 4, 0.45); rr(g, -9, 19, 18, 5, 2, '#ffd257', 2.2); path(g, 'M-9-19-11-29-4-24 0-31 4-24 11-29 9-19Z', '#ffd22e', 2); dots(g, [[0, -23]], '#e23c4d', 1.7); },
  34: (g) => { rr(g, -26, -4, 52, 27, 4, across(g, -26, 26, '#d9a05c')); for (const y of [4, 16]) rr(g, -27, y, 54, 4, 1.5, '#8d5a2a', 1.6); g.beginPath(); g.ellipse(0, -4, 25, 8, 0, 0, TAU); g.fillStyle = '#fffdf6'; g.fill(); ink(g, 2.5); path(g, 'M-22-4C-19-15-9-20 0-20S19-15 22-4Q0 4-22-4Z', down(g, -20, 0, '#ffffff', '#eeeadb'), 2.3); for (let i = 0; i < 18; i++) { const x = ((i * 13) % 33) - 16, top = -19 * Math.sqrt(1 - (x / 23) ** 2); el(g, x, top + 4 + ((i * 5) % 9) / 9 * (-top - 5), 2.4, 1.9, i % 3 ? '#dfe4ea' : '#fff', 0); } g.save(); g.translate(13, -14); g.rotate(0.6); rr(g, -5, -11, 10, 14, 5, '#e6b678', 2); rr(g, -2, 2, 4, 14, 2, '#e6b678', 2); g.restore(); star(g, -15, -17, 5, '#bdeeff', 1.4, 4, 0.35); },
  35: (g) => sack(g, '#d9a467', '#e0a860', () => { path(g, 'M0 3q6 5 4 10q-1 5-5 5t-5-5q0-4 3-5q3-1 3-5Z', '#ff8a2c', 1.6); el(g, -1, 14.5, 2, 2.6, '#ffd22e', 0); }),
  36: (g) => sack(g, '#ffc4d2', '#fff4f8', () => { el(g, -4, 13, 4.6, 4, '#ff9bb8', 1.5); el(g, 4.5, 13, 4.6, 4, '#b9dd84', 1.5); el(g, 0, 7.5, 4.6, 4, '#fff', 1.5); }),
  37: (g) => sack(g, '#c9b0ee', '#9a6ad8', () => { path(g, 'M-7 14Q-7 6 1 5T8 10Q6 18-1 18T-7 14Z', '#8a4fc8', 1.6); dots(g, [[-3, 12], [2, 9], [3, 14]], '#d9bcff', 1.2); }),
  // Made on the side by the Optical Scanner
  38: (g) => { tray(g, ['#fff6da', '#f0dfae']); el(g, 0, -10, 10.5, 10.5, '#4cc22f', 2.3); g.beginPath(); g.moveTo(-5, -10); g.lineTo(-1, -6); g.lineTo(5.5, -14); ink(g, 3.4, '#fff'); },
  39: (g) => { path(g, 'M-28 4H28L23 21Q0 25-23 21Z', across(g, -28, 28, '#e8e2d2')); g.save(); g.beginPath(); g.ellipse(0, 3, 26, 17, 0, Math.PI, 0); g.closePath(); g.fillStyle = '#fff'; g.fill(); g.clip(); ['#e0523a', '#ffb52e', '#6cc04a', '#4a9ae0', '#9a5ad0'].forEach((c, i) => { g.fillStyle = c; g.fillRect(-26 + i * 10.4, -15, 10.4, 20); for (let k = 0; k < 6; k++) grain(g, -21 + i * 10.4 + ((k * 5) % 7) - 3, -11 + k * 2.7, k * 1.3 + i, shade(c, k % 2 ? 0.4 : -0.25), 0.85); }); g.restore(); g.beginPath(); g.ellipse(0, 3, 26, 17, 0, Math.PI, 0); ink(g, 2.5); rr(g, -29, 1, 58, 5, 2.5, '#fff', 2); line(g, [-20, 13, 20, 13], '#c9bfa6', 2); },
  40: (g) => { path(g, 'M-24 4H24L18 22Q0 26-18 22Z', across(g, -24, 24, '#3a4a86')); rr(g, -26, 1, 52, 6, 3, '#ffd257', 2.2); path(g, 'M-17-15-9-24H9L17-15 0 4Z', down(g, -24, 4, '#e8fbff', '#6fcdf5')); path(g, 'M-17-15H17L0 4Z', 'rgba(60,160,230,.25)', 0); line(g, [-17, -15, 17, -15], '#fff', 1.7); line(g, [-6, -15, 0, 2, 6, -15, 0, -23, -6, -15], '#fff', 1.5); for (const [x, y] of [[-17, -2], [16, -2], [-11, 0], [11, 0]]) el(g, x, y, 4, 2.4, '#dff7ff', 1.4, x * 0.05); star(g, 20, -20, 6, '#fff', 1.6, 4, 0.3); star(g, -21, -21, 4.4, '#fff', 1.3, 4, 0.3); line(g, [-14, 14, 14, 14], '#ffd257', 2); },
  // Mixed on the side in the Flour Silo
  41: (g) => mix(g, '#f6b62c', '#e0523a', () => { for (const y of [13, 8.5, 4]) rr(g, -12, y - 3, 22, 6, 3, '#e8a552', 1.6); path(g, 'M-11 1Q-1-4 9 1Q8 9 5 6Q2 3-1 7Q-4 10-6 5Q-9 4-11 1Z', '#a0522a', 1.3); rr(g, -4, -4, 6, 4, 1, '#fff3a8', 1.3); }),
  42: (g) => mix(g, '#7a4a30', '#ffcf8a', () => { path(g, 'M-12 14V4L8-3L11 14Z', '#6a3a22', 1.7); path(g, 'M-12 4 8-3 10 1-12 8Z', '#ffe2ec', 1.4); line(g, [-11, 11, 10, 7], '#ffe2ec', 2); el(g, 1, -3, 2.8, 2.7, '#e23c4d', 1.3); }),
  43: (g) => mix(g, '#6a48c8', '#ffd257', () => { rr(g, -12, 5, 22, 10, 2, '#ffd0e4', 1.6); path(g, 'M-12 6V3Q-1-3 10 3V6Q8 11 6 7Q3 5 1 9Q-2 11-4 7Q-8 5-9 9Q-12 9-12 6Z', '#c2387e', 1.3); for (const [x, c] of [[-6, '#4a5ad0'], [-1, '#e23c4d'], [4, '#4a5ad0']] as const) el(g, x, -1, 2.8, 2.7, c, 1.3); }),
};
export const product = (g: G, id: number): void => DRAW[id]?.(g);

export type Form = 'green' | 'sheaf' | 'grain' | 'brown' | 'white' | 'flour' | 'steamed' | 'dish' | 'bag' | 'crate';
/** Raw rice for 0, otherwise the product. */
export const item = (g: G, id: number): void => (id ? product(g, id) : drawForm(g, 'sheaf', 0));
/** Frame, floor and trim of every box size: cardboard, wood, plastic, enamel, steel and gold. */
const CRATES: readonly (readonly [string, string, string])[] = [
  ['#d8b27c', '#f0d9b0', '#f8efd8'], ['#a9672c', '#e9c48c', '#7a4519'], ['#4fb548', '#c9efb4', '#2f7d2e'], ['#3f8fe0', '#cbe5fb', '#1f5da6'], ['#e5483c', '#ffd6cc', '#fff'],
  ['#9155d8', '#e6d5fb', '#ffd22e'], ['#22b3a6', '#c5f3ec', '#0f756d'], ['#f58a24', '#ffe3bd', '#2f2a44'], ['#b4c0d2', '#eef3fa', '#66738c'], ['#ffc41f', '#fff3b8', '#d8541c'],
];
/** Half the width of a box. It grows with the first nine upgrades. */
const crateHalf = (lv: number) => 23 + Math.min(9, lv);
/** The open box everything travels in. Every size has a look of its own; after ten of them they come back with a star, then two. */
export function crate(g: G, lv = 0): void {
  const k = lv % 10, w = crateHalf(lv), [frame, floor, trim] = CRATES[k], front = w - 10, stars = Math.floor(lv / 10);
  rr(g, -w, -w, w * 2, w * 2, k ? 7 : 3, down(g, -w, w, shade(frame, 0.12), shade(frame, -0.14)));
  rr(g, -w + 5, -w + 5, w * 2 - 10, w * 2 - 16, 4, floor, 2);
  g.fillStyle = 'rgba(60,35,20,.16)'; g.fillRect(-w + 6, -w + 6, w * 2 - 12, 6);
  if (k === 0) { g.fillStyle = trim; g.fillRect(-5, front + 1, 10, 8); }
  else if (k === 1) { line(g, [-w + 2, front + 4, w - 2, front + 4], trim, 1.8); for (const x of [-w + 5, w - 5]) el(g, x, front + 4, 1.8, 1.8, '#5f3a18', 0); g.fillStyle = 'rgba(140,90,42,.3)'; for (let y = -w + 14; y < front - 3; y += 9) g.fillRect(-w + 6, y, w * 2 - 12, 1.6); }
  else if (k === 2) for (const x of [-15, -5, 5, 15]) rr(g, x - 3.5, front + 2, 7, 5, 2, trim, 0);
  else if (k === 3) for (let x = -w + 6; x < w - 3; x += 5) line(g, [x, front + 2, x, w - 3], trim, 2);
  else if (k === 4) { g.fillStyle = trim; g.fillRect(-w + 2, front + 2.5, w * 2 - 4, 4); }
  else if (k === 5) for (const x of [-18, -6, 6, 18]) path(g, `M${x} ${front + 0.5}l4 4-4 4-4-4Z`, trim, 1.2);
  else if (k === 6) { g.strokeStyle = trim; g.lineWidth = 2.4; g.beginPath(); for (let x = -w + 5; x <= w - 5; x += 1) g.lineTo(x, front + 4.5 + Math.sin(x * 0.55) * 2.4); g.stroke(); }
  else if (k === 7) { g.save(); g.beginPath(); g.rect(-w + 2, front, w * 2 - 4, 8); g.clip(); for (let x = -w - 4; x < w; x += 11) path(g, `M${x} ${w}l8-11h5l-8 11Z`, trim, 0); g.restore(); }
  else if (k === 8) { for (const x of [-20, -10, 0, 10, 20]) el(g, x, front + 4.5, 2.2, 2.2, trim, 0); }
  else for (const x of [-16, 0, 16]) path(g, `M${x} ${front}l4.5 4.5-4.5 4.5-4.5-4.5Z`, trim, 1.4);
  // Corner plates from the metal ones on
  if (k > 2) for (const x of [-1, 1]) for (const y of [-1, 1]) path(g, `M${x * w} ${y * (w - 11)}V${y * w}H${x * (w - 11)}Z`, k === 9 ? '#fff0a0' : shade(frame, -0.3), 1.6);
  g.fillStyle = 'rgba(255,255,255,.4)'; g.fillRect(-w + 9, -w + 1.6, w * 2 - 18, 1.8);
  for (let i = 0; i < stars; i++) star(g, (i - (stars - 1) / 2) * 12, -w + 3, 6.5, '#ffe15a', 1.8);
}
const HEAPS: readonly (readonly [number, number])[][] = [[[0, 0]], [[-9, -2], [9, 1]], [[-10, -8], [10, -8], [0, 4]], [[-10, -9], [10, -9], [-10, 5], [10, 5]], [[-11, -10], [11, -10], [0, -3], [-11, 5], [11, 5]]];
/** Where the goods lie in a box: one, two, three, four, or a full heap from eight on. */
export const layGoods = (lv: number, n: number): { at: readonly (readonly [number, number])[]; k: number } => ({ at: HEAPS[n >= 8 ? 4 : Math.min(4, n) - 1], k: (crateHalf(lv) / 29) * (n < 2 ? 0.76 : n < 4 ? 0.61 : 0.55) });
/** A full box as a picture for the windows. */
export function fullCrate(g: G, lv: number, id: number): void {
  crate(g, lv);
  const { at, k } = layGoods(lv, 2 ** lv);
  for (const [x, y] of at) { g.save(); g.translate(x, y - 3); g.scale(k, k); item(g, id); g.restore(); }
}
export function drawForm(g: G, form: Form, r: number): void {
  switch (form) {
    case 'green': for (const x of [-9, 0, 9]) ear(g, x, 20, 38, x / 14 + 0.05, '#a9d44a', 1.5); rr(g, -12, 8, 24, 7, 3, '#c99355', 2); break;
    case 'sheaf': for (const x of [-9, 0, 9]) ear(g, x, 20, 40, x / 14 + 0.05, '#f6c52f', 1.5); rr(g, -12, 8, 24, 7, 3, '#c0392b', 2); line(g, [-9, 10.5, 9, 10.5], '#ef7a6a', 1.6); path(g, 'M0 12-7 20-2 19ZM1 12 8 20 3 19Z', '#e0523a', 1.5); break;
    case 'grain': heap(g, ['#eebc45', '#e0a530']); break;
    case 'brown': heap(g, ['#c08a4c', '#a87238']); break;
    case 'white': heap(g, ['#fffdf3', '#e6dfcb']); break;
    case 'flour': path(g, 'M-26 14C-20 4-12-14 0-14S20 4 26 14Q0 22-26 14Z', down(g, -14, 18, '#ffffff', '#ece3d0')); path(g, 'M-10-2Q0-10 8-3', 'transparent', 2); dots(g, [[-15, 9], [-3, 5], [10, 8], [16, 13], [-8, 13]], '#ddd2ba', 1.3); break;
    case 'steamed': bowl(g, '#9aa8bb', () => riceDome(g)); break;
    case 'dish': product(g, r); break;
    case 'bag': pack(g, ['#58a63c', '#3f8be0', '#ef7f33', '#c8423a', '#7a4fd0'][Math.ceil(r / 5) - 1] ?? ['#2f9d8a', '#c2387e', '#58a63c', '#3f8be0'][r % 4], () => product(g, r)); break;
    case 'crate': box(g, 0, 23, 46, 32, 13, '#c88a4a', '#e6b678', 3); line(g, [-21, 2, 21, 2], '#8d5a2a', 2); line(g, [-21, 13, 21, 13], '#8d5a2a', 2); dots(g, [[-19, -5], [19, -5], [-19, 19], [19, 19]], '#5f3a18', 1.4); el(g, 0, 7, 9, 9, '#fff3d6', 2); g.save(); g.translate(0, 7); g.scale(0.28, 0.28); product(g, r); g.restore(); break;
  }
}
