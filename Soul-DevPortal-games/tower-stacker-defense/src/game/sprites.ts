// Detailed character sprites drawn with canvas paths.
// Every sprite is drawn with its feet at (0,0), facing +x. The caller flips with scale(dir, 1).
import { mix, rgba, shade } from './colors';
import type { Enemy, Hero, Soldier } from './engine';
import { boundsOf, cached } from './cache';

type Ctx = CanvasRenderingContext2D;
const OUT = 'rgba(18,10,6,0.6)';
const TAU = Math.PI * 2;

/** Colour filter for hit-flash / frozen states. */
type Tint = (c: string) => string;
const noTint: Tint = (c) => c;

// Two-segment limb. Angles are measured from straight down; positive swings toward +x.
function limb(ctx: Ctx, x: number, y: number, a1: number, l1: number, a2: number, l2: number, w: number, col: string, w2 = w) {
  const kx = x + Math.sin(a1) * l1;
  const ky = y + Math.cos(a1) * l1;
  const fx = kx + Math.sin(a2) * l2;
  const fy = ky + Math.cos(a2) * l2;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = OUT;
  ctx.lineWidth = w + 2;
  ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(kx, ky); ctx.stroke();
  ctx.lineWidth = w2 + 2;
  ctx.beginPath(); ctx.moveTo(kx, ky); ctx.lineTo(fx, fy); ctx.stroke();
  ctx.strokeStyle = col;
  ctx.lineWidth = w;
  ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(kx, ky); ctx.stroke();
  ctx.lineWidth = w2;
  ctx.beginPath(); ctx.moveTo(kx, ky); ctx.lineTo(fx, fy); ctx.stroke();
  // soft highlight along the upper segment
  ctx.strokeStyle = 'rgba(255,255,255,0.16)';
  ctx.lineWidth = Math.max(1, w * 0.3);
  ctx.beginPath(); ctx.moveTo(x - w * 0.15, y); ctx.lineTo(kx - w * 0.15, ky); ctx.stroke();
  return { kx, ky, fx, fy };
}

function ball(ctx: Ctx, x: number, y: number, r: number, col: string, outline = true) {
  const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r);
  g.addColorStop(0, shade(col, 0.28));
  g.addColorStop(0.6, col);
  g.addColorStop(1, shade(col, -0.35));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fill();
  if (outline) { ctx.strokeStyle = OUT; ctx.lineWidth = 1.2; ctx.stroke(); }
}

function boot(ctx: Ctx, x: number, y: number, s: number, col: string) {
  ctx.fillStyle = col;
  ctx.strokeStyle = OUT;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.ellipse(x + s * 0.12, y - s * 0.04, s * 0.2, s * 0.1, 0, 0, TAU);
  ctx.fill();
  ctx.stroke();
}

function eye(ctx: Ctx, x: number, y: number, r: number, iris: string, slit = false) {
  ctx.fillStyle = slit ? '#f4e04a' : '#f4f0e0';
  ctx.beginPath();
  ctx.ellipse(x, y, r, r * 0.8, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = iris;
  ctx.beginPath();
  if (slit) ctx.ellipse(x + r * 0.2, y, r * 0.22, r * 0.7, 0, 0, TAU);
  else ctx.arc(x + r * 0.25, y, r * 0.5, 0, TAU);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.beginPath();
  ctx.arc(x + r * 0.05, y - r * 0.3, r * 0.2, 0, TAU);
  ctx.fill();
}

// ---------------- humanoid rig ----------------
interface Look {
  skin: string;
  top: string; // shirt / armour colour
  pants: string;
  boots: string;
  bulk: number; // width multiplier
  tall: number; // height multiplier
  lean: number; // forward lean (radians)
  head: (ctx: Ctx, r: number, tint: Tint, t: number) => void; // origin = head centre
  torso?: (ctx: Ctx, w: number, h: number, tint: Tint) => void; // origin = torso centre
  back?: (ctx: Ctx, w: number, h: number, tint: Tint, t: number) => void; // origin = shoulders
  weapon?: (ctx: Ctx, s: number, tint: Tint, t: number) => void; // drawn in the hand frame, +y along the grip
  offhand?: (ctx: Ctx, s: number, tint: Tint) => void; // drawn at the back hand
  pose?: 'melee' | 'bow' | 'carry' | 'cast';
  float?: boolean;
}

interface PoseIn {
  s: number; phase: number; moving: boolean; attack: number; tint: Tint; t: number;
  // optional hand-authored overrides (used by the Champion's animation system)
  arm?: [number, number]; // front arm: upper, lower angle (0 = down, PI/2 = forward, PI = up)
  backArm?: [number, number];
  blade?: number; // absolute weapon angle
  lean?: number; // extra body lean
  legs?: [number, number, number]; // front hip, back hip angle, knee bend (feet stay on the ground)
}

function humanoid(ctx: Ctx, L: Look, p: PoseIn) {
  const { s, tint, t } = p;
  const seg = s * 0.52 * L.tall;
  const torsoH = s * 0.95 * L.tall;
  const torsoW = s * 0.62 * L.bulk;
  const headR = s * 0.4 * (L.bulk > 1.3 ? 1.1 : 1);
  const ph = p.phase;
  const stride = p.moving ? 0.55 : 0.02;
  // idle: visible breathing, offset per character so a group doesn't move in lockstep
  const bob = p.moving ? Math.abs(Math.sin(ph)) * s * 0.07 : Math.sin(t * 2.6 + ph * 0.13) * s * 0.06;
  const floatY = L.float ? Math.sin(t * 2) * 4 - 10 : 0;
  let hipY = -seg * 2 + bob * -1 + floatY;
  let legF = 0, legB = 0, kneeF = 0, kneeB = 0;
  if (p.legs) {
    legF = p.legs[0]; legB = p.legs[1];
    kneeF = legF - p.legs[2]; kneeB = legB - p.legs[2] * 0.6;
    const reach = Math.max(Math.cos(legF) + Math.cos(kneeF), Math.cos(legB) + Math.cos(kneeB));
    hipY = -seg * reach + bob * -0.5;
  }
  const lean = L.lean + (p.lean ?? 0);
  const legW = s * 0.24 * L.bulk;
  const armW = s * 0.2 * L.bulk;

  ctx.save();
  // back things (quiver, cape)
  const shY = hipY - torsoH * 0.88;
  if (L.back) { ctx.save(); ctx.translate(0, shY); ctx.rotate(lean); L.back(ctx, torsoW, torsoH, tint, t); ctx.restore(); }

  // ---- back leg
  if (!L.float) {
    const a = p.legs ? legB : -Math.sin(ph) * stride;
    const a2 = p.legs ? kneeB : a - Math.max(0, Math.sin(ph + Math.PI + 1.6)) * 0.7;
    const k = limb(ctx, -torsoW * 0.15, hipY, a, seg, a2, seg, legW, tint(shade(L.pants, -0.25)), legW * 0.85);
    boot(ctx, k.fx, k.fy, s, tint(shade(L.boots, -0.2)));
  }

  ctx.save();
  ctx.translate(0, hipY);
  ctx.rotate(lean);
  const sx = torsoW * 0.1;
  const sy = -torsoH * 0.88;

  // ---- back arm
  let backA1 = Math.sin(ph) * stride * 0.9;
  let backA2 = backA1 + 0.3;
  if (L.pose === 'bow' && !p.moving) { backA1 = 1.5; backA2 = 2.6 - p.attack * 0.4; }
  if (L.pose === 'cast') { backA1 = 0.6 + Math.sin(t * 3) * 0.2; backA2 = 1.4; }
  if (L.pose === 'carry') { backA1 = 2.6; backA2 = 3.4; }
  if (p.backArm) { backA1 = p.backArm[0]; backA2 = p.backArm[1]; }
  const ba = limb(ctx, sx - torsoW * 0.35, sy + armW * 0.4, backA1, seg * 0.8, backA2, seg * 0.75, armW, tint(shade(L.skin, -0.22)), armW * 0.85);
  if (L.offhand) { ctx.save(); ctx.translate(ba.fx, ba.fy); L.offhand(ctx, s, tint); ctx.restore(); }
  ctx.restore();

  // ---- front leg
  if (!L.float) {
    const a = p.legs ? legF : Math.sin(ph) * stride;
    const a2 = p.legs ? kneeF : a - Math.max(0, Math.sin(ph + 1.6)) * 0.7;
    const k = limb(ctx, torsoW * 0.15, hipY, a, seg, a2, seg, legW, tint(L.pants), legW * 0.85);
    boot(ctx, k.fx, k.fy, s, tint(L.boots));
  }

  // ---- torso
  ctx.save();
  ctx.translate(0, hipY);
  ctx.rotate(lean);
  const g = ctx.createLinearGradient(-torsoW, 0, torsoW, 0);
  g.addColorStop(0, tint(shade(L.top, -0.3)));
  g.addColorStop(0.45, tint(shade(L.top, 0.12)));
  g.addColorStop(1, tint(shade(L.top, -0.18)));
  ctx.fillStyle = g;
  ctx.strokeStyle = OUT;
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  if (L.float) {
    // robe flaring down to the ground
    ctx.moveTo(-torsoW * 0.7, -torsoH);
    ctx.lineTo(torsoW * 0.7, -torsoH);
    ctx.lineTo(torsoW * 1.1, seg * 2 - 2);
    for (let k = 0; k <= 6; k++) ctx.lineTo(torsoW * 1.1 - (k / 6) * torsoW * 2.2, seg * 2 - 2 - (k % 2 ? 6 : 0) + Math.sin(t * 4 + k) * 2);
    ctx.closePath();
  } else {
    ctx.moveTo(-torsoW * 0.8, -torsoH * 0.95);
    ctx.quadraticCurveTo(0, -torsoH * 1.08, torsoW * 0.85, -torsoH * 0.95);
    ctx.quadraticCurveTo(torsoW * 1.05, -torsoH * 0.4, torsoW * 0.75, 0);
    ctx.quadraticCurveTo(0, torsoH * 0.12, -torsoW * 0.75, 0);
    ctx.quadraticCurveTo(-torsoW * 1.0, -torsoH * 0.4, -torsoW * 0.8, -torsoH * 0.95);
  }
  ctx.fill();
  ctx.stroke();
  if (L.torso) { ctx.save(); ctx.translate(0, -torsoH * 0.5); L.torso(ctx, torsoW, torsoH, tint); ctx.restore(); }

  // ---- head
  const hx = torsoW * 0.15;
  const hy = -torsoH - headR * 0.75;
  ctx.save();
  ctx.translate(hx, hy);
  L.head(ctx, headR, tint, t);
  ctx.restore();

  // ---- front arm + weapon
  let a1 = -Math.sin(ph) * stride * 0.9;
  let a2 = a1 + 0.35;
  if (L.pose === 'melee' && p.attack > 0) {
    const k = Math.sin(p.attack * Math.PI); // 0..1..0
    a1 = 2.8 - p.attack * 2.6;
    a2 = a1 + 0.4 - k * 0.2;
  } else if (L.pose === 'bow') {
    a1 = 1.45; a2 = 1.55;
  } else if (L.pose === 'carry') {
    a1 = 2.7; a2 = 3.3;
  } else if (L.pose === 'cast') {
    a1 = 0.9 + p.attack * 1.2; a2 = a1 + 0.2;
  }
  if (p.arm) { a1 = p.arm[0]; a2 = p.arm[1]; }
  const fa = limb(ctx, sx + torsoW * 0.35, sy + armW * 0.4, a1, seg * 0.8, a2, seg * 0.75, armW, tint(L.skin), armW * 0.85);
  ball(ctx, fa.fx, fa.fy, armW * 0.55, tint(L.skin), true);
  if (L.weapon) {
    ctx.save();
    ctx.translate(fa.fx, fa.fy);
    if (L.pose === 'bow' || L.pose === 'carry' || L.pose === 'cast') L.weapon(ctx, s, tint, t);
    else if (p.blade !== undefined) { ctx.rotate(-p.blade); L.weapon(ctx, s, tint, t); }
    else { ctx.rotate(-a2); ctx.rotate(-0.9); L.weapon(ctx, s, tint, t); }
    ctx.restore();
  }
  ctx.restore();
  ctx.restore();
}

// ---------------- heads ----------------
function goblinHead(skin: string, extra?: (ctx: Ctx, r: number, tint: Tint) => void) {
  return (ctx: Ctx, r: number, tint: Tint) => {
    // ears
    ctx.fillStyle = tint(shade(skin, -0.1));
    ctx.strokeStyle = OUT;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-r * 0.4, -r * 0.2);
    ctx.lineTo(-r * 1.7, -r * 0.7);
    ctx.lineTo(-r * 0.5, r * 0.3);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = tint('#c97a8a');
    ctx.beginPath();
    ctx.moveTo(-r * 0.55, -r * 0.05);
    ctx.lineTo(-r * 1.4, -r * 0.55);
    ctx.lineTo(-r * 0.6, r * 0.15);
    ctx.fill();
    ball(ctx, 0, 0, r, tint(skin));
    // brow + nose
    ctx.fillStyle = tint(shade(skin, -0.25));
    ctx.beginPath();
    ctx.ellipse(r * 0.35, -r * 0.3, r * 0.55, r * 0.14, -0.15, 0, TAU);
    ctx.fill();
    eye(ctx, r * 0.45, -r * 0.08, r * 0.2, '#200', true);
    ctx.fillStyle = tint(shade(skin, -0.05));
    ctx.beginPath();
    ctx.moveTo(r * 0.75, -r * 0.05);
    ctx.lineTo(r * 1.35, r * 0.25);
    ctx.lineTo(r * 0.75, r * 0.32);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = OUT;
    ctx.stroke();
    // grin with teeth
    ctx.strokeStyle = '#2a0a0a';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(r * 0.2, r * 0.5);
    ctx.quadraticCurveTo(r * 0.55, r * 0.72, r * 0.85, r * 0.48);
    ctx.stroke();
    ctx.fillStyle = '#f4ecd0';
    ctx.fillRect(r * 0.42, r * 0.52, r * 0.1, r * 0.13);
    ctx.fillRect(r * 0.62, r * 0.54, r * 0.1, r * 0.12);
    extra?.(ctx, r, tint);
  };
}

