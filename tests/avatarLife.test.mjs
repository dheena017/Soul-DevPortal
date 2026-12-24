import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import test from 'node:test';

const { Life, SIZE, REACH, ACTIONS, REST, poseFor, settle, blend } = createRequire(import.meta.url)('../electron/avatar-life.cjs');
const AREA = { x: 0, y: 0, width: 1920, height: 1040 };
const FLOOR = 1040 - SIZE.height;

/** Repeatable "random" numbers. */
function seeded(seed) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
}
function make({ x = 900, y = FLOOR, mode = 'idle', seed = 7 } = {}) {
  const life = new Life({ random: seeded(seed) });
  life.x = x;
  life.y = y;
  life.setWorld(AREA, { x: 200, y: 200 });
  life.enter(mode);
  return life;
}
const run = (life, seconds, each = () => {}) => {
  for (let t = 0; t < seconds; t += 1 / 60) {
    life.tick(1 / 60);
    each(life);
  }
};

test('gravity: it speeds up, lands on the floor and stays there', () => {
  const life = make({ y: FLOOR - 200, mode: 'fall' });
  life.tick(0.1);
  const first = life.y;
  life.tick(0.1);
  assert.ok(life.y - first > first - (FLOOR - 200), 'falls faster over time');
  run(life, 1.5);
  assert.equal(life.y, FLOOR);
  assert.notEqual(life.mode, 'fall');
});

test('a small drop is a soft landing, a high one hurts and leaves it dizzy', () => {
  const modes = (height) => {
    const life = make({ y: FLOOR - height, mode: 'fall' });
    const seen = new Set();
    run(life, 5, (l) => seen.add(l.mode));
    return seen;
  };
  const low = modes(60);
  assert.ok(low.has('land') && !low.has('splat'));
  const high = modes(800);
  assert.ok(high.has('splat') && high.has('dazed') && high.has('stretch'));
});

test('pulled along the floor it drags its feet; lifted it hangs; let go it falls', () => {
  const life = make();
  life.grab(950, FLOOR + 50);
  life.drag(1100, FLOOR + 50);
  life.tick(0.05);
  assert.equal(life.mode, 'pulled');
  assert.equal(life.emotion, 'strain');
  assert.ok(life.x > 900 && life.x < 1050, 'follows, but lags behind');
  assert.equal(life.y, FLOOR);
  life.drag(1100, FLOOR - 250);
  run(life, 0.2);
  assert.equal(life.mode, 'held');
  assert.equal(life.y, FLOOR - 300);
  run(life, 2);
  assert.equal(life.emotion, 'calm', 'carried gently it calms down');
  life.release();
  assert.equal(life.mode, 'fall');
  run(life, 3);
  assert.equal(life.y, FLOOR);
});

test('shaken it panics and gets dizzy; thrown it flies and never leaves the screen', () => {
  const life = make();
  life.grab(950, FLOOR + 50);
  life.drag(950, 400);
  life.tick(0.02);
  let n = 0;
  run(life, 1.5, (l) => l.drag(950 + (n++ % 12 < 6 ? 250 : -250), 400));
  assert.equal(life.emotion, 'panic');
  assert.ok(life.dizzy > 0.9);
  for (let x = 950; x < 1500; x += 40) {
    life.drag(x, 400);
    life.tick(1 / 60);
  }
  life.release();
  assert.ok(life.vx > 500, 'keeps the speed of the hand');
  run(life, 4, (l) => assert.ok(l.x >= 0 && l.x <= 1920 - SIZE.width && l.y <= FLOOR));
});

test('left alone for an hour it lives a varied life, always on the screen', () => {
  const life = make({ seed: 42 });
  const seen = new Set();
  run(life, 3600, (l) => {
    seen.add(l.mode);
    assert.ok(Number.isFinite(l.x) && l.x >= 0 && l.x <= 1920 - SIZE.width, `x ${l.x} in ${l.mode}`);
    assert.ok(Number.isFinite(l.y) && l.y >= 0 && l.y <= FLOOR, `y ${l.y} in ${l.mode}`);
  });
  for (const mode of ['walk', 'run', 'sit', 'play', 'dance', 'sleep', 'climb', 'jump', 'chase', 'stretch']) {
    assert.ok(seen.has(mode), `never did: ${mode}`);
  }
});

test('"stay in place" never walks off', () => {
  const life = make({ seed: 3 });
  life.still = true;
  run(life, 900, (l) => assert.equal(l.x, 900));
});

test('it stops for the user, sleeps while they are away and wakes when they return or touch it', () => {
  const life = make({ mode: 'walk' });
  life.attention = true;
  life.tick(0.02);
  assert.equal(life.mode, 'idle');
  run(life, 30);
  assert.equal(life.mode, 'idle', 'waits as long as the user is there');
  life.attention = false;
  life.setWorld(AREA, null, true);
  run(life, 10);
  assert.equal(life.mode, 'sleep');
  run(life, 300);
  assert.equal(life.mode, 'sleep');
  life.setWorld(AREA, null, false);
  assert.equal(life.mode, 'stretch');
  life.enter('sleep');
  assert.ok(life.poke());
  assert.equal(life.emotion, 'surprised');
});

