// Shared singleton Web Audio API engine for completion chimes and offline focus music/soundscapes.
// Reuses one AudioContext and resumes synchronously on user clicks to satisfy browser/Electron autoplay rules.

export type AmbientSoundMode =
  | 'off'
  | 'rain'
  | 'brown'
  | 'pink'
  | 'ocean'
  | 'wind'
  | 'fireplace'
  | 'lofi'
  | 'piano'
  | 'synthpad'
  | 'chimes'
  | 'nightcrickets'
  | 'gamma40'
  | 'beta18'
  | 'alpha10'
  | 'theta6';

export interface AmbientSoundPreset {
  id: Exclude<AmbientSoundMode, 'off'>;
  label: string;
  category: 'music' | 'nature' | 'binaural';
}

export const AMBIENT_SOUND_PRESETS: AmbientSoundPreset[] = [
  // Musical & Generative
  { id: 'lofi', label: '🎹 Lo-Fi Chill Chords', category: 'music' },
  { id: 'piano', label: '🎼 Soft Ambient Piano', category: 'music' },
  { id: 'synthpad', label: '🌌 Space Synth Pad', category: 'music' },
  { id: 'chimes', label: '🎐 Zen Singing Bowls', category: 'music' },
  // Nature & Noise
  { id: 'rain', label: '🌧️ Gentle Rain', category: 'nature' },
  { id: 'ocean', label: '🏖️ Ocean Waves', category: 'nature' },
  { id: 'wind', label: '🍃 Forest Wind', category: 'nature' },
  { id: 'fireplace', label: '🔥 Cozy Fireplace', category: 'nature' },
  { id: 'nightcrickets', label: '🌙 Night Ambience', category: 'nature' },
  { id: 'brown', label: '🌊 Deep Brown Noise', category: 'nature' },
  { id: 'pink', label: '🌫️ Warm Pink Noise', category: 'nature' },
  // Binaural Beats
  { id: 'gamma40', label: '🧠 40Hz Gamma (🎧)', category: 'binaural' },
  { id: 'beta18', label: '⚡ 18Hz Beta (🎧)', category: 'binaural' },
  { id: 'alpha10', label: '✨ 10Hz Alpha (🎧)', category: 'binaural' },
  { id: 'theta6', label: '😴 6Hz Theta (🎧)', category: 'binaural' },
];

interface AmbientNodes {
  stop: () => void;
  gainNode: GainNode;
}

let sharedCtx: AudioContext | null = null;
let activeAmbient: AmbientNodes | null = null;

function getAudioContextClass(): typeof AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  return Ctx || null;
}

export function getSharedAudioContext(): AudioContext | null {
  const AudioCtx = getAudioContextClass();
  if (!AudioCtx) return null;
  if (!sharedCtx || sharedCtx.state === 'closed') {
    sharedCtx = new AudioCtx();
  }
  if (sharedCtx.state === 'suspended') {
    void sharedCtx.resume().catch(() => {});
  }
  return sharedCtx;
}

export function playGentleChime(variant: 'complete' | 'tick' | 'break' = 'complete'): boolean {
  try {
    const ctx = getSharedAudioContext();
    if (!ctx) return false;
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }

    const notes =
      variant === 'tick'
        ? [587.33]
        : variant === 'break'
        ? [659.25, 523.25]
        : [523.25, 659.25, 783.99, 1046.5];

    const stepSec = variant === 'tick' ? 0.08 : 0.13;
    const peakGain = variant === 'tick' ? 0.045 : 0.09;
    const decaySec = variant === 'tick' ? 0.18 : 0.58;

    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const start = ctx.currentTime + idx * stepSec;
      gain.gain.setValueAtTime(0.0008, start);
      gain.gain.exponentialRampToValueAtTime(peakGain, start + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.0008, start + decaySec);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + decaySec + 0.05);
    });
    return true;
  } catch {
    return false;
  }
}

export function stopAmbientSoundscape(): void {
  if (activeAmbient) {
    try {
      activeAmbient.stop();
    } catch {
      // ignore disconnect errors
    }
    activeAmbient = null;
  }
}