function helmHead(metal: string, opts: { plume?: string; horns?: boolean; visorGlow?: string; skin?: string }) {
  return (ctx: Ctx, r: number, tint: Tint) => {
    if (opts.skin) ball(ctx, 0, r * 0.1, r * 0.92, tint(opts.skin));
    // helmet dome
    const g = ctx.createRadialGradient(-r * 0.3, -r * 0.5, r * 0.1, 0, 0, r * 1.15);
    g.addColorStop(0, tint(shade(metal, 0.55)));
    g.addColorStop(0.5, tint(metal));
    g.addColorStop(1, tint(shade(metal, -0.45)));
    ctx.fillStyle = g;
    ctx.strokeStyle = OUT;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    if (opts.visorGlow) {
      ctx.arc(0, 0, r * 1.05, Math.PI * 0.95, Math.PI * 2.05);
      ctx.lineTo(r * 1.0, r * 0.75);
      ctx.quadraticCurveTo(0, r * 1.15, -r * 1.0, r * 0.75);
      ctx.closePath();
    } else {
      ctx.arc(0, 0, r * 1.05, Math.PI, 0);
      ctx.lineTo(r * 1.05, r * 0.1);
      ctx.lineTo(-r * 1.05, r * 0.1);
      ctx.closePath();
    }
    ctx.fill();
    ctx.stroke();
    // rim + rivets
    ctx.fillStyle = tint(shade(metal, -0.25));
    ctx.fillRect(-r * 1.08, -r * 0.05, r * 2.16, r * 0.2);
    ctx.fillStyle = tint(shade(metal, 0.5));
    for (let k = 0; k < 5; k++) { ctx.beginPath(); ctx.arc(-r * 0.8 + k * r * 0.4, r * 0.05, r * 0.05, 0, TAU); ctx.fill(); }
    if (opts.visorGlow) {
      ctx.fillStyle = '#0a0a0e';
      ctx.fillRect(r * 0.05, -r * 0.2, r * 0.95, r * 0.14);
      ctx.fillStyle = opts.visorGlow;
      ctx.shadowColor = opts.visorGlow;
      ctx.fillRect(r * 0.35, -r * 0.19, r * 0.5, r * 0.1);
      ctx.shadowBlur = 0;
      ctx.strokeStyle = tint(shade(metal, -0.4));
      ctx.lineWidth = 1;
      for (let k = 0; k < 4; k++) { ctx.beginPath(); ctx.moveTo(r * 0.45 + k * r * 0.13, r * 0.15); ctx.lineTo(r * 0.45 + k * r * 0.13, r * 0.5); ctx.stroke(); }
    } else {
      // nasal guard
      ctx.fillStyle = tint(shade(metal, -0.1));
      ctx.fillRect(r * 0.55, -r * 0.05, r * 0.14, r * 0.55);
      if (opts.skin) eye(ctx, r * 0.4, r * 0.3, r * 0.15, '#2a1a0a');
    }
    if (opts.horns) {
      ctx.fillStyle = tint('#e8dcc0');
      ctx.strokeStyle = OUT;
      for (const sgn of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(sgn * r * 0.7, -r * 0.5);
        ctx.quadraticCurveTo(sgn * r * 1.6, -r * 0.7, sgn * r * 1.4, -r * 1.6);
        ctx.quadraticCurveTo(sgn * r * 1.2, -r * 0.9, sgn * r * 0.45, -r * 0.8);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
    }
    if (opts.plume) {
      ctx.fillStyle = tint(opts.plume);
      for (let k = 0; k < 4; k++) {
        ctx.beginPath();
        ctx.ellipse(-r * 0.3 - k * r * 0.25, -r * 1.05 + k * r * 0.12, r * 0.45, r * 0.16, -0.5 + k * 0.15, 0, TAU);
        ctx.fill();
      }
    }
  };
}

function skullHead(glow: string | null, extra?: (ctx: Ctx, r: number, tint: Tint, t: number) => void, under?: (ctx: Ctx, r: number, tint: Tint) => void) {
  return (ctx: Ctx, r: number, tint: Tint, t: number) => {
    under?.(ctx, r, tint);
    ball(ctx, 0, -r * 0.05, r, tint('#e8e0c8'));
    // jaw
    ctx.fillStyle = tint('#d8d0b4');
    ctx.strokeStyle = OUT;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(r * 0.05, r * 0.45, r * 0.85, r * 0.42, r * 0.12);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = 'rgba(40,30,20,0.6)';
    for (let k = 0; k < 4; k++) { ctx.beginPath(); ctx.moveTo(r * 0.2 + k * r * 0.18, r * 0.48); ctx.lineTo(r * 0.2 + k * r * 0.18, r * 0.7); ctx.stroke(); }
    // sockets
    ctx.fillStyle = '#140c08';
    ctx.beginPath();
    ctx.ellipse(r * 0.48, -r * 0.05, r * 0.24, r * 0.27, 0, 0, TAU);
    ctx.ellipse(r * 0.0, -r * 0.05, r * 0.18, r * 0.25, 0, 0, TAU);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(r * 0.72, r * 0.2);
    ctx.lineTo(r * 0.82, r * 0.4);
    ctx.lineTo(r * 0.62, r * 0.4);
    ctx.fill();
    if (glow) {
      ctx.fillStyle = glow;
      ctx.shadowColor = glow;
      ctx.beginPath();
      ctx.arc(r * 0.5, -r * 0.05, r * (0.1 + Math.sin(t * 6) * 0.02), 0, TAU);
      ctx.arc(r * 0.02, -r * 0.05, r * 0.08, 0, TAU);
      ctx.fill();
      ctx.shadowBlur = 0;
    }
    extra?.(ctx, r, tint, t);
  };
}

// ---------------- weapons ----------------
function club(len: number, spiked = false): Look['weapon'] {
  return (ctx, s, tint) => {
    const L = s * len;
    const g = ctx.createLinearGradient(-s * 0.1, 0, s * 0.1, 0);
    g.addColorStop(0, tint('#4a2c14'));
    g.addColorStop(0.5, tint('#8a5a30'));
    g.addColorStop(1, tint('#3a2010'));
    ctx.fillStyle = g;
    ctx.strokeStyle = OUT;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-s * 0.06, -s * 0.15);
    ctx.lineTo(s * 0.06, -s * 0.15);
    ctx.lineTo(s * 0.16, L);
    ctx.quadraticCurveTo(0, L + s * 0.2, -s * 0.16, L);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    if (spiked) {
      ctx.fillStyle = tint('#c8ccd4');
      for (let k = 0; k < 5; k++) {
        const y = L * 0.55 + k * L * 0.1;
        const sg = k % 2 ? 1 : -1;
        ctx.beginPath();
        ctx.moveTo(sg * s * 0.1, y);
        ctx.lineTo(sg * s * 0.32, y + s * 0.05);
        ctx.lineTo(sg * s * 0.1, y + s * 0.1);
        ctx.fill();
      }
    }
  };
}

