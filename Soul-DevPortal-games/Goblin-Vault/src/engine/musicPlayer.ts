import {
  DUNGEON_MUSIC_TRACKS,
  getMusicTrackById,
  type LeadTimbre,
  type MusicTrackDef,
  type VocalStyle,
} from './musicTracks';

export type MusicPlayMode = 'playlist' | 'loop_one' | 'shuffle';

export interface MusicPlayerSnapshot {
  isPlaying: boolean;
  trackId: string;
  track: MusicTrackDef;
  volume: number;
  mode: MusicPlayMode;
  vocalsEnabled: boolean;
  stepIndex: number; // 0..255 across 16-bar Verse+Chorus cycle
  currentLyricIndex: number; // 0..7
  currentLyricLine: string;
  section: 'Verse' | 'Chorus';
  hasCustomAudio: boolean;
  customAudioNames: Record<string, string>;
}

type MusicListener = (snapshot: MusicPlayerSnapshot) => void;

const TOTAL_SONG_STEPS = 256; // 16 bars × 16 sixteenth-notes (8 bars Verse + 8 bars Chorus)

const CHOIR_FORMANTS: Record<VocalStyle['choirVowel'], [number, number]> = {
  ah: [730, 1090],
  oh: [570, 840],
  ee: [270, 2290],
  oo: [300, 870],
};

function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

class DungeonMusicPlayer {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private reverbSend: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private enabled = true;
  private vocalsEnabled = true;
  private adMuted = false;
  private activeSession = false;
  private isPlaying = false;
  private volume = 0.45;
  private mode: MusicPlayMode = 'playlist';
  private currentTrackIndex = 0;

  // 16-bar Verse + Chorus scheduler state
  private schedulerTimer: number | null = null;
  private nextStepTime = 0;
  private currentStep = 0; // 0..255
  private completedCycles = 0;
  private currentLyricIndex = 0;
  private currentSection: 'Verse' | 'Chorus' = 'Verse';
  private lyricTimers = new Set<number>();
  private gestureAttached = false;

  // Optional custom MP3/audio files loaded by the player per trackId
  private customAudioMap = new Map<string, { url: string; name: string }>();
  private customAudioEl: HTMLAudioElement | null = null;
  private customAudioTrackId: string | null = null;

  private listeners = new Set<MusicListener>();

  public getSnapshot(): MusicPlayerSnapshot {
    const track = DUNGEON_MUSIC_TRACKS[this.currentTrackIndex] ?? DUNGEON_MUSIC_TRACKS[0];
    const safeLyricIdx =
      track.lyrics.length > 0 ? this.currentLyricIndex % track.lyrics.length : 0;
    const customAudioNames: Record<string, string> = {};
    for (const [id, entry] of this.customAudioMap.entries()) {
      customAudioNames[id] = entry.name;
    }

    return {
      isPlaying: this.isPlaying && this.enabled && !this.adMuted,
      trackId: track.id,
      track,
      volume: this.volume,
      mode: this.mode,
      vocalsEnabled: this.vocalsEnabled,
      stepIndex: this.currentStep,
      currentLyricIndex: safeLyricIdx,
      currentLyricLine: track.lyrics[safeLyricIdx] ?? '',
      section: this.currentSection,
      hasCustomAudio: this.customAudioMap.has(track.id),
      customAudioNames,
    };
  }

