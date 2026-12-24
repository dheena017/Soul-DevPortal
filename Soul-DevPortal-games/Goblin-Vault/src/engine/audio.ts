import { dungeonMusic } from './musicPlayer';

export type SoundEffectId =
  | 'coin'
  | 'trap_physical'
  | 'trap_fire'
  | 'trap_frost'
  | 'trap_lightning'
  | 'tap'
  | 'upgrade'
  | 'goblin_chatter'
  | 'boss_horn'
  | 'chest_open'
  | 'frenzy'
  | 'prestige';

export interface AmbienceContext {
  hasGoblins: boolean;
  frenzyActive: boolean;
}

class DungeonAudioEngine {
  private ctx: AudioContext | null = null;
  private enabled = true;
  private adMuted = false;
  private lastPlayed: Record<string, number> = {};

  // Procedural Ambience State
  private ambienceRequested = false;
  private ambienceActive = false;
  private ambienceContext: AmbienceContext = {
    hasGoblins: false,
    frenzyActive: false,
  };
  private ambientMasterGain: GainNode | null = null;
  private torchBedSource: AudioBufferSourceNode | null = null;
  private torchBedGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private crackleTimer: number | null = null;
  private dripTimer: number | null = null;
  private chatterTimer: number | null = null;
  private gestureListenerAttached = false;

