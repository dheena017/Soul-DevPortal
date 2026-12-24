import type { AvatarState } from '../AvatarStage';

export const BOT_SIZE = { width: 120, height: 156 };
export const GRAVITY = 2400; // px/s²
export const SPEED = { walk: 68, run: 210, chase: 235, climb: 84 };
const HARD_LANDING = 1350; // px/s
const REACH = { x: BOT_SIZE.width + 6, y: 66 };
const LIFT = 34;

export type PhysicsMode =
  | 'idle'
  | 'look'
  | 'walk'
  | 'run'
  | 'sit'
  | 'play'
  | 'dance'
  | 'wave'
  | 'thumbsup'
  | 'stretch'
  | 'think'
  | 'sleep'
  | 'chase'
  | 'climb'
  | 'jump'
  | 'fall'
  | 'held'
  | 'pulled'
  | 'fly'
  | 'land'
  | 'splat'
  | 'dazed'
  | 'startled'
  | 'flip'
  | 'meditate'
  | 'coffee';

export interface AvatarPose {
  hip: [number, number];
  knee: [number, number];
  arm: [number, number];
  elbow: [number, number];
  lean: number;
  head: number;
  lift: number;
  lie: number;
  squash: number;
  prop: '' | 'keys' | 'ping' | 'dots' | 'dust' | 'stars' | 'bed' | 'ball' | 'notes' | 'coffee' | 'zen';
  front: boolean;
  thumb: boolean;
  air?: boolean;
  jets?: boolean;
  mouse?: boolean;
  ball?: number;
  spin?: number;
}

export interface ScreenBounds {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

const LENGTH: Partial<Record<PhysicsMode, [number, number]>> = {
  idle: [2.5, 5.5],
  look: [2, 3.5],
  walk: [3, 7],
  run: [1.5, 3.2],
  sit: [6, 13],
  play: [6, 12],
  dance: [5, 9],
  wave: [1.8, 2.5],
  thumbsup: [2.2, 3.2],
  stretch: [2, 2.6],
  think: [3, 5],
  sleep: [35, 75],
  chase: [2.5, 4.5],
  climb: [2, 4.5],
  flip: [1.1, 1.3],
  meditate: [6, 12],
  coffee: [5, 10],
};

const WISHES: Array<[PhysicsMode, number]> = [
  ['idle', 4],
  ['look', 3],
  ['walk', 6],
  ['run', 2],
  ['sit', 2],
  ['play', 2],
  ['dance', 2],
  ['wave', 1],
  ['thumbsup', 2],
  ['stretch', 1],
  ['think', 1],
  ['jump', 2],
  ['chase', 1],
  ['climb', 1],
];

const ROAMING = new Set<PhysicsMode>(['walk', 'run', 'chase', 'climb', 'jump']);
const IN_AIR = new Set<PhysicsMode>(['fall', 'jump']);
export const ACTIONS: PhysicsMode[] = [
  'idle', 'look', 'walk', 'run', 'sit', 'play', 'dance', 'wave',
  'thumbsup', 'stretch', 'think', 'sleep', 'chase', 'climb', 'jump', 'flip', 'meditate', 'coffee',
];
const ACTION_SET = new Set<string>([...ACTIONS, 'wake']);

const ENERGY_RATE: Partial<Record<PhysicsMode, number>> = {
  walk: -0.5,
  run: -1.8,
  chase: -1.8,
  climb: -1.8,
  play: -1.1,
  dance: -0.9,
  jump: -1.8,
  flip: -1.4,
  think: -0.15,
  sit: 0.6,
  meditate: 1.2,
  coffee: 1.8,
  sleep: 2.8,
  idle: 0.08,
};

const ZERO_G_WISHES: Array<[PhysicsMode, number]> = [
  ['idle', 3],
  ['meditate', 3],
  ['flip', 2],
  ['look', 2],
  ['wave', 2],
  ['thumbsup', 1],
  ['think', 2],
  ['dance', 2],
  ['coffee', 1],
];

const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), hi);
const wave = (t: number, perSecond: number) => Math.sin(t * perSecond * Math.PI * 2);

export const LEG = 30;
export const ARM = 22;

export const REST_POSE: AvatarPose = {
  hip: [6, -6],
  knee: [2, -2],
  arm: [18, -18],
  elbow: [8, -8],
  lean: 0,
  head: 0,
  lift: 0,
  lie: 0,
  squash: 0,
  prop: '',
  front: true,
  thumb: false,
};

const SIDE_POSE: AvatarPose = {
  ...REST_POSE,
  front: false,
  hip: [4, -4],
  knee: [3, 3],
  arm: [10, -8],
  elbow: [14, 14],
};