  public subscribe(listener: MusicListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(): void {
    const snap = this.getSnapshot();
    for (const listener of this.listeners) {
      listener(snap);
    }
  }

  public configure(opts: {
    enabled?: boolean;
    vocalsEnabled?: boolean;
    volume?: number;
    trackId?: string;
    mode?: MusicPlayMode;
  }): void {
    let changed = false;
    if (typeof opts.volume === 'number') {
      const clamped = Math.max(0, Math.min(1, opts.volume));
      if (clamped !== this.volume) {
        this.volume = clamped;
        this.applyMasterVolume();
        changed = true;
      }
    }
    if (opts.mode && opts.mode !== this.mode) {
      this.mode = opts.mode;
      if (this.customAudioEl) {
        this.customAudioEl.loop = this.mode === 'loop_one';
      }
      changed = true;
    }
    if (typeof opts.vocalsEnabled === 'boolean' && opts.vocalsEnabled !== this.vocalsEnabled) {
      this.vocalsEnabled = opts.vocalsEnabled;
      changed = true;
    }
    if (opts.trackId) {
      const idx = DUNGEON_MUSIC_TRACKS.findIndex((t) => t.id === opts.trackId);
      if (idx !== -1 && idx !== this.currentTrackIndex) {
        this.currentTrackIndex = idx;
        this.resetTrackPosition();
        changed = true;
      }
    }
    if (typeof opts.enabled === 'boolean' && opts.enabled !== this.enabled) {
      this.enabled = opts.enabled;
      changed = true;
      if (!this.enabled) {
        this.stopAllPlayback();
      } else if (this.activeSession && !this.adMuted) {
        this.tryStartPlayback();
      }
    }
    if (changed) this.emit();
  }

  public setSessionActive(active: boolean): void {
    this.activeSession = active;
    if (active) {
      this.attachGestureUnlock();
      if (this.enabled && !this.adMuted) {
        this.tryStartPlayback();
      }
    } else {
      this.stopAllPlayback();
      this.detachGestureUnlock();
    }
  }

  public setAdMuted(muted: boolean): void {
    this.adMuted = muted;
    if (muted) {
      this.stopAllPlayback();
      if (this.ctx && this.ctx.state === 'running') {
        this.ctx.suspend().catch(() => {});
      }
    } else {
      if (this.ctx && this.ctx.state === 'suspended' && this.enabled) {
        this.ctx.resume().catch(() => {});
      }
      if (this.activeSession && this.enabled) {
        this.tryStartPlayback();
      }
    }
    this.emit();
  }

  public play(): void {
    this.enabled = true;
    this.activeSession = true;
    this.tryStartPlayback();
    this.emit();
  }

  public pause(): void {
    this.enabled = false;
    this.stopAllPlayback();
    this.emit();
  }

  public togglePlayPause(): boolean {
    if (this.isPlaying && this.enabled) {
      this.pause();
      return false;
    }
    this.play();
    return true;
  }

  public setVocalsEnabled(enabled: boolean): void {
    if (this.vocalsEnabled === enabled) return;
    this.vocalsEnabled = enabled;
    this.emit();
  }

  public selectTrack(trackId: string, autoPlay = true): string {
    const idx = DUNGEON_MUSIC_TRACKS.findIndex((t) => t.id === trackId);
    const resolvedIdx = idx !== -1 ? idx : 0;
    this.currentTrackIndex = resolvedIdx;
    this.stopAllPlayback();
    this.resetTrackPosition();

    if (autoPlay) {
      this.enabled = true;
      this.activeSession = true;
      this.tryStartPlayback();
    }
    this.emit();
    return DUNGEON_MUSIC_TRACKS[resolvedIdx].id;
  }

  public nextTrack(manual = true): string {
    if (!manual && this.mode === 'shuffle' && DUNGEON_MUSIC_TRACKS.length > 1) {
      let nextIdx = this.currentTrackIndex;
      while (nextIdx === this.currentTrackIndex) {
        nextIdx = Math.floor(Math.random() * DUNGEON_MUSIC_TRACKS.length);
      }
      this.currentTrackIndex = nextIdx;
    } else {
      this.currentTrackIndex = (this.currentTrackIndex + 1) % DUNGEON_MUSIC_TRACKS.length;
    }
    const shouldResume = this.enabled && !this.adMuted && (this.isPlaying || manual);
    this.stopAllPlayback();
    this.resetTrackPosition();
    if (shouldResume) {
      this.tryStartPlayback();
    }
    this.emit();
    return DUNGEON_MUSIC_TRACKS[this.currentTrackIndex].id;
  }

  public prevTrack(): string {
    this.currentTrackIndex =
      (this.currentTrackIndex - 1 + DUNGEON_MUSIC_TRACKS.length) %
      DUNGEON_MUSIC_TRACKS.length;
    const shouldResume = this.enabled && !this.adMuted;
    this.stopAllPlayback();
    this.resetTrackPosition();
    if (shouldResume) {
      this.tryStartPlayback();
    }
    this.emit();
    return DUNGEON_MUSIC_TRACKS[this.currentTrackIndex].id;
  }

  public setVolume(vol: number): void {
    this.volume = Math.max(0, Math.min(1, vol));
    this.applyMasterVolume();
    this.emit();
  }

  public setMode(mode: MusicPlayMode): void {
    this.mode = mode;
    if (this.customAudioEl) {
      this.customAudioEl.loop = mode === 'loop_one';
    }
    this.emit();
  }

  public loadCustomAudioForTrack(trackId: string, file: File): void {
    const existing = this.customAudioMap.get(trackId);
    if (existing) {
      URL.revokeObjectURL(existing.url);
    }
    const url = URL.createObjectURL(file);
    this.customAudioMap.set(trackId, { url, name: file.name });

    const idx = DUNGEON_MUSIC_TRACKS.findIndex((t) => t.id === trackId);
    if (idx !== -1) {
      this.currentTrackIndex = idx;
    }
    this.stopAllPlayback();
    this.resetTrackPosition();
    this.enabled = true;
    this.activeSession = true;
    this.tryStartPlayback();
    this.emit();
  }

  public clearCustomAudioForTrack(trackId: string): void {
    const existing = this.customAudioMap.get(trackId);
    if (existing) {
      URL.revokeObjectURL(existing.url);
      this.customAudioMap.delete(trackId);
    }
    const isCurrent = this.getCurrentTrack().id === trackId;
    if (isCurrent) {
      const wasEnabled = this.enabled && !this.adMuted;
      this.stopAllPlayback();
      this.resetTrackPosition();
      if (wasEnabled) {
        this.tryStartPlayback();
      }
    }
    this.emit();
  }

  public getCurrentTrack(): MusicTrackDef {
    return getMusicTrackById(
      DUNGEON_MUSIC_TRACKS[this.currentTrackIndex]?.id ?? DUNGEON_MUSIC_TRACKS[0].id
    );
  }

  private resetTrackPosition(): void {
    this.currentStep = 0;
    this.completedCycles = 0;
    this.currentLyricIndex = 0;
    this.currentSection = 'Verse';
    if (this.ctx) {
      this.nextStepTime = this.ctx.currentTime + 0.06;
    }
  }

  private handleUnlockGesture = (): void => {
    if (!this.activeSession || !this.enabled || this.adMuted) return;
    if (!this.isPlaying) {
      this.tryStartPlayback();
    } else if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    } else if (this.customAudioEl && this.customAudioEl.paused) {
      this.customAudioEl.play().catch(() => {});
    }
  };

