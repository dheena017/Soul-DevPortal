// Tiny synthesised sound effects, no audio files needed.
export type Sfx =
  | 'arrow' | 'cannon' | 'boom' | 'zap' | 'frost' | 'hit' | 'wall' | 'coin' | 'build' | 'upgrade'
  | 'sell' | 'wave' | 'waveEnd' | 'boss' | 'death' | 'ruin' | 'meteor' | 'click' | 'error' | 'perk' | 'lose' | 'win' | 'heal' | 'bolt';

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let noise: AudioBuffer | null = null;
let muted = localStorage.getItem('tsd_muted') === '1';
let volume = 0.5;
const last: Partial<Record<Sfx, number>> = {};

export function isMuted() { return muted; }
export function setMuted(m: boolean) {
  muted = m;
  localStorage.setItem('tsd_muted', m ? '1' : '0');
  if (master) master.gain.value = m ? 0 : volume;
}

function ensure() {
  if (ctx) return ctx;
  try {
    ctx = new AudioContext();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : volume;
    master.connect(ctx.destination);
    noise = ctx.createBuffer(1, ctx.sampleRate * 0.6, ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  } catch {
    ctx = null;
  }
  return ctx;
}

export function unlockAudio() {
  const c = ensure();
  if (c && c.state === 'suspended') void c.resume();
}

function tone(freq: number, dur: number, type: OscillatorType, vol: number, slide = 0, delay = 0) {
  const c = ctx!;
  const t0 = c.currentTime + delay;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t0);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq * slide), t0 + dur);
  g.gain.setValueAtTime(vol, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g).connect(master!);
  o.start(t0);
  o.stop(t0 + dur + 0.02);
}

function burst(dur: number, vol: number, freq: number, q = 1, delay = 0) {
  const c = ctx!;
  const t0 = c.currentTime + delay;
  const s = c.createBufferSource();
  s.buffer = noise;
  const f = c.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.setValueAtTime(freq, t0);
  f.frequency.exponentialRampToValueAtTime(Math.max(60, freq * 0.2), t0 + dur);
  f.Q.value = q;
  const g = c.createGain();
  g.gain.setValueAtTime(vol, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  s.connect(f).connect(g).connect(master!);
  s.start(t0);
  s.stop(t0 + dur + 0.02);
}

const GAP: Partial<Record<Sfx, number>> = { arrow: 70, hit: 50, coin: 60, zap: 80, wall: 90, death: 50, cannon: 90, boom: 80, frost: 150, heal: 400, bolt: 100 };

let quiet = false;
/** Silence game sounds (used by the menu's background battle). */
export function setQuiet(q: boolean) { quiet = q; }

export function sfx(name: Sfx) {
  if (muted || quiet) return;
  const c = ensure();
  if (!c || !master || c.state !== 'running') return;
  const now = performance.now();
  const gap = GAP[name] ?? 0;
  if (gap && (last[name] ?? 0) + gap > now) return;
  last[name] = now;
  switch (name) {
    case 'arrow': burst(0.08, 0.12, 3500, 2); break;
    case 'bolt': burst(0.15, 0.2, 1800, 3); tone(180, 0.12, 'sawtooth', 0.05, 0.5); break;
    case 'cannon': burst(0.25, 0.3, 900); tone(90, 0.2, 'sine', 0.25, 0.4); break;
    case 'boom': burst(0.5, 0.35, 700); tone(60, 0.4, 'sine', 0.3, 0.5); break;
    case 'meteor': burst(0.9, 0.5, 1200); tone(50, 0.8, 'sine', 0.4, 0.4); break;
    case 'zap': tone(900, 0.12, 'sawtooth', 0.06, 0.3); burst(0.1, 0.08, 6000, 4); break;
    case 'frost': tone(1400, 0.3, 'triangle', 0.05, 0.6); break;
    case 'hit': tone(220, 0.06, 'square', 0.04, 0.6); break;
    case 'wall': burst(0.12, 0.15, 500); break;
    case 'coin': tone(1300, 0.06, 'square', 0.04); tone(1750, 0.1, 'square', 0.04, 1, 0.05); break;
    case 'build': burst(0.15, 0.2, 800); tone(330, 0.12, 'triangle', 0.12, 1, 0.05); tone(495, 0.15, 'triangle', 0.12, 1, 0.12); break;
    case 'upgrade': [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.15, 'triangle', 0.1, 1, i * 0.06)); break;
    case 'sell': tone(600, 0.1, 'triangle', 0.1, 0.5); break;
    case 'wave': tone(196, 0.5, 'sawtooth', 0.08); tone(294, 0.6, 'sawtooth', 0.07, 1, 0.15); break;
    case 'waveEnd': [392, 523, 659].forEach((f, i) => tone(f, 0.25, 'triangle', 0.1, 1, i * 0.1)); break;
    case 'boss': tone(80, 1.2, 'sawtooth', 0.15, 0.7); tone(120, 1.2, 'sawtooth', 0.1, 0.7, 0.2); break;
    case 'death': tone(300, 0.1, 'square', 0.04, 0.4); break;
    case 'ruin': burst(0.7, 0.35, 600); tone(70, 0.6, 'sine', 0.2, 0.5); break;
    case 'click': tone(700, 0.04, 'square', 0.05); break;
    case 'error': tone(160, 0.15, 'square', 0.07, 0.8); break;
    case 'perk': [523, 784, 1047, 1568].forEach((f, i) => tone(f, 0.3, 'sine', 0.1, 1, i * 0.08)); break;
    case 'heal': tone(880, 0.25, 'sine', 0.04, 1.3); break;
    case 'lose': [392, 330, 262, 196].forEach((f, i) => tone(f, 0.4, 'triangle', 0.12, 1, i * 0.25)); break;
    case 'win': [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone(f, 0.3, 'triangle', 0.12, 1, i * 0.15)); break;
  }
}