/** Compute target joint pose for the articulated obsidian cat-ear robot. */
export function poseFor(life: FullBodyPhysics): AvatarPose {
  const t = life.time;
  const s = life.stride;
  const breath = wave(t, 0.32);

  // Beat-synced dance override whenever music is playing OR user toggled Dance ON
  if ((life.musicPlaying || life.danceLocked) && !life.held && !IN_AIR.has(life.mode) && life.mode !== 'climb' && life.mode !== 'fly' && life.mode !== 'splat' && life.mode !== 'dazed' && life.typingTimer <= 0) {
    const rate = life.musicPlaying ? Math.max(0.75, life.musicBpm / 60) : 1.15;
    const b = wave(t, rate * 0.5);
    const hit = life.musicPlaying ? life.beatEnergy : Math.abs(wave(t, rate));
    return {
      ...REST_POSE,
      hip: [12 + 8 * b, -12 + 8 * b],
      knee: [12 + 16 * hit, -12 - 16 * hit],
      arm: [84 + 34 * b + 14 * hit, -84 + 34 * b - 14 * hit],
      elbow: [28 + 20 * hit, -28 - 20 * hit],
      lean: 8 * b,
      head: -7 * b + 5 * hit,
      lift: 6 * Math.abs(b) + 9 * hit,
      squash: 0.04 * hit,
      prop: 'notes',
    };
  }

  // Immediate typing animation when user or AI types on the keyboard!
  if (life.typingTimer > 0 && !life.held && !IN_AIR.has(life.mode)) {
    const tapA = wave(t, 7.5);
    const tapB = wave(t, 6.2 + 0.5);
    const bob = wave(t, 3.0);
    return {
      ...REST_POSE,
      front: true,
      hip: [8, -8],
      knee: [6, -6],
      arm: [-24 + 8 * tapA, 24 - 8 * tapB],
      elbow: [-48 + 12 * tapB, 48 - 12 * tapA],
      lean: 4,
      head: 6 + 2 * bob,
      squash: 0.015 * Math.abs(tapA),
      prop: 'keys',
      jets: life.mode === 'fly',
      air: life.mode === 'fly' || !life.gravityEnabled,
    };
  }

  // Active mouse action animation (clicking / scrolling / dragging)
  if (life.mouseTimer > 0 && !life.held && !IN_AIR.has(life.mode) && life.mode !== 'fly') {
    const press = Math.abs(Math.sin(t * 9));
    return {
      ...SIDE_POSE,
      arm: [78 + 12 * press, -16],
      elbow: [26 * (1 - press), 14],
      lean: 4 + 3 * press,
      head: 3,
      prop: 'ping',
      mouse: true,
    };
  }

  const active =
    life.busy && (life.waiting || !life.moving)
      ? life.busy
      : life.waiting
        ? 'idle'
        : life.mode;

  switch (active) {
    case 'walk': {
      const a = Math.sin(s);
      return {
        ...SIDE_POSE,
        hip: [26 * a, -26 * a],
        knee: [36 * Math.max(0, Math.cos(s)), 36 * Math.max(0, -Math.cos(s))],
        arm: [-26 * a, 26 * a],
        elbow: [18, 18],
        lean: 3.5,
        head: 2.2 * Math.cos(s * 2),
      };
    }
    case 'run':
    case 'chase': {
      const a = Math.sin(s);
      return {
        ...SIDE_POSE,
        hip: [46 * a + 8, -46 * a + 8],
        knee: [82 * Math.max(0, Math.cos(s)) + 10, 82 * Math.max(0, -Math.cos(s)) + 10],
        arm: [-52 * a, 52 * a],
        elbow: [82, 82],
        lean: 12,
        lift: 5 * Math.abs(Math.cos(s)),
      };
    }
    case 'fly': {
      const tt = life.taskTime;
      const b = wave(t, 0.85);
      const air: AvatarPose = {
        ...SIDE_POSE,
        hip: [20 + 4 * b, -4 + 4 * b],
        knee: [24, 38],
        lean: clamp((life.vx * life.facing) / 45, -16, 16) + 3,
        head: 2 * b,
        lift: 18,
        air: true,
        jets: true,
      };
      if (!life.task) return { ...air, arm: [60, -60], elbow: [10, -10] };
      if ((life.task === 'type' || life.task === 'key') && tt < 2.8) {
        return { ...air, arm: [46 + 9 * wave(t, 6.5), 52 - 9 * wave(t, 5.5)], elbow: [46, 40], head: 7, prop: 'keys' };
      }
      if (life.task === 'scroll' && tt < 1.8) {
        return { ...air, arm: [72 + 12 * wave(t, 2.2), -10], elbow: [18, 14], prop: 'ping', mouse: true };
      }
      if (tt < 1.5) {
        const press = life.task === 'move' || tt > 0.8 ? 0 : Math.abs(Math.sin((tt / 0.35) * Math.PI));
        return { ...air, arm: [78 + 12 * press, -16], elbow: [30 * (1 - press), 14], lean: air.lean + 5 * press, prop: press > 0.2 ? 'ping' : '', mouse: true };
      }
      return { ...air, arm: [58, 18], elbow: [110, 68], head: -6 + 3 * b, prop: 'dots' };
    }
    case 'climb': {
      const a = Math.sin(s);
      return {
        ...SIDE_POSE,
        hip: [50 + 25 * a, 50 - 25 * a],
        knee: [68, 68],
        arm: [112 + 18 * a, 112 - 18 * a],
        elbow: [22, 22],
        lean: -4,
        air: true,
      };
    }
    case 'jump':
      return { ...REST_POSE, hip: [38, -14], knee: [62, 38], arm: [122, -122], elbow: [8, -8], lean: 5, air: true, jets: true };
    case 'fall': {
      const f = wave(t, 4);
      return {
        ...REST_POSE,
        hip: [22 + 16 * f, -22 + 16 * f],
        knee: [34, 34],
        arm: [118 + 16 * f, -118 - 16 * f],
        elbow: [12, -12],
        lean: clamp(life.vx / 40, -25, 25) * life.facing,
        air: true,
      };
    }
    case 'held': {
      const vx = life.pointer?.vx ?? 0;
      const spd = life.pointer?.speed ?? 0;
      const swing = clamp(-vx / 22, -48, 48) * life.facing;
      const kick = spd > 900 ? 24 * wave(t, 5) : 7 * wave(t, 0.8);
      return {
        ...REST_POSE,
        hip: [swing + kick, swing - kick],
        knee: [22, 22],
        arm: [swing + 22 + kick, swing - 22 - kick],
        elbow: [12, 12],
        lean: swing / 3,
        air: true,
      };
    }
    case 'pulled': {
      const pull = Math.abs(life.strain || 0);
      return {
        ...SIDE_POSE,
        hip: [10 + 34 * pull, 4 + 20 * pull],
        knee: [8, 8],
        arm: [-60 * pull, -80 * pull],
        elbow: [0, 0],
        lean: 20 * pull,
        head: 8 * pull + 2 * wave(t, 6) * pull,
      };
    }
    case 'land':
      return { ...REST_POSE, front: true, hip: [24, -24], knee: [14, -14], arm: [46, -46], elbow: [14, -14], lean: 6, squash: 0.09, prop: 'dust' };
    case 'splat':
      return { ...REST_POSE, front: true, hip: [46, -46], knee: [10, -10], arm: [78, -78], elbow: [12, -12], lean: 0, head: 6, squash: 0.14, prop: 'dust' };
    case 'dazed':
      return { ...REST_POSE, front: true, hip: [36, -36], knee: [12, -12], arm: [42, -42], elbow: [10, -10], lean: 4 * wave(t, 0.7), head: 9 * wave(t, 0.7), prop: 'stars' };
    case 'startled':
      return { ...REST_POSE, hip: [16, -16], knee: [6, 6], arm: [120, -120], elbow: [24, -24], lift: 10 * Math.max(0, 1 - t * 4) };
    case 'sit':
      return { ...REST_POSE, front: true, hip: [32, -32], knee: [16 + 6 * Math.max(0, wave(t, 0.5)), -16 - 6 * Math.max(0, wave(t, 0.5))], arm: [34, -34], elbow: [12, -12], lean: -2, head: 3 * wave(t, 0.15) };
    case 'sleep':
      return { ...SIDE_POSE, hip: [2, -2], knee: [4, 4], arm: [-4, 4], elbow: [0, 0], lie: 1, squash: 0.025 * breath, prop: 'bed' };
    case 'acting':
      return {
        ...REST_POSE,
        arm: [46 + 8 * wave(t, 4.5), 42 - 8 * wave(t, 4.0)],
        elbow: [50, 46],
        lean: 3,
        head: 3 + 2 * wave(t, 0.35),
        prop: 'keys',
      };
    case 'play': {
      const beat = (t * 1.15) % 1;
      const kick = Math.max(0, 1 - Math.min(beat, 1 - beat) * 5);
      return {
        ...SIDE_POSE,
        hip: [12 + 38 * kick, -6],
        knee: [42 * (1 - kick), 8],
        arm: [-30 * kick + 20, 55 * kick - 15],
        elbow: [25, 25],
        lean: -5 * kick,
        head: -4 + 6 * beat,
        prop: 'ball',
        ball: 4 * beat * (1 - beat),
      };
    }
    case 'dance': {
      const b = wave(t, 1.1);
      return {
        ...REST_POSE,
        hip: [20 * b, 20 * b],
        knee: [20 + 20 * b, 20 - 20 * b],
        arm: [88 + 34 * b, -88 + 34 * b],
        elbow: [22, -22],
        lean: 9 * b,
        head: -8 * b,
        lift: 5 * Math.abs(b),
        prop: 'notes',
      };
    }
    case 'success':
    case 'thumbsup': {
      const bump = 4 * Math.exp(-t * 3) * wave(t, 2);
      return { ...REST_POSE, hip: [13, -13], arm: [52 + bump, -42], elbow: [96 - bump, 88], head: 4, lean: -1.5, thumb: true };
    }
    case 'wave':
      return { ...REST_POSE, arm: [118, -18], elbow: [22 * wave(t, 2.2) + 28, -8], head: 6 };
    case 'error':
      return { ...REST_POSE, arm: [12, -12], elbow: [24, -24], lean: 7, head: 10 + 3 * wave(t, 1.5) };
    case 'thinking':
    case 'think':
      return { ...REST_POSE, arm: [46, -18], elbow: [86, -12], head: -6 + 3 * wave(t, 0.25), prop: 'dots' };
    case 'listening':
      return { ...REST_POSE, arm: [68, -18], elbow: [62, -10], head: 8, lean: 2 };
    case 'stretch': {
      const up = Math.sin(Math.min(1, t / 2) * Math.PI);
      return { ...REST_POSE, arm: [18 + 126 * up, -18 - 126 * up], elbow: [10, -10], lean: -6 * up, head: -8 * up, lift: 4 * up };
    }
    case 'look':
      return { ...REST_POSE, arm: [18, -18], elbow: [8, -8], head: 10 * wave(t, 0.35), lean: 2.5 * wave(t, 0.35) };
    case 'flip': {
      const p = Math.min(1, t / 0.92);
      const eased = 1 - Math.pow(1 - p, 3);
      return {
        ...REST_POSE,
        arm: [110, -110],
        elbow: [20, -20],
        hip: [28, -28],
        knee: [40, -40],
        lift: Math.sin(p * Math.PI) * 38,
        squash: p > 0.88 ? 0.07 * (1 - (p - 0.88) / 0.12) : 0,
        spin: eased * 360,
        air: true,
        jets: true,
      };
    }
    case 'meditate':
      return {
        ...REST_POSE,
        arm: [46, -46],
        elbow: [-28, 28],
        hip: [34, -34],
        knee: [-24, 24],
        lift: 14 + 5 * wave(t, 0.45),
        head: 2 * wave(t, 0.2),
        air: true,
        prop: 'zen',
      };
    case 'coffee':
      return {
        ...REST_POSE,
        arm: [22, -48],
        elbow: [10, 42],
        hip: [12, -12],
        head: 3 * wave(t, 0.25),
        prop: 'coffee',
      };
    default:
      return {
        ...REST_POSE,
        arm: [18 + 2.5 * breath, -18 - 2.5 * breath],
        elbow: [8, -8],
        squash: 0.014 * breath,
        air: !life.gravityEnabled,
        jets: !life.gravityEnabled,
        lift: !life.gravityEnabled ? 6 + 6 * wave(t, 0.45) : 0,
      };
  }
}

