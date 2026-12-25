import type { GameEvent } from '../systems/game';

/** All sounds are made on the fly with Web Audio. Silent until the first tap. */
class Sound {
  private ctx: AudioContext | null = null;
  private out: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private level = 0.6;
  private last = new Map<string, number>();
  private song = 0;
  private playing = false;
  music = false;

  unlock(): void {
    try {
      if (!this.ctx) {
        this.ctx = new AudioContext();
        this.out = this.ctx.createGain(); this.out.gain.value = this.level;
        this.out.connect(this.ctx.createDynamicsCompressor()).connect(this.ctx.destination);
        this.noise = this.ctx.createBuffer(1, this.ctx.sampleRate, this.ctx.sampleRate);
        const d = this.noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      }
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      if (!this.playing) { this.playing = true; window.setInterval(() => this.bar(), 400); }
    } catch { this.ctx = null; }
  }
  setLevel(v: number, muted: boolean): void { this.level = muted ? 0 : v; if (this.ctx && this.out) this.out.gain.setTargetAtTime(this.level, this.ctx.currentTime, 0.02); }
  sleep(on: boolean): void { if (!this.ctx) return; if (on) void this.ctx.suspend(); else void this.ctx.resume(); }

  /** A quiet pentatonic tune, one note at a time. */
  private bar(): void {
    if (!this.music || !this.ctx || this.ctx.state !== 'running' || !this.level) return;
    const scale = [262, 294, 330, 392, 440, 523, 587, 659], i = this.song++;
    const tune = [0, -1, 2, 3, -1, 4, 3, -1, 2, -1, 3, 5, -1, 4, -1, -1, 5, -1, 4, 3, -1, 2, 3, -1, 1, -1, 2, 0, -1, -1, -1, -1];
    const n = tune[i % tune.length]; if (n >= 0) this.tone(scale[n], 0.5, 0.028, 'triangle');
    if (i % 8 === 0) this.tone([131, 110, 98, 131][Math.floor(i / 8) % 4], 1.4, 0.035, 'sine');
  }
  private ready(key: string, gap: number): boolean { if (!this.ctx || !this.level || this.ctx.state !== 'running') return false; const n = this.ctx.currentTime; if (n - (this.last.get(key) ?? -9) < gap) return false; this.last.set(key, n); return true; }
  private tone(f: number, dur: number, v: number, wave: OscillatorType = 'sine', delay = 0, to?: number): void {
    if (!this.ctx || !this.out) return;
    const t = this.ctx.currentTime + delay, o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = wave; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.out); o.start(t); o.stop(t + dur + 0.02);
  }
  private hiss(dur: number, v: number, f: number): void {
    if (!this.ctx || !this.out || !this.noise) return;
    const t = this.ctx.currentTime, s = this.ctx.createBufferSource(), b = this.ctx.createBiquadFilter(), g = this.ctx.createGain();
    s.buffer = this.noise; b.type = 'bandpass'; b.frequency.value = f; g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(b).connect(g).connect(this.out); s.start(t, Math.random() * 0.5, dur);
  }
  private run(notes: number[], gap: number, dur: number, v: number, wave: OscillatorType = 'triangle'): void { notes.forEach((f, i) => this.tone(f, dur, v, wave, i * gap)); }

  hear(e: GameEvent): void {
    switch (e.type) {
      case 'work': if (e.station === 11 && this.ready('pop', 0.9)) { this.tone(150, 0.16, 0.07, 'sine', 0, 50); this.hiss(0.12, 0.05, 1600); } else if (this.ready('work', 0.5)) this.hiss(0.05, 0.016, 700 + e.station * 130); break;
      case 'sale': if (this.ready('sale', 0.4)) this.run(e.crit ? [784, 988, 1175, 1568, 1976] : [880, 1175], 0.06, 0.16, e.crit ? 0.08 : 0.04); break;
      case 'sell': if (this.ready('sell', 0.7)) this.tone(1175, 0.09, 0.014); break;
      case 'harvest': if (this.ready('harvest', 0.05)) this.hiss(0.06, 0.05, 2600); break;
      case 'build': case 'plot': if (this.ready('up', 0.06)) this.run([523, 698, 880], 0.05, 0.14, 0.06); break;
      case 'house': case 'plant': if (this.ready('up', 0.06)) this.run([523, 659, 784, 1047], 0.06, 0.16, 0.06); break;
      case 'guest': if (this.ready('guest', 0.8)) this.tone(1319, 0.12, 0.02); break;
      case 'collect': if (this.ready('collect', 0.1)) this.run([988, 1319, 1568, 1976], 0.05, 0.18, 0.07); break;
      case 'upgrade': if (this.ready('up', 0.06)) this.run([587, 784, 988], 0.05, 0.14, 0.06); break;
      case 'buy': case 'fix': this.run([659, 880, 1175], 0.05, 0.15, 0.06); break;
      case 'error': if (this.ready('error', 0.2)) this.run([220, 175], 0.08, 0.14, 0.06, 'square'); break;
      case 'jam': this.run([330, 247, 330, 247], 0.12, 0.12, 0.04, 'square'); break;
      case 'tap': if (this.ready('tap', 0.04)) this.tone(720, 0.06, 0.05, 'triangle'); break;
      case 'pick': case 'visitor': this.run([1047, 1568], 0.05, 0.14, 0.06); break;
      case 'overdrive': this.tone(130, 0.7, 0.1, 'sawtooth', 0, 520); this.run([523, 784, 1047, 1568], 0.08, 0.25, 0.06); break;
      case 'overdriveEnd': this.tone(420, 0.5, 0.05, 'sawtooth', 0, 120); break;
      case 'rain': this.hiss(1, 0.05, 3000); break;
      case 'gift': case 'celebrate': this.run([523, 659, 784, 1047, 1319, 1568], 0.08, 0.35, 0.08); break;
      case 'gold': if (this.ready('gold', 0.6)) this.run([1568, 2093], 0.06, 0.2, 0.035); break;
    }
  }
}
export const sound = new Sound();
