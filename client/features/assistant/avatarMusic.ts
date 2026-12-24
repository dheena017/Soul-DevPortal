/**
 * Zero-dependency Web Audio music synthesizer + local audio file player for Soul AI Avatar.
 * Lets users give Soul a song (built-in synth tracks OR their own MP3/WAV/OGG/M4A file)
 * with live beat energy & spectrum bars so the avatar dances in sync.
 * Also provides subtle optional mechanical key-click & mouse-click feedback sounds.
 */

export interface AvatarTrack {
  id: string;
  title: string;
  artist: string;
  bpm: number;
  mood: string;
  accent: string;
  customUrl?: string;
}

export const BUILTIN_TRACKS: AvatarTrack[] = [
  {
    id: 'cyber-lofi',
    title: 'Cyber Lo-Fi',
    artist: 'Soul Synth',
    bpm: 88,
    mood: 'Chill',
    accent: '#818cf8',
  },
  {
    id: 'pixel-hop',
    title: 'Pixel Hop',
    artist: 'Soul Chiptune',
    bpm: 124,
    mood: 'Happy',
    accent: '#34d399',
  },
  {
    id: 'midnight-pulse',
    title: 'Midnight Pulse',
    artist: 'Soul Obsidian',
    bpm: 108,
    mood: 'Groove',
    accent: '#c084fc',
  },
  {
    id: 'starlight-box',
    title: 'Starlight Box',
    artist: 'Soul Ambient',
    bpm: 76,
    mood: 'Calm',
    accent: '#fbbf24',
  },
];

export interface MusicSnapshot {
  playing: boolean;
  track: AvatarTrack;
  trackIndex: number;
  tracks: AvatarTrack[];
  volume: number;
  muted: boolean;
  loop: boolean;
  beat: number; // 0..1 instantaneous beat pulse
  bars: number[]; // 12 normalized levels 0..1
  progress: number; // 0..1
  duration: number;
  currentTime: number;
}

type MusicListener = (snap: MusicSnapshot) => void;

const midiToFreq = (midi: number) => 440 * Math.pow(2, (midi - 69) / 12);

interface SynthPattern {
  lead: number[]; // MIDI notes (0 = rest)
  bass: number[];
  chords: number[][];
  kickSteps: number[];
  hatSteps: number[];
  wave: OscillatorType;
}

const PATTERNS: Record<string, SynthPattern> = {
  'cyber-lofi': {
    lead: [69, 0, 72, 76, 74, 0, 72, 69, 67, 0, 71, 74, 72, 0, 69, 67],
    bass: [45, 0, 0, 45, 41, 0, 0, 41, 43, 0, 0, 43, 48, 0, 47, 0],
    chords: [
      [57, 60, 64, 67],
      [53, 57, 60, 64],
      [55, 59, 62, 65],
      [48, 52, 55, 59],
    ],
    kickSteps: [0, 6, 8, 14],
    hatSteps: [2, 6, 10, 14],
    wave: 'triangle',
  },
  'pixel-hop': {
    lead: [72, 76, 79, 84, 79, 76, 74, 79, 72, 76, 79, 81, 79, 74, 72, 0],
    bass: [48, 0, 48, 0, 43, 0, 43, 0, 45, 0, 45, 0, 41, 0, 43, 0],
    chords: [
      [60, 64, 67],
      [55, 59, 62],
      [57, 60, 64],
      [53, 57, 60],
    ],
    kickSteps: [0, 4, 8, 12],
    hatSteps: [2, 4, 6, 8, 10, 12, 14],
    wave: 'square',
  },
  'midnight-pulse': {
    lead: [64, 0, 67, 0, 71, 69, 67, 0, 64, 0, 62, 64, 67, 0, 62, 59],
    bass: [40, 40, 0, 40, 43, 43, 0, 43, 38, 38, 0, 38, 45, 45, 43, 0],
    chords: [
      [52, 55, 59],
      [55, 59, 62],
      [50, 54, 57],
      [57, 60, 64],
    ],
    kickSteps: [0, 4, 8, 12, 14],
    hatSteps: [1, 3, 5, 7, 9, 11, 13, 15],
    wave: 'sawtooth',
  },
  'starlight-box': {
    lead: [76, 0, 79, 0, 83, 0, 79, 0, 74, 0, 78, 0, 81, 0, 76, 0],
    bass: [52, 0, 0, 0, 48, 0, 0, 0, 50, 0, 0, 0, 47, 0, 0, 0],
    chords: [
      [64, 67, 71],
      [60, 64, 67],
      [62, 66, 69],
      [59, 62, 66],
    ],
    kickSteps: [0, 8],
    hatSteps: [4, 12],
    wave: 'sine',
  },
};

