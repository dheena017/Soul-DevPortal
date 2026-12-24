import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addSample,
  baseNameLength,
  estimateParts,
  fileExtension,
  filterItems,
  foldersToCreate,
  formatDate,
  formatDuration,
  formatSize,
  nextUploads,
  passwordStrength,
  pollDelay,
  qrPath,
  readError,
  selectRange,
  sortItems,
  splitPath,
  summarizeItems,
  transferSpeed,
  uploadReducer,
  uploadSummary,
  withoutDuplicates,
} from '../client/features/drive/driveUtils.ts';

const run = (...actions) => actions.reduce(uploadReducer, []);
const add = (...ids) => ({
  type: 'add',
  uploads: ids.map((id) => ({ id, batch: 'b', file: null, name: `${id}.txt`, size: 100, parentId: 'root' })),
});
const states = (items) => items.map((item) => item.status);

test('sizes and dates are short and safe', () => {
  assert.deepEqual([0, 1023, 1024, 1536, 1024 ** 2 - 1, 150 * 1024 ** 2].map(formatSize), ['0 B', '1023 B', '1 KB', '1.5 KB', '1 MB', '150 MB']);
  assert.equal(formatSize(NaN), '0 B');
  assert.equal(formatDate(null), '—');
  assert.equal(formatDate('nonsense'), '—');
  assert.notEqual(formatDate('2026-12-20T10:00:00Z'), '—');
});

test('folders are sorted first in both directions', () => {
  const item = (name, kind, size = 0) => ({ name, kind, size, modified_at: '2026-01-01T00:00:00Z' });
  const items = [item('a10', 'file', 1), item('z', 'folder'), item('a2', 'file', 5)];
  const sorted = (key, desc) => sortItems(items, { key, desc }).map((i) => i.name);
  assert.deepEqual(sorted('name', false), ['z', 'a2', 'a10']);
  assert.deepEqual(sorted('name', true), ['z', 'a10', 'a2']);
  assert.deepEqual(sorted('size', false), ['z', 'a10', 'a2']);
});

test('shift selects a range in either direction and keeps the rest', () => {
  const ids = ['a', 'b', 'c', 'd'];
  assert.deepEqual([...selectRange(ids, 'c', 'a', new Set(['d']))].sort(), ['a', 'b', 'c', 'd']);
  assert.deepEqual([...selectRange(ids, null, 'b', new Set())], ['b']);
});

test('a folder upload creates parents before children, once', () => {
  assert.deepEqual(splitPath('a/b/c.txt'), { folder: 'a/b', name: 'c.txt' });
  assert.deepEqual(splitPath('c.txt'), { folder: '', name: 'c.txt' });
  assert.deepEqual(foldersToCreate(['a/b/c', 'a/b', '', 'z']), ['a', 'z', 'a/b', 'a/b/c']);
});

test('at most two uploads run at once', () => {
  let items = run(add('1', '2', '3'));
  assert.deepEqual(nextUploads(items).map((i) => i.id), ['1', '2']);
  items = [{ type: 'start', id: '1' }, { type: 'start', id: '2' }].reduce(uploadReducer, items);
  assert.equal(nextUploads(items).length, 0);
  items = uploadReducer(items, { type: 'done', id: '1', attempt: 1 });
  assert.deepEqual(nextUploads(items).map((i) => i.id), ['3']);
});

test('late answers from a cancelled try are ignored', () => {
  const items = run(
    add('1'),
    { type: 'start', id: '1' },
    { type: 'cancel', id: '1' },
    { type: 'retry', id: '1' },
    { type: 'start', id: '1' },
    { type: 'fail', id: '1', attempt: 1, error: 'old' },
    { type: 'progress', id: '1', attempt: 2, loaded: 40 }
  );
  assert.deepEqual([items[0].status, items[0].loaded, items[0].error], ['uploading', 40, null]);
  assert.equal(uploadSummary(items).percent, 40);
});

