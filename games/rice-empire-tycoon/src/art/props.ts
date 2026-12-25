import { across, box, cyl, down, ear, el, INK, ink, line, path, pipe, rr, shade, star, TAU, words, type G } from './kit';
import { drawForm } from './products';

/** Trees, buildings, vehicles and people. (0,0) is the point where they touch the ground. */
export function tree(g: G, c = '#5cb83f', k = 1): void {
  g.save(); g.scale(k, k); el(g, 0, 0, 30, 9, 'rgba(30,50,40,.25)', 0); rr(g, -7, -30, 14, 32, 4, '#9a6234');
  el(g, -20, -42, 21, 19, shade(c, -0.12)); el(g, 20, -42, 21, 19, shade(c, -0.12)); el(g, 0, -60, 28, 27, c); el(g, -8, -70, 11, 7, shade(c, 0.4), 0); g.restore();
}
export function pine(g: G, snow: boolean): void { el(g, 0, 0, 26, 8, 'rgba(30,50,40,.25)', 0); rr(g, -6, -18, 12, 20, 3, '#8a5630'); for (const [y, w] of [[-14, 34], [-38, 27], [-60, 19]]) { path(g, `M${-w} ${y}L0 ${y - 38}L${w} ${y}Q0 ${y + 9} ${-w} ${y}Z`, '#3f8f5b'); if (snow) path(g, `M${-w * 0.6} ${y - 15}L0 ${y - 38}L${w * 0.6} ${y - 15}Q0 ${y - 8} ${-w * 0.6} ${y - 15}Z`, '#fff', 0); } }
export function palm(g: G): void { el(g, 0, 0, 24, 7, 'rgba(30,50,40,.25)', 0); pipe(g, [0, 0, 6, -34, 14, -66], '#b9854a', 9); for (const [x, y] of [[-32, 8], [-26, -20], [2, -30], [32, -18], [36, 10]]) path(g, `M14-66Q${14 + x * 0.5} ${-76 + y * 0.5} ${14 + x} ${-66 + y}Q${14 + x * 0.35} ${-60 + y * 0.3} 14-66Z`, '#4fb54a', 2.5); el(g, 12, -62, 5, 5, '#7a4c26', 2); }
export function dome(g: G): void { el(g, 0, 0, 36, 10, 'rgba(20,10,50,.35)', 0); for (const x of [-14, 0, 14]) ear(g, x, 0, 38, x / 30, '#9fe05a', 1.5); path(g, 'M-34 0Q-34-52 0-52T34 0Q0 12-34 0Z', 'rgba(170,240,255,.4)'); rr(g, -38, -4, 76, 12, 5, '#8f86c8'); line(g, [-20, -30, -10, -42], '#fff', 4); }

export function decor(g: G, id: string): void {
  switch (id) {
    case 'tree': tree(g); break;
    case 'cherry': tree(g, '#ff9fc4'); break;
    case 'flowers': rr(g, -34, -16, 68, 20, 5, '#a4682f'); for (let i = 0; i < 9; i++) { const x = -27 + i * 6.8, y = -18 - (i % 3) * 5; el(g, x, y + 3, 6, 5, '#4fae3c', 0); star(g, x, y, 7, ['#ff6b8b', '#ffd22e', '#fff', '#a77bf0'][i % 4], 1.5, 5, 0.6); } break;
    case 'bench': for (const x of [-24, 24]) rr(g, x - 4, -14, 8, 16, 2, '#5b6478', 2.5); rr(g, -34, -20, 68, 9, 3, '#c98a4c'); rr(g, -34, -38, 68, 11, 3, '#c98a4c'); break;
    case 'scarecrow': line(g, [0, 2, 0, -50], INK, 9); line(g, [0, 2, 0, -50], '#a4682f', 4); line(g, [-30, -42, 30, -42], INK, 9); line(g, [-30, -42, 30, -42], '#a4682f', 4); path(g, 'M-20-48H20L15-14H-15Z', '#4a8fe0'); el(g, 0, -60, 12, 12, '#f3d79c'); path(g, 'M-22-66Q0-60 22-66Q12-72 9-84H-9Q-12-72-22-66Z', '#e8b54a'); el(g, -4, -60, 1.6, 2, INK, 0); el(g, 4, -60, 1.6, 2, INK, 0); break;
    case 'lantern': rr(g, -17, -8, 34, 11, 3, '#a7b0c0'); rr(g, -7, -28, 14, 22, 2, '#a7b0c0'); rr(g, -15, -46, 30, 20, 3, '#bcc5d4'); rr(g, -8, -42, 16, 12, 2, '#ffe08a', 2); path(g, 'M-26-44Q0-52 26-44L8-62H-8Z', '#8d97aa'); break;
    case 'pond': el(g, 0, -12, 46, 22, '#9aa5b8'); el(g, 0, -12, 37, 16, '#4bb7e8', 2.5); path(g, 'M-20-14q8-7 15 0q-7 7-15 0l-6-4v8Z', '#ff7a3c', 2); path(g, 'M22-8q-8-6-14 0q6 6 14 0l5-4v8Z', '#fff', 2); el(g, 8, -20, 7, 4, '#5cc24a', 2); break;
    case 'statue': rr(g, -24, -14, 48, 17, 3, '#c9d3e2'); rr(g, -17, -26, 34, 14, 3, '#dfe6f1'); path(g, 'M-26-50H26Q24-26 0-26T-26-50Z', across(g, -26, 26, '#ffc832')); path(g, 'M-23-50Q-20-72 0-72T23-50Z', '#fff3b8'); break;
  }
}