export function setAmbientSoundscapeVolume(volume: number): void {
  const safe = Math.max(0.02, Math.min(1, volume));
  if (activeAmbient && sharedCtx) {
    try {
      activeAmbient.gainNode.gain.setTargetAtTime(safe, sharedCtx.currentTime, 0.04);
    } catch {
      activeAmbient.gainNode.gain.value = safe;
    }
  }
}

function createCrossfadedNoiseBuffer(
  ctx: AudioContext,
  variant: 'rain' | 'brown' | 'pink' | 'crackle'
): AudioBuffer {
  const sampleRate = ctx.sampleRate;
  const seconds = 4;
  const length = sampleRate * seconds;
  const buffer = ctx.createBuffer(2, length, sampleRate);

  for (let ch = 0; ch < 2; ch += 1) {
    const data = buffer.getChannelData(ch);
    let lastBrown = 0;
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    let b3 = 0;
    let b4 = 0;
    let b5 = 0;
    let b6 = 0;

    for (let i = 0; i < length; i += 1) {
      const white = Math.random() * 2 - 1;
      if (variant === 'brown') {
        lastBrown = (lastBrown + 0.025 * white) / 1.025;
        data[i] = Math.max(-0.95, Math.min(0.95, lastBrown * 3.4));
      } else if (variant === 'crackle') {
        lastBrown = (lastBrown + 0.02 * white) / 1.02;
        const pop = Math.random() < 0.0014 ? (Math.random() * 2 - 1) * 0.75 : 0;
        data[i] = Math.max(-0.95, Math.min(0.95, lastBrown * 2.4 + pop));
      } else {
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.96900 * b2 + white * 0.1538520;
        b3 = 0.86650 * b3 + white * 0.3104856;
        b4 = 0.55000 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.0168980;
        const pink = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.14;
        b6 = white * 0.115926;
        data[i] = Math.max(-0.95, Math.min(0.95, variant === 'rain' ? pink * 1.15 : pink));
      }
    }

    const fadeSamples = Math.min(Math.floor(sampleRate * 0.2), Math.floor(length / 8));
    for (let i = 0; i < fadeSamples; i += 1) {
      const t = i / fadeSamples;
      const tailIdx = length - fadeSamples + i;
      const blended = data[i] * t + data[tailIdx] * (1 - t);
      data[i] = blended;
      data[tailIdx] = blended;
    }
  }

  return buffer;
}

function buildBinauralEngine(
  ctx: AudioContext,
  masterGain: GainNode,
  carrier: number,
  beatHz: number
): AmbientNodes {
  const oscL = ctx.createOscillator();
  const oscR = ctx.createOscillator();
  const toneGainL = ctx.createGain();
  const toneGainR = ctx.createGain();
  const merger = ctx.createChannelMerger(2);

  oscL.type = 'sine';
  oscR.type = 'sine';
  oscL.frequency.value = carrier;
  oscR.frequency.value = carrier + beatHz;
  toneGainL.gain.value = 0.24;
  toneGainR.gain.value = 0.24;

  oscL.connect(toneGainL);
  oscR.connect(toneGainR);
  toneGainL.connect(merger, 0, 0);
  toneGainR.connect(merger, 0, 1);
  merger.connect(masterGain);

  oscL.start();
  oscR.start();

  return {
    gainNode: masterGain,
    stop: () => {
      oscL.stop();
      oscR.stop();
      oscL.disconnect();
      oscR.disconnect();
      merger.disconnect();
      masterGain.disconnect();
    },
  };
}

