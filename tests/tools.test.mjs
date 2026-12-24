import test from 'node:test';
import assert from 'node:assert/strict';
import { formatBytes, formatCount, formatTime, timeAgo } from '../client/utils/format.ts';
import { fullAddress, snippet } from '../client/features/api-hub/snippets.ts';

test('sizes, counts and times are short and readable', () => {
  assert.deepEqual([0, 999, 1536, 5 * 1024 ** 3].map(formatBytes), ['0 B', '999 B', '1.5 KB', '5.0 GB']);
  assert.deepEqual([999, 1500, 84100, 999_999, 2_500_000].map(formatCount), ['999', '1.5k', '84k', '1.0M', '2.5M']);
  assert.deepEqual([65, 3725].map(formatTime), ['1:05', '1:02:05']);
});

test('time ago accepts dates and seconds, and ignores nonsense', () => {
  const now = Date.parse('2026-01-31T00:00:00Z');
  assert.equal(timeAgo('2026-01-30T00:00:00Z', now), '1 day ago');
  assert.equal(timeAgo(now / 1000 - 120, now), '2 min ago');
  assert.equal(timeAgo('2024-01-30T00:00:00Z', now), '2 years ago');
  assert.equal(timeAgo('soon', now), '');
  assert.equal(timeAgo(null, now), '');
});

test('parameters are added to the address, replacing old values', () => {
  assert.equal(fullAddress('https://a.test/x?q=1', { q: 'a b&c', n: '2' }), 'https://a.test/x?q=a%20b%26c&n=2');
  assert.equal(fullAddress('not an address', { q: '1' }), 'not%20an%20address?q=1');
});

test('snippets quote what the user typed', () => {
  const r = { method: 'POST', url: 'https://a.test/', headers: { 'X-Key': 'it\'s "k"' }, body: '{"a":"b\'c"}' };
  assert.match(snippet('curl', r), /-H 'X-Key: it'\\''s "k"'/);
  assert.match(snippet('javascript', r), /"X-Key": "it's \\"k\\""/);
  assert.match(snippet('python', r), /requests\.request\("POST", "https:\/\/a\.test\/", headers=/);
  assert.doesNotMatch(snippet('curl', { ...r, method: 'GET' }), /--data/);
});