const rad = Math.PI / 180;
export function settle(pose: AvatarPose): number {
  if (pose.air || pose.lie > 0.5) return 0;
  const reach = [0, 1].map((i) => LEG * Math.cos(pose.hip[i] * rad) + LEG * Math.cos((pose.hip[i] - pose.knee[i]) * rad));
  return clamp(2 * LEG - Math.max(...reach), 0, 2 * LEG - 10);
}

export function blendPose(shown: AvatarPose, wanted: AvatarPose, dt: number): AvatarPose {
  const k = 1 - Math.exp(-dt * 16);
  const mix = (a: number, b: number) => a + (b - a) * k;
  // Interpolate flip spin cleanly without snapping backwards from 360 -> 0
  const wantedSpin = wanted.spin ?? 0;
  const shownSpin = shown.spin ?? 0;
  const nextSpin = wantedSpin > 0.01 ? mix(shownSpin, wantedSpin) : (shownSpin > 350 ? 0 : shownSpin * (1 - k));
  const nextBall = wanted.ball !== undefined
    ? mix(shown.ball ?? wanted.ball, wanted.ball)
    : undefined;
  return {
    ...wanted,
    hip: [mix(shown.hip[0], wanted.hip[0]), mix(shown.hip[1], wanted.hip[1])],
    knee: [mix(shown.knee[0], wanted.knee[0]), mix(shown.knee[1], wanted.knee[1])],
    arm: [mix(shown.arm[0], wanted.arm[0]), mix(shown.arm[1], wanted.arm[1])],
    elbow: [mix(shown.elbow[0], wanted.elbow[0]), mix(shown.elbow[1], wanted.elbow[1])],
    lean: mix(shown.lean, wanted.lean),
    head: mix(shown.head, wanted.head),
    lift: mix(shown.lift, wanted.lift),
    lie: mix(shown.lie, wanted.lie),
    squash: mix(shown.squash, wanted.squash),
    spin: Math.abs(nextSpin) > 0.2 ? nextSpin : undefined,
    ball: nextBall,
  };
}