  private attachGestureUnlock(): void {
    if (this.gestureAttached || typeof window === 'undefined') return;
    this.gestureAttached = true;
    window.addEventListener('pointerdown', this.handleUnlockGesture, { passive: true });
    window.addEventListener('keydown', this.handleUnlockGesture, { passive: true });
  }

  private detachGestureUnlock(): void {
    if (!this.gestureAttached || typeof window === 'undefined') return;
    this.gestureAttached = false;
    window.removeEventListener('pointerdown', this.handleUnlockGesture);
    window.removeEventListener('keydown', this.handleUnlockGesture);
  }

  private ensureAudioGraph(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();

      const master = this.ctx.createGain();
      master.gain.setValueAtTime(this.volume * 0.44, this.ctx.currentTime);

      // Gentle master warmth filter + soft compressor so songs sit cleanly under SFX
      const warmth = this.ctx.createBiquadFilter();
      warmth.type = 'lowpass';
      warmth.frequency.setValueAtTime(6800, this.ctx.currentTime);
      warmth.Q.setValueAtTime(0.6, this.ctx.currentTime);

      const compressor = this.ctx.createDynamicsCompressor();
      compressor.threshold.setValueAtTime(-16, this.ctx.currentTime);
      compressor.knee.setValueAtTime(14, this.ctx.currentTime);
      compressor.ratio.setValueAtTime(4, this.ctx.currentTime);

      // Lush Cavern Echo / Reverb Bus routed into master so volume fades dry + wet together
      const reverbSend = this.ctx.createGain();
      reverbSend.gain.setValueAtTime(1, this.ctx.currentTime);

      const echoDelay = this.ctx.createDelay(1.0);
      echoDelay.delayTime.setValueAtTime(0.27, this.ctx.currentTime);

      const echoTone = this.ctx.createBiquadFilter();
      echoTone.type = 'lowpass';
      echoTone.frequency.setValueAtTime(2400, this.ctx.currentTime);

      const echoFeedback = this.ctx.createGain();
      echoFeedback.gain.setValueAtTime(0.3, this.ctx.currentTime);

      const echoWet = this.ctx.createGain();
      echoWet.gain.setValueAtTime(0.26, this.ctx.currentTime);

      reverbSend.connect(echoDelay);
      echoDelay.connect(echoTone);
      echoTone.connect(echoFeedback);
      echoFeedback.connect(echoDelay);
      echoTone.connect(echoWet);
      echoWet.connect(master);

      master.connect(warmth);
      warmth.connect(compressor);
      compressor.connect(this.ctx.destination);

      this.masterGain = master;
      this.reverbSend = reverbSend;
    }

    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private applyMasterVolume(): void {
    if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(this.volume * 0.44, now, 0.06);
    }
    if (this.customAudioEl) {
      this.customAudioEl.volume = this.volume;
    }
  }

  private getNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.noiseBuffer && this.noiseBuffer.sampleRate === ctx.sampleRate) {
      return this.noiseBuffer;
    }
    const len = Math.floor(ctx.sampleRate * 0.65);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      ch[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buf;
    return buf;
  }

  private tryStartPlayback(): void {
    if (!this.enabled || this.adMuted) return;
    const track = this.getCurrentTrack();

    // If the player loaded a real MP3/audio file for this track, play it via HTMLAudioElement
    const customEntry = this.customAudioMap.get(track.id);
    if (customEntry) {
      this.stopScheduler();
      this.startCustomAudio(track.id, customEntry.url);
      this.emit();
      return;
    }

    this.stopCustomAudio();
    const ctx = this.ensureAudioGraph();
    if (!ctx) return;

    if (this.schedulerTimer !== null) {
      this.isPlaying = true;
      return;
    }

    this.isPlaying = true;
    this.nextStepTime = ctx.currentTime + 0.08;
    this.applyMasterVolume();

    this.schedulerTimer = window.setInterval(() => {
      this.scheduleAhead();
    }, 40);
    this.emit();
  }

  private startCustomAudio(trackId: string, url: string): void {
    if (typeof window === 'undefined') return;
    if (!this.customAudioEl || this.customAudioTrackId !== trackId) {
      this.stopCustomAudio();
      const audio = new Audio(url);
      audio.volume = this.volume;
      audio.loop = this.mode === 'loop_one';
      audio.onended = () => {
        if (!this.enabled || this.adMuted) return;
        if (this.mode === 'loop_one') {
          audio.currentTime = 0;
          audio.play().catch(() => {});
        } else {
          this.nextTrack(false);
        }
      };
      this.customAudioEl = audio;
      this.customAudioTrackId = trackId;
    }
    this.customAudioEl.volume = this.volume;
    this.customAudioEl.loop = this.mode === 'loop_one';
    this.isPlaying = true;
    this.customAudioEl.play().catch(() => {});
  }

  private stopCustomAudio(): void {
    if (this.customAudioEl) {
      this.customAudioEl.pause();
      this.customAudioEl.onended = null;
      this.customAudioEl = null;
      this.customAudioTrackId = null;
    }
  }

  private clearLyricTimers(): void {
    for (const id of this.lyricTimers) {
      window.clearTimeout(id);
    }
    this.lyricTimers.clear();
  }

  private stopScheduler(): void {
    if (this.schedulerTimer !== null) {
      window.clearInterval(this.schedulerTimer);
      this.schedulerTimer = null;
    }
    this.clearLyricTimers();
  }

  private stopAllPlayback(): void {
    this.isPlaying = false;
    this.stopScheduler();
    this.stopCustomAudio();
  }

  private scheduleLyricCue(
    ctx: AudioContext,
    track: MusicTrackDef,
    step: number,
    time: number
  ): void {
    if (track.lyrics.length === 0) return;
    const lyricIndex = Math.floor(step / 32) % track.lyrics.length;
    const section: 'Verse' | 'Chorus' = step >= 128 ? 'Chorus' : 'Verse';
    const delayMs = Math.max(0, Math.round((time - ctx.currentTime) * 1000));

    const timerId = window.setTimeout(() => {
      this.lyricTimers.delete(timerId);
      if (!this.isPlaying || !this.enabled || this.adMuted) return;
      if (this.getCurrentTrack().id !== track.id) return;
      if (this.customAudioMap.has(track.id)) return;

      this.currentLyricIndex = lyricIndex;
      this.currentSection = section;
      this.emit();
    }, delayMs);

    this.lyricTimers.add(timerId);
  }

  private scheduleAhead(): void {
    if (!this.isPlaying || !this.enabled || this.adMuted || !this.ctx || !this.masterGain) {
      return;
    }
    if (this.ctx.state !== 'running') {
      return;
    }

    const lookaheadSec = 0.16;
    while (this.nextStepTime < this.ctx.currentTime + lookaheadSec) {
      const track = DUNGEON_MUSIC_TRACKS[this.currentTrackIndex] ?? DUNGEON_MUSIC_TRACKS[0];
      const stepDuration = 60 / track.bpm / 4; // 16th-note duration

      this.scheduleStep(
        this.ctx,
        this.masterGain,
        track,
        this.currentStep,
        this.nextStepTime,
        stepDuration
      );

      this.nextStepTime += stepDuration;
      this.currentStep += 1;

      if (this.currentStep >= TOTAL_SONG_STEPS) {
        this.currentStep = 0;
        this.completedCycles += 1;
        if (this.mode !== 'loop_one' && this.completedCycles >= track.cyclesPerPlay) {
          this.nextTrack(false);
          break;
        }
      }
    }
  }

  private scheduleStep(
    ctx: AudioContext,
    dest: GainNode,
    track: MusicTrackDef,
    step: number,
    time: number,
    stepDur: number
  ): void {
    const isChorus = step >= 128;
    const isVerse2 = step >= 64 && step < 128;
    const stepIn64 = step % 64;
    const barIndex = Math.floor(stepIn64 / 16) % track.chords.length;
    const stepInBar = step % 16;
    const chord = track.chords[barIndex];

    // 0. Synced Lyric Line every 2 bars (32 sixteenth-notes = 8 lines across 16 bars)
    if (step % 32 === 0) {
      this.scheduleLyricCue(ctx, track, step, time);
    }

    // 1. Warm Harmonic Pad at the start of every bar (lifted in Chorus)
    if (stepInBar === 0 && chord && chord.length > 0) {
      this.playPadChord(
        ctx,
        dest,
        chord,
        time,
        stepDur * 16,
        track.padWave,
        isChorus ? 1.28 : 1.0
      );
    }

    // 2. Lead Melody voice (Verse melody bars 0..7, soaring Chorus melody bars 8..15)
    const activeMelody = isChorus ? track.chorusMelody : track.melody;
    const melodyMidi = activeMelody[stepIn64];
    if (typeof melodyMidi === 'number') {
      this.playLeadNote(
        ctx,
        dest,
        melodyMidi,
        time,
        stepDur * (isChorus ? 2.4 : 2.1),
        track.leadTimbre,
        isChorus ? 1.12 : 1.0
      );

      // 2b. Formant Vocal Choir Harmony layered with lead during Verse 2 & Chorus
      if (this.vocalsEnabled && (isChorus || isVerse2)) {
        this.playVocalChoirNote(
          ctx,
          dest,
          melodyMidi,
          time,
          stepDur * (isChorus ? 3.0 : 2.2),
          track.vocalStyle.choirVowel,
          isChorus ? 0.12 : 0.055
        );
      }
    }

    // 3. Arpeggio / Counter voice (sparser in Verse 1, full in Verse 2 & Chorus)
    const arpIdx = track.arpPattern[stepInBar];
    const allowArp = isChorus || isVerse2 || stepInBar % 2 === 0;
    if (allowArp && arpIdx >= 0 && chord && chord.length > 0) {
      const midi = chord[arpIdx % chord.length] + 12;
      this.playArpNote(ctx, dest, midi, time, stepDur * 1.15, track.arpWave);
    }

    // 4. Bass voice
    const bassMidi = track.bass[stepIn64];
    if (typeof bassMidi === 'number') {
      this.playBassNote(
        ctx,
        dest,
        bassMidi,
        time,
        stepDur * 1.85,
        track.bassWave,
        isChorus ? 1.12 : 1.0
      );
    }

    // 5. Percussion Kit + Chorus Crash Cymbals
    if (step === 128 || step === 192) {
      this.playCrash(ctx, dest, time);
    }
    const drumChar = track.drumPattern[stepInBar] ?? '.';
    if (drumChar === 'K') {
      this.playKick(ctx, dest, time, isChorus ? 1.12 : 1.0);
    } else if (drumChar === 'S') {
      this.playSnare(ctx, dest, time);
    } else if (drumChar === 'H') {
      this.playHat(ctx, dest, time);
    } else if (drumChar === 'A') {
      this.playAnvil(ctx, dest, time);
    } else if (drumChar === 'C') {
      this.playCrash(ctx, dest, time);
    }
  }

  private sendToEcho(node: AudioNode, ctx: AudioContext, amount: number): void {
    if (!this.reverbSend) return;
    const send = ctx.createGain();
    send.gain.setValueAtTime(amount, ctx.currentTime);
    node.connect(send);
    send.connect(this.reverbSend);
  }

  private playVocalChoirNote(
    ctx: AudioContext,
    dest: GainNode,
    midi: number,
    startTime: number,
    duration: number,
    vowel: VocalStyle['choirVowel'],
    peakGain: number
  ): void {
    const freq = midiToFreq(midi);
    const [f1Freq, f2Freq] = CHOIR_FORMANTS[vowel];

    const oscSaw = ctx.createOscillator();
    const oscTri = ctx.createOscillator();
    oscSaw.type = 'sawtooth';
    oscTri.type = 'triangle';
    oscSaw.frequency.setValueAtTime(freq, startTime);
    oscTri.frequency.setValueAtTime(freq, startTime);
    oscTri.detune.setValueAtTime(7, startTime);

    // Subtle vocal vibrato LFO
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(5.4, startTime);
    lfoGain.gain.setValueAtTime(3.6, startTime);
    lfo.connect(lfoGain);
    lfoGain.connect(oscSaw.frequency);
    lfoGain.connect(oscTri.frequency);

    // Two parallel vocal tract formant bandpass filters
    const formant1 = ctx.createBiquadFilter();
    formant1.type = 'bandpass';
    formant1.frequency.setValueAtTime(f1Freq, startTime);
    formant1.Q.setValueAtTime(5.2, startTime);

    const formant2 = ctx.createBiquadFilter();
    formant2.type = 'bandpass';
    formant2.frequency.setValueAtTime(f2Freq, startTime);
    formant2.Q.setValueAtTime(6.8, startTime);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, startTime);
    env.gain.linearRampToValueAtTime(peakGain, startTime + Math.min(0.06, duration * 0.25));
    env.gain.setValueAtTime(peakGain * 0.82, startTime + duration * 0.65);
    env.gain.exponentialRampToValueAtTime(0.0008, startTime + duration);

    oscSaw.connect(formant1);
    oscSaw.connect(formant2);
    oscTri.connect(formant1);
    oscTri.connect(formant2);

    formant1.connect(env);
    formant2.connect(env);

    env.connect(dest);
    this.sendToEcho(env, ctx, 0.52);

    oscSaw.start(startTime);
    oscTri.start(startTime);
    lfo.start(startTime);

    const stopAt = startTime + duration + 0.04;
    oscSaw.stop(stopAt);
    oscTri.stop(stopAt);
    lfo.stop(stopAt);
  }

  private playLeadNote(
    ctx: AudioContext,
    dest: GainNode,
    midi: number,
    startTime: number,
    duration: number,
    timbre: LeadTimbre,
    energyMult = 1.0
  ): void {
    const freq = midiToFreq(midi);
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    if (timbre === 'lute_pluck') {
      osc.type = 'triangle';
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(3200, startTime);
      filter.frequency.exponentialRampToValueAtTime(800, startTime + duration);
      gain.gain.setValueAtTime(0.0001, startTime);
      gain.gain.linearRampToValueAtTime(0.15 * energyMult, startTime + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration * 0.9);
    } else if (timbre === 'crystal_bell') {
      osc.type = 'sine';
      filter.type = 'highshelf';
      filter.frequency.setValueAtTime(2200, startTime);
      filter.gain.setValueAtTime(4, startTime);
      gain.gain.setValueAtTime(0.0001, startTime);
      gain.gain.linearRampToValueAtTime(0.13 * energyMult, startTime + 0.006);
      gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration * 1.35);

      const bellOver = ctx.createOscillator();
      const overGain = ctx.createGain();
      bellOver.type = 'sine';
      bellOver.frequency.setValueAtTime(freq * 2, startTime);
      overGain.gain.setValueAtTime(0.0001, startTime);
      overGain.gain.linearRampToValueAtTime(0.042 * energyMult, startTime + 0.005);
      overGain.gain.exponentialRampToValueAtTime(0.0008, startTime + duration * 0.7);
      bellOver.connect(overGain);
      overGain.connect(dest);
      bellOver.start(startTime);
      bellOver.stop(startTime + duration * 0.75);
    } else if (timbre === 'brass_horn') {
      osc.type = 'sawtooth';
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(700, startTime);
      filter.frequency.linearRampToValueAtTime(2200, startTime + 0.06);
      filter.frequency.exponentialRampToValueAtTime(950, startTime + duration);
      gain.gain.setValueAtTime(0.0001, startTime);
      gain.gain.linearRampToValueAtTime(0.1 * energyMult, startTime + 0.035);
      gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);
    } else if (timbre === 'flute_airy') {
      osc.type = 'sine';
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(freq * 1.15, startTime);
      filter.Q.setValueAtTime(1.2, startTime);
      gain.gain.setValueAtTime(0.0001, startTime);
      gain.gain.linearRampToValueAtTime(0.14 * energyMult, startTime + 0.045);
      gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration * 1.1);
    } else if (timbre === 'baroque_organ') {
      osc.type = 'square';
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1750, startTime);
      gain.gain.setValueAtTime(0.0001, startTime);
      gain.gain.linearRampToValueAtTime(0.08 * energyMult, startTime + 0.018);
      gain.gain.setValueAtTime(0.07 * energyMult, startTime + duration * 0.7);
      gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);
    } else {
      osc.type = 'sawtooth';
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(2800, startTime);
      filter.frequency.exponentialRampToValueAtTime(900, startTime + duration);
      filter.Q.setValueAtTime(3.2, startTime);
      gain.gain.setValueAtTime(0.0001, startTime);
      gain.gain.linearRampToValueAtTime(0.1 * energyMult, startTime + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);
    }

    osc.frequency.setValueAtTime(freq, startTime);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(dest);
    this.sendToEcho(gain, ctx, 0.34);

    osc.start(startTime);
    osc.stop(startTime + duration * 1.4);
  }

  private playArpNote(
    ctx: AudioContext,
    dest: GainNode,
    midi: number,
    startTime: number,
    duration: number,
    wave: OscillatorType
  ): void {
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    osc.type = wave;
    osc.frequency.setValueAtTime(midiToFreq(midi), startTime);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1900, startTime);
    filter.frequency.exponentialRampToValueAtTime(600, startTime + duration);

    const peak = wave === 'sawtooth' || wave === 'square' ? 0.042 : 0.06;
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(peak, startTime + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0008, startTime + duration);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(dest);
    this.sendToEcho(gain, ctx, 0.22);

    osc.start(startTime);
    osc.stop(startTime + duration + 0.02);
  }

  private playBassNote(
    ctx: AudioContext,
    dest: GainNode,
    midi: number,
    startTime: number,
    duration: number,
    wave: OscillatorType,
    energyMult = 1.0
  ): void {
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    osc.type = wave;
    osc.frequency.setValueAtTime(midiToFreq(midi), startTime);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(wave === 'sawtooth' ? 520 : 380, startTime);
    filter.frequency.exponentialRampToValueAtTime(180, startTime + duration);

    const peak = (wave === 'sawtooth' ? 0.13 : 0.19) * energyMult;
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(peak, startTime + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(dest);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.02);
  }

  private playPadChord(
    ctx: AudioContext,
    dest: GainNode,
    chord: number[],
    startTime: number,
    duration: number,
    wave: OscillatorType,
    energyMult = 1.0
  ): void {
    const perNotePeak =
      ((wave === 'sawtooth' ? 0.02 : 0.032) * energyMult) /
      Math.max(1, chord.length * 0.45);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1050, startTime);

    const padGain = ctx.createGain();
    padGain.gain.setValueAtTime(0.0001, startTime);
    padGain.gain.linearRampToValueAtTime(
      perNotePeak,
      startTime + Math.min(0.45, duration * 0.22)
    );
    padGain.gain.setValueAtTime(perNotePeak * 0.85, startTime + duration * 0.72);
    padGain.gain.exponentialRampToValueAtTime(0.0005, startTime + duration);

    filter.connect(padGain);
    padGain.connect(dest);
    this.sendToEcho(padGain, ctx, 0.35);

    for (let i = 0; i < chord.length; i++) {
      const osc = ctx.createOscillator();
      osc.type = wave;
      osc.frequency.setValueAtTime(midiToFreq(chord[i]), startTime);
      osc.detune.setValueAtTime(i % 2 === 0 ? -5 : 5, startTime);
      osc.connect(filter);
      osc.start(startTime);
      osc.stop(startTime + duration + 0.04);
    }
  }

  private playKick(
    ctx: AudioContext,
    dest: GainNode,
    startTime: number,
    energyMult = 1.0
  ): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(128, startTime);
    osc.frequency.exponentialRampToValueAtTime(38, startTime + 0.13);

    gain.gain.setValueAtTime(0.22 * energyMult, startTime);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.16);

    osc.connect(gain);
    gain.connect(dest);
    osc.start(startTime);
    osc.stop(startTime + 0.18);
  }

  private playSnare(ctx: AudioContext, dest: GainNode, startTime: number): void {
    const src = ctx.createBufferSource();
    src.buffer = this.getNoiseBuffer(ctx);
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1650, startTime);
    filter.Q.setValueAtTime(1.4, startTime);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.105, startTime);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.12);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(dest);
    src.start(startTime, 0, 0.14);
  }

  private playHat(ctx: AudioContext, dest: GainNode, startTime: number): void {
    const src = ctx.createBufferSource();
    src.buffer = this.getNoiseBuffer(ctx);
    const filter = ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.setValueAtTime(6200, startTime);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.042, startTime);
    gain.gain.exponentialRampToValueAtTime(0.0008, startTime + 0.045);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(dest);
    src.start(startTime, 0, 0.06);
  }

  private playCrash(ctx: AudioContext, dest: GainNode, startTime: number): void {
    const src = ctx.createBufferSource();
    src.buffer = this.getNoiseBuffer(ctx);
    const filter = ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.setValueAtTime(4200, startTime);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.085, startTime);
    gain.gain.exponentialRampToValueAtTime(0.0008, startTime + 0.55);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(dest);
    this.sendToEcho(gain, ctx, 0.4);
    src.start(startTime, 0, 0.6);
  }

  private playAnvil(ctx: AudioContext, dest: GainNode, startTime: number): void {
    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const gain = ctx.createGain();
    osc1.type = 'triangle';
    osc2.type = 'square';
    osc1.frequency.setValueAtTime(1040, startTime);
    osc2.frequency.setValueAtTime(1580, startTime);

    gain.gain.setValueAtTime(0.072, startTime);
    gain.gain.exponentialRampToValueAtTime(0.0008, startTime + 0.13);

    osc1.connect(gain);
    osc2.connect(gain);
    gain.connect(dest);
    this.sendToEcho(gain, ctx, 0.25);
    osc1.start(startTime);
    osc2.start(startTime);
    osc1.stop(startTime + 0.15);
    osc2.stop(startTime + 0.15);
  }
}

export const dungeonMusic = new DungeonMusicPlayer();