function sword(len: number, blade = '#d8dce6', broad = 1): Look['weapon'] {
  return (ctx, s, tint) => {
    const L = s * len;
    const w = s * 0.09 * broad;
    // grip & pommel
    ctx.fillStyle = tint('#3a2414');
    ctx.fillRect(-s * 0.05, -s * 0.22, s * 0.1, s * 0.3);
    ball(ctx, 0, -s * 0.24, s * 0.07, tint('#c9a227'), false);
    // crossguard
    ctx.fillStyle = tint('#b08a2a');
    ctx.fillRect(-s * 0.22, s * 0.08, s * 0.44, s * 0.07);
    // blade
    const g = ctx.createLinearGradient(-w, 0, w, 0);
    g.addColorStop(0, tint(shade(blade, -0.3)));
    g.addColorStop(0.5, tint(shade(blade, 0.35)));
    g.addColorStop(1, tint(shade(blade, -0.15)));
    ctx.fillStyle = g;
    ctx.strokeStyle = OUT;
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(-w, s * 0.15);
    ctx.lineTo(w, s * 0.15);
    ctx.lineTo(w * 0.8, L);
    ctx.lineTo(0, L + w * 2.2);
    ctx.lineTo(-w * 0.8, L);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.beginPath();
    ctx.moveTo(0, s * 0.2);
    ctx.lineTo(0, L);
    ctx.stroke();
  };
}

function hammer(len: number): Look['weapon'] {
  return (ctx, s, tint) => {
    const L = s * len;
    ctx.fillStyle = tint('#5a3a1e');
    ctx.strokeStyle = OUT;
    ctx.lineWidth = 1;
    ctx.fillRect(-s * 0.06, -s * 0.2, s * 0.12, L);
    ctx.strokeRect(-s * 0.06, -s * 0.2, s * 0.12, L);
    const g = ctx.createLinearGradient(-s * 0.4, 0, s * 0.4, 0);
    g.addColorStop(0, tint('#4a4e58'));
    g.addColorStop(0.5, tint('#a8aeba'));
    g.addColorStop(1, tint('#3a3e48'));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.roundRect(-s * 0.38, L - s * 0.25, s * 0.76, s * 0.42, s * 0.06);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = tint('#2a2e38');
    ctx.fillRect(-s * 0.38, L - s * 0.08, s * 0.76, s * 0.05);
  };
}

function dagger(): Look['weapon'] { return sword(0.55, '#c8ccd4', 0.8); }

const bow: Look['weapon'] = (ctx, s, tint) => {
  ctx.strokeStyle = tint('#6b4224');
  ctx.lineWidth = s * 0.1;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-s * 0.1, -s * 0.85);
  ctx.quadraticCurveTo(s * 0.45, 0, -s * 0.1, s * 0.85);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(240,235,220,0.85)';
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.moveTo(-s * 0.1, -s * 0.85);
  ctx.lineTo(-s * 0.55, 0);
  ctx.lineTo(-s * 0.1, s * 0.85);
  ctx.stroke();
  // nocked arrow
  ctx.strokeStyle = tint('#8a6a40');
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(-s * 0.55, 0);
  ctx.lineTo(s * 0.4, 0);
  ctx.stroke();
};

function staff(orb: string, len = 1.8): Look['weapon'] {
  return (ctx, s, tint, t) => {
    ctx.strokeStyle = OUT;
    ctx.lineWidth = s * 0.12 + 2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, s * 0.6);
    ctx.lineTo(0, -s * len);
    ctx.stroke();
    ctx.strokeStyle = tint('#6b4a2a');
    ctx.lineWidth = s * 0.12;
    ctx.stroke();
    // twisted head
    ctx.strokeStyle = tint('#4a3018');
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, -s * len - s * 0.15, s * 0.22, Math.PI * 0.2, Math.PI * 1.8);
    ctx.stroke();
    const r = s * (0.18 + Math.sin(t * 4) * 0.02);
    const g = ctx.createRadialGradient(0, -s * len - s * 0.15, 0, 0, -s * len - s * 0.15, r * 3.5);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(0.25, orb);
    g.addColorStop(1, rgba(orb, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, -s * len - s * 0.15, r * 3.5, 0, TAU);
    ctx.fill();
  };
}