export function truck(g: G, load: number, body = '#f5a623'): void {
  el(g, 0, 4, 78, 10, 'rgba(20,20,40,.3)', 0);
  rr(g, -74, -16, 120, 14, 3, '#4a5368'); rr(g, -76, -70, 90, 56, 5, '#fff'); g.fillStyle = body; g.fillRect(-74, -30, 86, 8);
  g.save(); g.translate(-31, -48); ear(g, -6, 13, 26, 0.4, '#f5b921', 1); ear(g, -3, 13, 22, -0.4, '#f5b921', 1); g.restore();
  path(g, 'M18-14V-62H46Q56-60 62-38L72-32V-14Z', body); path(g, 'M27-55H44Q51-52 54-38H27Z', '#bfe8ff', 2.5); rr(g, 66, -24, 9, 9, 2, '#fff6b0', 2);
  if (load) { g.save(); g.translate(-31, -88); g.scale(0.7, 0.7); drawForm(g, 'crate', 1); g.restore(); }
}
export function wheels(g: G, t: number, xs: readonly number[] = [-52, -20, 46]): void {
  for (const x of xs) { el(g, x, -4, 13, 13, '#333a4e'); g.save(); g.translate(x, -4); g.rotate(t); el(g, 0, 0, 6, 6, '#d5dbe6', 2); line(g, [-4, 0, 4, 0], INK, 2); g.restore(); }
}
/** Stage 1 adds lanterns and trees, 2 an upper floor, 3 golden trim and flags. */
export function restaurant(g: G, stage = 0): void {
  el(g, 0, 4, 150, 14, 'rgba(30,40,50,.25)', 0);
  const up = stage > 1 ? 74 : 0;
  if (up) {
    box(g, 0, -118, 224, 84, 16, '#ffe3bd', '#e4c79a'); for (const x of [-78, -26, 26, 78]) { rr(g, x - 17, -184, 34, 44, 4, '#8a4f2a'); rr(g, x - 11, -178, 22, 34, 2, '#ffe9a0', 2); }
    rr(g, -122, -136, 244, 10, 3, stage > 2 ? '#ffc832' : '#a4682f'); for (let i = 0; i < 9; i++) rr(g, -112 + i * 27, -150, 6, 16, 1, stage > 2 ? '#ffc832' : '#a4682f', 2);
  }
  if (stage > 2) for (const d of [-1, 1]) { line(g, [d * 104, -200, d * 104, -262], INK, 7); line(g, [d * 104, -200, d * 104, -262], '#ffc832', 3); path(g, `M${d * 104}-262l${d * 40} 12l${d * -40} 12Z`, '#e8503c'); }
  box(g, 0, 0, 262, 128, 24, '#fff1d8', '#e9d6b2'); rr(g, -112, -74, 74, 74, 4, '#8a4f2a'); rr(g, -104, -66, 27, 64, 3, '#bfe8ff', 2.5); rr(g, -73, -66, 27, 64, 3, '#bfe8ff', 2.5);
  rr(g, -18, -72, 126, 46, 5, '#8a4f2a'); rr(g, -11, -66, 53, 34, 3, '#bfe8ff', 2.5); rr(g, 47, -66, 54, 34, 3, '#bfe8ff', 2.5);
  for (const x of [14, 74]) { g.save(); g.translate(x, -45); g.scale(0.5, 0.5); drawForm(g, 'dish', x === 14 ? 19 : 16); g.restore(); }
  rr(g, -18, -22, 126, 18, 4, '#a4682f'); for (let i = 0; i < 10; i++) star(g, -10 + i * 12.5, -23, 6, ['#ff6b8b', '#ffd22e', '#fff'][i % 3], 1.5);
  for (let i = 0; i < 12; i++) path(g, `M${-138 + i * 23}-112h23v26q-11.5 13-23 0Z`, i % 2 ? '#fff' : '#e8402f', 2.5);
  if (stage) for (const x of [-126, 126]) { line(g, [x, -88, x, -72], INK, 3); el(g, x, -58, 13, 15, '#ff5a47'); rr(g, x - 7, -74, 14, 5, 1, '#ffc832', 2); rr(g, x - 7, -47, 14, 5, 1, '#ffc832', 2); }
  g.save(); g.translate(0, -up);
  rr(g, -86, -164, 172, 42, 9, stage > 2 ? '#e09a12' : '#c23b2b'); rr(g, -79, -158, 158, 30, 6, '#e8503c', 0); words(g, 'RICE HOUSE', 0, -142, 25, '#fff');
  g.save(); g.translate(0, -196); g.scale(1.45, 1.45); drawForm(g, 'dish', 1); g.restore();
  g.restore();
}
export function tractorShed(g: G): void { box(g, 0, 0, 110, 60, 8, '#c94a3a'); path(g, 'M-66-54 0-98 66-54Z', '#8a5630'); rr(g, -30, -40, 60, 40, 3, '#fff2d8'); line(g, [-28, -38, 28, -2], '#c94a3a', 5); line(g, [28, -38, -28, -2], '#c94a3a', 5); }
export function windmill(g: G): void { path(g, 'M-34 0-20-110H20L34 0Z', across(g, -34, 34, '#f4e6cc')); path(g, 'M-26-108Q0-150 26-108Z', '#d9534a'); rr(g, -11, -34, 22, 34, 3, '#8a5426'); rr(g, -8, -78, 16, 18, 3, '#7ec3e8', 2.5); }
export function sails(g: G, a: number, r = 78): void { g.save(); g.rotate(a); for (let i = 0; i < 4; i++) { g.rotate(TAU / 4); line(g, [0, 0, 0, -r], INK, 8); line(g, [0, 0, 0, -r], '#a4682f', 4); rr(g, 3, -r, 17, r - 18, 2, '#fff3d8', 2.5); for (let k = 1; k < 4; k++) line(g, [4, -r + k * (r - 18) / 4, 19, -r + k * (r - 18) / 4], '#c9a873', 2); } el(g, 0, 0, 7, 7, '#ffd257'); g.restore(); }