function buildLofiChordsEngine(ctx: AudioContext, masterGain: GainNode): AmbientNodes {
  // Warm Dm9 -> G13 -> Cmaj9 -> Am7 Rhodes-style progression
  const chords = [
    [146.83, 220.0, 261.63, 329.63, 392.0], // Dm9
    [196.0, 246.94, 329.63, 349.23, 440.0], // G13
    [130.81, 196.0, 246.94, 293.66, 329.63], // Cmaj9
    [110.0, 196.0, 261.63, 329.63], // Am7
  ];

  const warmthFilter = ctx.createBiquadFilter();
  warmthFilter.type = 'lowpass';
  warmthFilter.frequency.value = 1150;
  warmthFilter.Q.value = 0.7;
  warmthFilter.connect(masterGain);

  // Subtle vinyl crackle bed
  const vinylSrc = ctx.createBufferSource();
  vinylSrc.buffer = createCrossfadedNoiseBuffer(ctx, 'pink');
  vinylSrc.loop = true;
  const vinylFilter = ctx.createBiquadFilter();
  vinylFilter.type = 'bandpass';
  vinylFilter.frequency.value = 1600;
  const vinylGain = ctx.createGain();
  vinylGain.gain.value = 0.04;
  vinylSrc.connect(vinylFilter);
  vinylFilter.connect(vinylGain);
  vinylGain.connect(masterGain);
  vinylSrc.start();

  let step = 0;
  let stopped = false;

  const playChord = () => {
    if (stopped) return;
    const notes = chords[step % chords.length];
    step += 1;
    const now = ctx.currentTime;
    const duration = 3.6;

    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const noteGain = ctx.createGain();
      osc.type = idx === 0 ? 'sine' : 'triangle';
      osc.frequency.value = freq;
      osc.detune.value = (idx % 2 === 0 ? 1 : -1) * 4;

      const start = now + idx * 0.045;
      noteGain.gain.setValueAtTime(0.0005, start);
      noteGain.gain.linearRampToValueAtTime(0.085, start + 0.18);
      noteGain.gain.exponentialRampToValueAtTime(0.001, start + duration);

      osc.connect(noteGain);
      noteGain.connect(warmthFilter);
      osc.start(start);
      osc.stop(start + duration + 0.05);
    });
  };

  playChord();
  const intervalId = window.setInterval(playChord, 3400);

  return {
    gainNode: masterGain,
    stop: () => {
      stopped = true;
      window.clearInterval(intervalId);
      vinylSrc.stop();
      vinylSrc.disconnect();
      vinylFilter.disconnect();
      vinylGain.disconnect();
      warmthFilter.disconnect();
      masterGain.disconnect();
    },
  };
}

function buildAmbientPianoEngine(ctx: AudioContext, masterGain: GainNode): AmbientNodes {
  // C major pentatonic across two octaves
  const scale = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25];
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 2200;

  const delay = ctx.createDelay(1.0);
  delay.delayTime.value = 0.38;
  const feedback = ctx.createGain();
  feedback.gain.value = 0.35;

  filter.connect(masterGain);
  filter.connect(delay);
  delay.connect(feedback);
  feedback.connect(delay);
  delay.connect(masterGain);

  let stopped = false;
  const playNote = () => {
    if (stopped) return;
    const freq = scale[Math.floor(Math.random() * scale.length)];
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const oscHarm = ctx.createOscillator();
    const noteGain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.value = freq;
    oscHarm.type = 'triangle';
    oscHarm.frequency.value = freq * 2;

    const harmGain = ctx.createGain();
    harmGain.gain.value = 0.14;

    noteGain.gain.setValueAtTime(0.0005, now);
    noteGain.gain.linearRampToValueAtTime(0.18, now + 0.03);
    noteGain.gain.exponentialRampToValueAtTime(0.0008, now + 2.6);

    osc.connect(noteGain);
    oscHarm.connect(harmGain);
    harmGain.connect(noteGain);
    noteGain.connect(filter);

    osc.start(now);
    oscHarm.start(now);
    osc.stop(now + 2.7);
    oscHarm.stop(now + 2.7);
  };

  playNote();
  const intervalId = window.setInterval(() => {
    if (!stopped && Math.random() > 0.2) playNote();
  }, 1350);

  return {
    gainNode: masterGain,
    stop: () => {
      stopped = true;
      window.clearInterval(intervalId);
      delay.disconnect();
      feedback.disconnect();
      filter.disconnect();
      masterGain.disconnect();
    },
  };
}

