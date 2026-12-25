import { across, box, cyl, down, el, gear, INK, line, path, pipe, poly, rr, shade, star, TAU, type G } from './kit';

/**
 * Small parts that make each machine look built rather than drawn: bolts, vents, pipes, gauges, warning signs.
 * They belong to the still picture, which is drawn once and kept, so they cost nothing while the game runs.
 * `back` stands behind the machine, `front` is mounted on it.
 */
const bolts = (g: G, list: readonly number[], r = 2) => { for (let i = 0; i < list.length; i += 2) { g.fillStyle = INK; g.beginPath(); g.arc(list[i], list[i + 1], r, 0, TAU); g.fill(); g.fillStyle = 'rgba(255,255,255,.75)'; g.beginPath(); g.arc(list[i] - r * 0.3, list[i + 1] - r * 0.35, r * 0.4, 0, TAU); g.fill(); } };
const corners = (g: G, x: number, y: number, w: number, h: number, r = 2) => bolts(g, [x, y, x + w, y, x, y + h, x + w, y + h], r);
const vent = (g: G, x: number, y: number, w: number, n = 4) => { rr(g, x, y, w, n * 5 + 3, 2, '#33405e', 2); for (let i = 0; i < n; i++) { g.fillStyle = 'rgba(255,255,255,.22)'; g.fillRect(x + 2, y + 3 + i * 5, w - 4, 1.8); } };
const warn = (g: G, x: number, y: number, k = 1) => { path(g, `M${x} ${y - 9 * k}L${x + 10 * k} ${y + 8 * k}H${x - 10 * k}Z`, '#ffd22e', 2); g.fillStyle = INK; g.fillRect(x - 1.2 * k, y - 3 * k, 2.4 * k, 6 * k); g.fillRect(x - 1.2 * k, y + 4.4 * k, 2.4 * k, 2 * k); };
const plate = (g: G, x: number, y: number, w: number, c = '#ffe9a8') => { rr(g, x, y, w, 11, 2, c, 1.8); g.fillStyle = 'rgba(42,33,64,.65)'; g.fillRect(x + 4, y + 3.4, w - 8, 1.6); g.fillRect(x + 4, y + 6.4, w - 13, 1.6); };
const meter = (g: G, x: number, y: number, r: number, a = 0.8) => { el(g, x, y, r, r, '#fff', 2.3); g.lineWidth = 2; g.beginPath(); g.arc(x, y, r * 0.68, Math.PI * 0.8, Math.PI * 1.5); g.strokeStyle = '#4cc22f'; g.stroke(); g.beginPath(); g.arc(x, y, r * 0.68, Math.PI * 1.55, Math.PI * 2.2); g.strokeStyle = '#ef5a47'; g.stroke(); line(g, [x, y, x + Math.cos(-a) * r * 0.6, y + Math.sin(-a) * r * 0.6], INK, 1.8); };
const valve = (g: G, x: number, y: number, r = 7, c = '#e0402f') => { g.beginPath(); g.arc(x, y, r, 0, TAU); g.lineWidth = 6; g.strokeStyle = INK; g.stroke(); g.lineWidth = 3; g.strokeStyle = c; g.stroke(); line(g, [x - r, y, x + r, y], c, 2.4); line(g, [x, y - r, x, y + r], c, 2.4); el(g, x, y, 2.4, 2.4, '#ffd257', 1.4); };
/** Faint seams between the panels of a housing. */
const seams = (g: G, xs: readonly number[], y0: number, y1: number) => { g.strokeStyle = 'rgba(42,33,64,.28)'; g.lineWidth = 2; g.beginPath(); for (const x of xs) { g.moveTo(x, y0); g.lineTo(x, y1); } g.stroke(); };
const glint = (g: G, x: number, y: number, w: number, h: number) => { g.fillStyle = 'rgba(255,255,255,.4)'; g.beginPath(); g.moveTo(x + w * 0.4, y); g.lineTo(x + w, y); g.lineTo(x + w * 0.6, y + h); g.lineTo(x, y + h); g.fill(); };
const ladder = (g: G, x: number, y0: number, y1: number) => { for (const s of [-6, 6]) { line(g, [x + s, y0, x + s, y1], INK, 5); line(g, [x + s, y0, x + s, y1], '#ffd257', 2.4); } for (let y = y0 + 6; y < y1; y += 11) line(g, [x - 5, y, x + 5, y], '#ffd257', 2.4); };
const bags = (g: G, x: number, y: number, c = '#e8d2a4') => { path(g, `M${x - 13} ${y}Q${x - 16} ${y - 20} ${x - 7} ${y - 24}H${x + 7}Q${x + 16} ${y - 20} ${x + 13} ${y}Z`, across(g, x - 14, x + 14, c), 2.5); line(g, [x - 8, y - 22, x + 8, y - 22], '#b5562c', 2.4); star(g, x, y - 10, 4.5, '#e5b02c', 0); };