const SKIN = ['#ffd2a8', '#e8b07e', '#b97a4c', '#f6c79a', '#8d5a38', '#ffdcb8'];
const SHIRT = ['#e8503c', '#4a8fe0', '#5fb84a', '#a663e0', '#f5a623', '#2fb0a6'];
const HAIR = ['#4a2c1c', '#26202e', '#8a5426', '#d99a3c', '#2b2140', '#b84a2c'];
/** A walking person about 52 tall. `step` moves the legs. */
export function person(g: G, look: number, step: number, hat: 'none' | 'straw' | 'hard' | 'waiter' | 'cook' = 'none', holding = 0, sit = false): void {
  const more = Math.floor(look / 6), staff = hat === 'waiter' || hat === 'cook', hair = HAIR[(look + more * 2) % 6], long = hat === 'none' && more % 2 === 1;
  const l = Math.sin(step) * 5;
  if (sit) for (const [w, c] of [[9, INK], [5, '#3a5a9c']] as const) line(g, [-1, -13, 11, -12, 11, -2], c, w);
  else el(g, 0, 1, 13, 4, 'rgba(30,40,50,.25)', 0);
  if (!sit) line(g, [-4, -14, -4 + l, -1], INK, 9); if (!sit) { line(g, [4, -14, 4 - l, -1], INK, 9); line(g, [-4, -14, -4 + l, -2], staff ? '#3b3350' : '#3a5a9c', 5); line(g, [4, -14, 4 - l, -2], staff ? '#3b3350' : '#3a5a9c', 5); }
  if (long) rr(g, -12, -50, 24, 25, 8, hair, 2.5);
  rr(g, -10, -33, 20, 21, 7, hat === 'hard' ? '#ff8a2c' : staff ? '#fff' : SHIRT[(look + more) % 6], 2.5);
  if (hat === 'waiter') { rr(g, -9, -30, 6, 17, 2, '#3b3350', 0); rr(g, 3, -30, 6, 17, 2, '#3b3350', 0); path(g, 'M-5-32 0-29 5-32V-26L0-29-5-26Z', '#e8503c', 1.5); }
  if (hat === 'hard') line(g, [-8, -21, 8, -21], '#fff27a', 3);
  line(g, [-9, -28, -13, -18 - l * 0.5], INK, 7); line(g, [9, -28, 13, -18 + l * 0.5], INK, 7); line(g, [-9, -28, -13, -18 - l * 0.5], SKIN[look % 6], 3.5); line(g, [9, -28, 13, -18 + l * 0.5], SKIN[look % 6], 3.5);
  el(g, 0, -42, 11, 11, SKIN[look % 6], 2.5);
  if (hat === 'none') path(g, 'M-12-42Q-13-56 0-56T12-42Q6-50-1-49T-12-42Z', hair, 2.5);
  else if (hat === 'waiter') path(g, 'M-12-42Q-13-56 0-56T12-42Q6-50-1-49T-12-42Z', HAIR[look % 6], 2.5);
  else if (hat === 'cook') { path(g, 'M-10-50Q-18-68-6-67Q0-74 6-67Q18-68 10-50Z', '#fff', 2.5); }
  else if (hat === 'straw') { el(g, 0, -48, 19, 5, '#efc25a', 2.5); path(g, 'M-10-49Q-9-60 0-60T10-49Z', '#f7d57c', 2.5); }
  else { path(g, 'M-12-45Q-12-57 0-57T12-45Z', '#ffd22e', 2.5); line(g, [-14, -45, 14, -45], INK, 4); }
  el(g, -4, -41, 1.5, 2, INK, 0); el(g, 4, -41, 1.5, 2, INK, 0);
  if (holding) { g.save(); g.translate(0, -22); g.scale(0.42, 0.42); drawForm(g, 'bag', holding); g.restore(); }
}
/** Chairs, then the table with its parasol. Guests are drawn in between. */
export function chairs(g: G): void { el(g, 0, 20, 62, 15, 'rgba(60,40,40,.18)', 0); for (const s of [-1, 1]) { rr(g, s * 47 - 13, 4, 26, 16, 4, '#b9793a'); rr(g, s * 58 - 4, -20, 8, 28, 3, '#b9793a'); } }
export function parasolTable(g: G, color: string): void {
  rr(g, -5, -4, 10, 26, 2, '#8d5a2a'); el(g, 0, -5, 33, 13, '#e6b678'); el(g, 0, -8, 28, 9, '#fff3d6', 2);
  line(g, [0, -10, 0, -76], INK, 7); line(g, [0, -10, 0, -76], '#d8dfea', 3); path(g, 'M-50-66Q-40-108 0-110T50-66Q25-76 0-66T-50-66Z', color); path(g, 'M-17-68Q-14-104 0-110T17-68Q8-72 0-66T-17-68Z', '#fff3d6', 2); el(g, 0, -112, 4, 4, '#ffd22e', 2);
}
/** The hatch where dishes wait for a waiter. */
export function counter(g: G): void { box(g, 0, 0, 72, 34, 12, '#e8503c', '#ffe3bd'); for (const x of [-22, 0, 22]) rr(g, x - 5, -26, 10, 22, 2, '#fff3d6', 2); }
/** A guest's mood on the way out. */
export function mood(g: G, happy: boolean): void { el(g, 0, 0, 15, 15, happy ? '#ffd83a' : '#ff9a7a'); el(g, -5, -3, 2, 3, INK, 0); el(g, 5, -3, 2, 3, INK, 0); g.beginPath(); if (happy) g.arc(0, 1, 7, 0.3, Math.PI - 0.3); else g.arc(0, 10, 6, Math.PI + 0.4, -0.4); g.strokeStyle = INK; g.lineWidth = 2.5; g.stroke(); }
export function sparrow(g: G, t: number): void {
  const f = Math.sin(t * 14) * 14; path(g, 'M-26-8-12 0Q-13 18 6 18Q24 17 24-5Q22-17 10-16Q0-15-3-3Z', '#b07a48'); path(g, 'M-3 12Q12 17 19 1Q8-2 0 3Z', '#f8e6c6', 0); path(g, `M-8 0Q-14 ${-14 - f} 6 ${-18 - f}Q14-6 8 3Z`, '#7d4f2c', 2.5); path(g, 'M22-7 31-2 21 2Z', '#f2a32c', 2); el(g, 14, -7, 2.4, 2.4, INK, 0);
}
export function balloon(g: G): void {
  path(g, 'M0-104Q46-104 46-60Q44-30 14-8H-14Q-44-30-46-60Q-46-104 0-104Z', '#ef4a3c'); path(g, 'M0-104Q24-90 22-56Q18-26 7-8H-7Q-18-26-22-56Q-24-90 0-104Z', '#ffd22e'); path(g, 'M0-104Q8-84 8-56T3-8H-3Q-8-30-8-56T0-104Z', '#fff', 2);
  line(g, [-12, -8, -11, 14], INK, 2.5); line(g, [12, -8, 11, 14], INK, 2.5); g.save(); g.translate(0, 24); g.scale(0.62, 0.62); drawForm(g, 'crate', 1); g.restore(); star(g, 0, 28, 9, '#ffcf33', 2);
}

