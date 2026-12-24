import { ELITES, ENEMIES, FLOOR_H, SPECS, GROUND, H, HALF, KEEP_H, MAX_ROOMS, ROOMS, TX, W, floorBottom, floorCenter, floorTop, type AbilityId } from './data';
import type { Corpse, Enemy, Floor, Game, Loot, Soldier } from './engine';
import { drawEnemyFast, drawHeroSprite, drawSoldierSprite, drawWindowArcher } from './sprites';
import { cached } from './cache';
import { stoneBig, stoneSmall, wood } from './textures';

export interface View {
  hover: number;
  selected: number;
  targeting: AbilityId | null;
  mouse: { x: number; y: number } | null;
  ghost: string | null; // room id being hovered in the build bar
}

export interface Viewport { scale: number; ox: number; oy: number; cw: number; ch: number; dpr: number }

/** top = highest world y that must be visible (negative when a tall tower rises above the world's top edge) */
export function computeViewport(cw: number, ch: number, dpr = 1, top = 0): Viewport {
  const hv = H - top;
  const scale = Math.min(cw / W, ch / hv);
  return { scale, ox: (cw - W * scale) / 2, oy: (ch - hv * scale) / 2 - top * scale, cw, ch, dpr };
}

let skyMix = 0; // 0 = day, 1 = dusk (wave), 2 = blood (boss)
let lastNow = 0;
let flashT = 0; // lightning flash
let boltPts: { x: number; y: number }[] | null = null;

// ---------- seasons: waves 1-10 spring, 11-20 autumn, 21-30 winter ----------
interface Season { hills: [string, string, string]; trees: string[]; grass: string; groundTop: string; snow: boolean; ambient: 'petal' | 'leaf' | 'snow' }
const SEASONS: Season[] = [
  { hills: ['#7d93b8', '#5f8a6a', '#4f7d3f'], trees: ['#2f5a2a', '#3a6a30', '#2a5030'], grass: '#7fb04a', groundTop: '#5d8c37', snow: false, ambient: 'petal' },
  { hills: ['#8a86a8', '#8a7a4a', '#7a6a30'], trees: ['#c0612a', '#d89a2a', '#8a3a1a', '#a8501f'], grass: '#b09a4a', groundTop: '#8a7a3a', snow: false, ambient: 'leaf' },
  { hills: ['#aab8d0', '#c8d4e0', '#dfe8f2'], trees: ['#2a4a3a', '#30503f'], grass: '#e8f0f8', groundTop: '#e2eaf3', snow: true, ambient: 'snow' },
];
let seasonIdx = 0;

// ---------- ambient life (purely visual, lives in the renderer) ----------
interface Amb { x: number; y: number; vx: number; vy: number; r: number; rot: number; spin: number; col: string; kind: 'petal' | 'leaf' | 'snow' | 'firefly' | 'rain'; life: number }
let ambient: Amb[] = [];
interface Bird { x: number; y: number; vx: number; flap: number; s: number }
let birds: Bird[] = [];

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
function mixColor(a: string, b: string, t: number) {
  const pa = parseInt(a.slice(1), 16);
  const pb = parseInt(b.slice(1), 16);
  const r = Math.round(lerp((pa >> 16) & 255, (pb >> 16) & 255, t));
  const g = Math.round(lerp((pa >> 8) & 255, (pb >> 8) & 255, t));
  const bl = Math.round(lerp(pa & 255, pb & 255, t));
  return '#' + ((1 << 24) | (r << 16) | (g << 8) | bl).toString(16).slice(1);
}
function shade(hex: string, amt: number) {
  const p = parseInt(hex.slice(1), 16);
  const f = (c: number) => Math.max(0, Math.min(255, Math.round(c + amt * 255)));
  return '#' + ((1 << 24) | (f((p >> 16) & 255) << 16) | (f((p >> 8) & 255) << 8) | f(p & 255)).toString(16).slice(1);
}

// [top, middle, horizon] per season for daytime, then dusk and boss
const SKY_DAY: [string, string, string][] = [
  ['#3f8fdc', '#7dbcf0', '#d8eeff'], // spring
  ['#4f86c4', '#8fb4d8', '#f2d8b4'], // autumn
  ['#7f9fc4', '#a9c2dc', '#eaf1f8'], // winter
];
const SKY_DUSK: [string, string, string] = ['#1f2350', '#6a4a78', '#f08a5a'];
const SKY_BOSS: [string, string, string] = ['#1e0810', '#5a1420', '#c0402e'];
const SKY_OVERCAST: [string, string, string] = ['#6c7888', '#9aa4b0', '#c8ccd2'];
let horizonCol = '#d8eeff';

// ---------- weather: picked per wave from the season, eased in and out ----------
type Weather = 'clear' | 'cloudy' | 'rain' | 'storm' | 'snow' | 'blizzard';
let weather: Weather = 'clear';
let weatherWave = -1;
let overcast = 0; // 0..1 eased
let wet = 0; // rain amount 0..1 eased
let snowK = 0; // snowfall amount 0..1 eased
function updateWeather(g: Game, dt: number) {
  if (g.wave !== weatherWave) {
    weatherWave = g.wave;
    const r = ((Math.sin(g.wave * 91.7 + 3.1) * 43758.5453) % 1 + 1) % 1;
    const boss = g.wave % 10 === 0 && g.wave > 0;
    if (seasonIdx === 2) weather = r < 0.3 || boss ? 'blizzard' : 'snow';
    else if (seasonIdx === 1) weather = boss ? 'storm' : r < 0.35 ? 'rain' : r < 0.65 ? 'cloudy' : 'clear';
    else weather = boss ? 'storm' : r < 0.2 ? 'rain' : r < 0.45 ? 'cloudy' : 'clear';
    if (g.wave <= 1) weather = seasonIdx === 2 ? 'snow' : 'clear';
  }
  const k = Math.min(1, dt * 1.2);
  const wantOver = { clear: 0, cloudy: 0.45, rain: 0.8, storm: 1, snow: 0.5, blizzard: 0.85 }[weather];
  const wantWet = weather === 'rain' ? 0.7 : weather === 'storm' ? 1 : 0;
  const wantSnow = weather === 'snow' ? 0.6 : weather === 'blizzard' ? 1 : 0;
  overcast += (wantOver - overcast) * k;
  wet += (wantWet - wet) * k;
  snowK += (wantSnow - snowK) * k;
}
function skyColors(): [string, string, string] {
  const day = SKY_DAY[seasonIdx];
  const s0 = Math.min(1, skyMix);
  const s1 = Math.max(0, skyMix - 1);
  return [0, 1, 2].map((i) => {
    let c = mixColor(day[i], SKY_OVERCAST[i], overcast * 0.75);
    c = mixColor(c, SKY_DUSK[i], s0);
    return mixColor(c, SKY_BOSS[i], s1);
  }) as [string, string, string];
}

// dev-only section timer (enable with window.__perfOn = true)
export const perf: Record<string, number> = {};
let pT = 0;
function mark(name: string) {
  if (!(globalThis as { __perfOn?: boolean }).__perfOn) return;
  const n = performance.now();
  if (name !== 'start') perf[name] = (perf[name] ?? 0) * 0.95 + (n - pT) * 0.05;
  pT = n;
}

export function render(ctx: CanvasRenderingContext2D, g: Game, view: View, vp: Viewport, now: number) {
  mark('start');
  const target = g.state === 'wave' ? (g.plan?.boss && g.enemies.some((e) => e.def.boss) ? 2 : 1) : 0;
  skyMix += (target - skyMix) * 0.02;
  const t = now / 1000;
  const dt = Math.max(0, Math.min(0.05, lastNow ? (now - lastNow) / 1000 : 0.016));
  lastNow = now;
  seasonIdx = Math.floor((Math.max(1, g.wave) - 1) / 10) % 3;

  ctx.setTransform(1, 0, 0, 1, 0, 0);
  // ---- sky (screen space, covers letterbox too)
  updateWeather(g, dt);
  const [top, mid, bot] = skyColors();
  horizonCol = bot;
  const groundScreen = vp.oy + GROUND * vp.scale;
  const sky = ctx.createLinearGradient(0, Math.max(0, vp.oy - 200 * vp.scale), 0, groundScreen);
  sky.addColorStop(0, top);
  sky.addColorStop(0.55, mid);
  sky.addColorStop(1, bot);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, vp.cw, groundScreen + 2);

  const sh = g.shake > 0 ? g.shake : 0;
  const sx = sh ? (Math.random() - 0.5) * sh : 0;
  const sy = sh ? (Math.random() - 0.5) * sh : 0;
  ctx.setTransform(vp.scale, 0, 0, vp.scale, vp.ox + sx * vp.scale, vp.oy + sy * vp.scale);
  const vx0 = -vp.ox / vp.scale - 20;
  const vx1 = (vp.cw - vp.ox) / vp.scale + 20;

  mark('sky');
  drawSkyObjects(ctx, t, vx0, vx1);
  drawLightning(ctx, dt, vx0, vx1);
  updateBirds(ctx, dt, t, vx0, vx1);
  mark('skyObj');
  drawLandscape(ctx, t, vx0, vx1);
  mark('landscape');
  // night darkens the world so the lit tower stands out
  if (skyMix > 0.05) {
    ctx.fillStyle = skyMix > 1 ? `rgba(40,0,10,${0.18 + (skyMix - 1) * 0.1})` : `rgba(10,10,40,${skyMix * 0.22})`;
    ctx.fillRect(vx0, -vp.oy / vp.scale - 20, vx1 - vx0, vp.ch / vp.scale + 40);
  }
  if (view.selected >= 0 && view.selected < g.floors.length) drawRange(ctx, g, view.selected);
  drawTower(ctx, g, view, t);
  mark('tower');
  drawTowerLights(ctx, g, t);
  mark('lights');
  if (g.rageT > 0) {
    ctx.fillStyle = `rgba(255,60,40,${0.08 + Math.sin(t * 8) * 0.04})`;
    ctx.fillRect(TX - HALF - 20, floorTop(g.floors.length - 1) - 20, HALF * 2 + 40, GROUND - floorTop(g.floors.length - 1) + 20);
  }
  for (const c of g.corpses) drawCorpse(ctx, c, t);
  for (const s of g.soldiers) drawSoldier(ctx, s, t);
  drawHero(ctx, g, t);
  mark('units');
  const sorted = [...g.enemies].sort((a, b) => (a.def.flying ? 1 : 0) - (b.def.flying ? 1 : 0) || laneOf(a) - laneOf(b));
  for (const e of sorted) {
    drawEnemy(ctx, e, t);
    if (!e.def.flying && e.state === 'walk' && e.freezeT <= 0 && Math.random() < dt * (e.def.boss ? 14 : 3)) {
      g.spawnParticle(e.x - e.dir * e.size * 0.4, e.y - 2, -e.dir * 15, -12, 'smoke', SEASONS[seasonIdx].snow ? '#f4f8ff' : '#b8a07a', e.def.boss ? 9 : 4, 0.5, 0);
    }
  }
  mark('enemies');
  // wave event atmosphere
  if (g.mod === 'fog') {
    for (let k = 0; k < 5; k++) {
      const y = GROUND - 30 - k * 55;
      const off = Math.sin(t * 0.3 + k) * 60;
      const mg = ctx.createLinearGradient(0, y - 40, 0, y + 40);
      mg.addColorStop(0, 'rgba(214,222,230,0)');
      mg.addColorStop(0.5, `rgba(214,222,230,${0.34 - k * 0.04})`);
      mg.addColorStop(1, 'rgba(214,222,230,0)');
      ctx.fillStyle = mg;
      ctx.fillRect(vx0 + off - 100, y - 40, vx1 - vx0 + 200, 80);
    }
  } else if (g.mod === 'bloodmoon') {
    ctx.fillStyle = 'rgba(140,10,20,0.1)';
    ctx.fillRect(vx0, 0, vx1 - vx0, H);
    ctx.fillStyle = '#e8584a';
    ctx.beginPath();
    ctx.arc(vx1 - 260, 130, 38, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const l of g.loot) drawLoot(ctx, l, t);
  drawProjectiles(ctx, g);
  mark('proj');
  drawFx(ctx, g);
  mark('fx');
  drawAmbient(ctx, dt, t, vx0, vx1);
  drawWeather(ctx, t, vx0, vx1);
  mark('ambient');
  if (view.targeting === 'meteor' && view.mouse) drawMeteorCursor(ctx, view.mouse.x, t);

  // ground fill below the world (letterbox bottom)
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  if (vp.oy > 0) {
    ctx.fillStyle = '#3b2a1c';
    ctx.fillRect(0, vp.oy + H * vp.scale, vp.cw, vp.oy + 2);
  }
  // vignette
  if (flashT > 0) {
    ctx.fillStyle = `rgba(255,240,240,${flashT * 0.5})`;
    ctx.fillRect(0, 0, vp.cw, vp.ch);
  }
  drawCoinFly(ctx, g, vp);
  mark('post');
}