const bombHeld: Look['weapon'] = (ctx, s, tint, t) => {
  ctx.translate(s * 0.1, -s * 0.4);
  ball(ctx, 0, 0, s * 0.45, tint('#22232a'));
  ctx.fillStyle = 'rgba(255,255,255,0.25)';
  ctx.beginPath();
  ctx.arc(-s * 0.15, -s * 0.15, s * 0.12, 0, TAU);
  ctx.fill();
  ctx.fillStyle = tint('#6b6e78');
  ctx.fillRect(-s * 0.1, -s * 0.52, s * 0.2, s * 0.1);
  ctx.strokeStyle = '#8a6a40';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(0, -s * 0.52);
  ctx.quadraticCurveTo(s * 0.2, -s * 0.75, s * 0.12, -s * 0.85);
  ctx.stroke();
  const fl = 0.7 + Math.random() * 0.5;
  const g = ctx.createRadialGradient(s * 0.12, -s * 0.88, 0, s * 0.12, -s * 0.88, s * 0.3 * fl);
  g.addColorStop(0, '#ffffff');
  g.addColorStop(0.3, '#ffd34d');
  g.addColorStop(1, 'rgba(255,90,30,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(s * 0.12, -s * 0.88, s * 0.3 * fl, 0, TAU);
  ctx.fill();
  void t;
};

// ---------------- torso decorations ----------------
function belt(col = '#3a2414', buckle = '#c9a227') {
  return (ctx: Ctx, w: number, h: number, tint: Tint) => {
    ctx.fillStyle = tint(col);
    ctx.fillRect(-w * 0.85, h * 0.32, w * 1.7, h * 0.12);
    ctx.fillStyle = tint(buckle);
    ctx.fillRect(w * 0.05, h * 0.3, w * 0.25, h * 0.16);
  };
}
function leatherVest(ctx: Ctx, w: number, h: number, tint: Tint) {
  ctx.strokeStyle = tint('#2a1608');
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(w * 0.1, -h * 0.45);
  ctx.lineTo(w * 0.15, h * 0.3);
  ctx.stroke();
  for (let k = 0; k < 3; k++) { ctx.beginPath(); ctx.moveTo(-w * 0.1, -h * 0.3 + k * h * 0.2); ctx.lineTo(w * 0.35, -h * 0.3 + k * h * 0.2); ctx.stroke(); }
  belt()(ctx, w, h, tint);
}
function plate(metal: string) {
  return (ctx: Ctx, w: number, h: number, tint: Tint) => {
    // breastplate ridges and pauldron
    ctx.strokeStyle = tint(shade(metal, 0.4));
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(w * 0.15, -h * 0.45);
    ctx.lineTo(w * 0.2, h * 0.3);
    ctx.stroke();
    ctx.strokeStyle = tint(shade(metal, -0.4));
    for (let k = 0; k < 3; k++) { ctx.beginPath(); ctx.moveTo(-w * 0.7, h * 0.05 + k * h * 0.12); ctx.quadraticCurveTo(0, h * 0.12 + k * h * 0.12, w * 0.75, h * 0.05 + k * h * 0.12); ctx.stroke(); }
    const g = ctx.createRadialGradient(w * 0.2, -h * 0.55, 1, w * 0.3, -h * 0.45, w * 0.7);
    g.addColorStop(0, tint(shade(metal, 0.5)));
    g.addColorStop(1, tint(shade(metal, -0.3)));
    ctx.fillStyle = g;
    ctx.strokeStyle = OUT;
    ctx.beginPath();
    ctx.ellipse(w * 0.35, -h * 0.4, w * 0.55, h * 0.2, 0.2, 0, TAU);
    ctx.fill();
    ctx.stroke();
  };
}
function ribs(ctx: Ctx, w: number, h: number, tint: Tint) {
  ctx.strokeStyle = tint('#e8e0c8');
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(w * 0.1, -h * 0.45);
  ctx.lineTo(w * 0.1, h * 0.45);
  ctx.stroke();
  for (let k = 0; k < 4; k++) {
    ctx.beginPath();
    ctx.moveTo(w * 0.1, -h * 0.35 + k * h * 0.17);
    ctx.quadraticCurveTo(w * 0.6, -h * 0.4 + k * h * 0.17, w * 0.55, -h * 0.25 + k * h * 0.17);
    ctx.moveTo(w * 0.1, -h * 0.35 + k * h * 0.17);
    ctx.quadraticCurveTo(-w * 0.4, -h * 0.4 + k * h * 0.17, -w * 0.35, -h * 0.25 + k * h * 0.17);
    ctx.stroke();
  }
}

// ---------------- looks per enemy ----------------
const GOBLIN = '#6f9a3a';
const LOOKS: Record<string, Look> = {
  grunt: {
    skin: GOBLIN, top: '#7a5230', pants: '#4a3a28', boots: '#3a2414', bulk: 1, tall: 1, lean: 0.05, pose: 'melee',
    head: goblinHead(GOBLIN), torso: leatherVest, weapon: club(1.1),
  },
  runner: {
    skin: '#8aa83a', top: '#a8582a', pants: '#5a3a20', boots: '#2a1808', bulk: 0.85, tall: 0.95, lean: 0.32, pose: 'melee',
    head: goblinHead('#8aa83a', (ctx, r, tint) => { ctx.fillStyle = tint('#d0342a'); ctx.fillRect(-r * 0.95, -r * 0.55, r * 1.9, r * 0.22); ctx.beginPath(); ctx.moveTo(-r * 0.9, -r * 0.45); ctx.lineTo(-r * 1.8, -r * 0.2); ctx.lineTo(-r * 1.7, -r * 0.6); ctx.fill(); }),
    torso: belt(), weapon: dagger(),
  },
  goblinArcher: {
    skin: '#7a9e3a', top: '#3e5a2a', pants: '#3a3020', boots: '#2a1a0a', bulk: 0.95, tall: 1, lean: 0, pose: 'bow',
    head: goblinHead('#7a9e3a', (ctx, r, tint) => {
      ctx.fillStyle = tint('#2e4a20');
      ctx.strokeStyle = OUT;
      ctx.beginPath();
      ctx.arc(0, -r * 0.05, r * 1.12, Math.PI * 1.05, Math.PI * 1.95);
      ctx.lineTo(r * 0.6, -r * 0.35);
      ctx.lineTo(-r * 1.2, r * 0.4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }),
    torso: belt('#2a1a0a'), weapon: bow,
    back: (ctx, w, h, tint) => {
      ctx.save();
      ctx.rotate(-0.4);
      ctx.fillStyle = tint('#6b4224');
      ctx.strokeStyle = OUT;
      ctx.beginPath();
      ctx.roundRect(-w * 0.9, -h * 0.1, w * 0.45, h * 0.85, 3);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = tint('#e8e0d0');
      for (let k = 0; k < 3; k++) ctx.fillRect(-w * 0.85 + k * w * 0.13, -h * 0.3, w * 0.08, h * 0.22);
      ctx.restore();
    },
  },
  brute: {
    skin: '#8a7a6a', top: '#5a5e68', pants: '#3a2e24', boots: '#2a2018', bulk: 1.45, tall: 1, lean: 0.12, pose: 'melee',
    head: helmHead('#6b6f7a', { horns: true, skin: '#8a7a6a' }), torso: plate('#5a5e68'), weapon: hammer(1.4),
  },
  bomber: {
    skin: '#9aae3a', top: '#8a3a2a', pants: '#4a3020', boots: '#2a1a0a', bulk: 0.95, tall: 0.95, lean: 0.15, pose: 'carry',
    head: goblinHead('#9aae3a', (ctx, r, tint) => {
      ctx.fillStyle = tint('#5a3a1e');
      ctx.beginPath(); ctx.arc(0, -r * 0.1, r * 1.05, Math.PI, 0); ctx.fill();
      ctx.fillStyle = '#b8d8e8'; ctx.strokeStyle = tint('#3a2a1a'); ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(r * 0.45, -r * 0.25, r * 0.28, 0, TAU); ctx.fill(); ctx.stroke();
    }),
    torso: belt(), weapon: bombHeld,
  },
  shaman: {
    skin: '#5a8a4a', top: '#2a7a78', pants: '#2a4a48', boots: '#2a1a0a', bulk: 1, tall: 0.95, lean: 0.18, pose: 'cast',
    head: skullHead('#5bffb0', (ctx, r, tint) => {
      const cols = ['#d0342a', '#ffd34d', '#3a9ad8'];
      for (let k = 0; k < 3; k++) {
        ctx.fillStyle = tint(cols[k]);
        ctx.beginPath();
        ctx.ellipse(-r * 0.6 - k * r * 0.1, -r * 0.9 + k * r * 0.25, r * 0.12, r * 0.55, -0.6 - k * 0.2, 0, TAU);
        ctx.fill();
      }
    }),
    torso: (ctx, w, h, tint) => {
      ctx.fillStyle = tint('#e8dcc0');
      for (let k = 0; k < 5; k++) { ctx.beginPath(); ctx.arc(-w * 0.5 + k * w * 0.28, -h * 0.4 + Math.sin(k) * 2, w * 0.08, 0, TAU); ctx.fill(); }
      belt('#5a3a1e', '#5bffb0')(ctx, w, h, tint);
    },
    weapon: staff('#5bffb0', 1.6),
  },
  knight: {
    skin: '#3a3f55', top: '#2a2e3e', pants: '#22252f', boots: '#15171e', bulk: 1.25, tall: 1.1, lean: 0.05, pose: 'melee',
    head: helmHead('#3a3f55', { plume: '#b8342f', visorGlow: '#ff3b2b' }), torso: plate('#3a3f55'), weapon: sword(1.5, '#b8bcc8', 1.3),
    back: (ctx, w, h, tint, t) => {
      ctx.fillStyle = tint('#6a1a1a');
      ctx.strokeStyle = OUT;
      ctx.beginPath();
      ctx.moveTo(-w * 0.6, 0);
      ctx.lineTo(w * 0.3, 0);
      ctx.lineTo(-w * 0.4, h * 1.7);
      for (let k = 0; k < 4; k++) ctx.lineTo(-w * 0.4 - k * w * 0.25, h * 1.7 - (k % 2) * 6 + Math.sin(t * 3 + k) * 3);
      ctx.lineTo(-w * 1.5, h * 1.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    },
  },
  climber: {
    skin: '#6a9a3a', top: '#5a4a2e', pants: '#3a3020', boots: '#2a1a0a', bulk: 0.9, tall: 0.95, lean: 0.05, pose: 'carry',
    head: goblinHead('#6a9a3a', (ctx, r, tint) => { ctx.fillStyle = tint('#3a2a1a'); ctx.beginPath(); ctx.arc(0, -r * 0.2, r * 1.02, Math.PI * 1.1, Math.PI * 1.9); ctx.lineTo(0, -r * 0.3); ctx.fill(); }),
    torso: (ctx, w, h, tint) => {
      // coiled rope across the chest
      ctx.strokeStyle = tint('#c8b080');
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(-w * 0.7, -h * 0.45);
      ctx.lineTo(w * 0.7, h * 0.35);
      ctx.stroke();
      belt()(ctx, w, h, tint);
    },
    weapon: (ctx, s, tint) => {
      // grappling hook
      ctx.strokeStyle = tint('#8a8e98');
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, -s * 0.6);
      for (const a of [-1, 0, 1]) { ctx.moveTo(0, -s * 0.6); ctx.quadraticCurveTo(a * s * 0.35, -s * 0.75, a * s * 0.3, -s * 0.5); }
      ctx.stroke();
    },
  },
  thief: {
    skin: '#8aa83a', top: '#2a2a34', pants: '#22222a', boots: '#151518', bulk: 0.9, tall: 0.95, lean: 0.3, pose: 'melee',
    head: goblinHead('#8aa83a', (ctx, r, tint) => {
      ctx.fillStyle = tint('#1a1a22');
      ctx.fillRect(-r * 1.0, -r * 0.3, r * 2.0, r * 0.35);
      ctx.beginPath(); ctx.moveTo(-r * 0.95, -r * 0.2); ctx.lineTo(-r * 1.9, -r * 0.05 + Math.sin(Date.now() / 90) * r * 0.15); ctx.lineTo(-r * 1.8, -r * 0.4); ctx.fill();
      ctx.fillStyle = '#ffe14d';
      ctx.beginPath(); ctx.arc(r * 0.45, -r * 0.12, r * 0.12, 0, TAU); ctx.fill();
    }),
    torso: belt('#4a3018', '#ffd34d'),
    weapon: dagger(),
    back: (ctx, w, h, tint, t) => {
      // bulging loot sack
      ctx.save();
      ctx.translate(-w * 0.9, h * 0.2 + Math.sin(t * 12) * 1.5);
      ball(ctx, 0, 0, w * 0.95, tint('#a8854a'));
      ctx.fillStyle = tint('#7a5a2a');
      ctx.beginPath(); ctx.moveTo(-w * 0.2, -w * 0.9); ctx.lineTo(w * 0.25, -w * 0.9); ctx.lineTo(0, -w * 1.25); ctx.fill();
      ctx.fillStyle = '#ffd34d';
      ctx.font = `bold ${Math.round(w * 0.9)}px serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('$', 0, w * 0.1);
      for (let k = 0; k < 3; k++) { ctx.beginPath(); ctx.arc(-w * 0.4 + k * w * 0.4, -w * 0.85, w * 0.18, 0, TAU); ctx.fill(); }
      ctx.restore();
    },
  },
  skeleton: {
    skin: '#e8e0c8', top: '#2a221a', pants: '#e8e0c8', boots: '#d8d0b4', bulk: 0.7, tall: 1, lean: 0.08, pose: 'melee',
    head: skullHead(null), torso: ribs, weapon: sword(0.9, '#8a8a80', 0.9),
  },
  ogre: {
    skin: '#7a8a3a', top: '#7a8a3a', pants: '#6a4a2a', boots: '#4a3020', bulk: 1.7, tall: 1.05, lean: 0.1, pose: 'melee',
    head: (ctx, r, tint) => {
      ball(ctx, 0, 0, r * 1.05, tint('#7a8a3a'));
      ctx.fillStyle = tint('#5a6a2a');
      ctx.beginPath(); ctx.ellipse(r * 0.4, -r * 0.35, r * 0.6, r * 0.16, -0.1, 0, TAU); ctx.fill();
      eye(ctx, r * 0.55, -r * 0.12, r * 0.17, '#300', true);
      eye(ctx, r * 0.1, -r * 0.12, r * 0.15, '#300', true);
      ctx.fillStyle = tint('#6a7a30');
      ctx.beginPath(); ctx.ellipse(r * 0.7, r * 0.15, r * 0.28, r * 0.22, 0, 0, TAU); ctx.fill();
      // underbite with tusks
      ctx.fillStyle = tint('#4a1a10');
      ctx.beginPath(); ctx.ellipse(r * 0.45, r * 0.6, r * 0.45, r * 0.18, 0, 0, Math.PI); ctx.fill();
      ctx.fillStyle = tint('#f0e6c8');
      for (const dx of [r * 0.15, r * 0.75]) { ctx.beginPath(); ctx.moveTo(dx - r * 0.08, r * 0.6); ctx.lineTo(dx, r * 0.25); ctx.lineTo(dx + r * 0.08, r * 0.6); ctx.fill(); }
      // golden crown
      const g = ctx.createLinearGradient(0, -r * 1.6, 0, -r * 0.8);
      g.addColorStop(0, tint('#fff0a0'));
      g.addColorStop(1, tint('#b08a10'));
      ctx.fillStyle = g;
      ctx.strokeStyle = OUT;
      ctx.beginPath();
      ctx.moveTo(-r * 0.6, -r * 0.8);
      for (let k = 0; k <= 4; k++) { ctx.lineTo(-r * 0.6 + k * r * 0.3, -r * (k % 2 ? 1.15 : 1.55)); }
      ctx.lineTo(r * 0.6, -r * 0.8);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#d0242a';
      ctx.beginPath(); ctx.arc(0, -r * 0.98, r * 0.09, 0, TAU); ctx.fill();
    },
    torso: (ctx, w, h, tint) => {
      ctx.fillStyle = tint('#8a9a4a');
      ctx.beginPath(); ctx.ellipse(w * 0.15, h * 0.1, w * 0.7, h * 0.35, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = tint('#6a4a2a');
      ctx.fillRect(-w * 0.9, h * 0.38, w * 1.8, h * 0.16);
      ctx.strokeStyle = tint('#3a2010'); ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(-w * 0.8, -h * 0.5); ctx.lineTo(w * 0.7, h * 0.4); ctx.stroke();
    },
    weapon: club(1.6, true),
  },
  lich: {
    skin: '#d8d0b4', top: '#3a2a5a', pants: '#2a1a40', boots: '#1a1028', bulk: 1.2, tall: 1.15, lean: 0, pose: 'cast', float: true,
    head: skullHead('#c79bff', (ctx, r, tint) => {
      // hood rim framing the face
      ctx.strokeStyle = tint('#4a3470');
      ctx.lineWidth = r * 0.25;
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.15, Math.PI * 0.95, Math.PI * 1.9);
      ctx.stroke();
      ctx.fillStyle = tint('#c9a227');
      ctx.beginPath();
      ctx.moveTo(-r * 0.7, -r * 0.95);
      for (let k = 0; k <= 4; k++) ctx.lineTo(-r * 0.7 + k * r * 0.35, -r * (k % 2 ? 1.05 : 1.5));
      ctx.lineTo(r * 0.7, -r * 0.95);
      ctx.fill();
    }, (ctx, r, tint) => {
      // hood behind the skull
      ctx.fillStyle = tint('#2a1a40');
      ctx.strokeStyle = OUT;
      ctx.beginPath();
      ctx.arc(-r * 0.1, -r * 0.05, r * 1.3, Math.PI * 0.6, Math.PI * 2.1);
      ctx.lineTo(-r * 1.4, r * 1.3);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }),
    torso: (ctx, w, h, tint) => {
      ctx.strokeStyle = tint('#c9a227');
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(w * 0.1, -h * 0.5); ctx.lineTo(w * 0.1, h * 1.4); ctx.stroke();
      ctx.fillStyle = tint('#8a5bff');
      ctx.beginPath(); ctx.arc(w * 0.1, -h * 0.2, w * 0.15, 0, TAU); ctx.fill();
    },
    weapon: staff('#b48bff', 2.2),
  },
};

// ---------------- flyers ----------------
function wing(ctx: Ctx, s: number, flap: number, col: string, bone: string, span: number) {
  const tipY = -s * 1.4 * flap;
  ctx.fillStyle = col;
  ctx.strokeStyle = OUT;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(s * 0.1, -s * 0.15);
  ctx.quadraticCurveTo(-s * 0.3 * span, tipY - s * 0.6, -s * 1.1 * span, tipY);
  // scalloped trailing edge
  const fingers = 4;
  for (let k = 1; k <= fingers; k++) {
    const px = -s * 1.1 * span + (k / fingers) * s * 1.0 * span;
    const py = tipY * (1 - k / fingers) + s * 0.1;
    ctx.quadraticCurveTo(px - s * 0.18 * span, py - s * 0.05 + tipY * 0.12, px, py);
  }
  ctx.closePath();
  const g = ctx.createLinearGradient(0, tipY, 0, s * 0.2);
  g.addColorStop(0, shade(col, 0.15));
  g.addColorStop(1, shade(col, -0.3));
  ctx.fillStyle = g;
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = bone;
  ctx.lineWidth = 1.5;
  for (let k = 1; k <= fingers; k++) {
    ctx.beginPath();
    ctx.moveTo(-s * 0.35 * span, tipY * 0.55 - s * 0.25);
    ctx.lineTo(-s * 1.1 * span + (k / fingers) * s * 1.0 * span, tipY * (1 - k / fingers) + s * 0.1);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(s * 0.1, -s * 0.15);
  ctx.lineTo(-s * 0.35 * span, tipY * 0.55 - s * 0.25);
  ctx.lineTo(-s * 1.1 * span, tipY);
  ctx.stroke();
}

function drawBat(ctx: Ctx, e: Enemy, t: number, tint: Tint) {
  const s = e.size;
  const flap = Math.sin(t * 18 + e.uid);
  wing(ctx, s, -flap * 0.6 - 0.1, tint('#3a2848'), tint('#5a4868'), 0.9);
  ball(ctx, 0, 0, s * 0.55, tint('#4a3458'));
  // fur tufts
  ctx.fillStyle = tint('#5a4468');
  for (let k = 0; k < 5; k++) { ctx.beginPath(); ctx.arc(-s * 0.3 + k * s * 0.15, s * 0.35, s * 0.12, 0, TAU); ctx.fill(); }
  // head
  ball(ctx, s * 0.5, -s * 0.2, s * 0.35, tint('#4a3458'));
  ctx.fillStyle = tint('#3a2848');
  for (const dx of [0.35, 0.6]) { ctx.beginPath(); ctx.moveTo(s * dx, -s * 0.45); ctx.lineTo(s * (dx + 0.05), -s * 0.85); ctx.lineTo(s * (dx + 0.18), -s * 0.42); ctx.fill(); }
  ctx.fillStyle = '#ff4b3b';
  ctx.shadowColor = '#ff4b3b';
  ctx.beginPath(); ctx.arc(s * 0.62, -s * 0.25, s * 0.07, 0, TAU); ctx.arc(s * 0.45, -s * 0.25, s * 0.06, 0, TAU); ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#fff';
  ctx.beginPath(); ctx.moveTo(s * 0.6, -s * 0.05); ctx.lineTo(s * 0.64, s * 0.08); ctx.lineTo(s * 0.68, -s * 0.05); ctx.fill();
  wing(ctx, s, flap * 0.7 + 0.1, tint('#4a3458'), tint('#6a5878'), 1);
}

function drawDrake(ctx: Ctx, e: Enemy, t: number, tint: Tint, big: boolean) {
  const s = e.size;
  const body = big ? '#a8301f' : '#3a7a52';
  const belly = big ? '#e8b05a' : '#b8d07a';
  const wingCol = big ? '#7a1f18' : '#2a5a3e';
  const flap = Math.sin(t * (big ? 6 : 8) + e.uid);
  const attacking = e.state === 'attack';
  // far wing
  wing(ctx, s, -flap * 0.5 + 0.2, tint(shade(wingCol, -0.2)), tint(shade(body, -0.2)), big ? 1.5 : 1.3);
  // tail
  ctx.strokeStyle = OUT;
  ctx.lineCap = 'round';
  const tailPts: [number, number][] = [];
  for (let k = 0; k <= 8; k++) tailPts.push([-s * 0.5 - k * s * 0.17, Math.sin(t * 3 - k * 0.6) * s * 0.08 * k + k * s * 0.02]);
  for (let pass = 0; pass < 2; pass++) {
    for (let k = 0; k < tailPts.length - 1; k++) {
      ctx.strokeStyle = pass ? tint(body) : OUT;
      ctx.lineWidth = (s * 0.3 * (1 - k / 9)) + (pass ? 0 : 2);
      ctx.beginPath();
      ctx.moveTo(tailPts[k][0], tailPts[k][1]);
      ctx.lineTo(tailPts[k + 1][0], tailPts[k + 1][1]);
      ctx.stroke();
    }
  }
  const tip = tailPts[tailPts.length - 1];
  ctx.fillStyle = tint(shade(body, -0.2));
  ctx.beginPath(); ctx.moveTo(tip[0], tip[1]); ctx.lineTo(tip[0] - s * 0.25, tip[1] - s * 0.15); ctx.lineTo(tip[0] - s * 0.15, tip[1] + s * 0.18); ctx.fill();
  // legs tucked
  ctx.strokeStyle = tint(shade(body, -0.25));
  ctx.lineWidth = s * 0.14;
  for (const lx of [-s * 0.2, s * 0.25]) { ctx.beginPath(); ctx.moveTo(lx, s * 0.2); ctx.lineTo(lx - s * 0.1, s * 0.5); ctx.lineTo(lx + s * 0.05, s * 0.6); ctx.stroke(); }
  // body
  const g = ctx.createLinearGradient(0, -s * 0.5, 0, s * 0.45);
  g.addColorStop(0, tint(shade(body, 0.15)));
  g.addColorStop(0.6, tint(body));
  g.addColorStop(1, tint(shade(body, -0.3)));
  ctx.fillStyle = g;
  ctx.strokeStyle = OUT;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.ellipse(0, 0, s * 0.75, s * 0.42, -0.05, 0, TAU);
  ctx.fill();
  ctx.stroke();
  // belly plates
  ctx.fillStyle = tint(belly);
  ctx.beginPath();
  ctx.ellipse(s * 0.1, s * 0.18, s * 0.55, s * 0.2, -0.05, 0, Math.PI);
  ctx.fill();
  ctx.strokeStyle = tint(shade(belly, -0.3));
  ctx.lineWidth = 1;
  for (let k = 0; k < 5; k++) { ctx.beginPath(); ctx.moveTo(-s * 0.35 + k * s * 0.2, s * 0.2); ctx.lineTo(-s * 0.32 + k * s * 0.2, s * 0.36); ctx.stroke(); }
  // back spikes
  ctx.fillStyle = tint(big ? '#f0c040' : '#d8e890');
  for (let k = 0; k < 6; k++) { const x = -s * 0.6 + k * s * 0.22; ctx.beginPath(); ctx.moveTo(x, -s * 0.36); ctx.lineTo(x + s * 0.06, -s * 0.6); ctx.lineTo(x + s * 0.14, -s * 0.36); ctx.fill(); }
  // neck
  ctx.strokeStyle = OUT;
  ctx.lineWidth = s * 0.34 + 2;
  ctx.beginPath(); ctx.moveTo(s * 0.5, -s * 0.1); ctx.quadraticCurveTo(s * 0.85, -s * 0.2, s * 0.95, -s * 0.45); ctx.stroke();
  ctx.strokeStyle = tint(body);
  ctx.lineWidth = s * 0.34;
  ctx.stroke();
  // head
  ctx.save();
  ctx.translate(s * 1.05, -s * 0.5);
  ctx.rotate(attacking ? 0.25 : 0.05);
  ctx.fillStyle = tint(body);
  ctx.strokeStyle = OUT;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(-s * 0.2, -s * 0.18);
  ctx.quadraticCurveTo(s * 0.2, -s * 0.28, s * 0.55, -s * 0.06);
  ctx.lineTo(s * 0.55, s * 0.02);
  ctx.lineTo(-s * 0.15, s * 0.12);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // jaw opens when attacking
  const jaw = attacking ? 0.35 + Math.sin(t * 10) * 0.1 : 0.08;
  ctx.save();
  ctx.translate(-s * 0.1, s * 0.08);
  ctx.rotate(jaw);
  ctx.fillStyle = tint(shade(body, -0.15));
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(s * 0.55, -s * 0.02); ctx.lineTo(s * 0.5, s * 0.08); ctx.lineTo(0, s * 0.12); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#fff';
  for (let k = 0; k < 4; k++) { ctx.beginPath(); ctx.moveTo(s * 0.12 + k * s * 0.1, -s * 0.0); ctx.lineTo(s * 0.15 + k * s * 0.1, -s * 0.07); ctx.lineTo(s * 0.18 + k * s * 0.1, 0); ctx.fill(); }
  ctx.restore();
  if (attacking || big) {
    const fg = ctx.createRadialGradient(s * 0.6, s * 0.08, 0, s * 0.6, s * 0.08, s * (attacking ? 0.6 : 0.25));
    fg.addColorStop(0, 'rgba(255,240,180,0.9)');
    fg.addColorStop(0.4, 'rgba(255,140,40,0.6)');
    fg.addColorStop(1, 'rgba(255,60,20,0)');
    ctx.fillStyle = fg;
    ctx.beginPath(); ctx.arc(s * 0.6, s * 0.08, s * 0.6, 0, TAU); ctx.fill();
  }
  // horns
  ctx.fillStyle = tint('#e8dcc0');
  ctx.strokeStyle = OUT;
  for (const [hx, len] of [[-s * 0.12, 0.45], [s * 0.02, 0.32]] as const) {
    ctx.beginPath(); ctx.moveTo(hx, -s * 0.16); ctx.quadraticCurveTo(hx - s * 0.25, -s * 0.3, hx - s * len, -s * 0.42); ctx.lineTo(hx + s * 0.08, -s * 0.2); ctx.closePath(); ctx.fill(); ctx.stroke();
  }
  // eye
  ctx.fillStyle = '#ffde59';
  ctx.shadowColor = '#ffde59';
  ctx.beginPath(); ctx.ellipse(s * 0.15, -s * 0.1, s * 0.07, s * 0.045, -0.2, 0, TAU); ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#200';
  ctx.fillRect(s * 0.15, -s * 0.14, s * 0.02, s * 0.08);
  // nostril smoke
  if (big && Math.random() < 0.1) { ctx.fillStyle = 'rgba(80,80,80,0.4)'; ctx.beginPath(); ctx.arc(s * 0.6, -s * 0.12, s * 0.06, 0, TAU); ctx.fill(); }
  ctx.restore();
  // near wing
  wing(ctx, s, flap * 0.6 + 0.15, tint(wingCol), tint(shade(body, 0.1)), big ? 1.6 : 1.35);
}

// ---------------- catapult ----------------
function drawCatapult(ctx: Ctx, e: Enemy, t: number, tint: Tint) {
  const s = e.size;
  const atk = e.state === 'attack' ? Math.max(0, Math.sin(e.anim * 3)) : 0;
  const woodA = tint('#7a5230');
  const woodB = tint('#5a3a1e');
  const beam = (x1: number, y1: number, x2: number, y2: number, w: number, c: string) => {
    ctx.strokeStyle = OUT; ctx.lineWidth = w + 2; ctx.lineCap = 'butt';
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    ctx.strokeStyle = c; ctx.lineWidth = w; ctx.stroke();
    ctx.strokeStyle = 'rgba(30,15,5,0.35)'; ctx.lineWidth = 0.7;
    ctx.beginPath(); ctx.moveTo(x1, y1 - w * 0.2); ctx.lineTo(x2, y2 - w * 0.2); ctx.stroke();
  };
  // goblin crew behind (simple)
  ctx.save();
  ctx.translate(-s * 1.35, 0);
  ctx.scale(0.55, 0.55);
  humanoid(ctx, LOOKS.grunt, { s: 22, phase: t * 2, moving: false, attack: atk, tint, t });
  ctx.restore();
  // base frame
  beam(-s * 1.0, -s * 0.35, s * 1.0, -s * 0.35, s * 0.18, woodB);
  beam(-s * 0.9, -s * 0.55, s * 0.6, -s * 0.55, s * 0.14, woodA);
  // A-frame uprights
  beam(-s * 0.1, -s * 0.35, s * 0.15, -s * 1.15, s * 0.14, woodA);
  beam(s * 0.45, -s * 0.35, s * 0.2, -s * 1.15, s * 0.14, woodB);
  // crossbar
  beam(s * 0.0, -s * 1.1, s * 0.4, -s * 1.1, s * 0.12, woodB);
  // throwing arm (rotates on pivot)
  const pivotX = -s * 0.3;
  const pivotY = -s * 0.6;
  const arm = -0.25 - atk * 1.6;
  ctx.save();
  ctx.translate(pivotX, pivotY);
  ctx.rotate(arm);
  beam(-s * 0.2, 0, s * 1.5, 0, s * 0.12, woodA);
  // bucket + rock at the arm end
  ctx.fillStyle = woodB;
  ctx.strokeStyle = OUT;
  ctx.beginPath();
  ctx.ellipse(s * 1.5, -s * 0.08, s * 0.22, s * 0.12, 0, 0, Math.PI);
  ctx.fill();
  ctx.stroke();
  if (atk < 0.6) ball(ctx, s * 1.5, -s * 0.18, s * 0.17, tint('#8a8070'));
  ctx.restore();
  // rope windlass
  ctx.strokeStyle = tint('#c8b080');
  ctx.lineWidth = 1.2;
  ctx.beginPath(); ctx.moveTo(pivotX, pivotY); ctx.lineTo(-s * 0.85, -s * 0.5); ctx.stroke();
  ball(ctx, -s * 0.85, -s * 0.5, s * 0.1, woodB);
  // wheels with spokes
  for (const wx of [-s * 0.7, s * 0.7]) {
    ctx.save();
    ctx.translate(wx, -s * 0.28);
    ctx.rotate((e.x / (s * 0.28)) % TAU);
    ctx.fillStyle = woodB;
    ctx.strokeStyle = OUT;
    ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.arc(0, 0, s * 0.28, 0, TAU); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = tint('#3a3e48');
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(0, 0, s * 0.26, 0, TAU); ctx.stroke();
    ctx.strokeStyle = woodA;
    ctx.lineWidth = 1.5;
    for (let k = 0; k < 6; k++) { const a = (k / 6) * TAU; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(a) * s * 0.24, Math.sin(a) * s * 0.24); ctx.stroke(); }
    ball(ctx, 0, 0, s * 0.06, tint('#5a5e68'), false);
    ctx.restore();
  }
}

// ---------------- public API ----------------
export function drawEnemySprite(ctx: Ctx, e: Enemy, t: number) {
  const tint: Tint = e.flash > 0.5 ? (c) => mix(c, '#ffffff', 0.75) : e.freezeT > 0 ? (c) => mix(c, '#bfefff', 0.55) : noTint;
  const id = e.def.id;
  if (id === 'bat') return drawBat(ctx, e, t, tint);
  if (id === 'wyvern') return drawDrake(ctx, e, t, tint, false);
  if (id === 'dragon') return drawDrake(ctx, e, t, tint, true);
  if (id === 'siege') return drawCatapult(ctx, e, t, tint);
  const L = LOOKS[id] ?? LOOKS.grunt;
  const moving = e.state === 'walk' && e.freezeT <= 0;
  // attack phase 0..1 synced with the enemy's attack cooldown
  const attack = !moving && e.freezeT <= 0 ? 1 - Math.max(0, Math.min(1, e.atkCd * e.def.attackRate)) : 0;
  const s = e.size;
  if (id === 'lich') {
    // dark aura
    const g = ctx.createRadialGradient(0, -s * 1.4, s * 0.2, 0, -s * 1.4, s * 2.2);
    g.addColorStop(0, 'rgba(160,100,255,0.35)');
    g.addColorStop(1, 'rgba(80,40,160,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(0, -s * 1.4, s * 2.2, 0, TAU); ctx.fill();
  }
  humanoid(ctx, L, { s, phase: e.anim * 6, moving, attack, tint, t });
}

// ---------- cached enemy drawing ----------
// Bosses and the catapult stay live (rare, and they have unique effects); everything else
// is drawn from pre-rendered animation frames, which is many times faster with crowds.
const LIVE_IDS = new Set(['ogre', 'dragon', 'lich', 'siege', 'thief']);
const WALK_FRAMES = 10;
const ATK_FRAMES = 6;
const FLAP_FRAMES = 8;

export function drawEnemyFast(ctx: Ctx, e: Enemy, t: number) {
  const id = e.def.id;
  if (LIVE_IDS.has(id)) { drawEnemySprite(ctx, e, t); return; }
  const tk = e.flash > 0.5 ? 'f' : e.freezeT > 0 ? 'i' : 'n';
  const s = e.size;
  const sizeKey = s.toFixed(1);
  let frameKey: string;
  let proxy: Enemy;
  let tq: number;
  if (id === 'bat' || id === 'wyvern') {
    const k = id === 'bat' ? 18 : 8;
    const ang = (((t * k + e.uid) % TAU) + TAU) % TAU;
    const fr = Math.floor((ang / TAU) * FLAP_FRAMES);
    tq = (((fr + 0.5) / FLAP_FRAMES) * TAU - e.uid) / k;
    const atk = e.state === 'attack' ? 1 : 0;
    frameKey = `${atk}${fr}`;
    proxy = { ...e, state: atk ? 'attack' : 'walk' };
  } else {
    const moving = e.state === 'walk' && e.freezeT <= 0;
    if (moving) {
      const ph = (((e.anim * 6) % TAU) + TAU) % TAU;
      const fr = Math.floor((ph / TAU) * WALK_FRAMES);
      const animQ = (((fr + 0.5) / WALK_FRAMES) * TAU) / 6;
      frameKey = `w${fr}`;
      proxy = { ...e, anim: animQ, state: 'walk', freezeT: tk === 'i' ? 1 : 0 };
      tq = animQ;
    } else if (e.freezeT > 0) {
      frameKey = 'z';
      proxy = { ...e, anim: 0, state: 'attack', freezeT: 1 };
      tq = 0;
    } else {
      const atk = 1 - Math.max(0, Math.min(1, e.atkCd * e.def.attackRate));
      const fr = Math.min(ATK_FRAMES - 1, Math.floor(atk * ATK_FRAMES));
      const atkQ = (1 - (fr + 0.5) / ATK_FRAMES) / e.def.attackRate;
      frameKey = `a${fr}`;
      proxy = { ...e, anim: 0, state: 'attack', atkCd: atkQ, freezeT: 0 };
      tq = 0;
    }
  }
  proxy.flash = tk === 'f' ? 1 : 0;
  // measure this enemy type's painted bounds once (several poses so weapons and wings fit)
  const b = boundsOf(`${id}|${sizeKey}`, s * 14, [0, 2, 4, 6, 8].flatMap((k) => [
    (c: Ctx) => drawEnemySprite(c, { ...e, flash: 0, freezeT: 0, state: 'walk', anim: (k / 10) * (TAU / 6) }, k * 0.4),
    (c: Ctx) => drawEnemySprite(c, { ...e, flash: 0, freezeT: 0, state: 'attack', atkCd: k / 10 / e.def.attackRate, anim: 0 }, k * 0.4),
  ]));
  cached(ctx, `e|${id}|${sizeKey}|${frameKey}|${tk}`, b[0], b[1], b[2], b[3], (c) => drawEnemySprite(c, proxy, tq));
}

const SOLDIER: Look = {
  skin: '#e2b48a', top: '#a8b0bc', pants: '#7a808c', boots: '#3a2414', bulk: 1, tall: 1, lean: 0, pose: 'melee',
  head: helmHead('#b8bec8', { skin: '#e2b48a' }),
  torso: (ctx, w, h, tint) => {
    // red tabard with gold lion-ish cross over chainmail
    ctx.fillStyle = tint('#a82a24');
    ctx.strokeStyle = OUT;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-w * 0.55, -h * 0.48);
    ctx.lineTo(w * 0.6, -h * 0.48);
    ctx.lineTo(w * 0.5, h * 0.62);
    ctx.lineTo(-w * 0.45, h * 0.62);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = tint('#e8c040');
    ctx.fillRect(w * 0.0, -h * 0.35, w * 0.14, h * 0.6);
    ctx.fillRect(-w * 0.2, -h * 0.15, w * 0.55, h * 0.12);
    belt('#3a2414')(ctx, w, h, tint);
  },
  weapon: sword(1.0),
};

export function drawSoldierSprite(ctx: Ctx, so: Soldier, t: number) {
  const tint: Tint = so.flash > 0.5 ? (c) => mix(c, '#ffffff', 0.7) : noTint;
  const s = 13;
  const fighting = so.target !== null && !so.moving;
  const attack = fighting ? 1 - Math.max(0, Math.min(1, so.atkCd / 0.9)) : 0;
  if (fighting) {
    // the hit lands when the cooldown runs out: wind up at the end of the cycle, recover at the start
    const kind = (so.swings ?? 0) % H_ATTACKS.length;
    const [wind, strike] = H_ATTACKS[kind];
    const prevStrike = H_ATTACKS[((so.swings ?? 0) + H_ATTACKS.length - 1) % H_ATTACKS.length][1];
    let k: HK;
    if (attack < 0.3) k = lerpK(prevStrike, H_GUARD, easeInOut(attack / 0.3));
    else if (attack < 0.62) { k = [...H_GUARD] as HK; k[0] += Math.sin(t * 5 + so.uid) * 0.06; k[3] += Math.sin(t * 5 + so.uid) * 0.02; }
    else if (attack < 0.88) k = lerpK(H_GUARD, wind, easeOut((attack - 0.62) / 0.26));
    else k = lerpK(wind, strike, easeIn((attack - 0.88) / 0.12));
    humanoid(ctx, SOLDIER, { s, phase: so.anim * 8, moving: false, attack: 0, tint, t, arm: [k[0], k[1]], blade: k[2], lean: k[3] - so.flash * 0.25, legs: [k[6], k[5], k[4]], backArm: [0.9, 1.7] });
  } else if (!so.moving) {
    // on guard between fights: weight shifts, shield arm up
    const shift = Math.sin(t * 1.1 + so.uid) * 0.05;
    humanoid(ctx, SOLDIER, { s, phase: so.anim * 8, moving: false, attack: 0, tint, t, lean: shift * 0.5, legs: [0.14 + shift, -0.14 + shift, 0.1], arm: [0.25, 0.7], blade: 0.7 + Math.sin(t * 1.3 + so.uid) * 0.05 });
  } else {
    humanoid(ctx, SOLDIER, { s, phase: so.anim * 8, moving: true, attack, tint, t, lean: 0.1 });
  }
  // kite shield in front
  ctx.save();
  ctx.translate(s * 0.55, -s * 1.15);
  const g = ctx.createLinearGradient(-s * 0.3, 0, s * 0.3, 0);
  g.addColorStop(0, tint('#2a4a8a'));
  g.addColorStop(0.5, tint('#4a7ad0'));
  g.addColorStop(1, tint('#22406a'));
  ctx.fillStyle = g;
  ctx.strokeStyle = tint('#c9a227');
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-s * 0.32, -s * 0.45);
  ctx.quadraticCurveTo(0, -s * 0.55, s * 0.32, -s * 0.45);
  ctx.quadraticCurveTo(s * 0.32, s * 0.2, 0, s * 0.65);
  ctx.quadraticCurveTo(-s * 0.32, s * 0.2, -s * 0.32, -s * 0.45);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = tint('#e8c040');
  ctx.fillRect(-s * 0.04, -s * 0.38, s * 0.08, s * 0.8);
  ctx.fillRect(-s * 0.22, -s * 0.12, s * 0.44, s * 0.08);
  ctx.restore();
}

const CHAMPION: Look = {
  skin: '#e2b48a', top: '#d4a42a', pants: '#8a6a2a', boots: '#4a2a14', bulk: 1.15, tall: 1.1, lean: 0, pose: 'melee',
  head: (ctx, r, tint) => {
    helmHead('#e0b840', { skin: '#e2b48a', plume: '#3a6ad8' })(ctx, r, tint);
    // crown on the helm
    ctx.fillStyle = tint('#fff0a0');
    ctx.strokeStyle = OUT;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-r * 0.7, -r * 0.85);
    for (let k = 0; k <= 4; k++) ctx.lineTo(-r * 0.7 + k * r * 0.35, -r * (k % 2 ? 1.05 : 1.45));
    ctx.lineTo(r * 0.7, -r * 0.85);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#3a6ad8';
    ctx.beginPath(); ctx.arc(0, -r * 1.0, r * 0.09, 0, TAU); ctx.fill();
  },
  torso: (ctx, w, h, tint) => {
    plate('#d4a42a')(ctx, w, h, tint);
    ctx.fillStyle = tint('#3a6ad8');
    ctx.beginPath();
    ctx.moveTo(-w * 0.1, -h * 0.25);
    ctx.lineTo(w * 0.35, -h * 0.25);
    ctx.lineTo(w * 0.12, h * 0.1);
    ctx.closePath();
    ctx.fill();
    belt('#4a2a14', '#3a6ad8')(ctx, w, h, tint);
  },
  back: (ctx, w, h, tint, t) => {
    const g = ctx.createLinearGradient(0, 0, 0, h * 1.8);
    g.addColorStop(0, tint('#2a4ab8'));
    g.addColorStop(1, tint('#162a70'));
    ctx.fillStyle = g;
    ctx.strokeStyle = OUT;
    ctx.beginPath();
    ctx.moveTo(-w * 0.6, 0);
    ctx.lineTo(w * 0.4, 0);
    ctx.lineTo(-w * 0.3, h * 1.8);
    for (let k = 0; k < 5; k++) ctx.lineTo(-w * 0.3 - k * w * 0.28, h * 1.8 - (k % 2) * 5 + Math.sin(t * 4 + k) * 3);
    ctx.lineTo(-w * 1.8, h * 1.5 + Math.sin(t * 3) * 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  },
  weapon: sword(1.5, '#e8ecf6', 1.25),
};

// ---------- Champion animation ----------
// Key pose: [front arm upper, front arm lower, blade, lean, knee bend, back hip, front hip, back arm upper, back arm lower]
type HK = [number, number, number, number, number, number, number, number, number];
const H_GUARD: HK = [0.9, 1.75, 2.35, 0.08, 0.38, -0.32, 0.55, 0.55, 1.35];
// three different attacks, each: wind-up, strike
const H_ATTACKS: [HK, HK][] = [
  // overhead chop
  [[2.7, 3.25, 3.7, -0.14, 0.25, -0.25, 0.3, 0.2, 0.9], [0.45, 0.85, 1.15, 0.32, 0.6, -0.45, 0.9, 0.9, 1.7]],
  // forward slash from behind
  [[-0.5, -0.1, -0.9, -0.1, 0.3, -0.35, 0.5, 1.2, 1.9], [1.75, 1.6, 1.75, 0.28, 0.65, -0.5, 0.8, -0.3, 0.2]],
  // lunging thrust
  [[0.25, 2.5, 1.57, -0.12, 0.3, -0.4, 0.85, 0.9, 1.6], [1.5, 1.55, 1.57, 0.36, 0.85, -0.65, 0.6, -0.4, 0.1]],
];
const lerpK = (a: HK, b: HK, k: number) => a.map((v, i) => v + (b[i] - v) * k) as HK;
const easeOut = (k: number) => 1 - (1 - k) * (1 - k);
const easeIn = (k: number) => k * k * k;
const easeInOut = (k: number) => (k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2);

function heroPose(h: Hero, t: number): HK | null {
  if (h.swing > 0) {
    const p = 1 - h.swing; // 0 -> 1 over the swing
    const [wind, strike] = H_ATTACKS[h.swingKind % H_ATTACKS.length];
    if (p < 0.32) return lerpK(H_GUARD, wind, easeOut(p / 0.32));
    if (p < 0.55) return lerpK(wind, strike, easeIn((p - 0.32) / 0.23));
    return lerpK(strike, H_GUARD, easeInOut((p - 0.55) / 0.45));
  }
  if (h.target !== null) {
    // ready stance: light bounce, blade wavering
    const g = [...H_GUARD] as HK;
    g[0] += Math.sin(t * 5) * 0.06;
    g[2] += Math.sin(t * 3.3) * 0.08;
    g[3] += Math.sin(t * 5) * 0.02;
    return g;
  }
  return null;
}

export function drawHeroSprite(ctx: Ctx, h: Hero, t: number) {
  const tint: Tint = h.flash > 0.5 ? (c) => mix(c, '#ff8080', 0.5) : noTint;
  const ph = h.anim * 10;
  const base = { s: 16, phase: ph, moving: h.moving, attack: 0, tint, t };
  if (h.whirlT > 0) {
    // spinning blur
    const sp = Math.cos(t * 26);
    ctx.save();
    ctx.scale(sp >= 0 ? Math.max(0.25, sp) : Math.min(-0.25, sp), 1);
    humanoid(ctx, CHAMPION, { ...base, moving: false, arm: [1.6, 1.6], backArm: [1.4, 1.6], blade: 1.6, legs: [0.45, -0.45, 0.5] });
    ctx.restore();
    ctx.strokeStyle = 'rgba(220,235,255,0.55)';
    ctx.lineWidth = 3;
    for (let k = 0; k < 3; k++) {
      ctx.beginPath();
      ctx.ellipse(0, -22 - k * 8, 40 - k * 6, 9, 0, t * 20 + k, t * 20 + k + 2.5);
      ctx.stroke();
    }
    return;
  }
  const hurt = h.flash > 0.3 ? h.flash : 0;
  const k = heroPose(h, t);
  if (k) {
    humanoid(ctx, CHAMPION, {
      ...base, moving: false,
      arm: [k[0], k[1]], blade: k[2], lean: k[3] - hurt * 0.3, legs: [k[6], k[5], k[4]], backArm: [k[7], k[8]],
    });
    // sword trail on the strike
    if (h.swing > 0.3 && h.swing < 0.75) {
      ctx.strokeStyle = `rgba(255,250,220,${(0.75 - Math.abs(h.swing - 0.55) * 3) * 0.6})`;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(4, -26, 26, -1.9, 0.6);
      ctx.stroke();
    }
    return;
  }
  if (h.moving) {
    // run: lean in, sword held forward, big stride
    const sw = Math.sin(ph);
    humanoid(ctx, CHAMPION, {
      ...base, lean: 0.17 - hurt * 0.3,
      arm: [0.55 + sw * 0.35, 1.5 + sw * 0.25], blade: 2.15 + sw * 0.12, backArm: [-sw * 0.8, -sw * 0.8 + 0.9],
    });
    return;
  }
  // idle: relaxed, weight shifts, every few seconds a little sword flourish
  const cyc = (t + h.idleSeed) % 7;
  const fl = cyc < 1.4 ? Math.sin((cyc / 1.4) * Math.PI) : 0; // 0..1..0
  const shift = Math.sin(t * 0.9 + h.idleSeed) * 0.05;
  humanoid(ctx, CHAMPION, {
    ...base, moving: false, lean: shift * 0.6 - hurt * 0.3,
    legs: [0.12 + shift, -0.12 + shift, 0.08],
    arm: [0.18 + fl * 2.3, 0.5 + fl * 2.5], blade: 0.55 + fl * 2.6 + Math.sin(t * 1.3) * 0.04,
    backArm: [-0.05 + Math.sin(t * 1.1) * 0.04, 0.15],
  });
}

/** Little archer leaning out of a tower window. Origin = window centre bottom. */
export function drawWindowArcher(ctx: Ctx, recoil: number, t: number) {
  const s = 7;
  ball(ctx, 0, -s * 1.7, s * 0.55, '#e2b48a');
  // hood
  ctx.fillStyle = '#2f6a2a';
  ctx.strokeStyle = OUT;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(0, -s * 1.75, s * 0.62, Math.PI * 1.0, Math.PI * 2.0);
  ctx.lineTo(s * 0.2, -s * 2.6);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#2a1a0a';
  ctx.fillRect(s * 0.15, -s * 1.8, s * 0.15, s * 0.12);
  // shoulders
  ctx.fillStyle = '#3f8f3a';
  ctx.beginPath();
  ctx.ellipse(0, -s * 0.7, s * 0.8, s * 0.6, 0, Math.PI, 0);
  ctx.fill();
  ctx.stroke();
  // bow
  ctx.strokeStyle = '#6b4224';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.arc(s * (0.9 - recoil * 0.3), -s * 1.2, s * 0.9, -1.2, 1.2);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(240,235,220,0.8)';
  ctx.lineWidth = 0.6;
  ctx.beginPath();
  const bx = s * (0.9 - recoil * 0.3);
  ctx.moveTo(bx + Math.cos(-1.2) * s * 0.9, -s * 1.2 + Math.sin(-1.2) * s * 0.9);
  ctx.lineTo(bx - s * 0.2 + recoil * s * 0.4 + Math.sin(t) * 0.2, -s * 1.2);
  ctx.lineTo(bx + Math.cos(1.2) * s * 0.9, -s * 1.2 + Math.sin(1.2) * s * 0.9);
  ctx.stroke();
}


// ---------- UI portraits ----------
const PORTRAITS = new Map<string, string>();
/** A small picture of an enemy (data URL) for menus and the wave preview. */
export function enemyPortrait(def: Enemy['def'], px = 64): string {
  const key = `${def.id}|${px}`;
  const hit = PORTRAITS.get(key);
  if (hit) return hit;
  const e = {
    uid: 7, def, x: 0, y: 0, hp: 1, maxHp: 1, dir: 1, slowT: 0, slowAmt: 0, freezeT: 0, atkCd: 0.6 / def.attackRate, specialT: 0,
    state: 'walk', targetFloor: 0, fightSoldier: null, flash: 0, anim: 0.35, standX: 0, dead: false, goldMul: 1,
    size: def.size, speedMul: 1, armorAdd: 0, dmgMul: 1, elite: null, shield: 0, maxShield: 0,
    burnT: 0, burnDps: 0, fleeing: false, climbing: false, loot: 0, heroHit: false,
  } as unknown as Enemy;
  const draw = (c: Ctx) => drawEnemySprite(c, e, 0.6);
  const b = boundsOf(`portrait|${def.id}`, def.size * 14, [draw]);
  const c = document.createElement('canvas');
  c.width = c.height = px;
  const ctx = c.getContext('2d')!;
  const sc = (px * 1.0) / Math.max(b[2], b[3]);
  ctx.translate(px / 2, px / 2);
  ctx.scale(sc, sc);
  ctx.translate(-(b[0] + b[2] / 2), -(b[1] + b[3] / 2));
  draw(ctx);
  const url = c.toDataURL();
  PORTRAITS.set(key, url);
  return url;
}