/**
 * Full-body gravity & life physics engine for Soul's articulated robot avatar.
 * Supports real gravity, dragging/throwing, climbing, walking, jumping, dancing to music,
 * typing on the holographic keyboard, controlling the virtual mouse, and zero-G floating.
 */
export class FullBodyPhysics {
  x = 0;
  y = 0;
  vx = 0;
  vy = 0;
  facing: 1 | -1 = 1;
  mode: PhysicsMode = 'fall';
  time = 0;
  until = Infinity;
  stride = 0;
  energy = 85;
  dizzy = 0;
  strain = 0;
  moodOverride: AvatarState | null = null;
  moodTimer = 0;
  target: number | null = null;
  cursor: { x: number; y: number } | null = null;
  avatarCursor: { x: number; y: number } | null = null;
  userAway = false;
  still = false; // stay in place (no idle wandering)
  gravityEnabled = true;
  autoLife = true;
  attention = false;
  waiting = false;
  task: string | null = null;
  taskTime = 0;
  busy: string | null = null;
  deliberateWalk = false;
  climbNext = false;
  musicPlaying = false;
  musicBpm = 100;
  beatEnergy = 0;
  danceLocked = false;
  typingTimer = 0;
  mouseTimer = 0;
  lastKey = '';
  pointer: { dx: number; dy: number; x: number; y: number; startY: number; vx: number; vy: number; speed: number; last?: { x: number; y: number } } | null = null;
  world: ScreenBounds = { left: 0, top: 0, right: 1920, bottom: 1080 };
  pose: AvatarPose = { ...REST_POSE };
  private random: () => number;