test('a name clash waits for an answer, which can cover the whole batch', () => {
  const clash = run(add('1', '2'), { type: 'start', id: '1' }, { type: 'clash', id: '1', attempt: 1 });
  assert.deepEqual(states(clash), ['conflict', 'queued']);

  const one = uploadReducer(clash, { type: 'resolve', id: '1', policy: 'rename', all: false });
  assert.deepEqual(one.map((i) => [i.status, i.policy]), [['queued', 'rename'], ['queued', 'ask']]);

  const skip = [
    { type: 'resolve', id: '1', policy: 'skip', all: true },
    { type: 'start', id: '2' },
    { type: 'clash', id: '2', attempt: 1 },
  ].reduce(uploadReducer, clash);
  assert.deepEqual(states(skip), ['skipped', 'skipped']);
});

test('clearing keeps running and failed uploads', () => {
  const items = run(
    add('1', '2', '3'),
    { type: 'start', id: '1' },
    { type: 'done', id: '1', attempt: 1 },
    { type: 'start', id: '2' },
    { type: 'fail', id: '2', attempt: 1, error: 'no' },
    { type: 'clear_finished' }
  );
  assert.deepEqual(items.map((i) => i.id), ['2', '3']);
  assert.deepEqual(states(uploadReducer(items, { type: 'cancel_all' })), ['error', 'cancelled']);
});

test('failed answers become one clear message', () => {
  assert.deepEqual(readError(409, { detail: 'Taken', code: 'exists' }), { message: 'Taken', code: 'exists' });
  assert.equal(readError(502, null).code, 'unreachable');
  assert.equal(readError(404, { detail: 'Not Found' }).code, 'missing');
  assert.equal(readError(422, { detail: [{ loc: ['body', 'title'], msg: 'too short' }] }).message, 'title: too short');
});

test('the status is asked faster while something is going on', () => {
  const ready = { phase: 'ready', import: { state: 'idle' }, sync: { state: 'saved' } };
  const idle = pollDelay(ready, false);
  assert.ok(pollDelay({ ...ready, sync: { state: 'saving' } }, false) < idle);
  assert.ok(pollDelay({ ...ready, import: { state: 'running' } }, false) < idle);
  assert.ok(pollDelay({ ...ready, phase: 'connecting' }, false) < idle);
  assert.ok(pollDelay(ready, true) < idle);
});

test('the QR drawing has a quiet border', () => {
  assert.deepEqual(qrPath([[true, false], [false, true]]), { size: 10, path: 'M4 4h1v1h-1zM5 5h1v1h-1z' });
});

test('filterItems and summarizeItems group drive items accurately', () => {
  const sample = [
    { id: '1', kind: 'folder', name: 'Docs', size: 0, preview: null, encrypted: false },
    { id: '2', kind: 'file', name: 'photo.png', size: 1024, preview: 'image', encrypted: true },
    { id: '3', kind: 'file', name: 'report.pdf', size: 2048, preview: 'pdf', encrypted: false },
    { id: '4', kind: 'file', name: 'archive.bin', size: 512, preview: null, encrypted: true },
  ];
  assert.deepEqual(filterItems(sample, 'all').map((i) => i.id), ['1', '2', '3', '4']);
  assert.deepEqual(filterItems(sample, 'folder').map((i) => i.id), ['1']);
  assert.deepEqual(filterItems(sample, 'image').map((i) => i.id), ['2']);
  assert.deepEqual(filterItems(sample, 'encrypted').map((i) => i.id), ['2', '4']);
  assert.deepEqual(filterItems(sample, 'other').map((i) => i.id), ['4']);
  const summary = summarizeItems(sample);
  assert.equal(summary.folders, 1);
  assert.equal(summary.files, 3);
  assert.equal(summary.bytes, 3584);
  assert.equal(summary.encrypted, 2);
  assert.equal(summary.counts.pdf, 1);
});

test('fileExtension, estimateParts, and passwordStrength return clean values', () => {
  assert.equal(fileExtension('folder/photo.jpeg'), 'JPEG');
  assert.equal(fileExtension('.env'), null);
  assert.equal(fileExtension('README'), null);
  assert.equal(fileExtension('file.toolongext'), null);

  assert.equal(estimateParts(0, 500), 0);
  assert.equal(estimateParts(500, 500), 1);
  assert.equal(estimateParts(1024, 500), 3);
  assert.equal(estimateParts(2048, 0), 0);

  assert.equal(passwordStrength('').score, 0);
  assert.equal(passwordStrength('short').score, 1);
  assert.equal(passwordStrength('password').score, 1);
  assert.equal(passwordStrength('Password1').score, 2);
  assert.equal(passwordStrength('LongPass1!23').score, 4);
});