/** The farmer from the title screen, about 420 tall, standing on (0,0). `t` moves the arm, hat and blink. */
export function farmer(g: G, t: number): void {
  const b = Math.sin(t * 2) * 3, blink = t % 3.7 < 0.13, skin = '#ffcf9f', w = 5;
  // Legs and dungarees
  rr(g, -66, -104, 60, 108, 14, across(g, -66, -6, '#2f6fd6'), w); rr(g, 6, -104, 60, 108, 14, across(g, 6, 66, '#2f6fd6'), w);
  g.save(); g.translate(0, b * 0.5);
  // Back arm with thumbs up
  g.save(); g.translate(-68, -196); g.rotate(Math.sin(t * 2.4) * 0.05);
  path(g, 'M16-24Q-28-20-46 20Q-52 42-34 46Q-10 46 18 20Z', '#e33d33', w); path(g, 'M-52 36Q-62-4-44-18L-22-12Q-16 16-28 44Z', skin, w);
  path(g, 'M-58-18Q-66-44-52-50L-46-54Q-44-82-32-84Q-20-84-24-56Q-12-56-12-46Q-10-24-20-14Q-40-4-58-18Z', skin, w); for (const y of [-42, -31, -20]) line(g, [-30, y, -14, y], '#d9925c', 3.5); g.restore();
  path(g, 'M-70-216Q-60-236-30-238H30Q60-236 70-216L66-92H-66Z', across(g, -70, 70, '#e33d33'), w); g.strokeStyle = 'rgba(130,20,30,.35)'; g.lineWidth = 5; for (let i = -2; i < 3; i++) { g.beginPath(); g.moveTo(i * 26, -234); g.lineTo(i * 26, -150); g.stroke(); } for (const y of [-216, -190]) { g.beginPath(); g.moveTo(-64, y); g.lineTo(64, y); g.stroke(); }
  path(g, 'M-46-186H46V-150H68V-84H-68V-150H-46Z', across(g, -68, 68, '#3b7fe6'), w); rr(g, -24, -160, 48, 36, 7, '#2f6fd6', 4);
  for (const s of [-1, 1]) { path(g, `M${s * 52}-234L${s * 34}-182L${s * 48}-180L${s * 64}-226Z`, '#3b7fe6', 4); el(g, s * 40, -180, 8, 8, '#ffcf33', 3.5); }
  // Bundle of rice
  g.save(); g.translate(64, -118); g.rotate(0.22 + Math.sin(t * 1.4) * 0.03); for (let i = 0; i < 9; i++) line(g, [(i - 4) * 3, 60, (i - 4) * 5, 0, (i - 4) * 9, -58], INK, 9); for (let i = 0; i < 9; i++) line(g, [(i - 4) * 3, 60, (i - 4) * 5, 0, (i - 4) * 9, -58], i % 2 ? '#6cc23c' : '#4c9f2e', 5); for (let i = 0; i < 8; i++) ear(g, (i - 3.5) * 9, -30, 104 - Math.abs(i - 3.5) * 9, (i - 3.5) * 0.2 + 0.06, '#ffcf33', 2.5); g.restore();
  path(g, 'M58-228Q100-206 104-150Q104-128 84-126L52-134L56-160Z', '#e33d33', w); path(g, 'M42-146Q34-122 48-108Q72-98 92-112Q104-132 86-144Q62-156 42-146Z', skin, w); for (const y of [-134, -123]) line(g, [52, y, 72, y + 2], '#d9925c', 3.5);
  // Head
  rr(g, -20, -258, 40, 30, 8, '#f0b782', w); path(g, 'M-40-240 0-214 40-240 30-226 0-204-30-226Z', '#f0544a', w);
  for (const s of [-1, 1]) { el(g, s * 72, -304, 15, 18, skin, w); el(g, s * 72, -303, 6, 9, '#ef9f78', 0); }
  path(g, 'M-70-322Q-72-246 0-244T70-322Q66-372 0-372T-70-322Z', skin, w);
  path(g, 'M-74-306Q-80-376 0-380T74-306Q66-330 56-342Q44-320 28-344Q14-322-6-344Q-24-320-40-342Q-60-330-74-306Z', '#4a2a1c', w);
  if (blink) for (const s of [-1, 1]) line(g, [s * 27 - 11, -300, s * 27 + 11, -300], INK, 5);
  else for (const s of [-1, 1]) { el(g, s * 27, -302, 12, 17, '#fff', 4); el(g, s * 27 + 1, -300, 8, 12, '#3a2118', 0); el(g, s * 27 + 4, -306, 3.6, 4.5, '#fff', 0); }
  for (const s of [-1, 1]) { line(g, [s * 14, -330, s * 27, -335, s * 40, -329], '#4a2a1c', 8); el(g, s * 46, -278, 11, 7, 'rgba(255,120,100,.45)', 0); }
  line(g, [-4, -286, 3, -283, 5, -288], '#d9875a', 4); path(g, 'M-24-274Q0-267 24-274Q20-250 0-250T-24-274Z', '#8a2430', 4.5); path(g, 'M-20-272Q0-266 20-272L18-266Q0-261-18-266Z', '#fff', 0); el(g, 0, -255, 10, 4, '#f27a72', 0);
  // Straw hat
  g.save(); g.translate(0, -352); g.rotate(-0.05 + Math.sin(t * 2) * 0.01); path(g, 'M-132 6Q-128-22-60-26H60Q128-22 132 6Q70 26 0 24T-132 6Z', down(g, -26, 26, '#f8d57e', '#dfa545'), w); path(g, 'M-68-16Q-66-82 0-84T68-16Q0 6-68-16Z', down(g, -84, 0, '#fce39c', '#eebb58'), w); path(g, 'M-69-24Q0-2 69-24L68-10Q0 12-68-10Z', '#d8432f', 4); g.strokeStyle = 'rgba(170,110,30,.4)'; g.lineWidth = 3; for (const r of [96, 112]) { g.beginPath(); g.ellipse(0, 0, r, 14, 0, 0.35, Math.PI - 0.35); g.stroke(); } for (const y of [-40, -58]) { g.beginPath(); g.ellipse(0, y, 60 + (y + 40) * 0.5, 12, 0, 0.3, Math.PI - 0.3); g.stroke(); } g.restore();
  g.restore();
}
export const siloTall = (g: G, h: number, w = 78): void => { cyl(g, 0, 0, w, h, '#bccadf'); path(g, `M${-w / 2 - 3} ${-h}Q0 ${-h - 48} ${w / 2 + 3} ${-h}Q0 ${-h + 16} ${-w / 2 - 3} ${-h}Z`, '#d9483a'); for (let y = 28; y < h - 10; y += 36) { g.beginPath(); g.ellipse(0, -y, w / 2, w * 0.13, 0, 0, Math.PI); ink(g, 2.5, '#7d8dab'); } };