  constructor(random: () => number = Math.random) {
    this.random = random;
  }

  get floor() { return this.world.bottom - BOT_SIZE.height; }
  get minX() { return this.world.left; }
  get maxX() { return Math.max(this.world.left, this.world.right - BOT_SIZE.width); }
  get minY() { return this.world.top; }
  get maxY() { return this.floor; }
  get grounded() { return this.y >= this.floor - 0.5; }
  get held() { return this.mode === 'held' || this.mode === 'pulled'; }
  get moving() { return this.held || IN_AIR.has(this.mode) || this.mode === 'fly' || ROAMING.has(this.mode) || !this.gravityEnabled; }
  get tiltX() { return clamp(this.pose.lean, -22, 22); }
  get frameDelay() {
    if (this.moving || this.musicPlaying || this.typingTimer > 0 || this.mouseTimer > 0) return 16;
    return this.mode === 'sleep' ? 90 : 30;
  }

  setWorld(area: { x: number; y: number; width: number; height: number }, cursor: { x: number; y: number } | null, userAway = false) {
    const wasDown = this.grounded;
    this.world = { left: area.x, top: area.y, right: area.x + area.width, bottom: area.y + area.height };
    this.cursor = cursor || null;
    if (!this.held) {
      this.x = clamp(this.x, this.minX, this.maxX);
      if (this.y > this.floor) this.y = this.floor;
      else if (this.gravityEnabled && wasDown && !this.grounded && !IN_AIR.has(this.mode) && this.mode !== 'climb' && this.mode !== 'fly') {
        this.enter('fall');
      }
    }
    if (this.userAway && !userAway && this.mode === 'sleep') this.enter('stretch');
    this.userAway = userAway;
  }

  setGravity(enabled: boolean) {
    this.gravityEnabled = enabled;
    if (enabled) {
      if (!this.grounded && !this.held && this.mode !== 'fly' && this.mode !== 'climb') {
        this.vy = 20;
        this.enter('fall');
      }
    } else {
      // Immediately lift off the floor so Zero-G mode is unmistakably visible
      if (!this.held && this.mode !== 'fly') {
        this.y = Math.max(this.minY, this.y - 6);
        this.vy = -250;
        this.vx = this.still ? 0 : (this.random() - 0.5) * 40;
        this.enter('jump');
      }
    }
  }

  setDanceLocked(locked: boolean) {
    this.danceLocked = locked;
    if (locked && !this.held && !IN_AIR.has(this.mode) && this.mode !== 'fly') {
      this.enter('dance');
      this.until = Infinity;
    } else if (!locked && this.mode === 'dance') {
      this.enter('idle');
    }
  }

  dropFromTop() {
    if (this.held) return;
    this.gravityEnabled = true;
    this.y = this.world.top + 8;
    this.vy = 20;
    this.vx = (this.random() - 0.5) * 140;
    this.enter('fall');
  }

  setMusic(playing: boolean, bpm = 100, beat = 0) {
    this.musicPlaying = playing;
    this.musicBpm = bpm;
    this.beatEnergy = beat;
  }

  triggerTyping(key: string) {
    this.lastKey = key;
    this.typingTimer = 0.75;
  }

  triggerMouse(action: string) {
    this.mouseTimer = action === 'scroll' ? 0.9 : 0.6;
  }

  enter(mode: PhysicsMode) {
    const length = LENGTH[mode];
    this.mode = mode;
    this.time = 0;
    this.until = length ? length[0] + this.random() * (length[1] - length[0]) : Infinity;
    // Keep gentle momentum while floating in Zero-G instead of hard-stopping mid-air
    if (!IN_AIR.has(mode) && this.gravityEnabled) this.vy = 0;
    if (!ROAMING.has(mode) && !IN_AIR.has(mode) && this.gravityEnabled) this.vx = 0;
    if (mode !== 'walk' && mode !== 'run') this.target = null;
  }