function drawCoinFly(ctx: CanvasRenderingContext2D, g: Game, vp: Viewport) {
  const hx = 34 * vp.dpr;
  const hy = 35 * vp.dpr;
  for (const c of g.coinFx) {
    if (c.t < 0) continue;
    const sx0 = vp.ox + c.x * vp.scale;
    const sy0 = vp.oy + c.y * vp.scale;
    const k = c.t * c.t * (3 - 2 * c.t);
    const x = lerp(sx0, hx, k);
    const y = lerp(sy0, hy, k) - Math.sin(c.t * Math.PI) * 120 * vp.dpr;
    const r = (c.big ? 9 : 6) * vp.dpr * (1 - c.t * 0.3);
    const squash = Math.abs(Math.cos(c.t * 14));
    ctx.fillStyle = '#ffd34d';
    ctx.strokeStyle = '#a07a10';
    ctx.lineWidth = 1.5 * vp.dpr;
    ctx.beginPath();
    ctx.ellipse(x, y, r * (0.35 + squash * 0.65), r, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    ctx.fillRect(x - r * 0.2, y - r * 0.6, r * 0.25, r * 0.5);
  }
}

function drawLightning(ctx: CanvasRenderingContext2D, dt: number, vx0: number, vx1: number) {
  flashT = Math.max(0, flashT - dt * 3);
  if ((skyMix > 1.4 || (wet > 0.8 && skyMix > 0.3)) && Math.random() < dt * 0.3) {
    flashT = 1;
    let x = vx0 + Math.random() * (vx1 - vx0);
    let y = 0;
    boltPts = [{ x, y }];
    while (y < 520) { x += (Math.random() - 0.5) * 60; y += 30 + Math.random() * 30; boltPts.push({ x, y }); }
  }
  if (boltPts && flashT > 0.4) {
    ctx.strokeStyle = `rgba(255,240,255,${flashT})`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    boltPts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
    ctx.stroke();
  }
}

function updateBirds(ctx: CanvasRenderingContext2D, dt: number, t: number, vx0: number, vx1: number) {
  if (skyMix < 0.6 && birds.length < 6 && Math.random() < dt * 0.25) {
    const dir = Math.random() < 0.5 ? 1 : -1;
    const y = 120 + Math.random() * 220;
    const n = 3 + Math.floor(Math.random() * 4);
    for (let k = 0; k < n; k++) birds.push({ x: (dir > 0 ? vx0 - 40 : vx1 + 40) - dir * k * 22, y: y + Math.abs(k - n / 2) * 10, vx: dir * (55 + Math.random() * 10), flap: Math.random() * 6, s: 0.8 + Math.random() * 0.4 });
  }
  ctx.strokeStyle = skyMix > 0.5 ? 'rgba(20,15,30,0.8)' : 'rgba(40,40,60,0.75)';
  ctx.lineWidth = 2;
  for (const b of birds) {
    b.x += b.vx * dt;
    b.flap += dt * 9;
    const w = Math.sin(b.flap) * 5 * b.s;
    ctx.beginPath();
    ctx.moveTo(b.x - 8 * b.s, b.y - w);
    ctx.quadraticCurveTo(b.x - 3 * b.s, b.y - 2, b.x, b.y);
    ctx.quadraticCurveTo(b.x + 3 * b.s, b.y - 2, b.x + 8 * b.s, b.y - w);
    ctx.stroke();
  }
  void t;
  birds = birds.filter((b) => b.x > vx0 - 300 && b.x < vx1 + 300);
}

function drawAmbient(ctx: CanvasRenderingContext2D, dt: number, t: number, vx0: number, vx1: number) {
  const season = SEASONS[seasonIdx];
  const night = Math.min(1, skyMix);
  const want = season.ambient === 'snow' ? Math.round(60 + snowK * 200) : Math.round(40 * (1 - wet));
  // spawn
  if (ambient.filter((a) => a.kind !== 'firefly').length < want && Math.random() < dt * want * 0.6) {
    const kind = season.ambient;
    const cols = kind === 'leaf' ? ['#d8742a', '#e0a83a', '#a8401a'] : kind === 'petal' ? ['#ffc6dd', '#fff0f6', '#ffdcef'] : ['#ffffff'];
    ambient.push({ x: vx0 + Math.random() * (vx1 - vx0 + 300) - 150, y: -10, vx: kind === 'snow' ? -10 - snowK * 60 : -25, vy: kind === 'snow' ? 30 + Math.random() * 30 : 25 + Math.random() * 20, r: kind === 'snow' ? 1.5 + Math.random() * 2 : 3 + Math.random() * 2, rot: Math.random() * 6, spin: (Math.random() - 0.5) * 4, col: cols[Math.floor(Math.random() * cols.length)], kind, life: 30 });
  }
  // fireflies at night (not in winter)
  if (night > 0.6 && !season.snow && ambient.filter((a) => a.kind === 'firefly').length < 24 && Math.random() < dt * 6) {
    ambient.push({ x: vx0 + Math.random() * (vx1 - vx0), y: GROUND - 20 - Math.random() * 140, vx: 0, vy: 0, r: 2, rot: Math.random() * 6, spin: 0, col: '#d8ff7a', kind: 'firefly', life: 6 + Math.random() * 4 });
  }
  for (const a of ambient) {
    a.life -= dt;
    if (a.kind === 'firefly') {
      a.rot += dt;
      a.x += Math.cos(a.rot * 1.3) * 12 * dt;
      a.y += Math.sin(a.rot * 1.7) * 10 * dt;
      const glow = (0.5 + Math.sin(t * 4 + a.rot * 3) * 0.5) * Math.min(1, a.life) * night;
      ctx.fillStyle = `rgba(240,255,190,${glow})`;
      ctx.beginPath();
      ctx.arc(a.x, a.y, a.r, 0, Math.PI * 2);
      ctx.fill();
      continue;
    }
    a.x += (a.vx + Math.sin(t * 1.5 + a.rot) * 18) * dt;
    a.y += a.vy * dt;
    a.rot += a.spin * dt;
    if (a.y > GROUND + 4) a.life = 0;
    ctx.fillStyle = a.col;
    if (a.kind === 'snow') {
      ctx.globalAlpha = 0.85;
      ctx.beginPath();
      ctx.arc(a.x, a.y, a.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    } else {
      ctx.save();
      ctx.translate(a.x, a.y);
      ctx.rotate(a.rot);
      ctx.scale(1, Math.abs(Math.cos(a.rot * 1.5)) * 0.8 + 0.2);
      ctx.beginPath();
      ctx.ellipse(0, 0, a.r * 1.4, a.r * 0.7, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }
  ambient = ambient.filter((a) => a.life > 0);
}

// tower window glow removed on request: no-op kept so callers stay simple
function drawTowerLights(_ctx: CanvasRenderingContext2D, _g: Game, _t: number) {}

// ---------------- background ----------------
function ridge(x: number, seed: number, amp: number) {
  return Math.sin(x * 0.004 + seed) * amp + Math.sin(x * 0.011 + seed * 2.3) * amp * 0.45 + Math.sin(x * 0.027 + seed * 5.1) * amp * 0.18;
}

function drawSkyObjects(ctx: CanvasRenderingContext2D, t: number, vx0: number, vx1: number) {
  // stars fade in at dusk (hidden by heavy cloud)
  const starA = Math.max(0, Math.min(1, skyMix)) * 0.85 * (1 - overcast * 0.8);
  if (starA > 0.02) {
    ctx.fillStyle = '#fffbe8';
    for (let i = 0; i < 110; i++) {
      const x = ((i * 397.3) % (vx1 - vx0)) + vx0;
      const y = (i * 127.7) % 440 - 60;
      const tw = 0.55 + Math.sin(t * 2 + i) * 0.45;
      ctx.globalAlpha = starA * tw;
      const r = i % 9 === 0 ? 2.4 : 1.5;
      ctx.fillRect(x, y, r, r);
    }
    ctx.globalAlpha = 1;
  }
  // sun: a clean disc that sinks and reddens at dusk, dimmed by cloud
  const sunY = lerp(150, 540, Math.min(1, skyMix));
  const sunCol = skyMix > 1 ? '#e8503c' : mixColor('#fff3c0', '#ff9850', Math.min(1, skyMix));
  ctx.globalAlpha = 1 - overcast * 0.85;
  ctx.fillStyle = mixColor(sunCol, horizonCol, 0.55);
  ctx.beginPath();
  ctx.arc(1250, sunY, 56, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = sunCol;
  ctx.beginPath();
  ctx.arc(1250, sunY, 44, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
  // moon rises at night
  if (skyMix > 0.4 && skyMix < 1.6) {
    const ma = Math.min(1, (skyMix - 0.4) * 2) * (skyMix > 1 ? Math.max(0, 1.6 - skyMix) / 0.6 : 1) * (1 - overcast * 0.6);
    const my = lerp(300, 110, Math.min(1, skyMix));
    ctx.globalAlpha = ma;
    ctx.fillStyle = '#eef2ff';
    ctx.beginPath();
    ctx.arc(330, my, 30, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(150,160,195,0.5)';
    for (const [dx, dy, r] of [[-8, -6, 6], [9, 5, 5], [-3, 12, 3.5], [12, -10, 2.5]]) {
      ctx.beginPath();
      ctx.arc(330 + dx, my + dy, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  // clouds: far (small, slow, hazy) and near (big, shaded) layers; more of them when overcast
  const night = Math.min(1, skyMix);
  const lit = mixColor(mixColor('#ffffff', '#b8bec8', overcast * 0.7), skyMix > 1 ? '#6a2a34' : '#8a6a8a', night * 0.8);
  const shadeC = mixColor(mixColor('#c9d6e6', '#7c8592', overcast * 0.8), skyMix > 1 ? '#3a1018' : '#3c3050', night * 0.85);
  const span = vx1 - vx0 + 600;
  const far = 6 + Math.round(overcast * 6);
  for (let i = 0; i < far; i++) {
    const x = vx0 - 300 + ((i * 271 + t * (4 + (i % 3))) % span);
    const y = 40 + (i * 61) % 170;
    ctx.globalAlpha = 0.55;
    cloud(ctx, x, y, 0.45 + (i % 3) * 0.12, lit, shadeC);
  }
  const near = 5 + Math.round(overcast * 7);
  for (let i = 0; i < near; i++) {
    const x = vx0 - 300 + ((i * 433 + t * (9 + i * 1.5)) % span);
    const y = 90 + (i * 83) % 200;
    ctx.globalAlpha = 0.95;
    cloud(ctx, x, y, 0.8 + (i % 3) * 0.3 + overcast * 0.3, lit, shadeC);
  }
  ctx.globalAlpha = 1;
  // heavy weather: a dark cloud deck across the top
  if (overcast > 0.5) {
    const a = (overcast - 0.5) * 1.6;
    const dg = ctx.createLinearGradient(0, -200, 0, 260);
    dg.addColorStop(0, `rgba(60,66,78,${0.85 * a})`);
    dg.addColorStop(1, 'rgba(60,66,78,0)');
    ctx.fillStyle = dg;
    ctx.fillRect(vx0, -200, vx1 - vx0, 460);
  }
}

/** puffy cloud: shaded underside, lit top */
function cloud(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, lit = '#ffffff', shade = '#d0dae6') {
  const puffs: [number, number, number, number][] = [[0, 0, 62, 20], [-34, -10, 32, 22], [18, -18, 38, 27], [48, -4, 26, 16], [-60, 2, 22, 13]];
  ctx.fillStyle = shade;
  ctx.beginPath();
  for (const [dx, dy, rx, ry] of puffs) { ctx.moveTo(x + dx * s + rx * s, y + dy * s + 4 * s); ctx.ellipse(x + dx * s, y + dy * s + 4 * s, rx * s, ry * s, 0, 0, Math.PI * 2); }
  ctx.fill();
  ctx.fillStyle = lit;
  ctx.beginPath();
  for (const [dx, dy, rx, ry] of puffs) { ctx.moveTo(x + dx * s + rx * s * 0.92, y + dy * s - 2 * s); ctx.ellipse(x + dx * s, y + dy * s - 2 * s, rx * s * 0.92, ry * s * 0.85, 0, 0, Math.PI * 2); }
  ctx.fill();
}

function drawLandscape(ctx: CanvasRenderingContext2D, t: number, vx0: number, vx1: number) {
  const S = SEASONS[seasonIdx];
  const night = Math.min(1, skyMix);
  const dark = (c: string, k = 0.55) => mixColor(mixColor(c, '#1c1e30', night * k), '#2a1014', Math.max(0, skyMix - 1) * 0.7);
  // atmospheric perspective: distant layers fade into the horizon colour
  const haze = (c: string, k: number) => mixColor(dark(c, 0.6), horizonCol, Math.min(0.85, k + overcast * 0.15));
  const layers = [
    { base: 530, amp: 105, seed: 2.6, col: mixColor(S.hills[0], '#7a86a8', 0.5), fade: 0.42, caps: false },
    { base: 575, amp: 90, seed: 1.3, col: S.hills[0], fade: 0.32, caps: true },
    { base: 645, amp: 48, seed: 4.1, col: S.hills[1], fade: 0.12, caps: false },
    { base: 712, amp: 26, seed: 7.7, col: S.hills[2], fade: 0, caps: false },
  ];
  layers.forEach((L, li) => {
    const col = haze(L.col, L.fade);
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.moveTo(vx0, GROUND);
    for (let x = vx0; x <= vx1; x += 14) ctx.lineTo(x, L.base + ridge(x, L.seed, L.amp));
    ctx.lineTo(vx1, GROUND);
    ctx.closePath();
    ctx.fill();
    // lit ridge line
    ctx.strokeStyle = mixColor(col, '#ffffff', 0.18 * (1 - night));
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let x = vx0; x <= vx1; x += 14) { const y = L.base + ridge(x, L.seed, L.amp) + 1; if (x === vx0) ctx.moveTo(x, y); else ctx.lineTo(x, y); }
    ctx.stroke();
    // snowy peaks: the snowline follows the slope with a ragged lower edge
    if (L.caps) {
      const thr = L.base - L.amp * (S.snow ? 0.05 : 0.5);
      ctx.fillStyle = haze('#f4f8ff', L.fade * 0.7);
      ctx.globalAlpha = S.snow ? 0.95 : 0.85;
      ctx.beginPath();
      let open = false;
      const bottom: [number, number][] = [];
      const flush = () => {
        for (let k = bottom.length - 1; k >= 0; k--) ctx.lineTo(bottom[k][0], bottom[k][1]);
        ctx.closePath();
        bottom.length = 0;
      };
      for (let x = vx0; x <= vx1; x += 10) {
        const y = L.base + ridge(x, L.seed, L.amp);
        if (y < thr) {
          const depth = (thr - y) * 0.7 * (0.8 + 0.2 * Math.sin(x * 0.05)) + 5 * Math.sin(x * 0.045) + 3 * Math.sin(x * 0.09 + 1.3);
          if (!open) { ctx.moveTo(x, y); open = true; } else ctx.lineTo(x, y);
          bottom.push([x, y + Math.max(2, depth)]);
        } else if (open) { flush(); open = false; }
      }
      if (open) flush();
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    // valley mist settles in front of the mountains
    if (li < 2) {
      const my = L.base + L.amp * 0.35;
      const mg = ctx.createLinearGradient(0, my - 50, 0, my + 50);
      const ma = (0.28 + overcast * 0.2 + night * 0.05) * (li === 0 ? 1 : 0.8);
      mg.addColorStop(0, hexAlpha(horizonCol, 0));
      mg.addColorStop(0.6, hexAlpha(horizonCol, ma));
      mg.addColorStop(1, hexAlpha(horizonCol, 0));
      ctx.fillStyle = mg;
      ctx.fillRect(vx0, my - 50, vx1 - vx0, 100);
    }
    if (li === 1) drawFarCastle(ctx, 1450, L.base + ridge(1450, L.seed, L.amp), haze('#5a5470', 0.35));
    if (li === 2) {
      // small far forest along the middle hill
      ctx.fillStyle = mixColor(col, '#14281c', 0.5);
      for (let i = 0; i < 55; i++) {
        const x = vx0 + ((i * 97.3 + ((i * 53) % 41)) % (vx1 - vx0));
        if (((i * 7) % 10) < 3) continue; // leave clearings
        const by = L.base + ridge(x, L.seed, L.amp) + 6;
        const h = 9 + ((i * 37) % 13);
        ctx.beginPath();
        ctx.moveTo(x - h * 0.3, by);
        ctx.lineTo(x, by - h);
        ctx.lineTo(x + h * 0.3, by);
        ctx.fill();
      }
      drawWindmill(ctx, 260, L.base + ridge(260, L.seed, L.amp) + 4, t, dark('#e8dcc4', 0.6), dark('#8a5a3a', 0.6));
    }
  });
  // trees on the near hill (pines with trunks, plus round trees in autumn)
  const wind = 1 + wet * 2 + snowK * 1.5;
  for (let i = 0; i < 46; i++) {
    const x = vx0 + ((i * 173.7) % (vx1 - vx0));
    if (Math.abs(x - TX) < 220) continue;
    const by = 712 + ridge(x, 7.7, 26) + 6;
    const h = 30 + (i % 4) * 10;
    const sway = Math.sin(t * 1.2 * wind + i) * 1.5 * wind;
    const base = S.trees[i % S.trees.length];
    const col = dark(base, 0.65);
    const colLit = dark(mixColor(base, '#ffffff', 0.12), 0.65);
    ctx.fillStyle = dark('#3a2616', 0.6);
    ctx.fillRect(x - 2, by - h * 0.25, 4, h * 0.25 + 2);
    if (seasonIdx === 1 && i % 2 === 0) {
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(x + sway, by - h * 0.6, h * 0.32, 0, Math.PI * 2);
      ctx.arc(x - h * 0.18 + sway, by - h * 0.45, h * 0.22, 0, Math.PI * 2);
      ctx.arc(x + h * 0.18 + sway, by - h * 0.45, h * 0.22, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = colLit;
      ctx.beginPath();
      ctx.arc(x + sway - h * 0.08, by - h * 0.68, h * 0.16, 0, Math.PI * 2);
      ctx.fill();
      continue;
    }
    for (let k = 0; k < 3; k++) {
      const ty = by - h * 0.18 - k * h * 0.26;
      const tw = h * (0.34 - k * 0.07);
      const tipX = x + sway * (k + 1) * 0.5;
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.moveTo(x - tw, ty);
      ctx.lineTo(tipX, ty - h * 0.48);
      ctx.lineTo(x + tw, ty);
      ctx.fill();
      ctx.fillStyle = colLit;
      ctx.beginPath();
      ctx.moveTo(x - tw, ty);
      ctx.lineTo(tipX, ty - h * 0.48);
      ctx.lineTo(x - tw * 0.2, ty);
      ctx.fill();
    }
    if (S.snow) {
      ctx.fillStyle = dark('#ffffff', 0.4);
      ctx.beginPath();
      ctx.moveTo(x - h * 0.12, by - h * 0.78);
      ctx.lineTo(x + sway * 1.5, by - h * 0.98);
      ctx.lineTo(x + h * 0.12, by - h * 0.78);
      ctx.fill();
    }
  }
  // low haze over the near fields
  const fg = ctx.createLinearGradient(0, GROUND - 70, 0, GROUND);
  fg.addColorStop(0, hexAlpha(horizonCol, 0));
  fg.addColorStop(1, hexAlpha(horizonCol, 0.12 + overcast * 0.12));
  ctx.fillStyle = fg;
  ctx.fillRect(vx0, GROUND - 70, vx1 - vx0, 70);

  // ground: grass verge, then a worn dirt road
  ctx.fillStyle = dark(S.groundTop, 0.6);
  ctx.fillRect(vx0, GROUND - 2, vx1 - vx0, 12);
  const gr = ctx.createLinearGradient(0, GROUND + 8, 0, H);
  const dirt = wet > 0.3 ? mixColor('#6b4a2c', '#4a3220', wet * 0.6) : '#6b4a2c';
  gr.addColorStop(0, dark(dirt, 0.6));
  gr.addColorStop(0.5, dark(mixColor(dirt, '#3a2818', 0.4), 0.6));
  gr.addColorStop(1, '#22170e');
  ctx.fillStyle = gr;
  ctx.fillRect(vx0, GROUND + 8, vx1 - vx0, H - GROUND + 20);
  // verge edge shadow
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.fillRect(vx0, GROUND + 8, vx1 - vx0, 3);
  // wheel ruts
  ctx.strokeStyle = 'rgba(0,0,0,0.07)';
  ctx.lineWidth = 3;
  for (const ry of [GROUND + 34, GROUND + 58]) {
    ctx.beginPath();
    for (let x = vx0; x <= vx1; x += 40) { const y = ry + Math.sin(x * 0.01) * 2; if (x === vx0) ctx.moveTo(x, y); else ctx.lineTo(x, y); }
    ctx.stroke();
  }
  // grass tufts (blown harder in bad weather)
  ctx.strokeStyle = dark(S.grass, 0.6);
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let x = vx0; x < vx1; x += 7) {
    const h = 5 + ((x * 7.13) % 6);
    const sway = Math.sin(t * 2 * wind + x * 0.05) * 1.5 * wind - (wind - 1) * 1.2;
    ctx.moveTo(x, GROUND + 4);
    ctx.lineTo(x + sway, GROUND - h);
  }
  ctx.stroke();
  // pebbles with a lit edge
  for (let i = 0; i < 70; i++) {
    const x = vx0 + ((i * 97.1) % (vx1 - vx0));
    const y = GROUND + 20 + (i % 6) * 13;
    const r = 4 + (i % 3) * 2.5;
    ctx.fillStyle = 'rgba(0,0,0,0.2)';
    ctx.beginPath();
    ctx.ellipse(x, y + 1.5, r, r * 0.45, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = dark('#8a7660', 0.6);
    ctx.beginPath();
    ctx.ellipse(x, y, r * 0.85, r * 0.38, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // puddles when it rains: they mirror the sky
  if (wet > 0.05) {
    ctx.globalAlpha = Math.min(1, wet * 1.4) * 0.7;
    for (let i = 0; i < 9; i++) {
      const x = vx0 + ((i * 389.7) % (vx1 - vx0));
      if (Math.abs(x - TX) < 140) continue;
      const y = GROUND + 30 + (i % 3) * 22;
      ctx.fillStyle = mixColor(horizonCol, '#5a6a80', 0.4);
      ctx.beginPath();
      ctx.ellipse(x, y, 26 + (i % 3) * 10, 4.5, 0, 0, Math.PI * 2);
      ctx.fill();
      // ripple
      const ph = (t * 1.3 + i * 0.37) % 1;
      ctx.strokeStyle = `rgba(255,255,255,${0.5 * (1 - ph)})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.ellipse(x + ((i * 13) % 20) - 10, y, 3 + ph * 10, 1 + ph * 2, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
  // flowers in spring
  if (seasonIdx === 0) {
    for (let i = 0; i < 60; i++) {
      const x = vx0 + ((i * 131.3) % (vx1 - vx0));
      if (Math.abs(x - TX) < 110) continue;
      const fy = GROUND - 4 + Math.sin(t * 2 + i) * 0.8;
      ctx.strokeStyle = dark('#4a7a2a', 0.6);
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(x, GROUND + 4); ctx.lineTo(x, fy); ctx.stroke();
      ctx.fillStyle = dark(['#ff8ab8', '#ffe066', '#ffffff', '#b48bff'][i % 4], 0.6);
      ctx.beginPath();
      ctx.arc(x, fy, 2.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // fallen leaves in autumn
  if (seasonIdx === 1) {
    for (let i = 0; i < 50; i++) {
      const x = vx0 + ((i * 151.9) % (vx1 - vx0));
      ctx.fillStyle = dark(['#c0612a', '#d89a2a', '#8a3a1a'][i % 3], 0.6);
      ctx.beginPath();
      ctx.ellipse(x, GROUND + 6 + (i % 4) * 9, 3.5, 1.6, i, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // snow cover in winter (deeper in a blizzard)
  if (S.snow) {
    ctx.fillStyle = dark('#f4f8ff', 0.5);
    ctx.fillRect(vx0, GROUND - 3, vx1 - vx0, 8 + snowK * 6);
    for (let i = 0; i < 34; i++) {
      const x = vx0 + ((i * 211.7) % (vx1 - vx0));
      ctx.beginPath();
      ctx.ellipse(x, GROUND + 3, 30 + (i % 4) * 12, 6 + snowK * 3, 0, Math.PI, 0);
      ctx.fill();
    }
  }
  // spawn gates (enemy camps) at the edges
  drawCamp(ctx, vx0 + 40, 1);
  drawCamp(ctx, vx1 - 40, -1);
}

function hexAlpha(c: string, a: number) {
  const n = parseInt(c.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

/** rain streaks and splashes, wind-blown snow haze. Procedural (no per-drop state). */
function drawWeather(ctx: CanvasRenderingContext2D, t: number, vx0: number, vx1: number) {
  const span = vx1 - vx0 + 200;
  if (wet > 0.03) {
    const n = Math.round(260 * wet);
    ctx.strokeStyle = `rgba(200,215,235,${0.35 + wet * 0.2})`;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const sp = 900 + (i % 5) * 90;
      const y = ((i * 211.3 + t * sp) % (GROUND + 220)) - 200;
      const x = vx0 - 100 + ((i * 137.9 - y * 0.25) % span + span) % span;
      ctx.moveTo(x, y);
      ctx.lineTo(x - 5, y + 20);
    }
    ctx.stroke();
    // splashes on the road
    ctx.strokeStyle = `rgba(210,225,240,${0.5 * wet})`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 0; i < Math.round(40 * wet); i++) {
      const ph = (t * 2.2 + i * 0.173) % 1;
      const x = vx0 + ((i * 263.1 + Math.floor(t * 2.2 + i * 0.173) * 97) % (vx1 - vx0));
      const y = GROUND + 4 + (i % 7) * 12;
      const r = 2 + ph * 6;
      ctx.moveTo(x - r, y);
      ctx.quadraticCurveTo(x, y - r * 0.9, x + r, y);
    }
    ctx.stroke();
  }
  if (snowK > 0.5) {
    // blizzard: drifting white haze near the ground
    const a = (snowK - 0.5) * 0.5;
    const off = (t * 80) % 400;
    const bg = ctx.createLinearGradient(0, GROUND - 260, 0, GROUND + 20);
    bg.addColorStop(0, 'rgba(235,242,250,0)');
    bg.addColorStop(1, `rgba(235,242,250,${a})`);
    ctx.fillStyle = bg;
    ctx.fillRect(vx0 - off, GROUND - 260, vx1 - vx0 + 400, 280);
  }
}

function drawWindmill(ctx: CanvasRenderingContext2D, x: number, y: number, t: number, wall: string, roof: string) {
  ctx.fillStyle = wall;
  ctx.beginPath();
  ctx.moveTo(x - 16, y);
  ctx.lineTo(x - 10, y - 60);
  ctx.lineTo(x + 10, y - 60);
  ctx.lineTo(x + 16, y);
  ctx.fill();
  ctx.fillStyle = roof;
  ctx.beginPath();
  ctx.moveTo(x - 14, y - 58);
  ctx.lineTo(x, y - 76);
  ctx.lineTo(x + 14, y - 58);
  ctx.fill();
  ctx.fillRect(x - 4, y - 14, 8, 14);
  ctx.save();
  ctx.translate(x, y - 62);
  ctx.rotate(t * 0.8);
  ctx.fillStyle = wall;
  ctx.strokeStyle = roof;
  ctx.lineWidth = 2;
  for (let k = 0; k < 4; k++) {
    ctx.rotate(Math.PI / 2);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -44);
    ctx.stroke();
    ctx.fillRect(1, -44, 9, 34);
  }
  ctx.fillStyle = roof;
  ctx.beginPath();
  ctx.arc(0, 0, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawFarCastle(ctx: CanvasRenderingContext2D, x: number, y: number, col: string) {
  ctx.fillStyle = col;
  ctx.fillRect(x - 40, y - 30, 80, 34);
  for (const [dx, h] of [[-44, 56], [36, 50], [-6, 70]] as const) {
    ctx.fillRect(x + dx, y - h, 14, h);
    ctx.beginPath();
    ctx.moveTo(x + dx - 3, y - h);
    ctx.lineTo(x + dx + 7, y - h - 16);
    ctx.lineTo(x + dx + 17, y - h);
    ctx.fill();
  }
  for (let k = 0; k < 6; k++) ctx.fillRect(x - 40 + k * 14, y - 36, 8, 6);
  if (skyMix > 0.4) {
    ctx.fillStyle = `rgba(255,200,110,${Math.min(1, skyMix) * 0.9})`;
    ctx.fillRect(x - 2, y - 50, 4, 6);
    ctx.fillRect(x - 38, y - 40, 3, 5);
    ctx.fillRect(x + 40, y - 36, 3, 5);
  }
}

function drawCamp(ctx: CanvasRenderingContext2D, x: number, flip: number) {
  ctx.save();
  ctx.translate(x, GROUND);
  ctx.scale(flip, 1);
  ctx.fillStyle = '#3a2418';
  ctx.beginPath();
  ctx.moveTo(-36, 0);
  ctx.lineTo(0, -54);
  ctx.lineTo(36, 0);
  ctx.fill();
  ctx.fillStyle = '#7a2a22';
  ctx.beginPath();
  ctx.moveTo(-28, 0);
  ctx.lineTo(0, -44);
  ctx.lineTo(28, 0);
  ctx.fill();
  ctx.fillStyle = '#1a0f0a';
  ctx.beginPath();
  ctx.moveTo(-9, 0);
  ctx.lineTo(0, -18);
  ctx.lineTo(9, 0);
  ctx.fill();
  ctx.strokeStyle = '#2a1a10';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, -54);
  ctx.lineTo(0, -80);
  ctx.stroke();
  ctx.fillStyle = '#a8261c';
  ctx.beginPath();
  ctx.moveTo(0, -80);
  ctx.lineTo(18, -74);
  ctx.lineTo(0, -68);
  ctx.fill();
  ctx.restore();
}

// ---------------- tower ----------------
function drawRange(ctx: CanvasRenderingContext2D, g: Game, i: number) {
  const f = g.floors[i];
  if (f.ruined) return;
  const s = g.stats(f.type, f.level);
  if (!s.range) return;
  const r = s.range + i * 10;
  const cy = floorCenter(i);
  ctx.save();
  ctx.fillStyle = 'rgba(255,240,180,0.08)';
  ctx.strokeStyle = 'rgba(255,240,180,0.45)';
  ctx.setLineDash([8, 8]);
  ctx.lineWidth = 2;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(TX + side * HALF, cy, r, side < 0 ? Math.PI * 0.5 : -Math.PI * 0.5, side < 0 ? Math.PI * 1.5 : Math.PI * 0.5);
    ctx.lineTo(TX + side * HALF, cy - r);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

function drawTower(ctx: CanvasRenderingContext2D, g: Game, view: View, t: number) {
  // foundation shadow
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(TX, GROUND + 6, HALF + 40, 12, 0, 0, Math.PI * 2);
  ctx.fill();

  for (let i = 0; i < g.floors.length; i++) drawFloor(ctx, g, g.floors[i], i, i === view.hover, i === view.selected, t);
  const topI = g.floors.length - 1;
  drawRoof(ctx, floorTop(topI), t, g.state === 'over');

  // ghost floor preview
  if (view.ghost && g.rooms < MAX_ROOMS) {
    const def = ROOMS[view.ghost as keyof typeof ROOMS];
    const gb = floorTop(topI);
    ctx.save();
    ctx.globalAlpha = 0.45 + Math.sin(t * 6) * 0.15;
    ctx.fillStyle = def.color;
    ctx.fillRect(TX - HALF, gb - FLOOR_H, HALF * 2, FLOOR_H);
    ctx.strokeStyle = '#fff6b0';
    ctx.setLineDash([6, 5]);
    ctx.lineWidth = 2;
    ctx.strokeRect(TX - HALF, gb - FLOOR_H, HALF * 2, FLOOR_H);
    ctx.font = '26px "Segoe UI Emoji", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.globalAlpha = 0.9;
    ctx.fillText(def.icon, TX, gb - FLOOR_H / 2);
    ctx.restore();
  }
}

function stoneWall(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, base: string, pat: CanvasPattern) {
  ctx.fillStyle = base;
  ctx.fillRect(x, y, w, h);
  ctx.save();
  ctx.globalCompositeOperation = 'multiply';
  ctx.fillStyle = pat;
  ctx.fillRect(x, y, w, h);
  ctx.restore();
  // round-tower shading: dark edges, soft highlight left of centre
  const cyl = ctx.createLinearGradient(x, 0, x + w, 0);
  cyl.addColorStop(0, 'rgba(0,0,0,0.5)');
  cyl.addColorStop(0.18, 'rgba(0,0,0,0.12)');
  cyl.addColorStop(0.4, 'rgba(255,245,220,0.10)');
  cyl.addColorStop(0.7, 'rgba(0,0,0,0.08)');
  cyl.addColorStop(1, 'rgba(0,0,0,0.55)');
  ctx.fillStyle = cyl;
  ctx.fillRect(x, y, w, h);
  // ambient occlusion under the ledge above
  const ao = ctx.createLinearGradient(0, y, 0, y + 12);
  ao.addColorStop(0, 'rgba(0,0,0,0.45)');
  ao.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = ao;
  ctx.fillRect(x, y, w, 12);
}

function quoins(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, i: number) {
  // larger dressed corner stones on both edges, alternating long/short
  const rows = Math.round(h / 13);
  for (let r = 0; r < rows; r++) {
    const long = (r + i) % 2 === 0;
    const qw = long ? 14 : 9;
    const yy = y + r * (h / rows);
    const hh = h / rows - 1;
    for (const side of [0, 1]) {
      const qx = side ? x + w - qw : x;
      const g = ctx.createLinearGradient(0, yy, 0, yy + hh);
      g.addColorStop(0, 'rgba(235,228,212,0.55)');
      g.addColorStop(1, 'rgba(120,112,100,0.55)');
      ctx.fillStyle = g;
      ctx.fillRect(qx + 0.5, yy + 0.5, qw - 1, hh);
      ctx.strokeStyle = 'rgba(40,34,28,0.5)';
      ctx.lineWidth = 0.8;
      ctx.strokeRect(qx + 0.5, yy + 0.5, qw - 1, hh);
    }
  }
}

function weathering(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, seed: number) {
  let s = seed * 9301 + 49297;
  const r = () => { s = (s * 9301 + 49297) % 233280; return s / 233280; };
  // rain streaks
  ctx.fillStyle = 'rgba(30,25,20,0.12)';
  for (let k = 0; k < 3; k++) {
    const sx = x + 16 + r() * (w - 32);
    ctx.fillRect(sx, y + 4, 2 + r() * 2, h * (0.4 + r() * 0.5));
  }
  // moss clumps near the bottom
  for (let k = 0; k < 2 + Math.floor(r() * 3); k++) {
    const mx = x + 6 + r() * (w - 12);
    const my = y + h - 8 - r() * 6;
    const g = ctx.createRadialGradient(mx, my, 0, mx, my, 7);
    g.addColorStop(0, 'rgba(90,120,50,0.7)');
    g.addColorStop(1, 'rgba(70,100,40,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(mx, my, 8 + r() * 6, 4, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

function cornice(ctx: CanvasRenderingContext2D, x: number, bot: number, w: number) {
  // corbel teeth hanging over the floor below
  for (let k = 0; k < 9; k++) {
    const cx = x - 4 + k * ((w + 8) / 9);
    const g = ctx.createLinearGradient(0, bot, 0, bot + 6);
    g.addColorStop(0, '#9a948a');
    g.addColorStop(1, '#5a554e');
    ctx.fillStyle = g;
    ctx.fillRect(cx + 2, bot - 1, (w + 8) / 9 - 6, 6);
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.fillRect(cx + 2, bot + 5, (w + 8) / 9 - 6, 2);
  }
  // the ledge itself
  const g = ctx.createLinearGradient(0, bot - 7, 0, bot);
  g.addColorStop(0, '#d8d2c4');
  g.addColorStop(0.35, '#a8a296');
  g.addColorStop(1, '#5e5850');
  ctx.fillStyle = g;
  ctx.fillRect(x - 7, bot - 7, w + 14, 7);
  ctx.strokeStyle = 'rgba(30,25,20,0.55)';
  ctx.lineWidth = 1;
  ctx.strokeRect(x - 7, bot - 7, w + 14, 7);
  ctx.beginPath();
  for (let k = 1; k < 8; k++) { ctx.moveTo(x - 7 + k * ((w + 14) / 8), bot - 7); ctx.lineTo(x - 7 + k * ((w + 14) / 8), bot); }
  ctx.stroke();
}

function drawFloor(ctx: CanvasRenderingContext2D, g: Game, f: Floor, i: number, hover: boolean, selected: boolean, t: number) {
  const def = ROOMS[f.type];
  const top = floorTop(i);
  const bot = floorBottom(i);
  const h = bot - top;
  const x = TX - HALF;
  const w = HALF * 2;
  const cy = (top + bot) / 2;
  const drop = f.dropT ? f.dropT * f.dropT * 70 : 0; // little drop-in animation when just built
  ctx.save();
  ctx.translate(0, -drop);

  if (f.type === 'keep') {
    drawKeep(ctx, g, f, t);
  } else {
    // the stone shell never changes for a floor, so it is drawn once into a bitmap
    cached(ctx, `wall|${f.type}|${f.uid}|${i}`, x - 14, top - 6, w + 28, h + 18, (c) => {
      stoneWall(c, x, top, w, h, mixColor(shade(def.color, 0.45), def.accent, 0.14), stoneSmall(c));
      quoins(c, x, top, w, h, i);
      weathering(c, x, top, w, h, f.uid);
      cornice(c, x, bot, w);
    }, true);

    if (!f.ruined) drawRoomDetail(ctx, f, i, x, top, w, h, cy, t);

    if (f.spec && !f.ruined) {
      const sd = SPECS[f.type as keyof typeof SPECS]?.find((q) => q.id === f.spec);
      if (sd) {
        ctx.fillStyle = 'rgba(20,30,60,0.8)';
        ctx.strokeStyle = '#bde0ff';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(x + 11, top + 11, 8, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.font = '10px "Segoe UI Emoji", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(sd.icon, x + 11, top + 11.5);
      }
    }
    if (g.jammed.has(i)) {
      ctx.fillStyle = 'rgba(255,60,40,0.18)';
      ctx.fillRect(x, top, w, h);
      ctx.font = '800 12px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(0,0,0,0.8)';
      ctx.strokeText('JAMMED!', TX, top + 10);
      ctx.fillStyle = '#ff8a6b';
      ctx.fillText('JAMMED!', TX, top + 10);
    }
    // level pips
    for (let k = 0; k < f.level; k++) {
      ctx.fillStyle = '#ffd34d';
      ctx.strokeStyle = '#6b4a00';
      ctx.lineWidth = 1;
      star(ctx, x + w - 10 - k * 11, top + 8, 4.5);
    }
    if (f.ruined) {
      ctx.fillStyle = 'rgba(20,15,15,0.7)';
      ctx.fillRect(x, top, w, h);
      ctx.strokeStyle = '#0d0a0a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x + 20, top);
      ctx.lineTo(x + 40, cy);
      ctx.lineTo(x + 30, bot);
      ctx.moveTo(x + w - 30, top);
      ctx.lineTo(x + w - 50, cy + 5);
      ctx.lineTo(x + w - 35, bot);
      ctx.stroke();
      ctx.fillStyle = '#ff6b5b';
      ctx.font = 'bold 13px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('RUINED · click to rebuild', TX, cy);
    }
  }

  // damage flash
  if (f.flash > 0) {
    ctx.fillStyle = `rgba(255,80,60,${f.flash * 0.35})`;
    ctx.fillRect(x, top, w, h);
  }
  // hp bar
  if (!f.ruined && f.hp < f.maxHp - 0.5) {
    const pct = Math.max(0, f.hp / f.maxHp);
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.fillRect(x + 6, bot - 12, w - 12, 4);
    ctx.fillStyle = pct > 0.5 ? '#5ee06b' : pct > 0.25 ? '#ffc94d' : '#ff5b4b';
    ctx.fillRect(x + 6, bot - 12, (w - 12) * pct, 4);
  }
  if (hover || selected) {
    ctx.strokeStyle = selected ? '#ffe27a' : 'rgba(255,255,255,0.7)';
    ctx.lineWidth = selected ? 3 : 2;
    ctx.strokeRect(x - 1, top + 1, w + 2, h - 2);
    if (selected) {
      ctx.globalAlpha = 0.35;
      ctx.lineWidth = 8;
      ctx.strokeRect(x - 3, top - 1, w + 6, h + 2);
      ctx.globalAlpha = 1;
    }
  }
  ctx.restore();
}

function star(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
  ctx.beginPath();
  for (let k = 0; k < 10; k++) {
    const a = (k / 10) * Math.PI * 2 - Math.PI / 2;
    const rr = k % 2 ? r * 0.45 : r;
    ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
}

function window2(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, glow: string | null, shutters = true) {
  const cx = x + w / 2;
  const archY = y + w / 2;
  const arch = (pad: number) => {
    ctx.beginPath();
    ctx.moveTo(x - pad, y + h);
    ctx.lineTo(x - pad, archY);
    ctx.arc(cx, archY, w / 2 + pad, Math.PI, 0);
    ctx.lineTo(x + w + pad, y + h);
    ctx.closePath();
  };
  // stone surround
  arch(3.5);
  const fr = ctx.createLinearGradient(0, y - 4, 0, y + h);
  fr.addColorStop(0, '#d6d0c2');
  fr.addColorStop(1, '#8a847a');
  ctx.fillStyle = fr;
  ctx.fill();
  ctx.strokeStyle = 'rgba(30,25,20,0.6)';
  ctx.lineWidth = 1;
  ctx.stroke();
  // voussoir joints
  ctx.beginPath();
  for (let k = 1; k < 5; k++) {
    const a = Math.PI + (k / 5) * Math.PI;
    ctx.moveTo(cx + Math.cos(a) * (w / 2), archY + Math.sin(a) * (w / 2));
    ctx.lineTo(cx + Math.cos(a) * (w / 2 + 3.5), archY + Math.sin(a) * (w / 2 + 3.5));
  }
  ctx.stroke();
  // dark recess
  arch(0);
  const inner = ctx.createLinearGradient(0, y, 0, y + h);
  inner.addColorStop(0, '#0e0a08');
  inner.addColorStop(1, '#2a1e16');
  ctx.fillStyle = inner;
  ctx.fill();
  if (glow) {
    const lg = ctx.createRadialGradient(cx, y + h * 0.6, 1, cx, y + h * 0.6, h * 0.8);
    lg.addColorStop(0, rgbaHex(glow, 0.95));
    lg.addColorStop(1, rgbaHex(glow, 0.25));
    ctx.fillStyle = lg;
    arch(0);
    ctx.fill();
    // leaded glass
    ctx.save();
    arch(0);
    ctx.clip();
    ctx.strokeStyle = 'rgba(40,30,20,0.55)';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    for (let k = -3; k < 6; k++) {
      ctx.moveTo(x + k * 6, y);
      ctx.lineTo(x + k * 6 + h, y + h);
      ctx.moveTo(x + k * 6 + h, y);
      ctx.lineTo(x + k * 6, y + h);
    }
    ctx.stroke();
    ctx.restore();
  }
  // inner reveal shadow (depth)
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.fillRect(x, archY, 2.5, y + h - archY);
  // sill
  ctx.fillStyle = '#b8b2a4';
  ctx.fillRect(x - 5, y + h, w + 10, 3.5);
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.fillRect(x - 5, y + h + 3.5, w + 10, 1.5);
  // open wooden shutters
  if (shutters) {
    for (const side of [-1, 1]) {
      const sx = side < 0 ? x - 3.5 - 6 : x + w + 3.5;
      ctx.fillStyle = '#5a3a1e';
      ctx.fillRect(sx, archY - 1, 6, y + h - archY + 1);
      ctx.strokeStyle = 'rgba(20,10,4,0.6)';
      ctx.strokeRect(sx, archY - 1, 6, y + h - archY + 1);
      ctx.fillStyle = '#2a2a2e';
      ctx.fillRect(sx, archY + 3, 6, 1.5);
      ctx.fillRect(sx, y + h - 5, 6, 1.5);
    }
  }
}

function rgbaHex(c: string, a: number) {
  const p = parseInt(c.slice(1, 7), 16);
  return `rgba(${(p >> 16) & 255},${(p >> 8) & 255},${p & 255},${a})`;
}

function banner(ctx: CanvasRenderingContext2D, cx: number, top: number, col: string, icon: string, t: number) {
  const wv = Math.sin(t * 3 + cx) * 2;
  ctx.fillStyle = col;
  ctx.beginPath();
  ctx.moveTo(cx - 15, top + 4);
  ctx.lineTo(cx + 15, top + 4);
  ctx.lineTo(cx + 15 + wv * 0.3, top + 40);
  ctx.lineTo(cx, top + 33 + wv);
  ctx.lineTo(cx - 15 + wv * 0.3, top + 40);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.35)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = '#d4b04a';
  ctx.fillRect(cx - 17, top + 2, 34, 4);
  ctx.font = '17px "Segoe UI Emoji", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(icon, cx, top + 20);
}

function drawRoomDetail(ctx: CanvasRenderingContext2D, f: Floor, _i: number, x: number, top: number, w: number, h: number, cy: number, t: number) {
  const def = ROOMS[f.type];
  const rc = f.recoil;
  const winW = 18;
  const winH = 26;
  const wy = cy - winH / 2 + 2;
  const lw = x + 10;
  const rw = x + w - 10 - winW;
  switch (f.type) {
    case 'archer': {
      window2(ctx, lw, wy, winW, winH, '#ffb766', false);
      window2(ctx, rw, wy, winW, winH, '#ffb766', false);
      for (const [wx, sd] of [[lw + winW / 2, -1], [rw + winW / 2, 1]] as const) {
        ctx.save();
        ctx.translate(wx, wy + winH);
        ctx.scale(sd, 1);
        drawWindowArcher(ctx, rc, t);
        ctx.restore();
      }
      banner(ctx, x + w / 2, top, def.accent, def.icon, t);
      break;
    }
    case 'cannon': {
      for (const s of [-1, 1]) {
        const bx = s < 0 ? x : x + w;
        ctx.fillStyle = '#1e1e22';
        ctx.save();
        ctx.translate(bx + s * (10 - rc * 6), cy + 2);
        ctx.rotate(s * -0.15);
        ctx.fillRect(s < 0 ? -26 : 0, -7, 26, 14);
        ctx.fillStyle = '#3a3a40';
        ctx.fillRect(s < 0 ? -28 : 24, -9, 4, 18);
        ctx.restore();
        ctx.fillStyle = '#1b1410';
        ctx.beginPath();
        ctx.arc(bx - s * 4, cy + 2, 12, 0, Math.PI * 2);
        ctx.fill();
      }
      // stacked cannonballs
      ctx.fillStyle = '#222';
      for (const [dx, dy] of [[-8, 0], [0, 0], [8, 0], [-4, -7], [4, -7], [0, -14]]) {
        ctx.beginPath();
        ctx.arc(x + w / 2 + dx, top + h - 12 + dy, 4, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case 'wizard': {
      window2(ctx, lw, wy, winW, winH, '#b48bff');
      window2(ctx, rw, wy, winW, winH, '#b48bff');
      const pulse = 0.6 + Math.sin(t * 4) * 0.25 + rc * 0.5;
      const og = ctx.createRadialGradient(x + w / 2, cy, 2, x + w / 2, cy, 26);
      og.addColorStop(0, `rgba(230,210,255,${pulse})`);
      og.addColorStop(0.4, `rgba(150,90,255,${pulse * 0.6})`);
      og.addColorStop(1, 'rgba(120,60,255,0)');
      ctx.fillStyle = og;
      ctx.fillRect(x + w / 2 - 28, cy - 28, 56, 56);
      ctx.fillStyle = '#e6d6ff';
      ctx.beginPath();
      ctx.arc(x + w / 2, cy + Math.sin(t * 2) * 3, 8, 0, Math.PI * 2);
      ctx.fill();
      // runes orbiting
      for (let k = 0; k < 3; k++) {
        const a = t * 1.5 + (k * Math.PI * 2) / 3;
        ctx.fillStyle = '#c9a6ff';
        ctx.fillRect(x + w / 2 + Math.cos(a) * 18 - 2, cy + Math.sin(a) * 8 - 2, 4, 4);
      }
      break;
    }
    case 'mint': {
      window2(ctx, lw, wy, winW, winH, '#ffd34d');
      window2(ctx, rw, wy, winW, winH, '#ffd34d');
      // gold piles
      ctx.fillStyle = '#e0b020';
      ctx.beginPath();
      ctx.ellipse(x + w / 2, top + h - 10, 28, 8, 0, Math.PI, 0);
      ctx.fill();
      for (let k = 0; k < 3; k++) {
        const bob = Math.sin(t * 3 + k) * 2;
        ctx.fillStyle = '#ffd34d';
        ctx.strokeStyle = '#a07a10';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.ellipse(x + w / 2 - 14 + k * 14, cy - 8 + bob, 6, 6, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      break;
    }
    case 'frost': {
      window2(ctx, lw, wy, winW, winH, '#8fe0ff');
      window2(ctx, rw, wy, winW, winH, '#8fe0ff');
      ctx.save();
      ctx.translate(x + w / 2, cy);
      ctx.rotate(t * 0.6);
      ctx.strokeStyle = `rgba(200,245,255,${0.8 + rc * 0.2})`;
      ctx.lineWidth = 2.5;
      for (let k = 0; k < 6; k++) {
        ctx.rotate(Math.PI / 3);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(0, -15);
        ctx.moveTo(0, -9);
        ctx.lineTo(-4, -13);
        ctx.moveTo(0, -9);
        ctx.lineTo(4, -13);
        ctx.stroke();
      }
      ctx.restore();
      // icicles under the ledge
      ctx.fillStyle = 'rgba(210,245,255,0.85)';
      for (let k = 0; k < 7; k++) {
        const ix = x + 6 + k * 24;
        ctx.beginPath();
        ctx.moveTo(ix, top + h);
        ctx.lineTo(ix + 3, top + h + 6 + (k % 3) * 3);
        ctx.lineTo(ix + 6, top + h);
        ctx.fill();
      }
      break;
    }
    case 'barracks': {
      window2(ctx, lw, wy, winW, winH, '#ff9a5b');
      window2(ctx, rw, wy, winW, winH, '#ff9a5b');
      for (const dx of [-22, 22]) {
        ctx.fillStyle = '#b8342f';
        ctx.beginPath();
        ctx.moveTo(x + w / 2 + dx - 10, cy - 12);
        ctx.lineTo(x + w / 2 + dx + 10, cy - 12);
        ctx.lineTo(x + w / 2 + dx + 10, cy + 2);
        ctx.lineTo(x + w / 2 + dx, cy + 12);
        ctx.lineTo(x + w / 2 + dx - 10, cy + 2);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#e0c060';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
      ctx.strokeStyle = '#ccc';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(x + w / 2 - 9, cy - 14);
      ctx.lineTo(x + w / 2 + 9, cy + 14);
      ctx.moveTo(x + w / 2 + 9, cy - 14);
      ctx.lineTo(x + w / 2 - 9, cy + 14);
      ctx.stroke();
      break;
    }
    case 'chapel': {
      // rose window
      const rg = ctx.createRadialGradient(x + w / 2, cy, 2, x + w / 2, cy, 16);
      rg.addColorStop(0, '#fff8c8');
      rg.addColorStop(0.6, '#e8a8ff');
      rg.addColorStop(1, '#5a7ae0');
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.arc(x + w / 2, cy, 15, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#4a3a2a';
      ctx.lineWidth = 2;
      ctx.stroke();
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(x + w / 2, cy);
        ctx.lineTo(x + w / 2 + Math.cos(a) * 15, cy + Math.sin(a) * 15);
        ctx.stroke();
      }
      const halo = 0.25 + Math.sin(t * 2) * 0.1;
      ctx.fillStyle = `rgba(255,245,180,${halo})`;
      ctx.beginPath();
      ctx.arc(x + w / 2, cy, 24, 0, Math.PI * 2);
      ctx.fill();
      window2(ctx, lw, wy, winW, winH, '#fff3b0');
      window2(ctx, rw, wy, winW, winH, '#fff3b0');
      break;
    }
    case 'ballista': {
      for (const s of [-1, 1]) {
        const bx = s < 0 ? x : x + w;
        ctx.save();
        ctx.translate(bx + s * (6 - rc * 4), cy);
        ctx.strokeStyle = '#5a3a1a';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(s * 30, 0);
        ctx.stroke();
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(s * 22, -14);
        ctx.quadraticCurveTo(s * 30, 0, s * 22, 14);
        ctx.stroke();
        ctx.strokeStyle = '#ddd';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(s * 22, -14);
        ctx.lineTo(s * (8 - rc * 6), 0);
        ctx.lineTo(s * 22, 14);
        ctx.stroke();
        ctx.restore();
      }
      banner(ctx, x + w / 2, top, def.accent, def.icon, t);
      break;
    }
    default:
      break;
  }
}

function drawKeep(ctx: CanvasRenderingContext2D, g: Game, f: Floor, t: number) {
  const top = GROUND - KEEP_H;
  const x = TX - HALF - 14;
  const w = (HALF + 14) * 2;
  // sloped plinth (batter) at the base
  ctx.fillStyle = '#7a756c';
  ctx.beginPath();
  ctx.moveTo(x - 10, GROUND);
  ctx.lineTo(x, GROUND - 18);
  ctx.lineTo(x + w, GROUND - 18);
  ctx.lineTo(x + w + 10, GROUND);
  ctx.closePath();
  ctx.fill();
  stoneWall(ctx, x, top, w, KEEP_H - 18, '#c4beb0', stoneBig(ctx));
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(x - 10, GROUND);
  ctx.lineTo(x, GROUND - 18);
  ctx.lineTo(x + w, GROUND - 18);
  ctx.lineTo(x + w + 10, GROUND);
  ctx.closePath();
  ctx.clip();
  stoneWall(ctx, x - 10, GROUND - 18, w + 20, 18, '#a8a294', stoneBig(ctx));
  ctx.restore();
  weathering(ctx, x, top, w, KEEP_H, 999);
  // side turrets with conical roofs
  for (const s of [-1, 1]) {
    const tw = 30;
    const tx = s < 0 ? x - 14 : x + w - 16;
    stoneWall(ctx, tx, top - 22, tw, KEEP_H + 4, '#cfc9bb', stoneSmall(ctx));
    // arrow slit
    ctx.fillStyle = '#120c08';
    ctx.fillRect(tx + tw / 2 - 1.5, top - 4, 3, 16);
    ctx.fillRect(tx + tw / 2 - 5, top + 3, 10, 2.5);
    window2(ctx, tx + 9, top + 26, 12, 18, '#ffb347', false);
    // roof cone with tiles
    const rx0 = tx - 4;
    const rx1 = tx + tw + 4;
    const ry = top - 22;
    const rg = ctx.createLinearGradient(rx0, 0, rx1, 0);
    rg.addColorStop(0, '#5a1814');
    rg.addColorStop(0.4, '#b0402e');
    rg.addColorStop(1, '#4a1410');
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.moveTo(rx0, ry);
    ctx.lineTo((rx0 + rx1) / 2, ry - 40);
    ctx.lineTo(rx1, ry);
    ctx.quadraticCurveTo((rx0 + rx1) / 2, ry + 5, rx0, ry);
    ctx.fill();
    ctx.strokeStyle = 'rgba(30,8,6,0.5)';
    ctx.lineWidth = 0.8;
    for (let k = 1; k < 5; k++) {
      const yy = ry - k * 8;
      const hw = ((rx1 - rx0) / 2) * (1 - (k * 8) / 40);
      ctx.beginPath();
      ctx.moveTo((rx0 + rx1) / 2 - hw, yy);
      ctx.quadraticCurveTo((rx0 + rx1) / 2, yy + 2, (rx0 + rx1) / 2 + hw, yy);
      ctx.stroke();
    }
    ctx.strokeStyle = '#3a2a1a';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo((rx0 + rx1) / 2, ry - 40);
    ctx.lineTo((rx0 + rx1) / 2, ry - 52);
    ctx.stroke();
    ctx.fillStyle = '#c9a227';
    ctx.beginPath();
    ctx.moveTo((rx0 + rx1) / 2, ry - 52);
    ctx.lineTo((rx0 + rx1) / 2 + 10 + Math.sin(t * 5 + s) * 1.5, ry - 49);
    ctx.lineTo((rx0 + rx1) / 2, ry - 46);
    ctx.fill();
  }
  // gate arch: voussoirs + wooden doors + raised portcullis
  const gw = 54;
  const gx = TX - gw / 2;
  const gy = GROUND - 62;
  const archR = gw / 2;
  ctx.fillStyle = '#d0cabd';
  ctx.beginPath();
  ctx.moveTo(gx - 7, GROUND);
  ctx.lineTo(gx - 7, gy + archR);
  ctx.arc(TX, gy + archR, archR + 7, Math.PI, 0);
  ctx.lineTo(gx + gw + 7, GROUND);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(30,25,20,0.6)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.beginPath();
  for (let k = 1; k < 9; k++) {
    const a = Math.PI + (k / 9) * Math.PI;
    ctx.moveTo(TX + Math.cos(a) * archR, gy + archR + Math.sin(a) * archR);
    ctx.lineTo(TX + Math.cos(a) * (archR + 7), gy + archR + Math.sin(a) * (archR + 7));
  }
  ctx.stroke();
  // keystone
  ctx.fillStyle = '#e4ded0';
  ctx.fillRect(TX - 4, gy - 8, 8, 10);
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(gx, GROUND);
  ctx.lineTo(gx, gy + archR);
  ctx.arc(TX, gy + archR, archR, Math.PI, 0);
  ctx.lineTo(gx + gw, GROUND);
  ctx.closePath();
  ctx.clip();
  ctx.fillStyle = wood(ctx);
  ctx.fillRect(gx, gy, gw, GROUND - gy);
  const shadowG = ctx.createLinearGradient(0, gy, 0, GROUND);
  shadowG.addColorStop(0, 'rgba(0,0,0,0.55)');
  shadowG.addColorStop(1, 'rgba(0,0,0,0.15)');
  ctx.fillStyle = shadowG;
  ctx.fillRect(gx, gy, gw, GROUND - gy);
  // iron bands + studs
  ctx.fillStyle = '#2a2a30';
  for (const by of [gy + 26, GROUND - 14]) {
    ctx.fillRect(gx, by, gw, 4);
    ctx.fillStyle = '#6a6e78';
    for (let k = 0; k < 7; k++) { ctx.beginPath(); ctx.arc(gx + 4 + k * 7.7, by + 2, 1.3, 0, Math.PI * 2); ctx.fill(); }
    ctx.fillStyle = '#2a2a30';
  }
  // door split + ring handles
  ctx.fillStyle = 'rgba(0,0,0,0.6)';
  ctx.fillRect(TX - 0.8, gy, 1.6, GROUND - gy);
  ctx.strokeStyle = '#8a7a4a';
  ctx.lineWidth = 1.5;
  for (const dx of [-6, 6]) { ctx.beginPath(); ctx.arc(TX + dx, GROUND - 30, 3, 0, Math.PI * 2); ctx.stroke(); }
  // portcullis teeth peeking from above
  ctx.strokeStyle = '#2e2e34';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  for (let k = 1; k < 7; k++) { ctx.moveTo(gx + k * (gw / 7), gy - 2); ctx.lineTo(gx + k * (gw / 7), gy + 12); }
  ctx.moveTo(gx, gy + 8);
  ctx.lineTo(gx + gw, gy + 8);
  ctx.stroke();
  ctx.restore();
  // hanging banners either side of the gate
  for (const s of [-1, 1]) {
    const bx = TX + s * 52;
    const by = top + 10;
    const wv = Math.sin(t * 2 + s) * 1.5;
    const bg = ctx.createLinearGradient(bx - 9, 0, bx + 9, 0);
    bg.addColorStop(0, '#6e1414');
    bg.addColorStop(0.5, '#b82a24');
    bg.addColorStop(1, '#6e1414');
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.moveTo(bx - 9, by);
    ctx.lineTo(bx + 9, by);
    ctx.lineTo(bx + 9 + wv, by + 34);
    ctx.lineTo(bx + wv, by + 28);
    ctx.lineTo(bx - 9 + wv, by + 34);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#e0b830';
    ctx.font = 'bold 11px serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('♛', bx + wv * 0.5, by + 14);
    ctx.fillStyle = '#4a3a1a';
    ctx.fillRect(bx - 11, by - 2, 22, 3);
  }
  // torches in iron sconces
  for (const s of [-1, 1]) {
    const tx = TX + s * 36;
    const ty = GROUND - 52;
    ctx.fillStyle = '#2a2a30';
    ctx.fillRect(tx - 1.5, ty + 2, 3, 12);
    ctx.fillRect(tx - 4, ty, 8, 3);
    ctx.fillStyle = '#4a2a14';
    ctx.fillRect(tx - 2, ty - 6, 4, 7);
    const fl = 1 + Math.sin(t * 15 + s) * 0.2 + Math.random() * 0.1;
    const gl = ctx.createRadialGradient(tx, ty - 10, 1, tx, ty - 10, 30);
    gl.addColorStop(0, 'rgba(255,200,90,0.75)');
    gl.addColorStop(1, 'rgba(255,140,40,0)');
    ctx.fillStyle = gl;
    ctx.fillRect(tx - 30, ty - 40, 60, 60);
    ctx.fillStyle = '#ff9a2e';
    ctx.beginPath();
    ctx.ellipse(tx, ty - 11, 4 * fl, 8 * fl, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff2b0';
    ctx.beginPath();
    ctx.ellipse(tx, ty - 9, 1.8 * fl, 4 * fl, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // crest over the gate
  ctx.fillStyle = '#c9a227';
  ctx.strokeStyle = '#6b4a00';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(TX - 12, top + 6);
  ctx.lineTo(TX + 12, top + 6);
  ctx.lineTo(TX + 12, top + 18);
  ctx.lineTo(TX, top + 27);
  ctx.lineTo(TX - 12, top + 18);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#7a1a1a';
  ctx.font = 'bold 12px serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('♛', TX, top + 15);
  cornice(ctx, x, top + 1, w);
  for (let k = 0; k < f.level; k++) {
    ctx.fillStyle = '#ffd34d';
    ctx.strokeStyle = '#6b4a00';
    ctx.lineWidth = 1;
    star(ctx, TX - (f.level - 1) * 6 + k * 12, top - 12, 4.5);
  }
  if (g.state === 'over') {
    ctx.fillStyle = 'rgba(20,10,10,0.6)';
    ctx.fillRect(x, top, w, KEEP_H);
  }
}

function drawRoof(ctx: CanvasRenderingContext2D, y: number, t: number, fallen: boolean) {
  if (fallen) return;
  const x0 = TX - HALF - 14;
  const x1 = TX + HALF + 14;
  // battlements (merlons) with stone texture
  for (let k = 0; k < 7; k++) {
    const mx = TX - HALF + 2 + k * 24;
    stoneWall(ctx, mx, y - 14, 14, 14, '#c8c2b4', stoneSmall(ctx));
    ctx.strokeStyle = 'rgba(30,25,20,0.5)';
    ctx.lineWidth = 1;
    ctx.strokeRect(mx, y - 14, 14, 14);
  }
  const peak = y - 74;
  const base = y - 12;
  // eave shadow
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(TX, base + 2, (x1 - x0) / 2 - 10, 4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(x0 + 10, base);
  ctx.lineTo(TX, peak);
  ctx.lineTo(x1 - 10, base);
  ctx.quadraticCurveTo(TX, base + 6, x0 + 10, base);
  ctx.closePath();
  ctx.clip();
  const rg = ctx.createLinearGradient(x0, 0, x1, 0);
  rg.addColorStop(0, '#4a1410');
  rg.addColorStop(0.35, '#a83a2a');
  rg.addColorStop(0.55, '#c24a34');
  rg.addColorStop(1, '#3e100c');
  ctx.fillStyle = rg;
  ctx.fillRect(x0, peak, x1 - x0, base - peak + 8);
  // rows of rounded shingles
  const rows = 8;
  for (let r = 0; r < rows; r++) {
    const yy = peak + 6 + r * ((base - peak) / rows);
    const off = r % 2 ? 0 : 5;
    for (let xx = x0 - 10 + off; xx < x1 + 10; xx += 10) {
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ctx.beginPath();
      ctx.arc(xx + 5, yy + 2, 5, 0, Math.PI);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,200,170,0.18)';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.arc(xx + 5, yy, 5, Math.PI * 0.1, Math.PI * 0.9);
      ctx.stroke();
    }
  }
  ctx.restore();
  // ridge edges
  ctx.strokeStyle = '#2a0a08';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x0 + 10, base);
  ctx.lineTo(TX, peak);
  ctx.lineTo(x1 - 10, base);
  ctx.stroke();
  // finial + flagpole
  ctx.fillStyle = '#c9a227';
  ctx.beginPath();
  ctx.arc(TX, peak - 2, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#3a2a1a';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(TX, peak - 4);
  ctx.lineTo(TX, peak - 44);
  ctx.stroke();
  // royal pennant with shading
  ctx.beginPath();
  ctx.moveTo(TX, peak - 44);
  for (let k = 0; k <= 12; k++) ctx.lineTo(TX + k * 3.6, peak - 44 + k * 0.6 + Math.sin(t * 5 - k * 0.6) * 3 * (k / 12));
  for (let k = 12; k >= 0; k--) ctx.lineTo(TX + k * 3.6, peak - 28 - k * 0.6 + Math.sin(t * 5 - k * 0.6) * 3 * (k / 12));
  ctx.closePath();
  const fg = ctx.createLinearGradient(TX, 0, TX + 44, 0);
  fg.addColorStop(0, '#ffe27a');
  fg.addColorStop(1, '#c9921a');
  ctx.fillStyle = fg;
  ctx.fill();
  ctx.strokeStyle = 'rgba(80,50,0,0.5)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = '#8a1a1a';
  ctx.font = 'bold 10px serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('♛', TX + 14, peak - 36 + Math.sin(t * 5 - 2.4) * 1.2);
}

// ---------------- units ----------------
function drawSoldier(ctx: CanvasRenderingContext2D, s: Soldier, t: number) {
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath();
  ctx.ellipse(s.x, GROUND + 2, 11, 3, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.save();
  ctx.translate(s.x, GROUND);
  ctx.scale(s.face, 1);
  drawSoldierSprite(ctx, s, t);
  ctx.restore();
  hpBar(ctx, s.x, GROUND - 46, 22, s.hp / s.maxHp, '#5ee06b');
}

function hpBar(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, pct: number, col: string) {
  if (pct >= 0.999) return;
  ctx.fillStyle = 'rgba(0,0,0,0.6)';
  ctx.fillRect(x - w / 2 - 1, y - 1, w + 2, 5);
  ctx.fillStyle = col;
  ctx.fillRect(x - w / 2, y, w * Math.max(0, pct), 3);
}

/** ground enemies walk in a few depth lanes on the road so crowds do not stack on one line */
export function laneOf(e: Enemy) {
  if (e.def.flying || e.climbing || e.y < GROUND - 1) return 0;
  return ((e.uid * 0.618034) % 1) * 18;
}

function drawEnemy(ctx: CanvasRenderingContext2D, e: Enemy, t: number) {
  const lane = laneOf(e);
  e.y += lane;
  try { drawEnemyBody(ctx, e, t); } finally { e.y -= lane; }
}

function drawEnemyBody(ctx: CanvasRenderingContext2D, e: Enemy, t: number) {
  const d = e.def;
  const s = e.size;
  if (e.climbing) {
    // grappling rope from the battlements
    ctx.strokeStyle = '#c8b080';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(e.x + e.dir * 4, e.y - s * 2.2);
    ctx.lineTo(e.x + e.dir * 6, e.y - s * 2.2 - 400);
    ctx.stroke();
  }
  if (e.elite) {
    const col = ELITES[e.elite].color;
    const cy = e.y - s * 1.2;
    // elite marker: a plain ring at the feet (no glow)
    ctx.strokeStyle = hexA(col, 0.85);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(e.x, e.y + 1, s * 1.1, s * 0.32, 0, 0, Math.PI * 2);
    ctx.stroke();
    void cy;
    if (e.elite === 'swift' && e.state === 'walk') {
      ctx.strokeStyle = hexA(col, 0.6);
      ctx.lineWidth = 2;
      for (let k = 0; k < 3; k++) {
        const yy = e.y - s * (0.6 + k * 0.6);
        ctx.beginPath();
        ctx.moveTo(e.x - e.dir * s * 1.1, yy);
        ctx.lineTo(e.x - e.dir * (s * 2.2 + Math.random() * 8), yy);
        ctx.stroke();
      }
    }
  }
  ctx.save();
  ctx.translate(e.x, e.y);
  if (!d.flying) {
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath();
    ctx.ellipse(0, 2, s * 0.9, s * 0.25, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.scale(e.dir, 1);
  if (e.flash > 0 && !d.boss) {
    const f = Math.min(1, e.flash);
    ctx.translate(-f * 3, 0);
    ctx.scale(1 + f * 0.08, 1 - f * 0.08);
  }
  drawEnemyFast(ctx, e, t);
  ctx.restore();

  // status effects
  if (e.freezeT > 0) {
    ctx.fillStyle = 'rgba(180,235,255,0.35)';
    ctx.strokeStyle = 'rgba(220,250,255,0.8)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(e.x - s, e.y - s * 2.4, s * 2, s * 2.4, 4);
    ctx.fill();
    ctx.stroke();
  } else if (e.slowT > 0) {
    ctx.fillStyle = 'rgba(150,220,255,0.8)';
    for (let k = 0; k < 3; k++) ctx.fillRect(e.x - s + k * s * 0.8 + Math.sin(t * 3 + k) * 2, e.y - s * 2.3 - k * 2, 2.5, 2.5);
  }
  if (e.shield > 0) {
    const a = 0.25 + 0.35 * (e.shield / e.maxShield);
    const cy = d.flying ? e.y : e.y - s * 1.25;
    const g = ctx.createRadialGradient(e.x - s * 0.4, cy - s * 0.5, s * 0.2, e.x, cy, s * 1.7);
    g.addColorStop(0, `rgba(200,240,255,${a * 0.2})`);
    g.addColorStop(0.85, `rgba(120,210,255,${a * 0.5})`);
    g.addColorStop(1, `rgba(180,235,255,${a})`);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(e.x, cy, s * 1.5, s * 1.7, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  const barY = d.flying ? e.y - s - 10 : e.y - s * 2.4 - 8;
  if (!d.boss) hpBar(ctx, e.x, barY, Math.max(20, s * 1.8), e.hp / e.maxHp, e.elite ? '#ffb02e' : '#ff5b4b');
  if (e.shield > 0) hpBar(ctx, e.x, barY - 5, Math.max(20, s * 1.8), e.shield / e.maxShield, '#7ad8ff');
  if (e.elite || d.special === 'thief') {
    ctx.font = '800 10px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(0,0,0,0.8)';
    const label = d.special === 'thief' ? (e.fleeing ? `THIEF · ${e.loot}g` : 'THIEF') : ELITES[e.elite!].name.toUpperCase();
    ctx.strokeText(label, e.x, barY - (e.shield > 0 ? 7 : 2));
    ctx.fillStyle = d.special === 'thief' ? '#ffd34d' : ELITES[e.elite!].color;
    ctx.fillText(label, e.x, barY - (e.shield > 0 ? 7 : 2));
  }
}

function hexA(c: string, a: number) {
  const p = parseInt(c.slice(1, 7), 16);
  return `rgba(${(p >> 16) & 255},${(p >> 8) & 255},${p & 255},${a})`;
}

function drawCorpse(ctx: CanvasRenderingContext2D, c: Corpse, t: number) {
  const e = c.e;
  const k = Math.min(1, c.t * 3);
  const fade = Math.max(0, 1 - Math.max(0, c.t - 0.5) / 0.7);
  ctx.save();
  ctx.globalAlpha = fade;
  // flyers and climbers drop to the ground
  const lane = e.y < GROUND - 1 ? 0 : ((e.uid * 0.618034) % 1) * 18;
  const fallY = e.y < GROUND - 1 ? Math.min(GROUND, e.y + 600 * c.t * c.t) : GROUND + lane;
  const ko = 1 - (1 - k) * (1 - k);
  const hop = e.y < GROUND - 1 ? 0 : Math.sin(k * Math.PI) * 9;
  // dust puff where the body lands
  if (c.t > 0.25 && c.t < 0.9) {
    const dk = (c.t - 0.25) / 0.65;
    ctx.fillStyle = `rgba(150,130,100,${0.35 * (1 - dk)})`;
    for (let j = -1; j <= 1; j++) {
      ctx.beginPath();
      ctx.ellipse(e.x - e.dir * 16 + j * (6 + dk * 14), (e.y < GROUND - 1 ? GROUND : GROUND + lane) - 2 - dk * 4, 5 + dk * 8, 3 + dk * 3, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.translate(e.x - e.dir * 16 * ko, fallY - hop);
  ctx.scale(e.dir, 1);
  ctx.rotate(-ko * Math.PI * 0.5);
  const flash = e.flash;
  e.flash = 0;
  drawEnemyFast(ctx, e, t);
  e.flash = flash;
  ctx.restore();
  ctx.globalAlpha = 1;
}

function drawHero(ctx: CanvasRenderingContext2D, g: Game, t: number) {
  const h = g.hero;
  if (g.moveMarker) {
    const m = g.moveMarker;
    ctx.strokeStyle = `rgba(120,200,255,${m.t / 0.8})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(m.x, GROUND + 2, 14 + (0.8 - m.t) * 20, 4 + (0.8 - m.t) * 5, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  if (h.hp <= 0) {
    ctx.font = '800 12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffe27a';
    ctx.strokeStyle = 'rgba(0,0,0,0.8)';
    ctx.lineWidth = 3;
    const txt = `Champion returns in ${Math.ceil(h.respawnT)}s`;
    ctx.strokeText(txt, TX, GROUND - 100);
    ctx.fillText(txt, TX, GROUND - 100);
    return;
  }
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(h.x, GROUND + 2, 16, 4, 0, 0, Math.PI * 2);
  ctx.fill();
  // golden hero glow
  ctx.save();
  ctx.translate(h.x, GROUND);
  ctx.scale(h.dir, 1);
  drawHeroSprite(ctx, h, t);
  ctx.restore();
  hpBar(ctx, h.x, GROUND - 64, 34, h.hp / h.maxHp, '#5ee06b');
  ctx.fillStyle = '#2a4ab8';
  ctx.strokeStyle = '#ffe27a';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(h.x - 22, GROUND - 62, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#fff';
  ctx.font = '800 9px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(h.level), h.x - 22, GROUND - 61.5);
}

function drawLoot(ctx: CanvasRenderingContext2D, l: Loot, t: number) {
  if (l.life < 3 && Math.floor(t * 8) % 2 === 0) return; // blink before vanishing
  const bob = l.vy === 0 ? Math.sin(t * 4 + l.uid) * 3 : 0;
  const x = l.x;
  const y = l.y + bob;
  const col = l.kind === 'gold' ? '#ffd34d' : l.kind === 'rage' ? '#ff5b4b' : l.kind === 'heal' ? '#5ee06b' : '#c08bff';
  // beam of light + glow so players notice it
  const beam = ctx.createLinearGradient(0, y - 90, 0, y);
  beam.addColorStop(0, hexA(col, 0));
  beam.addColorStop(1, hexA(col, 0.35));
  ctx.fillStyle = beam;
  ctx.fillRect(x - 6, y - 90, 12, 90);
  ctx.strokeStyle = 'rgba(20,10,5,0.7)';
  ctx.lineWidth = 1.2;
  if (l.kind === 'gold') {
    // small treasure chest
    const wg = ctx.createLinearGradient(0, y - 10, 0, y + 8);
    wg.addColorStop(0, '#a8682a');
    wg.addColorStop(1, '#5a3414');
    ctx.fillStyle = wg;
    ctx.beginPath();
    ctx.roundRect(x - 11, y - 4, 22, 12, 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#8a4a1a';
    ctx.beginPath();
    ctx.ellipse(x, y - 4, 11, 6, 0, Math.PI, 0);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#e0b830';
    ctx.fillRect(x - 11, y - 5, 22, 2.5);
    ctx.fillRect(x - 2, y - 4, 4, 6);
    ctx.fillStyle = '#ffe680';
    for (let k = 0; k < 3; k++) { ctx.beginPath(); ctx.arc(x - 5 + k * 5, y - 8, 2.5, 0, Math.PI * 2); ctx.fill(); }
  } else if (l.kind === 'gem') {
    ctx.fillStyle = '#c08bff';
    ctx.beginPath();
    ctx.moveTo(x, y - 12);
    ctx.lineTo(x + 9, y - 4);
    ctx.lineTo(x, y + 8);
    ctx.lineTo(x - 9, y - 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    ctx.beginPath();
    ctx.moveTo(x, y - 12);
    ctx.lineTo(x + 3, y - 4);
    ctx.lineTo(x - 4, y - 4);
    ctx.closePath();
    ctx.fill();
  } else {
    // potion flask
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(x, y, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = 'rgba(220,240,255,0.5)';
    ctx.fillRect(x - 3, y - 15, 6, 8);
    ctx.fillStyle = '#7a4a1a';
    ctx.fillRect(x - 3.5, y - 18, 7, 4);
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    ctx.beginPath();
    ctx.arc(x - 3, y - 3, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
  // sparkle
  const sp = (t * 2 + l.uid) % 1;
  ctx.fillStyle = `rgba(255,255,255,${1 - sp})`;
  ctx.fillRect(x + 8 - sp * 4, y - 14 - sp * 10, 2, 2);
}

function drawProjectiles(ctx: CanvasRenderingContext2D, g: Game) {
  for (const p of g.projectiles) {
    const ang = Math.atan2(p.vy, p.vx);
    switch (p.kind) {
      case 'arrow':
      case 'enemyArrow': {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(ang);
        ctx.strokeStyle = p.kind === 'arrow' ? '#5a3a1a' : '#2a3a10';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-12, 0);
        ctx.lineTo(4, 0);
        ctx.stroke();
        ctx.fillStyle = p.crit ? '#ff9a3d' : '#cfd3dc';
        ctx.beginPath();
        ctx.moveTo(7, 0);
        ctx.lineTo(2, -3);
        ctx.lineTo(2, 3);
        ctx.fill();
        ctx.fillStyle = '#eee';
        ctx.fillRect(-13, -2, 4, 4);
        ctx.restore();
        break;
      }
      case 'bolt': {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(ang);
        ctx.strokeStyle = '#7a5a3a';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(-26, 0);
        ctx.lineTo(10, 0);
        ctx.stroke();
        ctx.fillStyle = '#d8dce6';
        ctx.beginPath();
        ctx.moveTo(16, 0);
        ctx.lineTo(8, -5);
        ctx.lineTo(8, 5);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.3)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-60, 0);
        ctx.lineTo(-26, 0);
        ctx.stroke();
        ctx.restore();
        break;
      }
      case 'cannon':
      case 'rock': {
        ctx.fillStyle = p.kind === 'cannon' ? '#1e1e22' : '#7a6a5a';
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.kind === 'cannon' ? 6 : 8, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.3)';
        ctx.beginPath();
        ctx.arc(p.x - 2, p.y - 2, 2, 0, Math.PI * 2);
        ctx.fill();
        break;
      }
      case 'fireball':
      case 'magic':
      case 'meteor': {
        const r = p.kind === 'meteor' ? 22 : p.kind === 'fireball' ? 12 : 8;
        const c = p.kind === 'magic' ? ['#f0e0ff', '#9a5bff'] : ['#fff2b0', '#ff5a1e'];
        const gr = ctx.createRadialGradient(p.x, p.y, 1, p.x, p.y, r * 2);
        gr.addColorStop(0, c[0]);
        gr.addColorStop(0.35, c[1]);
        gr.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = gr;
        ctx.fillRect(p.x - r * 2, p.y - r * 2, r * 4, r * 4);
        if (p.kind === 'meteor') {
          ctx.fillStyle = '#4a3020';
          ctx.beginPath();
          ctx.arc(p.x, p.y, r * 0.7, 0, Math.PI * 2);
          ctx.fill();
        }
        break;
      }
    }
  }
}

function drawFx(ctx: CanvasRenderingContext2D, g: Game) {
  for (const r of g.rings) {
    const a = r.life / r.max;
    ctx.strokeStyle = r.color;
    ctx.globalAlpha = a;
    ctx.lineWidth = 3 + a * 4;
    ctx.beginPath();
    ctx.arc(r.x, r.y, Math.max(1, r.r), 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  for (const b of g.bolts) {
    ctx.strokeStyle = b.color;
    ctx.lineWidth = 4;
    ctx.globalAlpha = b.life / 0.18;
    ctx.beginPath();
    b.pts.forEach((p, k) => (k ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
    const a = ctx.globalAlpha;
    ctx.globalAlpha = a * 0.3;
    ctx.lineWidth = 11;
    ctx.stroke();
    ctx.globalAlpha = a;
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  for (const p of g.particles) {
    const a = Math.max(0, p.life / p.max);
    ctx.globalAlpha = p.kind === 'smoke' ? a * 0.5 : a;
    ctx.fillStyle = p.color;
    if (p.kind === 'smoke') {
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (2 - a), 0, Math.PI * 2);
      ctx.fill();
    } else if (p.kind === 'glow' || p.kind === 'snow') {
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    }
  }
  ctx.globalAlpha = 1;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const tx of g.texts) {
    ctx.globalAlpha = Math.min(1, tx.life * 2);
    ctx.font = `800 ${tx.size}px system-ui, "Segoe UI Emoji", sans-serif`;
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(0,0,0,0.75)';
    ctx.strokeText(tx.text, tx.x, tx.y);
    ctx.fillStyle = tx.color;
    ctx.fillText(tx.text, tx.x, tx.y);
  }
  ctx.globalAlpha = 1;
}

function drawMeteorCursor(ctx: CanvasRenderingContext2D, x: number, t: number) {
  ctx.save();
  ctx.strokeStyle = '#ff7a3b';
  ctx.fillStyle = 'rgba(255,122,59,0.15)';
  ctx.lineWidth = 3;
  ctx.setLineDash([10, 6]);
  ctx.lineDashOffset = -t * 40;
  ctx.beginPath();
  ctx.ellipse(x, GROUND, 140, 26, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.beginPath();
  ctx.moveTo(x, GROUND - 120);
  ctx.lineTo(x, GROUND - 10);
  ctx.stroke();
  ctx.restore();
}

export function enemyName(id: string) {
  return ENEMIES[id as keyof typeof ENEMIES]?.name ?? id;
}