test('a brain can drive it: goTo arrives, unknown actions and actions in the air are refused', () => {
  const life = make();
  assert.ok(life.goTo(300));
  run(life, 12, (l) => { if (l.mode === 'idle') l.until = Infinity; });
  assert.ok(Math.abs(life.x - 300) < 8);
  assert.equal(life.act('explode'), false);
  assert.ok(life.act('jump'));
  assert.equal(life.act('dance'), false);
});

test('on its way somewhere it waits while the user points at it, then still arrives', () => {
  const life = make();
  life.goTo(300);
  run(life, 1);
  life.attention = true;
  life.tick(0.02);
  const { x } = life;
  run(life, 3);
  assert.equal(life.x, x);
  assert.deepEqual(poseFor(life).hip, REST.hip, 'stands still, not walking on the spot');
  life.attention = false;
  run(life, 12, (l) => { if (l.mode === 'idle') l.until = Infinity; });
  assert.ok(Math.abs(life.x - 300) < 8);
});

test('a taskbar that hides or a smaller screen never leaves it floating or outside', () => {
  const life = make({ x: 1800 });
  life.setWorld({ ...AREA, height: 1080 }, null);
  assert.equal(life.mode, 'fall');
  run(life, 1);
  assert.equal(life.y, 1080 - SIZE.height);
  life.setWorld({ x: 0, y: 0, width: 1280, height: 700 }, null);
  assert.ok(life.x <= 1280 - SIZE.width && life.y === 700 - SIZE.height);
});

test('every activity has a complete, finite pose', () => {
  const states = [...ACTIONS, 'fall', 'land', 'splat', 'dazed', 'startled', 'thinking', 'acting', 'listening', 'success', 'error'];
  for (const mode of states) {
    const life = make({ mode });
    let shown = REST;
    for (let i = 0; i < 120; i += 1) {
      life.time += 0.05;
      life.stride += 0.3;
      shown = blend(shown, poseFor(life), 0.05);
      const numbers = [...shown.hip, ...shown.knee, ...shown.arm, ...shown.elbow, shown.lean, shown.head, shown.lift, shown.lie, shown.squash, settle(shown)];
      assert.ok(numbers.length === 14 && numbers.every(Number.isFinite), mode);
    }
  }
});

test('it flies beside the mouse to act out the work, then floats down softly', () => {
  assert.ok(REACH.x > SIZE.width);
  for (const cursor of [{ x: 900, y: 300 }, { x: 20, y: 500 }, { x: 1910, y: 30 }]) {
    const life = make({ x: 400 });
    life.setWorld(AREA, cursor);
    life.work('click');
    run(life, 0.3);
    assert.equal(poseFor(life).prop, 'ping');
    run(life, 1.7, (l) => assert.ok(l.x >= 0 && l.x <= 1920 - SIZE.width && l.y >= 0 && l.y <= FLOOR));
    assert.equal(life.mode, 'fly');
    assert.ok(cursor.x < life.x || cursor.x > life.x + SIZE.width, 'never covers the mouse');
    life.work('scroll');
    run(life, 0.2);
    assert.equal(poseFor(life).prop, 'ping');
    life.work('type');
    run(life, 0.5);
    assert.equal(poseFor(life).prop, 'keys');
    // Follows Soul's separate virtual cursor instead of the user's hardware mouse
    life.avatarCursor = { x: 1600, y: 400 };
    life.work('move');
    run(life, 1.5);
    assert.ok(life.x > 1300, `expected robot to follow Soul's separate avatarCursor, got ${life.x}`);
    life.work(null);
    const seen = new Set();
    run(life, 5, (l) => seen.add(l.mode));
    assert.ok(seen.has('land') && !seen.has('splat'));
    assert.equal(life.y, FLOOR);
  }
});

test('work never pulls it out of the hand that carries it', () => {
  const life = make();
  life.grab(950, FLOOR + 50);
  life.work('click');
  assert.equal(life.mode, 'pulled');
});

test('activate wakes a sleeping robot and walks toward a distant cursor even while busy', () => {
  const life = make({ x: 100, mode: 'sleep' });
  life.energy = 10;
  life.busy = 'listening';
  life.setWorld(AREA, { x: 1500, y: 600 });
  assert.equal(life.activate(), true);
  assert.equal(life.deliberateWalk, true);
  assert.ok(life.energy >= 70);
  assert.ok(life.mode === 'walk' || life.mode === 'run');
  run(life, 10);
  assert.ok(life.x > 1200, `expected robot to walk near cursor, got ${life.x}`);
  assert.equal(life.deliberateWalk, false);
});

test('emerge wakes Soul and leaps out onto the Windows desktop', () => {
  const life = make({ x: 500, mode: 'sleep' });
  life.energy = 10;
  assert.equal(life.emerge(), true);
  assert.equal(life.mode, 'jump');
  assert.ok(life.vy < 0);
  assert.ok(life.energy >= 75);
});