  act(name: string): boolean {
    if (!ACTION_SET.has(name) || this.held) return false;
    if (name === 'wake') {
      if (this.mode === 'sleep') {
        this.energy = Math.max(this.energy, 65);
        this.enter('stretch');
      }
      return true;
    }
    if (IN_AIR.has(this.mode) && this.gravityEnabled) return false;
    if (name === 'jump') {
      this.enter('jump');
      this.vy = this.gravityEnabled ? -760 : -140;
      this.vx = this.still ? 0 : this.facing * 120;
    } else if (name === 'climb') {
      this.climbNext = true;
      this.goTo(this.x - this.minX < this.maxX - this.x ? this.minX : this.maxX);
    } else {
      if (name === 'walk' || name === 'run') this.facing = this.random() < 0.5 ? -1 : 1;
      this.enter(name as PhysicsMode);
    }
    return true;
  }

  goTo(x: number): boolean {
    if (!Number.isFinite(x) || this.held || this.mode === 'fly' || (IN_AIR.has(this.mode) && this.gravityEnabled)) return false;
    const target = clamp(x, this.minX, this.maxX);
    this.enter(Math.abs(target - this.x) > 460 ? 'run' : 'walk');
    this.target = target;
    this.until = Infinity;
    return true;
  }

  activate(): boolean {
    if (this.held || this.mode === 'fly') return false;
    this.energy = Math.max(this.energy, 75);
    if (this.cursor && !this.still && Math.abs(this.cursor.x - BOT_SIZE.width / 2 - this.x) > 130) {
      this.deliberateWalk = true;
      this.goTo(this.cursor.x - BOT_SIZE.width / 2);
      return true;
    }
    this.deliberateWalk = false;
    this.enter('wave');
    return true;
  }

  emerge(): boolean {
    if (this.held) return false;
    this.energy = Math.max(this.energy, 85);
    this.enter('jump');
    this.vy = -460;
    this.vx = this.still ? 0 : this.facing * 100;
    return true;
  }

  work(task: string | null) {
    if (!task) {
      this.task = null;
      return;
    }
    if (this.held || this.still) return;
    this.task = task;
    this.taskTime = 0;
    if (this.mode !== 'fly') this.enter('fly');
  }

  feel(mood: string | null, holdSeconds = 18) {
    if (!mood) {
      this.moodOverride = null;
      this.moodTimer = 0;
      return;
    }
    const map: Record<string, AvatarState> = {
      idle: 'idle',
      happy: 'success',
      calm: 'idle',
      love: 'love',
      sleepy: 'sleepy',
      sleep: 'sleepy',
      surprised: 'surprised',
      wave: 'wave',
      focus: 'acting',
      thinking: 'thinking',
      listening: 'listening',
      error: 'error',
    };
    this.moodOverride = map[mood] ?? null;
    this.moodTimer = this.moodOverride ? holdSeconds : 0;
  }

  /** Apply an autonomous decision chosen by the open-source local AI (Ollama). */
  applyAiDecision(action: string, mood?: string | null): boolean {
    if (this.held || this.busy || this.mode === 'fly') return false;
    if (mood) this.feel(mood, 20);
    if (!this.gravityEnabled && (action === 'walk' || action === 'run' || action === 'climb' || action === 'sit')) {
      return this.act('meditate');
    }
    return this.act(action);
  }

  poke(): boolean {
    if (this.mode !== 'sleep') return false;
    this.energy = Math.max(this.energy, 50);
    this.enter('startled');
    return true;
  }

  grab(px: number, py: number) {
    this.pointer = { dx: px - this.x, dy: py - this.y, x: px, y: py, startY: py, vx: 0, vy: 0, speed: 0 };
    this.enter(this.grounded && this.gravityEnabled ? 'pulled' : 'held');
  }

  drag(px: number, py: number) {
    if (this.pointer) {
      this.pointer.x = px;
      this.pointer.y = py;
    }
  }

  release() {
    if (!this.pointer) return;
    const { vx, vy } = this.pointer;
    this.pointer = null;
    if (this.mode === 'pulled') {
      this.enter('idle');
      return;
    }
    if (!this.gravityEnabled) {
      this.vx = clamp(vx * 0.4, -320, 320);
      this.vy = clamp(vy * 0.4, -320, 320);
      this.enter('idle');
      return;
    }
    this.enter('fall');
    this.vx = clamp(vx, -1800, 1800);
    this.vy = clamp(vy, -1800, 1800);
  }

  private carry(dt: number) {
    const p = this.pointer;
    if (!p) return;
    const last = p.last || { x: p.x, y: p.y };
    p.last = { x: p.x, y: p.y };
    const k = 1 - Math.exp(-dt * 14);
    p.vx += ((p.x - last.x) / dt - p.vx) * k;
    p.vy += ((p.y - last.y) / dt - p.vy) * k;
    p.speed += (Math.hypot(p.vx, p.vy) - p.speed) * (1 - Math.exp(-dt * 5));
    this.dizzy = clamp(this.dizzy + (p.speed > 900 ? dt * 1.2 : -dt * 0.5), 0, 2);

    const wantX = clamp(p.x - p.dx, this.minX, this.maxX);
    if (this.mode === 'pulled') {
      if (p.startY - p.y > LIFT || !this.gravityEnabled) {
        this.enter('held');
        return;
      }
      const step = (wantX - this.x) * (1 - Math.exp(-dt * 7));
      this.strain = clamp((wantX - this.x) / 60, -1, 1);
      this.x += step;
      this.y = this.floor;
      if (Math.abs(wantX - this.x) > 6) this.facing = wantX > this.x ? -1 : 1;
      return;
    }
    this.x = wantX;
    this.y = clamp(p.y - p.dy, this.world.top, this.floor);
  }