function buildSynthPadEngine(ctx: AudioContext, masterGain: GainNode): AmbientNodes {
  const freqs = [130.81, 196.0, 246.94, 293.66]; // C3, G3, B3, D4
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 620;
  filter.Q.value = 1.2;

  const lfo = ctx.createOscillator();
  const lfoGain = ctx.createGain();
  lfo.frequency.value = 0.08;
  lfoGain.gain.value = 280;
  lfo.connect(lfoGain);
  lfoGain.connect(filter.frequency);
  lfo.start();

  filter.connect(masterGain);

  const oscs: OscillatorNode[] = [];
  freqs.forEach((f, idx) => {
    [-6, 6].forEach((detune) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = idx % 2 === 0 ? 'sawtooth' : 'triangle';
      osc.frequency.value = f;
      osc.detune.value = detune;
      g.gain.value = 0.055;
      osc.connect(g);
      g.connect(filter);
      osc.start();
      oscs.push(osc);
    });
  });

  return {
    gainNode: masterGain,
    stop: () => {
      lfo.stop();
      lfo.disconnect();
      lfoGain.disconnect();
      oscs.forEach((o) => {
        o.stop();
        o.disconnect();
      });
      filter.disconnect();
      masterGain.disconnect();
    },
  };
}

function buildSingingBowlsEngine(ctx: AudioContext, masterGain: GainNode): AmbientNodes {
  const bowls = [216, 324, 432, 540];
  let stopped = false;

  // Soft warm drone
  const drone = ctx.createOscillator();
  const droneGain = ctx.createGain();
  drone.type = 'sine';
  drone.frequency.value = 108;
  droneGain.gain.value = 0.09;
  drone.connect(droneGain);
  droneGain.connect(masterGain);
  drone.start();

  const ringBowl = () => {
    if (stopped) return;
    const base = bowls[Math.floor(Math.random() * bowls.length)];
    const now = ctx.currentTime;
    [1, 2.756].forEach((ratio, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = base * ratio;
      g.gain.setValueAtTime(0.0005, now);
      g.gain.linearRampToValueAtTime(idx === 0 ? 0.14 : 0.04, now + 0.15);
      g.gain.exponentialRampToValueAtTime(0.0005, now + 5.2);
      osc.connect(g);
      g.connect(masterGain);
      osc.start(now);
      osc.stop(now + 5.3);
    });
  };

  ringBowl();
  const intervalId = window.setInterval(ringBowl, 4200);

  return {
    gainNode: masterGain,
    stop: () => {
      stopped = true;
      window.clearInterval(intervalId);
      drone.stop();
      drone.disconnect();
      droneGain.disconnect();
      masterGain.disconnect();
    },
  };
}

function buildNightAmbienceEngine(ctx: AudioContext, masterGain: GainNode): AmbientNodes {
  // Soft low pink bed + gentle periodic cricket chirps
  const src = ctx.createBufferSource();
  src.buffer = createCrossfadedNoiseBuffer(ctx, 'pink');
  src.loop = true;
  const bedFilter = ctx.createBiquadFilter();
  bedFilter.type = 'lowpass';
  bedFilter.frequency.value = 460;
  const bedGain = ctx.createGain();
  bedGain.gain.value = 0.35;
  src.connect(bedFilter);
  bedFilter.connect(bedGain);
  bedGain.connect(masterGain);
  src.start();

  let stopped = false;
  const chirp = () => {
    if (stopped) return;
    const now = ctx.currentTime;
    const pulses = 3 + Math.floor(Math.random() * 2);
    for (let i = 0; i < pulses; i += 1) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = 4150 + Math.random() * 140;
      const start = now + i * 0.06;
      g.gain.setValueAtTime(0.0004, start);
      g.gain.linearRampToValueAtTime(0.035, start + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0004, start + 0.045);
      osc.connect(g);
      g.connect(masterGain);
      osc.start(start);
      osc.stop(start + 0.05);
    }
  };

  const intervalId = window.setInterval(() => {
    if (!stopped && Math.random() > 0.35) chirp();
  }, 1600);

  return {
    gainNode: masterGain,
    stop: () => {
      stopped = true;
      window.clearInterval(intervalId);
      src.stop();
      src.disconnect();
      bedFilter.disconnect();
      bedGain.disconnect();
      masterGain.disconnect();
    },
  };
}