interface Extra { back?: (g: G) => void; front?: (g: G) => void }
export const EXTRA: Record<number, Extra> = {
  2: { front: (g) => { corners(g, -80, -116, 160, 54); g.fillStyle = 'rgba(42,33,64,.16)'; for (let y = -40; y < 40; y += 13) g.fillRect(36, y, 52, 2); for (const [x, y] of [[44, -34], [66, -21], [80, -8], [40, 5], [80, 18]]) g.fillRect(x, y, 2, 13); for (let i = 0; i < 4; i++) line(g, [33 + i * 9, -52 - i * 11, 91 - i * 9, -52 - i * 11], '#b23f38', 2); rr(g, 54, -4, 3, 28, 1, '#5a3618', 0); el(g, 69, 11, 2, 2, '#ffd257', 1.3); valve(g, 27, 26, 8); } },
  4: {
    back: (g) => { for (const x of [-72, 72]) { line(g, [x, -74, x, -30], INK, 9); line(g, [x, -74, x, -30], '#8d98ae', 4); } pipe(g, [-38, -128, 38, -128], '#e0523a', 6); },
    front: (g) => {
      // Fan cages, a heat gauge, the frame of the deck and a rake mark in the grain
      for (const x of [-72, 72]) { corners(g, x - 28, -132, 56, 54); g.strokeStyle = 'rgba(255,255,255,.3)'; g.lineWidth = 1.6; for (const r of [10, 18]) { g.beginPath(); g.arc(x, -105, r, 0, TAU); g.stroke(); } }
      meter(g, 0, -112, 13, 1.2); warn(g, -72, 25, 0.8); rr(g, -100, 11, 200, 5, 2, '#a4682f', 2); for (const x of [-92, -46, 0, 46, 92]) { rr(g, x - 4, 13, 8, 29, 2, '#a4682f', 2); bolts(g, [x, 19, x, 36], 1.6); }
      plate(g, 56, 24, 28); vent(g, -32, 22, 24, 3); vent(g, 10, 22, 24, 3);
      g.strokeStyle = 'rgba(160,105,20,.5)'; g.lineWidth = 2; for (let i = 0; i < 6; i++) { g.beginPath(); g.moveTo(-78 + i * 27, -4); g.quadraticCurveTo(-70 + i * 27, -26, -66 + i * 24, -44); g.stroke(); }
    },
  },
  5: {
    back: (g) => { pipe(g, [54, -10, 80, -10, 80, -122, 70, -122], '#6fa4dc', 10); path(g, 'M46-134 76-138V-108L46-112Z', '#4a8fe0'); bags(g, 96, 44); },
    front: (g) => { corners(g, -55, -36, 110, 70); corners(g, -40, -20, 80, 30, 1.6); vent(g, -56, 17, 26, 3); warn(g, -12, 28, 0.75); meter(g, 14, 28, 8); plate(g, -20, -40, 40); glint(g, -40, -22, 18, 34); line(g, [-60, -48, 60, -48], '#33405e', 3); for (const x of [-46, 46]) { rr(g, x - 8, -48, 16, 8, 2, '#4a5672', 2); } },
  },
  6: {
    back: (g) => { pipe(g, [-58, -20, -82, -20, -82, -92, -40, -98], '#8fb2dc', 8); cyl(g, 84, 42, 30, 44, '#e8d2a4', '#fffdf3', 0.22); },
    front: (g) => { corners(g, -58, -50, 116, 84); corners(g, -43, -39, 86, 56, 1.6); seams(g, [-22, 22], 22, 36); vent(g, 34, 22, 22, 2); meter(g, 55, -66, 9, 1.4); plate(g, -20, -58, 40); rr(g, -14, 1, 28, 16, 4, '#33405e', 2); g.fillStyle = 'rgba(255,255,255,.4)'; g.fillRect(-60, -34, 3, 48); valve(g, -66, -56, 7); },
  },
  7: {
    back: (g) => { for (const s of [-1, 1]) { line(g, [s * 78, 42, s * 78, -122], INK, 13); line(g, [s * 78, 42, s * 78, -122], '#b9793a', 7); rr(g, s * 78 - 11, 34, 22, 12, 2, '#8d5a2a', 2.5); } line(g, [-88, -120, 88, -120], INK, 15); line(g, [-88, -120, 88, -120], '#cf9250', 9); line(g, [0, -118, 0, -92], INK, 6); line(g, [0, -118, 0, -92], '#d9c08a', 3); },
    front: (g) => { g.strokeStyle = 'rgba(42,33,64,.28)'; g.lineWidth = 2.2; for (let x = -62; x <= 62; x += 15) { g.beginPath(); g.moveTo(x, 0 + 9 * Math.sqrt(1 - (x / 72) ** 2)); g.lineTo(x + 4, 30 + 14 * Math.sqrt(1 - (x / 72) ** 2)); g.stroke(); } for (let i = 0; i < 16; i++) { g.fillStyle = i % 2 ? 'rgba(255,255,255,.3)' : 'rgba(42,33,64,.18)'; g.beginPath(); g.ellipse(-60 + ((i * 41) % 120), 4 + ((i * 17) % 30), 3.4, 1.8, 0, 0, TAU); g.fill(); } bags(g, -58, 48, '#f3e3c0'); bags(g, 60, 48, '#f3e3c0'); },
  },
  8: {
    back: (g) => { pipe(g, [-74, -126, 74, -126], '#8fb2dc', 8); pipe(g, [0, -126, 0, -152, 30, -152], '#8fb2dc', 7); },
    front: (g) => {
      for (const x of [-44, 44]) { g.strokeStyle = 'rgba(42,33,64,.3)'; g.lineWidth = 2; for (const y of [-84, -46]) { g.beginPath(); g.ellipse(x, y, 35, 9, 0, 0, Math.PI); g.stroke(); } for (const y of [-80, -42]) bolts(g, [x - 26, y + 5, x - 12, y + 7, x + 12, y + 7, x + 26, y + 5], 1.7); g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(x - 27, -92, 5, 56); line(g, [x - 24, 14, x + 24, 34], INK, 6); line(g, [x - 24, 14, x + 24, 34], '#b9c6da', 2.6); el(g, x, -124, 6, 5, '#ffd257', 2.2); rr(g, x - 8, 8, 16, 12, 2, '#4a5672', 2.4); }
      ladder(g, -88, -98, 44); warn(g, 0, 20, 0.95); rr(g, -14, 34, 28, 11, 2, '#f0a92b', 2); valve(g, 44, 26, 6);
    },
  },
  9: { back: (g) => { pipe(g, [54, -60, 84, -60, 84, 34], '#d9874a', 9); pipe(g, [-54, -70, -82, -70, -82, 34], '#d9874a', 9); }, front: (g) => { corners(g, -61, -6, 122, 40); g.strokeStyle = 'rgba(42,33,64,.25)'; g.lineWidth = 2; for (const y of [-68, -30]) { g.beginPath(); g.ellipse(0, y, 57, 9.6, 0, 0, Math.PI); g.stroke(); } g.fillStyle = 'rgba(255,255,255,.55)'; g.fillRect(-46, -72, 6, 46); bolts(g, [-40, -23, -22, -19, 22, -19, 40, -23], 1.8); valve(g, 82, -14, 8); warn(g, 50, 12, 0.75); for (let i = 0; i < 4; i++) line(g, [-29 + i * 19, 0, -29 + i * 19, 24], '#1f1420', 2.4); plate(g, -62, 8, 20); } },
  10: { back: (g) => { pipe(g, [60, -80, 84, -80, 84, 30], '#6fa4dc', 8); }, front: (g) => { corners(g, -60, -38, 120, 72); vent(g, -60, 17, 24, 3); meter(g, 20, -52, 7); warn(g, -52, -8, 0.7); corners(g, 15, -93, 40, 44, 1.6); line(g, [-60, -18, -60, 14], 'rgba(255,255,255,.45)', 3); for (let x = -46; x <= 46; x += 13) el(g, x, -27, 2.6, 2.6, '#4a5672', 0); plate(g, -48, -46, 30); } },
  11: { back: (g) => { for (let i = 0; i < 3; i++) el(g, -86 + i * 15, 38 - (i % 2) * 13, 9, 9, '#4a5672', 2.5); }, front: (g) => { g.strokeStyle = 'rgba(80,45,20,.4)'; g.lineWidth = 2; for (const y of [16, 27]) { g.beginPath(); g.moveTo(-68, y); g.lineTo(68, y); g.stroke(); } bolts(g, [-64, 12, 64, 12, -64, 36, 64, 36, 0, 12, 0, 36]); star(g, 0, 24, 9, '#ffd257', 2); warn(g, 66, -2, 0.7); } },
  12: { back: (g) => { rr(g, 22, -196, 26, 60, 3, across(g, 22, 48, '#b9c6da')); rr(g, 17, -198, 36, 9, 3, '#8d98ae', 2.5); cyl(g, 88, 42, 28, 46, '#e0523a', '#ffb0a0', 0.2); rr(g, 78, 12, 20, 13, 2, '#fff', 1.8); }, front: (g) => { corners(g, -63, -6, 126, 38); seams(g, [-28, 56], -6, 38); for (let x = -54; x < 60; x += 12) line(g, [x, -138, x * 0.72, -114], 'rgba(42,33,64,.25)', 2); vent(g, 34, 5, 24, 3); warn(g, -46, 30, 0.6); line(g, [-56, -58, 56, -58], '#fff', 2); } },
  13: { back: (g) => { pipe(g, [-62, -8, -86, -8, -86, -110, -62, -134], '#ffffff', 9); cyl(g, 86, 42, 32, 60, '#dfe8f5', '#fff', 0.22); rr(g, 74, 2, 24, 14, 2, '#3f8be0', 1.8); }, front: (g) => { corners(g, -61, 0, 122, 34); corners(g, -56, -140, 112, 12, 1.7); vent(g, -60, 10, 24, 4); meter(g, 46, 18, 9); for (const x of [-46, 46]) for (let y = -112; y < -24; y += 14) line(g, [x - 5, y, x + 5, y - 5], 'rgba(42,33,64,.3)', 2); plate(g, -20, -138, 40); } },
  14: { back: (g) => { bags(g, 92, 44); bags(g, -92, 44, '#d9b27c'); }, front: (g) => { g.strokeStyle = 'rgba(120,70,30,.5)'; g.lineWidth = 2.4; for (let i = 0; i <= 8; i++) { const a = Math.PI + (i * Math.PI) / 8; g.beginPath(); g.moveTo(Math.cos(a) * 47, -15 + Math.sin(a) * 34); g.lineTo(Math.cos(a) * 58, -15 + Math.sin(a) * 44); g.stroke(); } g.beginPath(); g.ellipse(0, -15, 58, 44, 0, Math.PI, 0); g.strokeStyle = 'rgba(120,70,30,.4)'; g.stroke(); meter(g, 0, -84, 11, 1.4); for (let y = -122; y < -92; y += 9) line(g, [36, y, 54, y], '#8f3f28', 1.8); rr(g, 30, -132, 30, 7, 2, '#8f3f28', 2.4); rr(g, 56, -20, 6, 30, 2, '#8d98ae', 2); rr(g, -62, -20, 6, 30, 2, '#8d98ae', 2); } },
  15: {
    back: (g) => { pipe(g, [-60, -92, -88, -92, -88, 40], '#6fa4dc', 7); pipe(g, [60, -92, 88, -92, 88, 40], '#6fa4dc', 7); line(g, [24, -130, 24, -158], INK, 6); line(g, [24, -130, 24, -158], '#b9c6da', 2.6); el(g, 24, -160, 6, 6, '#ff5566', 2.4); },
    front: (g) => {
      // Lens ring, side screens, panel seams and warning stripes along the inside of the arch
      corners(g, -70, -98, 140, 128); seams(g, [-61, 61], -98, -44); vent(g, -72, 14, 22, 4); vent(g, 50, 14, 22, 4);
      for (const s of [-1, 1]) { rr(g, s * 61 - 11, -74, 22, 24, 4, DARK, 2.4); for (let i = 0; i < 4; i++) { g.fillStyle = ['#6ff0b0', '#ffd22e', '#6fc8f2', '#ff8a7a'][i]; g.fillRect(s * 61 - 8 + i * 4.2, -54 - 5 - ((i * 7) % 11), 3, 5 + ((i * 7) % 11)); } glint(g, s * 61 - 7, -38, 8, 44); }
      g.save(); g.clip(new Path2D('M-44 46V-54Q-44-72-28-72H28Q44-72 44-54V46H37V-52Q37-65 26-65H-26Q-37-65-37-52V46Z')); for (let y = -80; y < 60; y += 14) poly(g, [-50, y, 50, y - 40, 50, y - 33, -50, y + 7], '#ffd22e', 0); g.restore();
      plate(g, -56, -90, 30); plate(g, 26, -90, 30); bolts(g, [-30, -127, 30, -127, -30, -111, 30, -111], 1.6);
    },
  },
  16: { back: (g) => { pipe(g, [38, -132, 38, -158, -10, -158], '#8d98ae', 8); }, front: (g) => { corners(g, -63, 4, 126, 30); vent(g, -58, 12, 26, 3); meter(g, 0, 20, 10, 1.1); for (const [x, c] of [[24, '#e0402f'], [36, '#ffb21e'], [48, '#3f9d55']] as const) el(g, x, 19, 4.6, 4.6, c, 2); warn(g, -22, 21, 0.65); for (const x of [-52, 52]) bolts(g, [x, -38, x, -4], 2); } },
  17: { back: (g) => { pipe(g, [-36, -108, -36, -130, 20, -130, 20, -62], '#8fd0c2', 7); }, front: (g) => { corners(g, -61, -58, 122, 92); corners(g, -46, -48, 92, 54, 1.6); vent(g, -58, 18, 26, 3); warn(g, -18, 27, 0.7); meter(g, -36, -92, 9); plate(g, 48, -66, 28); glint(g, -40, -43, 20, 44); for (let i = 0; i < 3; i++) { g.fillStyle = 'rgba(20,60,70,.6)'; g.fillRect(55, -95 + i * 5, 20 - i * 5, 2); } } },
  18: { back: (g) => { rr(g, -84, -74, 8, 116, 2, '#ffd257', 2.4); rr(g, 76, -74, 8, 116, 2, '#ffd257', 2.4); for (let y = -66; y < 40; y += 16) { line(g, [-83, y + 5, -77, y], INK, 3); line(g, [77, y + 5, 83, y], INK, 3); } }, front: (g) => { corners(g, -80, 33, 160, 7, 1.7); el(g, 48, 26, 18, 5, '#5d6b88', 2); gear(g, 74, 22, 8, '#ffd257'); for (let i = 0; i < 3; i++) { const x = -52 + (i % 2) * 42, y = 8 - Math.floor(i / 2) * 32; line(g, [x - 17, y - 16, x + 17, y - 16], '#8d5a2a', 1.8); star(g, x, y - 8, 4.5, '#fff3d6', 0); } } },
};
const DARK = '#46536e';