  private flyToMouse(dt: number) {
    this.taskTime += dt;
    if (!this.task) {
      if (!this.gravityEnabled) {
        this.vx *= Math.exp(-dt * 3);
        this.enter('idle');
        return;
      }
      this.vx *= Math.exp(-dt * 4);
      this.y += 380 * dt;
      if (this.y >= this.floor) {
        this.y = this.floor;
        this.enter('land');
      }
      return;
    }
    const pointer = this.avatarCursor;
    if (!pointer) {
      // Never chase the user's real hardware cursor when Soul has no AI pointer target
      this.vx *= Math.exp(-dt * 6);
      return;
    }
    const left = pointer.x - REACH.x;
    const right = pointer.x + REACH.x - BOT_SIZE.width;
    // Small hysteresis prevents jittery left-right flipping right on the edge
    if (this.facing > 0 && left < this.minX - 16) this.facing = -1;
    else if (this.facing < 0 && right > this.maxX + 16) this.facing = 1;
    const k = 1 - Math.exp(-dt * 9);
    const dx = (clamp(this.facing > 0 ? left : right, this.minX, this.maxX) - this.x) * k;
    this.vx = clamp(dx / Math.max(dt, 0.008), -900, 900);
    this.x += dx;
    this.y += (clamp(pointer.y - REACH.y, this.world.top, this.floor) - this.y) * k;
  }

  private walkStep(dt: number) {
    let goal = this.target;
    if (this.mode === 'chase') goal = this.cursor ? clamp(this.cursor.x - BOT_SIZE.width / 2, this.minX, this.maxX) : null;
    if (goal !== null) {
      if (Math.abs(goal - this.x) < 5) {
        this.deliberateWalk = false;
        if (this.climbNext && (this.x < this.minX + 6 || this.x > this.maxX - 6)) {
          this.climbNext = false;
          this.facing = this.x < (this.minX + this.maxX) / 2 ? -1 : 1;
          this.enter('climb');
          return;
        }
        this.climbNext = false;
        this.enter(this.mode === 'chase' ? 'wave' : 'idle');
        return;
      }
      this.facing = goal > this.x ? 1 : -1;
    }
    const speed = this.mode === 'run' ? SPEED.run : this.mode === 'chase' ? SPEED.chase : SPEED.walk;
    this.vx = this.facing * speed;
    this.x += this.vx * dt;
    this.stride += dt * (this.mode === 'walk' ? 8.5 : 15);
    if (goal === null && (this.x <= this.minX || this.x >= this.maxX)) this.facing = this.x <= this.minX ? 1 : -1;
    this.x = clamp(this.x, this.minX, this.maxX);
  }

  private climbStep(dt: number) {
    this.y -= SPEED.climb * dt;
    this.stride += dt * 7;
    if (this.time > this.until || this.y < this.world.top + 36 || this.attention || this.busy) {
      this.facing = (this.facing === 1 ? -1 : 1) as 1 | -1;
      this.enter('jump');
      this.vx = this.facing * 170;
      this.vy = -260;
    }
  }

  private airStep(dt: number) {
    if (this.gravityEnabled) this.vy += GRAVITY * dt;
    else {
      this.vx *= Math.exp(-dt * 1.4);
      this.vy *= Math.exp(-dt * 1.4);
    }
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    if (this.x < this.minX || this.x > this.maxX) {
      this.x = clamp(this.x, this.minX, this.maxX);
      if (Math.abs(this.vx) > 950) this.dizzy = clamp(this.dizzy + 0.45, 0, 2);
      this.vx *= -0.5;
      this.facing = this.vx >= 0 ? 1 : -1;
    }
    if (this.y < this.world.top) {
      this.y = this.world.top;
      this.vy = this.gravityEnabled ? Math.max(0, -this.vy * 0.35) : -this.vy * 0.5;
    }
    if (!this.gravityEnabled) {
      if (this.y > this.floor) {
        this.y = this.floor;
        this.vy = -Math.abs(this.vy) * 0.45;
      }
      if (Math.hypot(this.vx, this.vy) < 8) this.enter('idle');
      return;
    }
    if (this.y < this.floor) return;
    const impact = this.vy;
    this.y = this.floor;
    if (impact > HARD_LANDING || this.dizzy > 0.9) {
      this.dizzy = Math.max(this.dizzy, 1);
      this.enter('splat');
    } else if (this.mode === 'fall' && impact > 700) {
      this.enter('fall');
      this.vy = -impact * 0.3;
      this.vx *= 0.55;
    } else {
      this.enter('land');
    }
  }