  private isAudible(): boolean {
    return this.enabled && !this.adMuted;
  }

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (!this.isAudible()) {
      this.teardownAmbienceNodes();
    } else if (this.ambienceRequested) {
      this.activateAmbience();
    }
  }

  public setAdMuted(muted: boolean): void {
    this.adMuted = muted;
    dungeonMusic.setAdMuted(muted);
    if (muted) {
      this.teardownAmbienceNodes();
      if (this.ctx && this.ctx.state === 'running') {
        this.ctx.suspend().catch(() => {});
      }
    } else {
      if (this.ctx && this.ctx.state === 'suspended' && this.enabled) {
        this.ctx.resume().catch(() => {});
      }
      if (this.enabled && this.ambienceRequested) {
        this.activateAmbience();
      }
    }
  }

  public startAmbience(): void {
    this.ambienceRequested = true;
    this.attachUnlockGestureListener();
    if (this.isAudible()) {
      this.activateAmbience();
    }
  }

  public stopAmbience(): void {
    this.ambienceRequested = false;
    this.teardownAmbienceNodes();
    this.detachUnlockGestureListener();
  }

  public updateAmbienceContext(next: AmbienceContext): void {
    const prevFrenzy = this.ambienceContext.frenzyActive;
    this.ambienceContext = next;

    // Swell the warm torch fire roar smoothly during Torchlight Frenzy
    if (prevFrenzy !== next.frenzyActive && this.ctx && this.torchBedGain) {
      const now = this.ctx.currentTime;
      this.torchBedGain.gain.cancelScheduledValues(now);
      this.torchBedGain.gain.setTargetAtTime(
        next.frenzyActive ? 0.055 : 0.028,
        now,
        0.25
      );
    }
  }

  private handleUnlockGesture = (): void => {
    if (!this.ambienceRequested || !this.isAudible()) return;
    const ctx = this.ensureContext();
    if (ctx && !this.ambienceActive) {
      this.activateAmbience();
    }
  };

  private attachUnlockGestureListener(): void {
    if (this.gestureListenerAttached || typeof window === 'undefined') return;
    this.gestureListenerAttached = true;
    window.addEventListener('pointerdown', this.handleUnlockGesture, { passive: true });
    window.addEventListener('keydown', this.handleUnlockGesture, { passive: true });
  }

  private detachUnlockGestureListener(): void {
    if (!this.gestureListenerAttached || typeof window === 'undefined') return;
    this.gestureListenerAttached = false;
    window.removeEventListener('pointerdown', this.handleUnlockGesture);
    window.removeEventListener('keydown', this.handleUnlockGesture);
  }

  private ensureContext(): AudioContext | null {
    if (!this.isAudible() || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  /**
   * Generates a reusable 2.5-second white/pink-tinted noise buffer for torch roar & crackles.
   */
  private getNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.noiseBuffer && this.noiseBuffer.sampleRate === ctx.sampleRate) {
      return this.noiseBuffer;
    }
    const length = Math.floor(ctx.sampleRate * 2.5);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      // Gentle pink-noise weighting for natural organic flame warmth
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.95 * b2 + white * 0.048;
      data[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + white * 0.18) * 1.4));
    }
    this.noiseBuffer = buffer;
    return buffer;
  }

  private activateAmbience(): void {
    if (this.ambienceActive || !this.isAudible()) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    this.ambienceActive = true;

    // Master ambience bus with smooth fade-in
    const master = ctx.createGain();
    const now = ctx.currentTime;
    master.gain.setValueAtTime(0.0001, now);
    master.gain.linearRampToValueAtTime(1.0, now + 0.5);
    master.connect(ctx.destination);
    this.ambientMasterGain = master;

    // 1. Continuous Warm Subterranean Torch Fire Bed
    const bedSource = ctx.createBufferSource();
    bedSource.buffer = this.getNoiseBuffer(ctx);
    bedSource.loop = true;

    const bedFilter = ctx.createBiquadFilter();
    bedFilter.type = 'bandpass';
    bedFilter.frequency.setValueAtTime(280, now);
    bedFilter.Q.setValueAtTime(0.75, now);

    const bedGain = ctx.createGain();
    bedGain.gain.setValueAtTime(
      this.ambienceContext.frenzyActive ? 0.055 : 0.028,
      now
    );

    bedSource.connect(bedFilter);
    bedFilter.connect(bedGain);
    bedGain.connect(master);
    bedSource.start(now);

    this.torchBedSource = bedSource;
    this.torchBedGain = bedGain;

    // 2. Schedule Randomized Torch Crackles, Cavern Water Drips, & Goblin Chatter
    this.scheduleTorchCrackle();
    this.scheduleWaterDrip();
    this.scheduleGoblinChatter();
  }

  private teardownAmbienceNodes(): void {
    this.ambienceActive = false;

    if (this.crackleTimer !== null) {
      window.clearTimeout(this.crackleTimer);
      this.crackleTimer = null;
    }
    if (this.dripTimer !== null) {
      window.clearTimeout(this.dripTimer);
      this.dripTimer = null;
    }
    if (this.chatterTimer !== null) {
      window.clearTimeout(this.chatterTimer);
      this.chatterTimer = null;
    }

    if (this.torchBedSource) {
      try {
        this.torchBedSource.stop();
        this.torchBedSource.disconnect();
      } catch {
        // Already stopped
      }
      this.torchBedSource = null;
    }
    if (this.torchBedGain) {
      this.torchBedGain.disconnect();
      this.torchBedGain = null;
    }
    if (this.ambientMasterGain) {
      if (this.ctx) {
        const now = this.ctx.currentTime;
        this.ambientMasterGain.gain.cancelScheduledValues(now);
        this.ambientMasterGain.gain.setTargetAtTime(0.0001, now, 0.05);
      }
      const toDisconnect = this.ambientMasterGain;
      this.ambientMasterGain = null;
      window.setTimeout(() => {
        try {
          toDisconnect.disconnect();
        } catch {
          // Ignore
        }
      }, 150);
    }
  }

  private scheduleTorchCrackle(): void {
    if (!this.ambienceActive) return;
    const delayMs = this.ambienceContext.frenzyActive
      ? 110 + Math.random() * 290
      : 220 + Math.random() * 680;

    this.crackleTimer = window.setTimeout(() => {
      if (!this.ambienceActive) return;
      this.triggerTorchCracklePop();
      this.scheduleTorchCrackle();
    }, delayMs);
  }

  /**
   * Synthesizes a short pitch-resin snap/pop using a high-bandpass noise impulse.
   */
  private triggerTorchCracklePop(): void {
    if (!this.ctx || !this.ambientMasterGain || this.ctx.state !== 'running') return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    const source = ctx.createBufferSource();
    source.buffer = this.getNoiseBuffer(ctx);
    const offset = Math.random() * 2.0;
    const dur = 0.012 + Math.random() * 0.022;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1900 + Math.random() * 2600, now);
    filter.Q.setValueAtTime(2.6, now);

    const gain = ctx.createGain();
    const peak =
      (this.ambienceContext.frenzyActive ? 0.055 : 0.032) * (0.5 + Math.random() * 0.8);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(peak, now + 0.003);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    source.connect(filter);
    filter.connect(gain);
    gain.connect(this.ambientMasterGain);
    source.start(now, offset, dur + 0.01);
  }

  private scheduleWaterDrip(): void {
    if (!this.ambienceActive) return;
    const delayMs = 2600 + Math.random() * 4400;

    this.dripTimer = window.setTimeout(() => {
      if (!this.ambienceActive) return;
      this.triggerWaterDrip();
      this.scheduleWaterDrip();
    }, delayMs);
  }

  /**
   * Synthesizes a resonant underground cavern water droplet with two fading stone echoes.
   */
  private triggerWaterDrip(): void {
    if (!this.ctx || !this.ambientMasterGain || this.ctx.state !== 'running') return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const baseFreq = 560 + Math.random() * 320;
    const endFreq = baseFreq * (1.85 + Math.random() * 0.35);

    const taps = [
      { delay: 0, vol: 0.036, dur: 0.062 },
      { delay: 0.19, vol: 0.015, dur: 0.055 },
      { delay: 0.39, vol: 0.006, dur: 0.05 },
    ];

    for (const tap of taps) {
      const start = now + tap.delay;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(baseFreq, start);
      osc.frequency.exponentialRampToValueAtTime(endFreq, start + tap.dur);

      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(tap.vol, start + 0.006);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + tap.dur);

      osc.connect(gain);
      gain.connect(this.ambientMasterGain);
      osc.start(start);
      osc.stop(start + tap.dur + 0.01);
    }
  }

  private scheduleGoblinChatter(): void {
    if (!this.ambienceActive) return;
    const delayMs = 5200 + Math.random() * 6800;

    this.chatterTimer = window.setTimeout(() => {
      if (!this.ambienceActive) return;
      if (this.ambienceContext.hasGoblins) {
        this.synthesizeGoblinChatter(0.034);
      }
      this.scheduleGoblinChatter();
    }, delayMs);
  }

  /**
   * Synthesizes quirky, raspy 2-to-4 syllable goblin chatter / cackles using
   * pitch-inflected sawtooth glottal pulses shaped through a resonant nasal formant filter.
   */
  private synthesizeGoblinChatter(volume: number): void {
    const ctx = this.ensureContext();
    if (!ctx || ctx.state !== 'running') return;
    const dest = this.ambientMasterGain ?? ctx.destination;
    const now = ctx.currentTime;
    const syllables = 2 + Math.floor(Math.random() * 3); // 2..4 syllables
    let cursor = now;

    for (let i = 0; i < syllables; i++) {
      const dur = 0.055 + Math.random() * 0.045;
      const startPitch = 250 + Math.random() * 170;
      const inflection = (Math.random() > 0.45 ? 1.28 : 0.78) * startPitch;

      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(startPitch, cursor);
      osc.frequency.exponentialRampToValueAtTime(Math.max(120, inflection), cursor + dur);

      // Nasal goblin vocal tract formant filter
      const formant = ctx.createBiquadFilter();
      formant.type = 'bandpass';
      formant.frequency.setValueAtTime(880 + Math.random() * 720, cursor);
      formant.frequency.linearRampToValueAtTime(1100 + Math.random() * 650, cursor + dur);
      formant.Q.setValueAtTime(4.8, cursor);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, cursor);
      gain.gain.linearRampToValueAtTime(volume, cursor + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, cursor + dur);

      osc.connect(formant);
      formant.connect(gain);
      gain.connect(dest);

      osc.start(cursor);
      osc.stop(cursor + dur + 0.01);

      cursor += dur + 0.025 + Math.random() * 0.045;
    }
  }

  public play(id: SoundEffectId): void {
    if (!this.isAudible()) return;
    const nowMs = performance.now();
    // Rate-limit frequent combat SFX to avoid audio distortion
    const minInterval = id === 'coin' || id.startsWith('trap_') ? 65 : 40;
    if (nowMs - (this.lastPlayed[id] ?? 0) < minInterval) return;
    this.lastPlayed[id] = nowMs;

    const ctx = this.ensureContext();
    if (!ctx) return;

    const t = ctx.currentTime;
    switch (id) {
      case 'coin':
        this.tone(ctx, 1180, 1620, 0.09, 'sine', 0.055, t);
        break;
      case 'tap':
        this.tone(ctx, 220, 95, 0.07, 'triangle', 0.09, t);
        break;
      case 'trap_physical':
        this.tone(ctx, 190, 75, 0.08, 'sawtooth', 0.05, t);
        break;
      case 'trap_fire':
        this.tone(ctx, 140, 62, 0.14, 'sawtooth', 0.055, t);
        break;
      case 'trap_frost':
        this.tone(ctx, 880, 1280, 0.12, 'sine', 0.05, t);
        break;
      case 'trap_lightning':
        this.tone(ctx, 640, 210, 0.1, 'square', 0.045, t);
        break;
      case 'upgrade':
        this.tone(ctx, 440, 660, 0.11, 'triangle', 0.08, t);
        this.tone(ctx, 660, 880, 0.13, 'triangle', 0.07, t + 0.07);
        break;
      case 'goblin_chatter':
        this.synthesizeGoblinChatter(0.065);
        break;
      case 'boss_horn':
        this.tone(ctx, 110, 102, 0.45, 'sawtooth', 0.09, t);
        this.tone(ctx, 165, 155, 0.45, 'triangle', 0.07, t + 0.05);
        break;
      case 'chest_open':
        this.tone(ctx, 523, 523, 0.12, 'triangle', 0.09, t);
        this.tone(ctx, 659, 659, 0.12, 'triangle', 0.09, t + 0.08);
        this.tone(ctx, 784, 1046, 0.25, 'sine', 0.1, t + 0.16);
        break;
      case 'frenzy':
        this.tone(ctx, 294, 587, 0.22, 'sawtooth', 0.08, t);
        this.tone(ctx, 440, 880, 0.26, 'triangle', 0.08, t + 0.1);
        break;
      case 'prestige':
        this.tone(ctx, 330, 660, 0.25, 'sine', 0.09, t);
        this.tone(ctx, 495, 990, 0.32, 'triangle', 0.09, t + 0.14);
        break;
    }
  }

  private tone(
    ctx: AudioContext,
    startFreq: number,
    endFreq: number,
    duration: number,
    type: OscillatorType,
    volume: number,
    startTime: number
  ): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(startFreq, startTime);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), startTime + duration);

    gain.gain.setValueAtTime(volume, startTime);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.01);
  }
}

export const dungeonAudio = new DungeonAudioEngine();
