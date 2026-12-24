import type { Sound } from './types';

class Synth {
  private ctx: AudioContext | null = null;
  muted = false;

  private ac(): AudioContext | null {
    if (this.muted) return null;
    if (!this.ctx) {
      try {
        this.ctx = new AudioContext();
      } catch {
        return null;
      }
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
    return this.ctx;
  }

  private tone(freq: number, dur: number, type: OscillatorType = 'sine', vol = 0.15, delay = 0, slideTo?: number) {
    const ctx = this.ac();
    if (!ctx) return;
    const t = ctx.currentTime + delay;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(ctx.destination);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  private noise(dur: number, freq: number, q: number, vol: number, delay = 0, type: BiquadFilterType = 'bandpass') {
    const ctx = this.ac();
    if (!ctx) return;
    const t = ctx.currentTime + delay;
    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    const g = ctx.createGain();
    g.gain.value = vol;
    src.connect(f).connect(g).connect(ctx.destination);
    src.start(t);
  }

  shake(profile: Record<Sound, number>) {
    for (let k = 0; k < 6; k++) {
      const d = k * 0.11;
      this.noise(0.06, 300, 1, 0.25, d, 'lowpass');
      if (profile.soft) this.noise(0.09, 600, 0.6, 0.12 * profile.soft, d);
      if (profile.clunk) this.tone(90 + Math.random() * 30, 0.08, 'triangle', 0.08 * profile.clunk, d + 0.02);
      if (profile.rattle) this.noise(0.03, 4200, 6, 0.18 * profile.rattle, d + 0.03);
      if (profile.slosh) this.noise(0.12, 900, 3, 0.12 * profile.slosh, d + 0.01);
      if (profile.jingle) this.tone(2400 + Math.random() * 1600, 0.12, 'sine', 0.04 * profile.jingle, d + 0.04);
    }
  }
  thud() {
    this.tone(70, 0.25, 'sine', 0.3, 0, 40);
    this.noise(0.08, 200, 1, 0.3, 0, 'lowpass');
  }
  xray() {
    this.tone(220, 1.2, 'sawtooth', 0.03, 0, 880);
    this.tone(1760, 0.08, 'square', 0.03, 1.1);
  }
  bark() {
    this.tone(520, 0.09, 'sawtooth', 0.12, 0, 300);
    this.tone(560, 0.09, 'sawtooth', 0.12, 0.18, 320);
  }
  sniff() {
    for (let i = 0; i < 4; i++) this.noise(0.05, 2500, 2, 0.15, i * 0.12);
  }
  bid(player: boolean) {
    this.tone(player ? 880 : 520, 0.07, 'square', 0.06);
    this.tone(player ? 1320 : 660, 0.07, 'square', 0.05, 0.06);
  }
  gavel() {
    this.noise(0.05, 800, 1, 0.6, 0, 'lowpass');
    this.tone(160, 0.15, 'triangle', 0.3);
  }
  tick() {
    this.tone(1200, 0.03, 'square', 0.03);
  }
  pop(tier: number) {
    const base = [440, 560, 700, 880][tier];
    this.tone(base, 0.12, 'triangle', 0.12);
    if (tier >= 2) this.tone(base * 1.5, 0.2, 'sine', 0.1, 0.08);
    if (tier === 3) [1, 1.25, 1.5, 2].forEach((m, i) => this.tone(base * m, 0.3, 'sine', 0.08, 0.15 + i * 0.08));
  }
  coin() {
    this.tone(988, 0.08, 'square', 0.06);
    this.tone(1319, 0.25, 'square', 0.06, 0.08);
  }
  lose() {
    this.tone(330, 0.3, 'triangle', 0.1, 0, 200);
  }
  conveyor() {
    this.noise(0.5, 150, 0.8, 0.12, 0, 'lowpass');
  }
}

export const sfx = new Synth();