  private next() {
    if (!this.autoLife) return this.enter('idle');
    if (this.musicPlaying) return this.enter('dance');
    if (this.userAway || this.energy < 18) return this.enter('sleep');
    const pool = !this.gravityEnabled ? ZERO_G_WISHES : WISHES;
    const choices = pool.filter(([name]) => name !== this.mode && !(this.still && ROAMING.has(name)) && !(name === 'chase' && !this.cursor));
    const total = choices.reduce((sum, [, w]) => sum + w, 0);
    let pick = this.random() * total;
    const chosen = choices.find(([, w]) => (pick -= w) < 0)?.[0] || 'idle';
    return this.act(chosen);
  }

  tick(seconds: number) {
    let left = clamp(seconds, 0, 0.16);
    while (left > 0.0001) {
      const dt = Math.min(left, 1 / 60);
      left -= dt;
      this.advance(dt);
    }
    this.pose = blendPose(this.pose, poseFor(this), clamp(seconds, 0.008, 0.1));
  }

  private advance(dt: number) {
    this.time += dt;
    this.typingTimer = Math.max(0, this.typingTimer - dt);
    this.mouseTimer = Math.max(0, this.mouseTimer - dt);
    if (this.moodTimer > 0) {
      this.moodTimer = Math.max(0, this.moodTimer - dt);
      if (this.moodTimer === 0) this.moodOverride = null;
    }
    this.energy = clamp(this.energy + (ENERGY_RATE[this.mode] ?? -0.1) * dt, 0, 100);

    if (this.held) return this.carry(dt);
    if (IN_AIR.has(this.mode)) return this.airStep(dt);
    if (this.mode === 'climb') return this.climbStep(dt);
    if (this.mode === 'fly') return this.flyToMouse(dt);

    // Zero-G gentle drift when gravity is off
    if (!this.gravityEnabled && (Math.abs(this.vx) > 0.5 || Math.abs(this.vy) > 0.5)) {
      this.x = clamp(this.x + this.vx * dt, this.minX, this.maxX);
      this.y = clamp(this.y + this.vy * dt, this.minY, this.maxY);
      this.vx *= Math.exp(-dt * 1.4);
      this.vy *= Math.exp(-dt * 1.4);
    }

    if (this.mode === 'land') return this.time > 0.3 ? this.enter('idle') : undefined;
    if (this.mode === 'splat') return this.time > 1.0 ? this.enter('dazed') : undefined;
    if (this.mode === 'dazed') {
      this.dizzy = Math.max(0, this.dizzy - dt);
      return this.time > 2.0 ? this.enter('stretch') : undefined;
    }
    if (this.mode === 'startled') return this.time > 0.65 ? this.enter('idle') : undefined;

    this.waiting = this.target !== null && !this.deliberateWalk && ROAMING.has(this.mode) && Boolean(this.attention || this.busy);
    if (this.waiting) return undefined;
    if (!this.deliberateWalk && (this.attention || this.busy)) {
      if (ROAMING.has(this.mode) || (this.busy && this.mode === 'sleep')) this.enter('idle');
      if (this.busy) this.until = Math.max(this.until, this.time + 1.5);
    }
    if (this.deliberateWalk && !ROAMING.has(this.mode)) this.deliberateWalk = false;
    if (ROAMING.has(this.mode)) this.walkStep(dt);
    if (this.mode === 'sleep' && this.userAway) return undefined;
    if (this.mode === 'sleep' && this.energy >= 98) return this.enter('stretch');
    if (this.autoLife && !this.attention && !this.busy && !this.danceLocked && this.typingTimer <= 0 && this.time > this.until) {
      this.next();
    }
    return undefined;
  }

  getMood(stageFace: AvatarState): AvatarState {
    if (this.mode === 'held') return (this.pointer?.speed ?? 0) > 900 ? 'surprised' : this.dizzy > 0.7 ? 'error' : this.time > 0.5 ? 'idle' : 'surprised';
    if (this.mode === 'pulled') return 'surprised';
    if (this.mode === 'fall') return this.vy > 380 ? 'surprised' : 'idle';
    if (this.mode === 'splat') return 'error';
    if (this.mode === 'dazed') return 'error';
    if (this.mode === 'startled') return 'surprised';
    if (this.mode === 'sleep') return 'sleepy';
    if (this.mode === 'fly') return this.task ? 'acting' : 'success';
    if (this.busy) return stageFace;
    if (this.musicPlaying || this.danceLocked) return 'love';
    if (this.typingTimer > 0) return 'acting';
    if (this.moodOverride) return this.moodOverride;
    if (['play', 'dance', 'wave', 'thumbsup', 'run', 'chase', 'jump', 'flip'].includes(this.mode)) return 'success';
    if (this.mode === 'meditate') return 'sleepy';
    if (this.mode === 'coffee') return 'idle';
    if (this.mode === 'think') return 'thinking';
    if (this.mode === 'stretch' || this.energy < 25) return 'sleepy';
    return 'idle';
  }
}

export { FullBodyPhysics as FloatingAvatarPhysics };
