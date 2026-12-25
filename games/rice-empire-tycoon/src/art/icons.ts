import { across, box, cyl, down, ear, el, gear, INK, ink, line, path, pipe, poly, rr, shade, star, TAU, words, type G } from './kit';
import { drawForm, fullCrate, product } from './products';
import { decor, person, restaurant } from './props';
import { ART } from './stations';

/** Icons in a 64 by 64 space centred on (0,0). */
const small = (g: G, x: number, y: number, k: number, fn: () => void) => { g.save(); g.translate(x, y); g.scale(k, k); fn(); g.restore(); };
const clock = (g: G, x: number, y: number, r: number) => { rr(g, x - 3, y - r - 6, 6, 6, 1, '#aab4c6', 2); el(g, x, y, r, r, '#4aa3e6'); el(g, x, y, r * 0.68, r * 0.68, '#fff', 2); line(g, [x, y - r * 0.45, x, y, x + r * 0.35, y], '#e0402f', 2.5); };
const belt = (g: G, y: number) => { rr(g, -29, y, 58, 14, 7, '#4a5368'); for (const x of [-20, -7, 7, 20]) el(g, x, y + 7, 4, 4, '#b9c4d6', 2); };
const flask = (g: G, c: string) => { path(g, 'M-7-25H7V-8L22 17Q24 25 15 25H-15Q-24 25-22 17L-7-8Z', '#e6f4ff'); path(g, 'M-14 5H14L21 17Q22 23 15 23H-15Q-22 23-21 17Z', c, 0); path(g, 'M-7-25H7V-8L22 17Q24 25 15 25H-15Q-24 25-22 17L-7-8Z', 'transparent'); rr(g, -10, -29, 20, 6, 3, '#cfd9e8'); el(g, -5, 14, 3, 3, '#fff', 0); el(g, 6, 10, 2.2, 2.2, '#fff', 0); };
const crown = (g: G, c = '#ffc832') => { path(g, 'M-25 16-28-12-13 0 0-21 13 0 28-12 25 16Z', down(g, -20, 16, shade(c, 0.35), c)); rr(g, -25, 12, 50, 10, 3, c); for (const [x, q] of [[-14, '#e0402f'], [0, '#46a7ee'], [14, '#e0402f']] as const) el(g, x, 17, 3, 3, q, 1.5); };
const trophy = (g: G) => { for (const s of [-1, 1]) { g.beginPath(); g.ellipse(s * 18, -10, 9, 10, 0, 0, TAU); ink(g, 9); ink(g, 4, '#ffc832'); } path(g, 'M-19-26H19C19 0 12 9 0 9S-19 0-19-26Z', across(g, -19, 19, '#ffc02a')); rr(g, -4, 8, 8, 9, 1, '#e09a1c'); rr(g, -15, 16, 30, 10, 3, '#a4622c'); star(g, 0, -11, 8, '#fff2b8', 0); };
const cooker = (g: G) => { path(g, 'M-24-4H24V12Q22 24 10 24H-10Q-22 24-24 12Z', across(g, -24, 24, '#e9edf5')); path(g, 'M-26-4Q-24-20 0-20T26-4Z', '#c9d2e2'); el(g, 0, -22, 5, 4, '#e0402f'); rr(g, -10, 6, 20, 10, 4, '#ff8a3c', 2); };
const bolt = (g: G, c = '#ffd22e') => path(g, 'M6-28-18 4H-3L-8 28 18-7H3Z', c);
const tag = (g: G, c: string) => { path(g, 'M-26 0-6-22H22Q27-22 27-16V16Q27 22 22 22H-6Z', c); el(g, -12, 0, 4, 4, '#fff', 2.5); words(g, '%', 9, 1, 24, '#fff', INK, 5); };
const bubble = (g: G, c: string) => el(g, 0, 0, 27, 27, c);
const cloud = (g: G, c = '#fff') => path(g, 'M-20 10Q-30 9-28-2Q-26-12-15-11Q-10-25 5-21Q17-18 17-8Q29-7 27 3Q25 10 17 10Z', c);
const seedling = (g: G) => { path(g, 'M-24 24Q-20 12 0 12T24 24Z', '#8a5630'); line(g, [0, 14, 0, -8], '#3f8f2c', 5); path(g, 'M0-4Q-24-2-24-22Q-2-22 0-4Z', '#6fcb45'); path(g, 'M0-10Q22-8 23-27Q2-28 0-10Z', '#8cdc5a'); };
const tractor = (g: G) => { rr(g, -4, -8, 30, 17, 4, '#4aa83a'); rr(g, -20, -26, 24, 30, 4, '#4aa83a'); rr(g, -15, -21, 15, 14, 2, '#c8ecff', 2); line(g, [18, -8, 18, -19], '#3a3f50', 4); el(g, -13, 12, 14, 14, '#363b4d'); el(g, -13, 12, 6, 6, '#ffd22e', 2); el(g, 19, 17, 8, 8, '#363b4d'); el(g, 19, 17, 3.5, 3.5, '#ffd22e', 2); };
const mapArt = (g: G) => { poly(g, [-28, -14, -10, -20, 10, -14, 28, -20, 28, 18, 10, 24, -10, 18, -28, 24], '#8fdc7a'); poly(g, [-10, -20, 10, -14, 10, 24, -10, 18], '#6fc8f2', 2); line(g, [-22, 14, -12, 4, 2, 10, 20, -4], '#fff', 3); path(g, 'M8 2Q-6-12-4-20A12 12 0 0 1 20-20Q22-12 8 2Z', '#ef3f36'); el(g, 8, -19, 4.5, 4.5, '#fff', 2); };
const pot = (g: G) => { for (const x of [-10, 2, 13]) path(g, `M${x}-16q-6-6 0-10`, 'transparent', 2.5); cyl(g, 0, 20, 44, 28, '#b8c3d4', '#fff', 0.2); line(g, [-28, 2, -22, 2], INK, 6); line(g, [22, 2, 28, 2], INK, 6); };
const book = (g: G) => { path(g, 'M0-18Q-14-26-29-20V18Q-14 13 0 21Q14 13 29 18V-20Q14-26 0-18Z', '#fff7e2'); line(g, [0, -18, 0, 20], '#a4622c', 3); small(g, -14, -2, 0.4, () => product(g, 1)); for (const y of [-9, -1, 7]) line(g, [7, y, 22, y - 2], '#d2b48a', 3); };
const wrench = (g: G) => { g.save(); g.rotate(0.75); rr(g, -5, -8, 10, 36, 5, '#b8c3d4'); path(g, 'M-14-25V-14Q-14-3 0-3T14-14V-25L6-27V-15H-6V-27Z', '#cfd8e6'); g.restore(); };
const bird = (g: G) => { path(g, 'M22-8 31-3 21 1Z', '#f2a32c', 2); path(g, 'M-28-10-15 0Q-16 20 4 20Q24 19 24-6Q22-19 9-18Q-2-17-5-4Z', '#b07a48'); path(g, 'M-4 14Q12 20 20 2Q8-2 0 4Z', '#f3dfbf', 0); path(g, 'M-14 2Q-4-6 8 6Q-2 14-14 2Z', '#7d4f2c', 2.5); el(g, 14, -8, 2.6, 2.6, INK, 0); };
const rocket = (g: G) => { path(g, 'M-6 18H6L0 30Z', '#ff9a2c', 2); path(g, 'M-10 6-20 20H-8ZM10 6 20 20H8Z', '#e0402f'); path(g, 'M0-30Q16-12 10 18H-10Q-16-12 0-30Z', across(g, -13, 13, '#eef2fa')); path(g, 'M0-30Q8-22 10-12H-10Q-8-22 0-30Z', '#e0402f'); el(g, 0, -2, 6, 6, '#6fc8f2'); };
const treeArt = (g: G, c = '#5fbf3f') => { rr(g, -5, 4, 10, 24, 3, '#9a6234'); el(g, -11, 0, 14, 13, c); el(g, 12, 0, 14, 13, shade(c, -0.1)); el(g, 0, -12, 17, 15, shade(c, 0.15)); };
const vault = (g: G) => { rr(g, -25, -23, 50, 44, 7, across(g, -25, 25, '#8c7bd0')); rr(g, -17, -16, 34, 30, 4, '#b7a8ee', 2); gear(g, 0, -1, 11, '#ffd257', 0.2, 6); rr(g, -20, 20, 8, 6, 1, '#5b4a9c', 2); rr(g, 12, 20, 8, 6, 1, '#5b4a9c', 2); };
const silo = (g: G) => { cyl(g, 0, 24, 34, 38, '#c9d3e2'); path(g, 'M-18-14Q0-36 18-14Q0-6-18-14Z', '#e0524a'); };
const arm = (g: G) => { rr(g, -20, 16, 34, 10, 3, '#5b6478'); pipe(g, [-3, 15, -14, -8, 12, -19], '#f5a623', 8); el(g, -14, -8, 5, 5, '#fff', 2.5); path(g, 'M10-19 20-16 24-4M14-17 12-4', 'transparent', 4); };
const register = (g: G) => { rr(g, -14, -26, 28, 13, 3, '#8ee0b4'); path(g, 'M-20-12H20L25 10H-25Z', across(g, -24, 24, '#b9c4d6')); for (let i = 0; i < 6; i++) rr(g, -14 + (i % 3) * 11, -7 + Math.floor(i / 3) * 8, 7, 5, 1, ['#fff', '#ffd22e'][i % 2], 1.5); rr(g, -27, 10, 54, 14, 3, '#8d98ae'); rr(g, -6, 14, 12, 5, 2, '#ffd22e', 2); };