export async function startAmbientSoundscape(
  mode: AmbientSoundMode,
  volume: number
): Promise<'playing' | 'suspended' | 'off' | 'unsupported'> {
  stopAmbientSoundscape();
  if (mode === 'off') return 'off';

  const ctx = getSharedAudioContext();
  if (!ctx) return 'unsupported';

  try {
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }
  } catch {
    // will still inspect ctx.state below
  }

  const masterGain = ctx.createGain();
  const safeVol = Math.max(0.02, Math.min(1, volume));
  masterGain.gain.setValueAtTime(0.001, ctx.currentTime);
  masterGain.gain.setTargetAtTime(safeVol, ctx.currentTime, 0.08);
  masterGain.connect(ctx.destination);

  if (mode === 'gamma40') {
    activeAmbient = buildBinauralEngine(ctx, masterGain, 190, 40);
  } else if (mode === 'beta18') {
    activeAmbient = buildBinauralEngine(ctx, masterGain, 180, 18);
  } else if (mode === 'alpha10') {
    activeAmbient = buildBinauralEngine(ctx, masterGain, 160, 10);
  } else if (mode === 'theta6') {
    activeAmbient = buildBinauralEngine(ctx, masterGain, 140, 6);
  } else if (mode === 'lofi') {
    activeAmbient = buildLofiChordsEngine(ctx, masterGain);
  } else if (mode === 'piano') {
    activeAmbient = buildAmbientPianoEngine(ctx, masterGain);
  } else if (mode === 'synthpad') {
    activeAmbient = buildSynthPadEngine(ctx, masterGain);
  } else if (mode === 'chimes') {
    activeAmbient = buildSingingBowlsEngine(ctx, masterGain);
  } else if (mode === 'nightcrickets') {
    activeAmbient = buildNightAmbienceEngine(ctx, masterGain);
  } else {
    const bufferVariant =
      mode === 'fireplace' ? 'crackle' : mode === 'brown' || mode === 'ocean' ? 'brown' : mode === 'rain' ? 'rain' : 'pink';
    const buffer = createCrossfadedNoiseBuffer(ctx, bufferVariant);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;

    const filter = ctx.createBiquadFilter();
    const nodeGain = ctx.createGain();
    let lfo: OscillatorNode | null = null;
    let lfoGain: GainNode | null = null;

    if (mode === 'rain') {
      filter.type = 'bandpass';
      filter.frequency.value = 1050;
      filter.Q.value = 0.45;
      nodeGain.gain.value = 1.1;
    } else if (mode === 'brown') {
      filter.type = 'lowpass';
      filter.frequency.value = 420;
      filter.Q.value = 0.65;
      nodeGain.gain.value = 1.25;
    } else if (mode === 'ocean') {
      filter.type = 'lowpass';
      filter.frequency.value = 520;
      filter.Q.value = 0.7;
      nodeGain.gain.value = 1.0;
      lfo = ctx.createOscillator();
      lfoGain = ctx.createGain();
      lfo.frequency.value = 0.12;
      lfoGain.gain.value = 340;
      lfo.connect(lfoGain);
      lfoGain.connect(filter.frequency);
      lfo.start();
    } else if (mode === 'wind') {
      filter.type = 'bandpass';
      filter.frequency.value = 650;
      filter.Q.value = 1.6;
      nodeGain.gain.value = 0.95;
      lfo = ctx.createOscillator();
      lfoGain = ctx.createGain();
      lfo.frequency.value = 0.15;
      lfoGain.gain.value = 280;
      lfo.connect(lfoGain);
      lfoGain.connect(filter.frequency);
      lfo.start();
    } else if (mode === 'fireplace') {
      filter.type = 'lowpass';
      filter.frequency.value = 1400;
      filter.Q.value = 0.55;
      nodeGain.gain.value = 1.15;
    } else {
      filter.type = 'lowpass';
      filter.frequency.value = 1800;
      filter.Q.value = 0.5;
      nodeGain.gain.value = 0.95;
    }

    src.connect(filter);
    filter.connect(nodeGain);
    nodeGain.connect(masterGain);
    src.start();

    activeAmbient = {
      gainNode: masterGain,
      stop: () => {
        if (lfo) {
          lfo.stop();
          lfo.disconnect();
        }
        if (lfoGain) lfoGain.disconnect();
        src.stop();
        src.disconnect();
        filter.disconnect();
        nodeGain.disconnect();
        masterGain.disconnect();
      },
    };
  }

  return ctx.state === 'running' ? 'playing' : 'suspended';
}