const EMPTY_BARS = () => Array(12).fill(0);

class AvatarMusicEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private analyser: AnalyserNode | null = null;
  private audioEl: HTMLAudioElement | null = null;
  private mediaSource: MediaElementAudioSourceNode | null = null;
  private stepTimer: number | null = null;
  private meterRaf: number | null = null;
  private customUrls: string[] = [];

  private tracks: AvatarTrack[] = [...BUILTIN_TRACKS];
  private trackIndex = 0;
  private playing = false;
  private volume = 0.45;
  private muted = false;
  private loop = true;
  private step = 0;
  private beat = 0;
  private bars: number[] = EMPTY_BARS();
  private sfxEnabled = false;
  private listeners = new Set<MusicListener>();

  get sfx() {
    return this.sfxEnabled;
  }

  setSfx(on: boolean) {
    this.sfxEnabled = on;
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) {
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 64;
      this.masterGain.gain.value = this.muted ? 0 : this.volume;
      this.masterGain.connect(this.analyser);
      this.analyser.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private get gainTarget() {
    return this.muted ? 0 : this.volume;
  }

  private emit() {
    const snap = this.snapshot();
    for (const cb of this.listeners) cb(snap);
  }

  snapshot(): MusicSnapshot {
    const track = this.tracks[this.trackIndex] || BUILTIN_TRACKS[0];
    const isCustom = Boolean(track.customUrl && this.audioEl);
    const duration = isCustom && this.audioEl && Number.isFinite(this.audioEl.duration) ? this.audioEl.duration : 16;
    const currentTime = isCustom && this.audioEl ? this.audioEl.currentTime : ((this.step % 16) / 16) * duration;
    return {
      playing: this.playing,
      track,
      trackIndex: this.trackIndex,
      tracks: this.tracks,
      volume: this.volume,
      muted: this.muted,
      loop: this.loop,
      beat: this.beat,
      bars: this.bars,
      progress: duration > 0 ? Math.min(1, Math.max(0, currentTime / duration)) : 0,
      duration,
      currentTime,
    };
  }

  subscribe(listener: MusicListener): () => void {
    this.listeners.add(listener);
    listener(this.snapshot());
    return () => this.listeners.delete(listener);
  }

  private stopTimers() {
    if (this.stepTimer !== null) {
      window.clearInterval(this.stepTimer);
      this.stepTimer = null;
    }
    if (this.meterRaf !== null) {
      window.cancelAnimationFrame(this.meterRaf);
      this.meterRaf = null;
    }
  }

  private scheduleSynthStep() {
    const ctx = this.ensureContext();
    const out = this.masterGain;
    if (!ctx || !out || !this.playing) return;
    const track = this.tracks[this.trackIndex];
    const pattern = PATTERNS[track.id] || PATTERNS['cyber-lofi'];
    const now = ctx.currentTime;
    const stepIdx = this.step % 16;
    const stepSec = 60 / track.bpm / 2;

    // Lead note
    const leadMidi = pattern.lead[stepIdx];
    if (leadMidi > 0) {
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const g = ctx.createGain();
      osc.type = pattern.wave;
      osc.frequency.setValueAtTime(midiToFreq(leadMidi), now);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(pattern.wave === 'sawtooth' ? 1400 : 2200, now);
      const peak = pattern.wave === 'square' ? 0.1 : pattern.wave === 'sawtooth' ? 0.09 : 0.19;
      g.gain.setValueAtTime(0.001, now);
      g.gain.exponentialRampToValueAtTime(peak, now + 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, now + stepSec * 0.92);
      osc.connect(filter);
      filter.connect(g);
      g.connect(out);
      osc.start(now);
      osc.stop(now + stepSec);
    }

    // Bass
    const bassMidi = pattern.bass[stepIdx];
    if (bassMidi > 0) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(midiToFreq(bassMidi), now);
      g.gain.setValueAtTime(0.001, now);
      g.gain.exponentialRampToValueAtTime(0.24, now + 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, now + stepSec * 1.4);
      osc.connect(g);
      g.connect(out);
      osc.start(now);
      osc.stop(now + stepSec * 1.5);
    }

    // Warm chord pad every 4 steps
    if (stepIdx % 4 === 0) {
      const chord = pattern.chords[Math.floor(stepIdx / 4) % pattern.chords.length];
      for (const midi of chord) {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(midiToFreq(midi), now);
        g.gain.setValueAtTime(0.001, now);
        g.gain.linearRampToValueAtTime(0.045, now + 0.08);
        g.gain.exponentialRampToValueAtTime(0.001, now + stepSec * 3.8);
        osc.connect(g);
        g.connect(out);
        osc.start(now);
        osc.stop(now + stepSec * 4);
      }
    }

    // Kick drum
    if (pattern.kickSteps.includes(stepIdx)) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(145, now);
      osc.frequency.exponentialRampToValueAtTime(42, now + 0.14);
      g.gain.setValueAtTime(0.32, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      osc.connect(g);
      g.connect(out);
      osc.start(now);
      osc.stop(now + 0.2);
      this.beat = 1;
    }

    // Hi-hat tick
    if (pattern.hatSteps.includes(stepIdx)) {
      const bufferSize = Math.floor(ctx.sampleRate * 0.04);
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / bufferSize);
      const src = ctx.createBufferSource();
      const hp = ctx.createBiquadFilter();
      const g = ctx.createGain();
      src.buffer = buffer;
      hp.type = 'highpass';
      hp.frequency.value = 6500;
      g.gain.value = 0.06;
      src.connect(hp);
      hp.connect(g);
      g.connect(out);
      src.start(now);
    }

    this.step += 1;
  }

  private startMeterLoop() {
    if (this.meterRaf !== null) window.cancelAnimationFrame(this.meterRaf);
    const freq = this.analyser ? new Uint8Array(this.analyser.frequencyBinCount) : null;
    let lastEmit = 0;
    const loop = (now: number) => {
      if (!this.playing) return;
      if (this.analyser && freq) {
        this.analyser.getByteFrequencyData(freq);
        const bars: number[] = [];
        for (let i = 0; i < 12; i += 1) {
          const idx = Math.min(freq.length - 1, Math.floor((i / 12) * Math.min(freq.length, 20)));
          bars.push(Number((freq[idx] / 255).toFixed(3)));
        }
        this.bars = bars;
        const lowAvg = (bars[0] + bars[1] + bars[2]) / 3;
        this.beat = Math.max(this.beat * 0.88, lowAvg);
      } else {
        this.beat *= 0.88;
        this.bars = this.bars.map((_, i) => Number((0.25 + 0.55 * this.beat * Math.abs(Math.sin(now / 160 + i))).toFixed(3)));
      }
      if (now - lastEmit > 50) {
        lastEmit = now;
        this.emit();
      }
      this.meterRaf = window.requestAnimationFrame(loop);
    };
    this.meterRaf = window.requestAnimationFrame(loop);
  }

  play(index?: number) {
    if (typeof index === 'number' && index >= 0 && index < this.tracks.length) {
      if (index !== this.trackIndex) {
        this.pauseAudioEl();
        this.step = 0;
      }
      this.trackIndex = index;
    }
    this.stopTimers();
    this.playing = true;
    const track = this.tracks[this.trackIndex];
    const ctx = this.ensureContext();

    if (track.customUrl) {
      if (!this.audioEl) {
        this.audioEl = new Audio();
        this.audioEl.crossOrigin = 'anonymous';
        this.audioEl.onended = () => {
          if (this.loop) {
            this.audioEl!.currentTime = 0;
            void this.audioEl!.play().catch(() => {});
          } else {
            this.next();
          }
        };
      }
      if (this.audioEl.src !== track.customUrl) {
        this.audioEl.src = track.customUrl;
      }
      this.audioEl.loop = this.loop;
      this.audioEl.volume = 1;
      if (ctx && this.masterGain && !this.mediaSource) {
        try {
          this.mediaSource = ctx.createMediaElementSource(this.audioEl);
          this.mediaSource.connect(this.masterGain);
        } catch {
          // already connected
        }
      }
      void this.audioEl.play().catch(() => {});
    } else {
      const stepMs = Math.max(120, Math.round((60 / track.bpm / 2) * 1000));
      this.scheduleSynthStep();
      this.stepTimer = window.setInterval(() => this.scheduleSynthStep(), stepMs);
    }

    this.startMeterLoop();
    this.emit();
  }

  private pauseAudioEl() {
    if (this.audioEl) {
      try { this.audioEl.pause(); } catch { /* ignore */ }
    }
  }

  pause() {
    this.playing = false;
    this.stopTimers();
    this.pauseAudioEl();
    this.beat = 0;
    this.bars = EMPTY_BARS();
    this.emit();
  }

  toggle() {
    if (this.playing) this.pause();
    else this.play();
  }

  next() {
    const nextIdx = (this.trackIndex + 1) % this.tracks.length;
    if (this.playing) this.play(nextIdx);
    else {
      this.trackIndex = nextIdx;
      this.step = 0;
      this.emit();
    }
  }

  prev() {
    const prevIdx = (this.trackIndex - 1 + this.tracks.length) % this.tracks.length;
    if (this.playing) this.play(prevIdx);
    else {
      this.trackIndex = prevIdx;
      this.step = 0;
      this.emit();
    }
  }

  setVolume(val: number) {
    this.volume = Math.max(0, Math.min(1, val));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.gainTarget, this.ctx.currentTime, 0.03);
    }
    this.emit();
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.gainTarget, this.ctx.currentTime, 0.03);
    }
    this.emit();
  }

  toggleLoop() {
    this.loop = !this.loop;
    if (this.audioEl) this.audioEl.loop = this.loop;
    this.emit();
  }

  seek(ratio: number) {
    if (this.audioEl && this.tracks[this.trackIndex]?.customUrl && Number.isFinite(this.audioEl.duration)) {
      this.audioEl.currentTime = Math.max(0, Math.min(1, ratio)) * this.audioEl.duration;
      this.emit();
    }
  }

  addLocalFile(file: File): AvatarTrack {
    const url = URL.createObjectURL(file);
    this.customUrls.push(url);
    const cleanName = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim() || 'Custom Song';
    const track: AvatarTrack = {
      id: `custom-${Date.now()}`,
      title: cleanName.slice(0, 36),
      artist: 'Your Song',
      bpm: 112,
      mood: 'Custom',
      accent: '#38bdf8',
      customUrl: url,
    };
    this.tracks = [...this.tracks, track];
    this.play(this.tracks.length - 1);
    return track;
  }

  /** Subtle mechanical keyboard tick sound (when user enables SFX). */
  playKeyClick(heavy = false) {
    if (!this.sfxEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    const base = heavy ? 170 : 320 + Math.random() * 90;
    osc.frequency.setValueAtTime(base, now);
    osc.frequency.exponentialRampToValueAtTime(80, now + 0.032);
    g.gain.setValueAtTime(0.08 * Math.max(0.25, this.volume), now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.035);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.04);
  }

  /** Subtle mouse click tick sound (when user enables SFX). */
  playMouseClick(right = false) {
    if (!this.sfxEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(right ? 540 : 760, now);
    osc.frequency.exponentialRampToValueAtTime(right ? 210 : 280, now + 0.045);
    g.gain.setValueAtTime(0.07 * Math.max(0.25, this.volume), now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.055);
  }

  dispose() {
    this.pause();
    for (const url of this.customUrls) URL.revokeObjectURL(url);
    this.customUrls = [];
  }
}

export const avatarMusic = new AvatarMusicEngine();