const ICONS: Record<string, (g: G) => void> = {
  coin: (g) => { el(g, 0, 0, 27, 27, '#f59b16'); el(g, 0, 0, 21, 21, down(g, -20, 20, '#ffe15a', '#ffbf26'), 2, 0); words(g, '$', 0, 1, 30, '#fff6c8', '#b86a08', 5); },
  gem: (g) => { path(g, 'M-15-20H15L28-5 0 26-28-5Z', '#36b4f5'); path(g, 'M-15-20-10-5H-28ZM15-20 10-5H28Z', '#8fe0ff', 1.5); path(g, 'M-10-5H10L0 26Z', '#6fd2ff', 1.5); path(g, 'M-15-20H15L10-5H-10Z', '#c9f3ff', 1.5); },
  star: (g) => star(g, 0, 2, 29, '#a856f0'), goldstar: (g) => star(g, 0, 2, 29, '#ffcf33'),
  flask: (g) => flask(g, '#4bcf6a'), rp: (g) => flask(g, '#4bcf6a'), gear: (g) => gear(g, 0, 0, 28, '#e9eef7'),
  trophy, crown, map: mapArt, book, wrench, bird, rocket, vault, tree: (g) => treeArt(g), bolt: (g) => bolt(g),
  gift: (g) => { rr(g, -23, -6, 46, 32, 4, '#ef4a3c'); rr(g, -27, -13, 54, 13, 4, '#ff6a58'); g.fillStyle = '#ffd22e'; g.fillRect(-5, -12, 10, 37); path(g, 'M0-13Q-22-14-18-25Q-9-31 0-13Q9-31 18-25Q22-14 0-13Z', '#ffd22e'); },
  calendar: (g) => { rr(g, -25, -22, 50, 48, 7, '#fff'); path(g, 'M-25-8V-15Q-25-22-18-22H18Q25-22 25-15V-8Z', '#ef4a3c'); for (const x of [-12, 12]) line(g, [x, -27, x, -17], '#5b6478', 5); for (let i = 0; i < 9; i++) { g.fillStyle = i === 4 ? '#ffb21e' : '#9fb4d4'; g.fillRect(-17 + (i % 3) * 13, -2 + Math.floor(i / 3) * 9, 8, 6); } },
  shop: (g) => { rr(g, -23, -8, 46, 33, 3, '#fff3dc'); rr(g, -17, 4, 16, 21, 2, '#6b7fae', 2.5); rr(g, 4, 4, 15, 12, 2, '#aee3ff', 2.5); for (let i = 0; i < 5; i++) path(g, `M${-27 + i * 11}-24h11v16q-5.5 7-11 0Z`, i % 2 ? '#fff' : '#ef4a3c', 2.5); },
  up: (g) => path(g, 'M0-28 26 0H11V26H-11V0H-26Z', down(g, -28, 26, '#7ee04a', '#2fae2c')),
  chart: (g) => { for (const [x, h, c] of [[-20, 20, '#ffd22e'], [0, 34, '#6fd06a'], [20, 48, '#4aa3e6']] as const) rr(g, x - 8, 25 - h, 16, h, 3, c); },
  clip: (g) => { rr(g, -21, -22, 42, 49, 5, '#b9793a'); rr(g, -15, -15, 30, 37, 2, '#fff', 2); rr(g, -9, -28, 18, 11, 4, '#cfd8e6'); for (const y of [-7, 3, 13]) { line(g, [-10, y, -7, y + 3, -3, y - 3], '#36a93a', 3); line(g, [2, y, 10, y], '#b8c3d4', 3); } },
  bag: (g) => { path(g, 'M-17-16Q-30 10-21 22Q0 30 21 22Q30 10 17-16Z', across(g, -25, 25, '#e6c48e')); path(g, 'M-18-17Q-10-28 0-22T18-17Q0-10-18-17Z', '#f5ddb2'); el(g, 0, 6, 11, 11, '#fff7e2', 2); ear(g, -2, 14, 16, 0.4, '#e5a92c', 0); },
  wave: (g) => { bubble(g, '#46b1f0'); for (const y of [-9, 2, 13]) path(g, `M-19 ${y}q6-7 12 0t12 0t12 0`, 'transparent', 0); g.strokeStyle = '#fff'; g.lineWidth = 4; for (const y of [-9, 2, 13]) { g.beginPath(); g.moveTo(-18, y); g.quadraticCurveTo(-12, y - 8, -6, y); g.quadraticCurveTo(0, y + 8, 6, y); g.quadraticCurveTo(12, y - 8, 18, y); g.stroke(); } },
  cash: (g) => { for (const y of [6, 0, -6]) rr(g, -27, y - 12, 54, 27, 4, y ? '#5bbf5a' : '#4cae4e'); el(g, 0, 1, 9, 9, '#d8f5cc', 2); words(g, '$', 0, 2, 15, '#2c7d34', '', 0); },
  grain: (g) => { ear(g, -8, 28, 54, 0.35, '#f8c62e', 2); ear(g, -4, 28, 44, -0.4, '#f8c62e', 2); },
  scan: (g) => { rr(g, -26, 12, 52, 12, 6, '#4a5368'); path(g, 'M-9-8H9L20 14H-20Z', 'rgba(255,70,70,.45)', 0); rr(g, -14, -27, 28, 20, 4, '#5f6b84'); el(g, 0, -11, 6, 5, '#ff4d4d', 2.5); for (const x of [-10, 0, 10]) el(g, x, 12, 4, 2.5, '#ffe08a', 1.5); },
  // Customers, as portraits
  bowl: (g) => product(g, 1), house: (g) => { g.translate(0, 27); g.scale(0.23, 0.23); restaurant(g); }, fire: (g) => { path(g, 'M0-29Q24-6 20 10Q17 27 0 27T-20 10Q-20-2-10-10Q-7-2-2-6Q4-14 0-29Z', '#f2562c'); path(g, 'M1-3Q13 8 10 16Q7 24 0 24T-10 15Q-9 8-4 6Q1 5 1-3Z', '#ffd22e', 0); },
  box: (g) => box(g, 0, 25, 48, 34, 14, '#c88a4a', '#e6b678', 3), belt: (g) => { belt(g, 8); small(g, -13, -5, 0.45, () => drawForm(g, 'bag', 1)); small(g, 13, -5, 0.45, () => drawForm(g, 'bag', 12)); },
  machine: (g) => { box(g, 0, 25, 48, 28, 8, '#7fa8dd'); path(g, 'M-14-10-8-3H8L14-10V-26H-14Z', '#b9d3f2'); gear(g, 8, 12, 9, '#ffd257'); rr(g, -18, 4, 14, 15, 2, '#33405e', 2); },
  remove: (g) => { for (const a of [0.78, -0.78]) { g.save(); g.rotate(a); rr(g, -28, -7, 56, 14, 6, '#f0402f', 0); g.restore(); } path(g, 'M-15-25 0-10 15-25 25-15 10 0 25 15 15 25 0 10-15 25-25 15-10 0-25-15Z', '#f0402f'); },
  lock: (g) => { g.beginPath(); g.arc(0, -8, 13, Math.PI, 0); g.lineTo(13, 2); g.moveTo(-13, -8); g.lineTo(-13, 2); ink(g, 11); ink(g, 5, '#d5dbe8'); rr(g, -20, -3, 40, 29, 6, '#ffc832'); el(g, 0, 10, 4, 4, INK, 0); line(g, [0, 10, 0, 17], INK, 4); },
  check: (g) => { g.beginPath(); g.moveTo(-20, 1); g.lineTo(-6, 16); g.lineTo(21, -16); ink(g, 17); ink(g, 10, '#55cf3f'); },
  home: (g) => { rr(g, -18, -4, 36, 29, 3, '#fff3dc'); path(g, 'M-29 0 0-26 29 0 22 4 0-15-22 4Z', '#ef4a3c'); rr(g, -6, 8, 12, 17, 2, '#a4622c', 2.5); },
  clock: (g) => clock(g, 0, 3, 24), play: (g) => path(g, 'M-15-24 24 0-15 24Z', '#fff'), pause: (g) => { rr(g, -18, -22, 13, 44, 4, '#fff'); rr(g, 5, -22, 13, 44, 4, '#fff'); },
  // Powerful upgrades
  u1: (g) => { g.beginPath(); g.arc(-8, -4, 20, 1.9, 5.6); ink(g, 11); ink(g, 5.5, '#d5dfec'); pipe(g, [-15, 15, -21, 26], '#a4622c', 6); clock(g, 14, 11, 14); },
  u2: (g) => { ICONS.belt(g); for (const x of [-14, 0, 14]) line(g, [x - 4, -29, x + 2, -24, x - 4, -19], '#ffd22e', 4); },
  u3: (g) => { small(g, -7, 3, 0.86, () => product(g, 1)); path(g, 'M20-26 32-12H25V6H15V-12H8Z', '#54c636', 3); },
  u4: (g) => { ICONS.bag(g); line(g, [-9, 5, -4, 7], INK, 2.5); line(g, [4, 7, 9, 5], INK, 2.5); words(g, 'Z', 18, -20, 16, '#fff'); words(g, 'z', 27, -9, 11, '#fff'); },
  u5: (g) => { small(g, -12, 2, 0.95, () => drawForm(g, 'sheaf', 1)); small(g, 12, 2, 0.95, () => drawForm(g, 'sheaf', 1)); words(g, '2x', 13, 19, 21, '#ffe15a'); },
  u6: (g) => { ear(g, -9, 27, 56, 0.4, '#ffd22e', 2); star(g, -17, -14, 8, '#fff', 2, 4, 0.35); star(g, 19, 12, 7, '#fff', 2, 4, 0.35); },
  u7: (g) => { path(g, 'M-18-14Q-23-8-21 20Q0 30 21 20Q23-8 18-14Z', 'rgba(220,245,255,.9)'); for (const [x, y] of [[-9, 16], [5, 17], [-2, 8], [11, 9], [-12, 6]]) el(g, x, y, 7, 5, '#ffc832', 2); rr(g, -19, -23, 38, 10, 4, '#cfd8e6'); path(g, 'M-6-36h12v13h-12Z', '#6fd06a', 2); },
  u8: (g) => { cooker(g); clock(g, 17, 13, 12); }, u9: (g) => { cooker(g); small(g, 15, 5, 0.75, () => bolt(g)); },
  u10: (g) => { g.translate(0, 27); g.scale(0.98, 0.98); person(g, 1, 0, 'waiter'); },
  u11: (g) => { small(g, 0, 8, 0.8, () => product(g, 1)); small(g, 0, -17, 0.55, () => ICONS.crown(g)); },
  u12: (g) => { rr(g, 0, -22, 28, 40, 3, '#3f8be0'); line(g, [6, -14, 22, -14, 22, 6], '#cfe8ff', 2); small(g, -9, 3, 0.85, () => flask(g, '#4bcf6a')); },
  u13: (g) => { for (const [x, l] of [[-12, 4], [12, 9]] as const) { g.save(); g.translate(x, 27); g.scale(0.95, 0.95); person(g, l, 0); g.restore(); } },
  u14: (g) => { register(g); star(g, 18, -17, 14, '#ff5b3c', 2.5, 9, 0.7); words(g, '10x', 18, -17, 10, '#fff', INK, 2.5); }, u15: (g) => tag(g, '#ef4a3c'), u16: (g) => { belt(g, 12); small(g, 2, -8, 0.7, () => tag(g, '#ef4a3c')); },
  u17: (g) => { star(g, 0, -5, 25, '#ffcf33'); rr(g, -25, 9, 50, 18, 5, '#8a4fd6'); words(g, '+XP', 0, 19, 15, '#fff', INK, 3); },
  u18: (g) => { path(g, 'M-14 6-19 29-7 23 0 29 7 23 19 29 14 6Z', '#ef4a3c'); star(g, 0, -6, 23, '#ffcf33', 3, 14, 0.86); el(g, 0, -6, 14, 14, '#fff7d8', 2); words(g, 'A+', 0, -5, 16, '#d8541c', '', 0); },
  u19: (g) => ICONS.wrench(g), u20: (g) => { for (const s of [-1, 1]) path(g, `M${s * 8} 6Q${s * 34} 6 ${s * 32}-20Q${s * 20}-10 ${s * 8}-8Z`, '#fff3c4'); star(g, 0, 2, 22, '#ffcf33'); },
  // Research
  t1: (g) => { pipe(g, [-26, 18, 26, 18], '#9fb0c8', 9); rr(g, -7, -4, 14, 18, 3, '#b9c4d6'); g.strokeStyle = '#8fe0ff'; g.lineWidth = 4; for (const s of [-1, 1]) for (const k of [12, 25]) { g.beginPath(); g.moveTo(s * 3, -6); g.quadraticCurveTo(s * k * 0.6, -34, s * k, -8); g.stroke(); } },
  t2: seedling, t3: (g) => ICONS.box(g), tractor, t4: (g) => { star(g, 0, 0, 29, '#ffb21e', 3, 10, 0.72); el(g, 0, 0, 16, 16, '#ffe15a', 2); }, t5: (g) => { small(g, 0, -6, 1, () => cloud(g, '#dfe9f7')); for (const x of [-14, 0, 14]) path(g, `M${x} 12q6 9 0 13q-6-4 0-13Z`, '#46b1f0', 2); },
  t6: (g) => { small(g, 0, 0, 1, () => { g.rotate(-0.25); rr(g, -26, -15, 52, 30, 12, down(g, -15, 15, '#dfe7f2', '#8d9ab2')); for (const x of [-12, 2, 14]) line(g, [x, -14, x, 14], '#6d7890', 3); }); }, t7: (g) => { cyl(g, 0, 24, 52, 16, '#8d95a6', '#b5bdcb', 0.2); cyl(g, 0, 4, 42, 14, '#a7afbf', '#d2d8e3', 0.2); pipe(g, [16, -11, 16, -24], '#a4622c', 6); },
  t8: pot, t9: (g) => ICONS.scan(g), t10: (g) => { for (let i = 0; i < 3; i++) { g.save(); g.rotate((i * TAU) / 3); g.beginPath(); g.arc(0, 0, 19, -2.2, -0.7); ink(g, 13); ink(g, 8, '#6fd06a'); path(g, 'M8-22 26-14 12-3Z', '#6fd06a', 2.5); g.restore(); } el(g, 0, 0, 7, 5, '#f0c052', 2); },
  t11: (g) => { pipe(g, [-26, 0, -2, 0, 24, -17], '#5b6478', 13); pipe(g, [-2, 0, 24, 17], '#5b6478', 13); line(g, [-18, 0, -8, 0], '#ffd22e', 4); line(g, [8, -7, 17, -13], '#ffd22e', 4); line(g, [8, 7, 17, 13], '#ffd22e', 4); },
  t12: (g) => { belt(g, 13); g.beginPath(); g.arc(0, -10, 14, Math.PI, 0); g.lineTo(14, 5); g.moveTo(-14, -10); g.lineTo(-14, 5); ink(g, 16); ink(g, 10, '#ef4a3c'); for (const x of [-14, 14]) rr(g, x - 5.5, -1, 11, 8, 1, '#eef2fa', 2); },
  t13: silo, t14: arm, t15: (g) => { rr(g, -22, -16, 44, 36, 10, across(g, -22, 22, '#cfe0f5')); rr(g, -16, -9, 32, 19, 7, '#26385c', 2); el(g, -7, 0, 4, 5, '#6ff0e6', 0); el(g, 7, 0, 4, 5, '#6ff0e6', 0); line(g, [0, -17, 0, -25], INK, 4); el(g, 0, -27, 4, 4, '#ffd22e', 2); },
  t16: (g) => { small(g, -9, 0, 0.85, () => ICONS.bag(g)); small(g, 13, 11, 0.6, () => ICONS.box(g)); }, t17: (g) => { path(g, 'M-10-9 20-25V21L-10 7Z', '#ff7a4c'); rr(g, -24, -10, 16, 18, 4, '#fff'); path(g, 'M-18 8-13 25H-5L-9 7Z', '#cfd8e6'); line(g, [26, -10, 31, -13], INK, 3); line(g, [26, 3, 31, 6], INK, 3); }, t18: (g) => { g.translate(0, 28); g.scale(0.98, 0.98); person(g, 3, 0, 'cook'); },
  t19: (g) => { for (const [x, c] of [[-14, '#ef4a3c'], [0, '#ffd22e'], [14, '#4aa3e6']] as const) rr(g, x - 7, -9, 14, 14, 1, c, 2.5); rr(g, 8, -25, 13, 16, 2, '#fff', 2.5); path(g, 'M-28 4H28L20 21H-20Z', '#c0392b'); path(g, 'M-30 23q8-7 15 0t15 0t15 0t15 0V29H-30Z', '#46b1f0', 0); }, t20: (g) => { cloud(g); clock(g, 5, 9, 13); },
};
// Pictures for the windows
const pile = (g: G, spots: [number, number, number][]) => { for (const [x, y, k] of spots) small(g, x, y, k, () => ICONS.gem(g)); };
const speaker = (g: G) => path(g, 'M-28-9H-17L-2-23V23L-17 9H-28Z', across(g, -28, 0, '#7fa8dd'));
Object.assign(ICONS, {
  next: (g) => path(g, 'M28 0 2-25V-10H-27V10H2V25Z', down(g, -25, 25, '#ffe15a', '#f5a623')),
  field: (g) => {
    rr(g, -31, -22, 62, 46, 7, '#8a5a34'); rr(g, -26, -17, 52, 36, 4, '#63c3e6', 2);
    for (let row = 0; row < 3; row++) for (let i = 0; i < 5; i++) {
      const x = -20 + i * 10, y = -5 + row * 11;
      g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x - 1, y - 6, x - 5, y - 9); g.moveTo(x, y); g.lineTo(x, y - 12); g.moveTo(x, y); g.quadraticCurveTo(x + 1, y - 6, x + 5, y - 9); ink(g, 4.5, '#2f7a2c'); ink(g, 2.4, (i + row) % 3 ? '#7fd644' : '#ffd84a');
    }
  },
  arm: (g) => { small(g, -10, 5, 0.72, () => arm(g)); g.save(); g.scale(-1, 1); small(g, -10, 5, 0.72, () => arm(g)); g.restore(); },
  warp: (g) => { small(g, -5, -5, 0.9, () => clock(g, 0, 3, 24)); small(g, 11, 17, 0.6, () => ICONS.cash(g)); },
  lab: (g) => { small(g, -14, 5, 0.7, () => flask(g, '#4aa3e6')); small(g, 15, 5, 0.7, () => flask(g, '#ff8ac0')); small(g, 0, 3, 0.86, () => flask(g, '#4bcf6a')); },
  sound: (g) => { speaker(g); for (const r of [11, 21]) { g.beginPath(); g.arc(4, 0, r, -0.85, 0.85); ink(g, 9); ink(g, 4, '#ffd22e'); } },
  mute: (g) => { speaker(g); for (const s of [-1, 1]) line(g, [8, -9 * s, 25, 9 * s], INK, 10); for (const s of [-1, 1]) line(g, [8, -9 * s, 25, 9 * s], '#ef4a3c', 5); },
  gems2: (g) => pile(g, [[-11, -5, 0.62], [11, 8, 0.68]]),
  gems3: (g) => pile(g, [[0, -14, 0.56], [-14, 9, 0.58], [14, 9, 0.62]]),
  gems5: (g) => pile(g, [[-10, -15, 0.48], [12, -14, 0.48], [-18, 9, 0.5], [18, 9, 0.5], [0, 10, 0.62]]),
  chest: (g) => {
    path(g, 'M-26-4Q-28-29-14-29H14Q28-29 26-4Z', down(g, -29, -4, '#c98545', '#9a5c28')); pile(g, [[-13, -3, 0.36], [13, -3, 0.36], [0, -7, 0.44]]);
    rr(g, -27, 2, 54, 25, 4, down(g, 2, 27, '#c98545', '#8f5122')); for (const x of [-19, 14]) rr(g, x, 2, 5, 25, 0, '#ffd22e', 2); rr(g, -6, -1, 12, 13, 3, '#ffd22e', 2.5); el(g, 0, 5, 2, 2.6, INK, 0);
  },
  chef: (g) => ICONS.t18(g), host: (g) => ICONS.u10(g),
} satisfies Record<string, (g: G) => void>);
/** Portraits for the leaderboard, f0 (you) to f7. */
([['straw', 0, '#8fd8ff'], ['none', 9, '#ffd98a'], ['straw', 4, '#b8ea8c'], ['hard', 2, '#c9b8ff'], ['none', 7, '#ffb8c8'], ['none', 3, '#a8ecdc'], ['cook', 5, '#ffcf9a'], ['none', 14, '#d5dff0']] as const).forEach(([hat, look, back], i) => {
  ICONS[`f${i}`] = (g) => { el(g, 0, 0, 29, 29, back); g.save(); g.beginPath(); g.arc(0, 0, 27.5, 0, TAU); g.clip(); g.translate(0, 67); g.scale(1.45, 1.45); person(g, look, 0, hat); g.restore(); };
});
export const ICON_NAMES = Object.keys(ICONS);
export function icon(g: G, name: string): void {
  if (/^m\d+$/.test(name)) { const id = Number(name.slice(1)); g.save(); g.translate(0, 9); g.scale(0.25, 0.25); ART[id].still(g); ART[id].move?.(g, 0.7, true); g.restore(); }
  else if (/^r\d+$/.test(name)) product(g, Number(name.slice(1)));
  // A full box: its level, then what is in it
  else if (/^k\d+-\d+$/.test(name)) { const [lv, id] = name.slice(1).split('-').map(Number); fullCrate(g, lv, id); }
  else if (name.startsWith('d-')) { g.save(); g.translate(0, 26); g.scale(0.62, 0.62); decor(g, name.slice(2)); g.restore(); }
  else (ICONS[name] ?? ICONS.star)(g);
}
