/**
 * The robot's body: gravity, walking, being carried, sleeping and the pose of every joint.
 * Pure logic without a window, so it runs in src/features/assistant/overlays/AvatarOverlay.tsx (as `AvatarLife`) and in the tests.
 *
 * This is not the brain. A brain drives the body through `act(name)`, `goTo(x)` and `feel(emotion)`;
 * when nobody does, the body keeps itself busy.
 */
(function (root) {
  const SIZE = { width: 120, height: 156 };
  const GRAVITY = 2400; // px/s²
  const SPEED = { walk: 62, run: 200, chase: 230, climb: 80 };
  const HARD_LANDING = 1350; // px/s, a fall of about 380 px
  const REACH = { x: SIZE.width + 4, y: 56 }; // from the robot's corner to the mouse it works with
  const LIFT = 34; // how far up the pointer must go before the feet leave the floor

  /** Seconds each activity lasts: [shortest, longest]. */
  const LENGTH = {
    idle: [2, 5], look: [2, 3.5], walk: [3, 8], run: [1.5, 3.5], sit: [6, 14], play: [7, 14],
    dance: [5, 9], wave: [1.8, 2.4], thumbsup: [2.4, 3.4], stretch: [2, 2.6], think: [3, 5], sleep: [40, 90], chase: [3, 5], climb: [2, 5],
  };
  /** How often each activity is picked when nothing else is going on. */
  const WISHES = { idle: 4, look: 3, walk: 6, run: 2, sit: 2, play: 2, dance: 1, wave: 1, thumbsup: 2, stretch: 1, think: 1, jump: 1, chase: 1, climb: 1 };
  const ROAMING = new Set(['walk', 'run', 'chase', 'climb', 'jump']);
  const IN_AIR = new Set(['fall', 'jump']);
  const ACTIONS = new Set([...Object.keys(LENGTH), 'jump', 'wake']);
  /** Energy per second. */
  const ENERGY = { walk: -0.6, run: -2, chase: -2, climb: -2, play: -1.2, dance: -1.2, jump: -2, sit: 0.5, sleep: 2.5 };

  const clamp = (v, lo, hi) => Math.min(Math.max(v, lo), hi);

  class Life {
    constructor({ random = Math.random } = {}) {
      this.random = random;
      this.x = 0;
      this.y = 0;
      this.vx = 0;
      this.vy = 0;
      this.facing = 1;
      this.mode = 'fall';
      this.time = 0; // seconds in this mode
      this.until = Infinity;
      this.stride = 0;
      this.energy = 80;
      this.dizzy = 0;
      this.mood = null; // set from outside with feel()
      this.target = null;
      this.cursor = null;
      this.avatarCursor = null; // Soul's own separate virtual mouse position
      this.userAway = false;
      this.still = false; // stay in place: no walking about
      this.attention = false; // the user points at it or is typing to it
      this.waiting = false;
      this.task = null; // what the assistant does with the mouse or keyboard; the robot flies there and acts it out
      this.taskTime = 0;
      this.busy = null; // what the assistant is doing: thinking, acting, listening, success, error, wave
      this.deliberateWalk = false; // stays true while walking towards cursor right after Start
      this.pointer = null;
      this.world = { left: 0, top: 0, right: 1920, bottom: 1080 };
    }

    get floor() { return this.world.bottom - SIZE.height; }
    get minX() { return this.world.left; }
    get maxX() { return Math.max(this.world.left, this.world.right - SIZE.width); }
    get grounded() { return this.y >= this.floor - 0.5; }
    get held() { return this.mode === 'held' || this.mode === 'pulled'; }
    get moving() { return this.held || IN_AIR.has(this.mode) || this.mode === 'fly' || ROAMING.has(this.mode); }

    setWorld(area, cursor, userAway = false) {
      const wasDown = this.grounded;
      this.world = { left: area.x, top: area.y, right: area.x + area.width, bottom: area.y + area.height };
      this.cursor = cursor || null;
      if (!this.held) {
        this.x = clamp(this.x, this.minX, this.maxX);
        // A taskbar that appears lifts the floor; one that hides leaves the robot in the air
        if (this.y > this.floor) this.y = this.floor;
        else if (wasDown && !this.grounded && !IN_AIR.has(this.mode) && this.mode !== 'climb' && this.mode !== 'fly') this.enter('fall');
      }
      if (this.userAway && !userAway && this.mode === 'sleep') this.enter('stretch');
      this.userAway = userAway;
    }

    enter(mode) {
      const length = LENGTH[mode];
      this.mode = mode;
      this.time = 0;
      this.until = length ? length[0] + this.random() * (length[1] - length[0]) : Infinity;
      if (!IN_AIR.has(mode)) this.vy = 0;
      if (!ROAMING.has(mode) && !IN_AIR.has(mode)) this.vx = 0;
      if (mode !== 'walk' && mode !== 'run') this.target = null;
    }

    /** Do something now. Returns false when the body cannot: it is being carried, or is still in the air. */
    act(name) {
      if (!ACTIONS.has(name) || this.held || IN_AIR.has(this.mode) || this.mode === 'climb' || this.mode === 'fly') return false;
      if (name === 'wake') {
        if (this.mode === 'sleep') {
          this.energy = Math.max(this.energy, 60);
          this.enter('stretch');
        }
        return true;
      }
      if (name === 'jump') {
        this.enter('jump');
        this.vy = -760;
        this.vx = this.still ? 0 : this.facing * 130;
      } else if (name === 'climb') {
        this.climbNext = true;
        this.goTo(this.x - this.minX < this.maxX - this.x ? this.minX : this.maxX);
      } else {
        if (name === 'walk' || name === 'run') this.facing = this.random() < 0.5 ? -1 : 1;
        this.enter(name);
      }
      return true;
    }

    /** Walk (or run, when it is far) until the body stands at this screen position. */
    goTo(x) {
      if (!Number.isFinite(x) || this.held || this.mode === 'fly' || IN_AIR.has(this.mode)) return false;
      const target = clamp(x, this.minX, this.maxX);
      this.enter(Math.abs(target - this.x) > 500 ? 'run' : 'walk');
      this.target = target;
      this.until = Infinity;
      return true;
    }

    /** Called when Start is pressed: wakes Soul and walks/runs toward the user's cursor or waves. */
    activate() {
      if (this.held || IN_AIR.has(this.mode) || this.mode === 'fly') return false;
      this.energy = Math.max(this.energy, 70);
      if (this.cursor && !this.still && Math.abs(this.cursor.x - SIZE.width / 2 - this.x) > 130) {
        this.deliberateWalk = true;
        this.goTo(this.cursor.x - SIZE.width / 2);
        return true;
      }
      this.deliberateWalk = false;
      this.enter('wave');
      return true;
    }

    /** Called when Soul steps out of the portal website onto the Windows desktop. */
    emerge() {
      if (this.held) return false;
      this.energy = Math.max(this.energy, 75);
      this.enter('jump');
      this.vy = -420;
      this.vx = this.still ? 0 : this.facing * 110;
      return true;
    }

    /** Fly to the mouse and act this out: move, click, type, key, scroll, drag, observe. Null lets it float back to the floor. */
    work(task) {
      if (!task) {
        this.task = null;
        return;
      }
      if (this.held || this.still) return;
      this.task = task;
      this.taskTime = 0;
      if (this.mode !== 'fly') this.enter('fly');
    }

    flyToMouse(dt) {
      this.taskTime += dt;
      if (!this.task) {
        this.vx *= Math.exp(-dt * 4);
        this.y += 340 * dt;
        if (this.y >= this.floor) {
          this.y = this.floor;
          this.enter('land');
        }
        return;
      }
      const pointer = this.avatarCursor || this.cursor;
      if (!pointer) return;
      // Beside Soul's own virtual mouse (or cursor fallback), never covering what is clicked
      const left = pointer.x - REACH.x;
      const right = pointer.x + REACH.x - SIZE.width;
      if (left < this.minX) this.facing = -1;
      else if (right > this.maxX) this.facing = 1;
      const k = 1 - Math.exp(-dt * 9);
      const dx = (clamp(this.facing > 0 ? left : right, this.minX, this.maxX) - this.x) * k;
      this.vx = dx / dt;
      this.x += dx;
      this.y += (clamp(pointer.y - REACH.y, this.world.top, this.floor) - this.y) * k;
    }

    /** A mood that stays until it is cleared with feel(null). */
    feel(emotion) { this.mood = emotion || null; }

    // -- being carried

    grab(px, py) {
      this.pointer = { dx: px - this.x, dy: py - this.y, x: px, y: py, startY: py, vx: 0, vy: 0, speed: 0, at: 0 };
      this.enter(this.grounded ? 'pulled' : 'held');
    }

    drag(px, py) {
      if (this.pointer) Object.assign(this.pointer, { x: px, y: py });
    }

    release() {
      if (!this.pointer) return;
      const { vx, vy } = this.pointer;
      this.pointer = null;
      if (this.mode === 'pulled') {
        this.enter('idle');
        return;
      }
      this.enter('fall');
      this.vx = clamp(vx, -1800, 1800);
      this.vy = clamp(vy, -1800, 1800);
    }

    carry(dt) {
      const p = this.pointer;
      const last = p.last || { x: p.x, y: p.y };
      p.last = { x: p.x, y: p.y };
      const k = 1 - Math.exp(-dt * 14);
      p.vx += ((p.x - last.x) / dt - p.vx) * k;
      p.vy += ((p.y - last.y) / dt - p.vy) * k;
      p.speed += (Math.hypot(p.vx, p.vy) - p.speed) * (1 - Math.exp(-dt * 5));
      this.dizzy = clamp(this.dizzy + (p.speed > 900 ? dt * 1.2 : -dt * 0.5), 0, 2);

      const wantX = clamp(p.x - p.dx, this.minX, this.maxX);
      if (this.mode === 'pulled') {
        // Heels in the floor: it slides after the hand, always a little behind
        if (p.startY - p.y > LIFT) return this.enter('held');
        const step = (wantX - this.x) * (1 - Math.exp(-dt * 7));
        this.strain = clamp((wantX - this.x) / 60, -1, 1);
        this.x += step;
        this.y = this.floor;
        if (Math.abs(wantX - this.x) > 6) this.facing = wantX > this.x ? -1 : 1; // leans away from the pull
        return undefined;
      }
      this.x = wantX;
      this.y = clamp(p.y - p.dy, this.world.top, this.floor);
      return undefined;
    }

    // -- time

    tick(seconds) {
      let left = clamp(seconds, 0, 0.25);
      while (left > 0.0001) {
        const dt = Math.min(left, 1 / 60);
        left -= dt;
        this.advance(dt);
      }
    }

    advance(dt) {
      this.time += dt;
      this.energy = clamp(this.energy + (ENERGY[this.mode] ?? -0.12) * dt, 0, 100);
      if (this.held) return this.carry(dt);
      if (IN_AIR.has(this.mode)) return this.fly(dt);
      if (this.mode === 'climb') return this.climb(dt);
      if (this.mode === 'fly') return this.flyToMouse(dt);

      if (this.mode === 'land') return this.time > 0.32 ? this.enter('idle') : undefined;
      if (this.mode === 'splat') return this.time > 1.1 ? this.enter('dazed') : undefined;
      if (this.mode === 'dazed') {
        this.dizzy = Math.max(0, this.dizzy - dt);
        return this.time > 2.2 ? this.enter('stretch') : undefined;
      }
      if (this.mode === 'startled') return this.time > 0.7 ? this.enter('idle') : undefined;

      // On the way to a place it waits while the user points at it, then goes on
      this.waiting = this.target !== null && !this.deliberateWalk && ROAMING.has(this.mode) && Boolean(this.attention || this.busy);
      if (this.waiting) return undefined;
      if (!this.deliberateWalk && (this.attention || this.busy)) {
        if (ROAMING.has(this.mode) || (this.busy && this.mode === 'sleep')) this.enter('idle');
        if (this.busy) this.until = Math.max(this.until, this.time + 1.5);
      }
      if (this.deliberateWalk && !ROAMING.has(this.mode)) this.deliberateWalk = false;
      if (ROAMING.has(this.mode)) this.walk(dt);
      if (this.mode === 'sleep' && this.userAway) return undefined;
      if (this.mode === 'sleep' && this.energy >= 98) return this.enter('stretch');
      if (this.time > this.until && !this.attention) this.next();
      return undefined;
    }

    walk(dt) {
      let goal = this.target;
      if (this.mode === 'chase') goal = this.cursor ? clamp(this.cursor.x - SIZE.width / 2, this.minX, this.maxX) : null;
      if (goal !== null) {
        if (Math.abs(goal - this.x) < 5) {
          this.deliberateWalk = false;
          if (this.climbNext && (this.x < this.minX + 6 || this.x > this.maxX - 6)) return this.startClimb();
          this.climbNext = false;
          return this.enter(this.mode === 'chase' ? 'wave' : 'idle');
        }
        this.facing = goal > this.x ? 1 : -1;
      }
      const speed = SPEED[this.mode];
      this.vx = this.facing * speed;
      this.x += this.vx * dt;
      this.stride += dt * (this.mode === 'walk' ? 8.5 : 15);
      if (goal === null && (this.x <= this.minX || this.x >= this.maxX)) this.facing = this.x <= this.minX ? 1 : -1;
      this.x = clamp(this.x, this.minX, this.maxX);
      return undefined;
    }

    startClimb() {
      this.climbNext = false;
      this.facing = this.x < (this.minX + this.maxX) / 2 ? -1 : 1; // towards the wall
      this.enter('climb');
    }

    climb(dt) {
      this.y -= SPEED.climb * dt;
      this.stride += dt * 7;
      if (this.time > this.until || this.y < this.world.top + 60 || this.attention || this.busy) {
        this.facing = -this.facing;
        this.enter('jump');
        this.vx = this.facing * 170;
        this.vy = -260;
      }
    }

    fly(dt) {
      this.vy += GRAVITY * dt;
      this.x += this.vx * dt;
      this.y += this.vy * dt;
      if (this.x < this.minX || this.x > this.maxX) {
        this.x = clamp(this.x, this.minX, this.maxX);
        this.vx *= -0.45;
        this.facing = this.vx >= 0 ? 1 : -1;
      }
      if (this.y < this.world.top) {
        this.y = this.world.top;
        this.vy = Math.max(0, this.vy);
      }
      if (this.y < this.floor) return;
      const impact = this.vy;
      this.y = this.floor;
      if (impact > HARD_LANDING || this.dizzy > 0.9) {
        this.dizzy = Math.max(this.dizzy, 1);
        this.enter('splat');
      } else if (this.mode === 'fall' && impact > 750) {
        this.enter('fall');
        this.vy = -impact * 0.28;
        this.vx *= 0.5;
      } else {
        this.enter('land');
      }
    }

    /** Touching a sleeping robot wakes it with a start. */
    poke() {
      if (this.mode !== 'sleep') return false;
      this.energy = Math.max(this.energy, 45);
      this.enter('startled');
      return true;
    }

    next() {
      if (this.userAway || this.energy < 18) return this.enter('sleep');
      const wishes = Object.entries(WISHES).filter(([name]) =>
        name !== this.mode && !(this.still && ROAMING.has(name)) && !(name === 'chase' && !this.cursor));
      let pick = this.random() * wishes.reduce((sum, [, weight]) => sum + weight, 0);
      const [name] = wishes.find(([, weight]) => (pick -= weight) < 0) || wishes[0];
      return this.act(name);
    }

    /** What the face shows. */
    get emotion() {
      if (this.mode === 'held') return this.pointer.speed > 900 ? 'panic' : this.dizzy > 0.7 ? 'dizzy' : this.time > 0.5 ? 'calm' : 'surprised';
      if (this.mode === 'pulled') return Math.abs(this.strain || 0) > 0.12 ? 'strain' : 'surprised';
      if (this.mode === 'fall') return this.vy > 350 ? 'panic' : 'surprised';
      if (this.mode === 'splat') return 'hurt';
      if (this.mode === 'dazed') return 'dizzy';
      if (this.mode === 'startled') return 'surprised';
      if (this.mode === 'sleep') return 'sleep';
      if (this.mode === 'fly') return this.task ? 'focus' : 'happy';
      if (this.mood) return this.mood;
      if (['play', 'dance', 'wave', 'thumbsup', 'run', 'chase', 'jump'].includes(this.mode)) return 'happy';
      if (this.mode === 'climb') return 'effort';
      if (this.mode === 'think') return 'focus';
      if (this.mode === 'stretch' || this.energy < 25) return 'sleepy';
      return 'idle';
    }

    /** Milliseconds until the next frame: smooth while it moves, few frames while it rests. */
    get frameDelay() {
      if (this.moving) return 16;
      return this.mode === 'sleep' ? 110 : 33;
    }
  }

  // -- pose --------------------------------------------------------------------------------------
  // Angles in degrees; positive swings a limb forward (the way the robot faces). `hip` and `knee` are
  // [front, back] pairs, `arm` and `elbow` too. `lie` 1 is flat in bed.

  const LEG = 32; // thigh and shin, in drawing units
  const ARM = 23; // upper and lower arm
  const REST = { hip: [10, -10], knee: [2, -2], arm: [16, -16], elbow: [6, -6], lean: 0, head: 0, lift: 0, lie: 0, squash: 0, prop: '', front: true, thumb: false };
  /** Seen from the side: both feet point the way it goes. `front` is standing towards the user. */
  const SIDE = { ...REST, front: false, hip: [4, -4], knee: [3, 3], arm: [10, -8], elbow: [14, 14] };
  const wave = (t, perSecond) => Math.sin(t * perSecond * Math.PI * 2);

  function poseFor(life) {
    const t = life.time;
    const s = life.stride;
    const breath = wave(t, 0.3);
    switch (life.busy && (life.waiting || !life.moving) ? life.busy : life.waiting ? 'idle' : life.mode) {
      case 'walk': {
        const a = Math.sin(s);
        return { ...SIDE, hip: [26 * a, -26 * a], knee: [38 * Math.max(0, Math.cos(s)), 38 * Math.max(0, -Math.cos(s))],
          arm: [-26 * a, 26 * a], elbow: [18, 18], lean: 3, head: 2 * Math.cos(s * 2) };
      }
      case 'run':
      case 'chase': {
        const a = Math.sin(s);
        return { ...SIDE, hip: [46 * a + 8, -46 * a + 8], knee: [85 * Math.max(0, Math.cos(s)) + 10, 85 * Math.max(0, -Math.cos(s)) + 10],
          arm: [-50 * a, 50 * a], elbow: [85, 85], lean: 12, lift: 5 * Math.abs(Math.cos(s)) };
      }
      case 'fly': {
        // On its jet boots next to the mouse: holds a mouse, types on its keyboard, or scans the screen
        const tt = life.taskTime;
        const b = wave(t, 0.8);
        const air = { ...SIDE, hip: [20 + 4 * b, -4 + 4 * b], knee: [26, 40], lean: clamp((life.vx * life.facing) / 45, -16, 16) + 3, head: 2 * b, lift: 30, air: true, jets: true };
        if (!life.task) return { ...air, arm: [60, -60], elbow: [10, -10] };
        if ((life.task === 'type' || life.task === 'key') && tt < 2.4) {
          return { ...air, arm: [46 + 7 * wave(t, 6), 52 - 7 * wave(t, 5)], elbow: [44, 38], head: 7, prop: 'keys' };
        }
        if (life.task === 'scroll' && tt < 1.6) {
          return { ...air, arm: [72 + 12 * wave(t, 2.0), -10], elbow: [18, 14], prop: 'ping' };
        }
        if (tt < 1.4) {
          const press = life.task === 'move' || tt > 0.7 ? 0 : Math.abs(Math.sin((tt / 0.35) * Math.PI));
          return { ...air, arm: [78 + 12 * press, -16], elbow: [30 * (1 - press), 14], lean: air.lean + 5 * press, prop: press > 0.2 ? 'ping' : '' };
        }
        return { ...air, arm: [58, 18], elbow: [112, 70], head: -6 + 3 * b, prop: 'dots' };
      }
      case 'climb': {
        const a = Math.sin(s);
        return { ...SIDE, hip: [50 + 25 * a, 50 - 25 * a], knee: [70, 70], arm: [112 + 18 * a, 112 - 18 * a], elbow: [22, 22], lean: -4, air: true };
      }
      case 'jump':
        return { ...REST, hip: [40, -14], knee: [65, 40], arm: [122, -122], elbow: [8, -8], lean: 5, air: true };
      case 'fall': {
        const f = wave(t, 4);
        return { ...REST, hip: [22 + 16 * f, -22 + 16 * f], knee: [35, 35], arm: [118 + 16 * f, -118 + 16 * f], elbow: [12, -12],
          lean: clamp(life.vx / 40, -25, 25) * life.facing, air: true };
      }
      case 'held': {
        const swing = clamp(-life.pointer.vx / 22, -48, 48) * life.facing;
        const kick = life.pointer.speed > 900 ? 24 * wave(t, 5) : 7 * wave(t, 0.8);
        return { ...REST, hip: [swing + kick, swing - kick], knee: [22, 22], arm: [swing + 22 + kick, swing - 22 - kick],
          elbow: [12, 12], lean: swing / 3, air: true };
      }
      case 'pulled': {
        const pull = Math.abs(life.strain || 0);
        return { ...SIDE, hip: [10 + 34 * pull, 4 + 20 * pull], knee: [8, 8], arm: [-60 * pull, -80 * pull], elbow: [0, 0],
          lean: 20 * pull, head: 8 * pull + 2 * wave(t, 6) * pull };
      }
      case 'land':
        return { ...REST, hip: [58, 50], knee: [100, 92], arm: [45, -45], elbow: [30, 30], lean: 10, squash: 0.1, prop: 'dust' };
      case 'splat':
        return { ...SIDE, hip: [88, 78], knee: [0, 0], arm: [80, -80], elbow: [0, 0], lean: 14, head: 10, squash: 0.2, prop: 'dust' };
      case 'dazed':
        return { ...SIDE, hip: [86, 74], knee: [12, 4], arm: [22, -22], elbow: [10, 10], lean: 4 * wave(t, 0.7), head: 9 * wave(t, 0.7), prop: 'stars' };
      case 'startled':
        return { ...REST, hip: [16, -16], knee: [6, 6], arm: [120, -120], elbow: [30, -30], lift: 10 * Math.max(0, 1 - t * 4) };
      case 'sit':
        return { ...SIDE, hip: [84, 72], knee: [8 + 14 * Math.max(0, wave(t, 0.5)), 4], arm: [-20, -32], elbow: [0, 0], lean: -6, head: 3 * wave(t, 0.15) };
      case 'sleep':
        return { ...SIDE, hip: [2, -2], knee: [4, 4], arm: [-4, 4], elbow: [0, 0], lie: 1, squash: 0.025 * breath, prop: 'bed' };
      case 'acting':
        return { ...REST, arm: [46 + 8 * wave(t, 4.5), 42 - 8 * wave(t, 4.0)], elbow: [50, 46], lean: 3, head: 3 + 2 * wave(t, 0.35), prop: 'keys' };
      case 'play': {
        const beat = (t * 1.15) % 1;
        const kick = Math.max(0, 1 - Math.min(beat, 1 - beat) * 5);
        return { ...SIDE, hip: [12 + 38 * kick, -6], knee: [42 * (1 - kick), 8], arm: [-30 * kick + 20, 55 * kick - 15], elbow: [25, 25],
          lean: -5 * kick, head: -4 + 6 * beat, prop: 'ball', ball: 4 * beat * (1 - beat) };
      }
      case 'dance': {
        const b = wave(t, 1.1);
        return { ...REST, hip: [20 * b, 20 * b], knee: [20 + 20 * b, 20 - 20 * b], arm: [88 + 34 * b, -88 + 34 * b], elbow: [22, -22],
          lean: 9 * b, head: -8 * b, lift: 5 * Math.abs(b), prop: 'notes' };
      }
      case 'success':
      case 'thumbsup': {
        // One hand on the hip, the other with the thumb up
        const bump = 4 * Math.exp(-t * 3) * wave(t, 2);
        return { ...REST, hip: [13, -13], arm: [52 + bump, -42], elbow: [96 - bump, 88], head: 4, lean: -1.5, thumb: true };
      }
      case 'wave':
        return { ...REST, arm: [104, -16], elbow: [26 * wave(t, 2.2) + 34, -6], head: 5 };
      case 'error':
        return { ...REST, arm: [-6, 2], elbow: [4, 4], lean: 7, head: 12 + 3 * wave(t, 1.5) };
      case 'thinking':
      case 'think':
        return { ...REST, arm: [58, 18], elbow: [112, 70], head: -6 + 3 * wave(t, 0.25), prop: 'dots' };
      case 'listening':
        return { ...REST, arm: [84, -8], elbow: [84, 14], head: 8, lean: 3 };
      case 'stretch': {
        const up = Math.sin(Math.min(1, t / 2) * Math.PI);
        return { ...REST, arm: [10 + 120 * up, -8 - 120 * up], elbow: [8, -8], lean: -7 * up, head: -8 * up, lift: 4 * up };
      }
      case 'look':
        return { ...REST, head: 9 * wave(t, 0.35), lean: 2 * wave(t, 0.35) };
      default:
        return { ...REST, arm: [16 + 2 * breath, -16 - 2 * breath], squash: 0.012 * breath };
    }
  }

  const rad = Math.PI / 180;
  /** How far the body must come down so that the lower foot stands on the floor. */
  function settle(pose) {
    if (pose.air || pose.lie > 0.5) return 0;
    const reach = [0, 1].map((i) => LEG * Math.cos(pose.hip[i] * rad) + LEG * Math.cos((pose.hip[i] - pose.knee[i]) * rad));
    return clamp(2 * LEG - Math.max(...reach), 0, 2 * LEG - 10);
  }

  /** Eases the shown pose towards the wanted one, so no change of activity is a jump cut. */
  function blend(shown, wanted, dt) {
    const k = 1 - Math.exp(-dt * 16);
    const mix = (a, b) => a + (b - a) * k;
    const out = { ...wanted };
    for (const key of ['hip', 'knee', 'arm', 'elbow']) out[key] = wanted[key].map((v, i) => mix(shown[key][i], v));
    for (const key of ['lean', 'head', 'lift', 'lie', 'squash']) out[key] = mix(shown[key], wanted[key]);
    return out;
  }

  const api = { Life, SIZE, REACH, LEG, ARM, ACTIONS: [...ACTIONS], REST, poseFor, settle, blend };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.AvatarLife = api;
})(typeof window === 'undefined' ? globalThis : window);