test('equal sizes stay A to Z in both directions', () => {
  const item = (name) => ({ name, kind: 'file', size: 5, modified_at: '2026-01-01T00:00:00Z' });
  const order = (desc) => sortItems([item('b'), item('a')], { key: 'size', desc }).map((i) => i.name);
  assert.deepEqual([order(false), order(true)], [['a', 'b'], ['a', 'b']]);
});

test('a batch answer also covers a file that is already on its way', () => {
  const items = run(
    add('1', '2'),
    { type: 'start', id: '1' },
    { type: 'start', id: '2' },
    { type: 'clash', id: '1', attempt: 1 },
    { type: 'resolve', id: '1', policy: 'rename', all: true },
    { type: 'clash', id: '2', attempt: 1 }
  );
  assert.deepEqual(items.map((i) => [i.status, i.policy]), [['queued', 'rename'], ['queued', 'rename']]);
});

test('failed uploads can be retried together, removed, and do not hold back the percentage', () => {
  const items = run(
    add('1', '2', '3'),
    { type: 'start', id: '1' },
    { type: 'fail', id: '1', attempt: 1, error: 'no' },
    { type: 'start', id: '2' },
    { type: 'fail', id: '2', attempt: 1, error: 'no' },
    { type: 'start', id: '3' },
    { type: 'progress', id: '3', attempt: 1, loaded: 50 }
  );
  const summary = uploadSummary(items);
  assert.deepEqual([summary.percent, summary.bytesLeft, summary.failed, summary.clearable], [50, 50, 2, 0]);
  assert.deepEqual(states(uploadReducer(items, { type: 'retry_failed' })), ['queued', 'queued', 'uploading']);
  assert.deepEqual(uploadReducer(items, { type: 'dismiss', id: '1' }).map((i) => i.id), ['2', '3']);
  assert.equal(uploadReducer(items, { type: 'dismiss', id: '3' }).length, 3);
  assert.deepEqual(uploadReducer(items, { type: 'clear_failed' }).map((i) => i.id), ['3']);
});

test('a new round of uploads starts at zero percent', () => {
  const items = run(add('1'), { type: 'start', id: '1' }, { type: 'done', id: '1', attempt: 1 }, add('2'));
  assert.deepEqual(items.map((i) => i.id), ['2']);
  assert.equal(uploadSummary(items).percent, 0);
});

test('the same file is not queued twice, but a finished one may be sent again', () => {
  const upload = (id, lastModified = 1) => ({ id, batch: 'b', file: { lastModified }, name: 'a.txt', size: 1, parentId: 'root' });
  assert.deepEqual(withoutDuplicates([], [upload('1'), upload('2'), upload('3', 2)]).map((i) => i.id), ['1', '3']);
  const waiting = run({ type: 'add', uploads: [upload('1')] });
  assert.equal(withoutDuplicates(waiting, [upload('2')]).length, 0);
  assert.equal(withoutDuplicates(uploadReducer(waiting, { type: 'cancel', id: '1' }), [upload('2')]).length, 1);
});

test('upload speed uses only the last seconds', () => {
  let samples = addSample([], 0, 0);
  assert.equal(transferSpeed(samples, 0), 0);
  samples = addSample(samples, 2000, 2000);
  assert.equal(transferSpeed(samples, 2000), 1000);
  assert.equal(transferSpeed(samples, 60_000), 0);
  samples = addSample(samples, 0, 60_000);
  samples = addSample(samples, 500, 61_000);
  assert.equal(transferSpeed(samples, 61_000), 500);
});

test('durations and rename selection are easy to read', () => {
  assert.deepEqual([0, 45, 61, 3600, 4800].map(formatDuration), ['1 s', '45 s', '2 min', '1 h', '1 h 20 min']);
  assert.equal(baseNameLength('photo.old.png', true), 9);
  assert.equal(baseNameLength('.env', true), 4);
  assert.equal(baseNameLength('v1.2', false), 4);
});