/** Things along the back wall and on the floor of a hall. Drawn once with the ground. `kind` is 0 mill and kitchen, 1 dairy and bakery, 2 packing. */
export function wallDetail(g: G, w: number, top: number, base: number, kind: number, trim: string, seen: (x: number) => boolean): void {
  const pipes = ['#d9874a', '#7ec3e8', '#e8703a'][kind];
  // Panel seams and a painted stripe
  g.strokeStyle = 'rgba(42,33,64,.1)'; g.lineWidth = 2.5; g.beginPath(); for (let x = 67; x < w; x += 67) if (seen(x)) { g.moveTo(x, top + 20); g.lineTo(x, base - 38); } g.stroke();
  g.fillStyle = shade(trim, 0.35); g.fillRect(2, base - 46, w - 4, 7);
  g.fillStyle = 'rgba(42,33,64,.12)'; for (let x = 20; x < w; x += 40) if (seen(x)) g.fillRect(x, base - 33, 2.5, 30);
  // One long pipe under the roof with clamps and valves
  for (let x = 24; x < w - 24; x += 200) if (seen(x) || seen(x + 200)) { const to = Math.min(w - 24, x + 200); pipe(g, [x, top + 25, to, top + 25], pipes, 7); rr(g, x + 60, top + 18, 9, 15, 2, '#8d98ae', 2); if ((x / 200) % 3 < 1) valve(g, x + 130, top + 25, 7); }
  // Between the windows: a clock, a fire extinguisher, a notice, a switch box, a tool board
  for (let i = 0, x = 84; x < w - 60; x += 335, i++) {
    if (!seen(x)) continue;
    g.save(); g.translate(x, 0);
    if (i % 4 === 0) { el(g, 0, base - 102, 17, 17, '#fff', 3); for (let k = 0; k < 12; k++) { const a = (k * TAU) / 12; g.fillStyle = INK; g.fillRect(Math.cos(a) * 13 - 1, base - 102 + Math.sin(a) * 13 - 1, 2, 2); } line(g, [0, base - 102, 0, base - 112], INK, 2.4); line(g, [0, base - 102, 8, base - 98], INK, 2.4); }
    else if (i % 4 === 1) { rr(g, -9, base - 98, 18, 42, 7, across(g, -9, 9, '#e0402f'), 2.6); rr(g, -4, base - 107, 8, 10, 2, '#33405e', 2.2); path(g, `M4 ${base - 102}q14 4 11 22`, 'transparent', 2.6); g.fillStyle = '#fff'; g.fillRect(-6, base - 82, 12, 12); }
    else if (i % 4 === 2) { rr(g, -22, base - 122, 44, 52, 3, '#fffdf4', 2.6); rr(g, -22, base - 122, 44, 13, 3, trim, 2.2); for (let k = 0; k < 4; k++) { g.fillStyle = 'rgba(42,33,64,.4)'; g.fillRect(-15, base - 101 + k * 7, 30 - (k % 2) * 9, 2.6); } el(g, 0, base - 124, 3, 3, '#e0402f', 1.6); }
    else { rr(g, -20, base - 118, 40, 54, 4, '#8d98ae', 2.6); rr(g, -15, base - 113, 30, 44, 2, '#b9c4d6', 1.8); warn(g, 0, base - 99, 0.8); for (const k of [-7, 0, 7]) rr(g, k - 2, base - 84, 4, 9, 1, k ? '#4cc22f' : '#e0402f', 1.2); }
    g.restore();
  }
}
/** Worn yellow lines, drains and small stains, so the floor is not one flat colour. */
export function floorDetail(g: G, w: number, base: number, end: number, seen: (x: number) => boolean): void {
  g.setLineDash([26, 14]); line(g, [30, end - 12, w - 30, end - 12], '#f0b52e', 5); g.setLineDash([]);
  for (let x = 160, i = 0; x < w - 80; x += 345, i++) {
    if (!seen(x)) continue;
    const y = base + 34;
    rr(g, x - 22, y, 44, 15, 3, '#8d98ae', 2.4); for (let k = -15; k <= 15; k += 7.5) line(g, [x + k, y + 3.5, x + k, y + 11.5], '#46536e', 2.2);
    g.fillStyle = 'rgba(60,50,80,.06)'; for (let k = 0; k < 4; k++) { g.beginPath(); g.ellipse(x + 80 + k * 47, y + 20 + ((k * 31 + i * 17) % 60), 22 - k * 2, 7, 0, 0, TAU); g.fill(); }
  }
}
/** Rivets, a gutter and a small skylight row on the roof. */
export function roofDetail(g: G, w: number, top: number, roof: string, seen: (x: number) => boolean): void {
  for (let x = 110; x < w - 60; x += 167) if (seen(x)) { path(g, `M${x - 26} ${top - 8}L${x - 21} ${top - 34}H${x + 21}L${x + 26} ${top - 8}Z`, down(g, top - 34, top - 8, '#e2f6ff', '#8fd4ff'), 2.6); line(g, [x, top - 33, x, top - 9], '#fff', 2.4); }
  g.fillStyle = shade(roof, -0.3); for (let x = 12; x < w; x += 24) if (seen(x)) { g.beginPath(); g.arc(x, top + 11.5, 2, 0, TAU); g.fill(); }
}
/** Stack of crates or barrels at the foot of a wall. */
export function stack(g: G, kind: number): void {
  if (kind === 0) { bags(g, -14, 0); bags(g, 14, 0); bags(g, 0, -20); }
  else if (kind === 1) { for (const x of [-15, 15]) { cyl(g, x, -2, 25, 34, '#dfe8f5', '#fff', 0.2); g.fillStyle = '#3f8be0'; g.fillRect(x - 11, -24, 22, 6); } }
  else { box(g, -14, 0, 28, 22, 6, '#c88a4a', '#e6b678', 3); box(g, 15, 0, 26, 20, 6, '#d9a05c', '#edc48a', 3); box(g, 0, -27, 27, 20, 6, '#c88a4a', '#e6b678', 3); }
}
