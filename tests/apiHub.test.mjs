import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fullAddress, jsonTokens, looksSecret, snippet } from '../client/features/api-hub/snippets.ts';

const tricky = `it's "q" \\ $HOME \`x\` ‘curly’ é 😀 ${'\n'}@file`;
const request = (extra = {}) => ({ method: 'POST', url: 'https://api.test/a?x=1', headers: { 'X-Key': tricky, Empty: '' }, body: tricky, ...extra });

test('the address keeps what was written and adds the parameters', () => {
  assert.equal(fullAddress('https://a.test/p?to=EUR,GBP&safe-mode', []), 'https://a.test/p?to=EUR,GBP&safe-mode');
  assert.equal(fullAddress('https://a.test/p?b=1&tag=1', [['b', 'x y&é'], ['tag', '2'], ['tag', '3']]), 'https://a.test/p?b=x%20y%26%C3%A9&tag=2&tag=3');
  assert.equal(fullAddress(' https://a.test/São Paulo/100%25#top ', {}), 'https://a.test/S%C3%A3o%20Paulo/100%25');
  assert.equal(fullAddress('https://a.test/?a+b=1&c=%zz', [['a b', '2']]), 'https://a.test/?c=%zz&a%20b=2');
  assert.equal(fullAddress('not an address', [['q', '1']]), 'not%20an%20address?q=1');
  assert.equal(fullAddress('https://a.test/', [['', 'ignored']]), 'https://a.test/');
});

test('keys are recognised by their names', () => {
  assert.ok(['X-Api-Key', 'Authorization', 'access_token', 'apikey'].every(looksSecret));
  assert.ok(!['q', 'latitude', 'page'].some(looksSecret));
});

test('JavaScript and Python strings survive any character', () => {
  const js = snippet('javascript', request());
  const literal = js.match(/body: ("(?:\\.|[^"\\])*")/)[1];
  assert.equal(JSON.parse(literal), tricky);
  assert.match(snippet('python', request()), /data=".*"\.encode\(\), timeout=15\)/);
  assert.match(snippet('javascript', request({ method: 'HEAD' })), /response\.headers/);
  assert.doesNotMatch(snippet('javascript', request({ method: 'GET' })), /method:|body:/);
});

test('cURL uses safe flags', () => {
  const code = snippet('curl', request({ url: 'https://a.test/?a[0]=1' }));
  assert.match(code, /^curl -X POST -g /);
  assert.match(code, /--data-raw /);
  assert.match(code, /-H 'Empty;'/);
  assert.match(snippet('curl', request({ method: 'HEAD' })), /^curl --head /);
});

function hasShell(name, args) {
  try {
    execFileSync(name, args, { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

test('the cURL code gives the shell the exact values', { skip: !hasShell('bash', ['-c', 'true']) }, () => {
  const code = snippet('curl', request());
  // A stand-in for curl prints each argument it receives
  const printed = execFileSync('bash', ['-c', `curl() { for a in "$@"; do printf '%s\\0' "$a"; done; }\n${code}`]).toString('utf8').split('\0');
  assert.deepEqual(printed.slice(0, -1), ['-X', 'POST', 'https://api.test/a?x=1', '-H', `X-Key: ${tricky}`, '-H', 'Empty;', '--data-raw', tricky]);
});

test('the PowerShell code gives PowerShell the exact values', { skip: process.platform !== 'win32' || !hasShell('powershell', ['-NoProfile', '-Command', 'exit 0']) }, () => {
  const code = snippet('powershell', request({ headers: { 'X-Key': tricky, 'Content-Type': "text/plain; x='1'" } }));
  // A stand-in for Invoke-WebRequest writes what it receives as JSON, in ASCII so no code page can change it
  const script = `function Invoke-WebRequest { param($Uri, $Method, $Headers, $ContentType, $UserAgent, $Body, [switch]$UseBasicParsing, $TimeoutSec)
  [pscustomobject]@{ uri = $Uri; method = $Method; key = $Headers['X-Key']; type = $ContentType; body = [Text.Encoding]::UTF8.GetString($Body) } }
${code}
$response | ConvertTo-Json -Compress | ForEach-Object { [regex]::Replace($_, '[^\\x20-\\x7e]', { param($m) '\\u{0:x4}' -f [int][char]$m.Value }) }`;
  const encoded = Buffer.from(script, 'utf16le').toString('base64');
  const out = execFileSync('powershell', ['-NoProfile', '-NonInteractive', '-EncodedCommand', encoded], { stdio: ['ignore', 'pipe', 'ignore'] }).toString('utf8');
  const got = JSON.parse(out.trim().split('\n').pop());
  assert.deepEqual(got, { uri: 'https://api.test/a?x=1', method: 'Post', key: tricky, type: "text/plain; x='1'", body: tricky.replace(/\r/g, '') });
});

test('JSON is split into coloured parts that add up to the text', () => {
  const json = JSON.stringify({ a: 'x "y"', n: -1.5e3, ok: true, none: null, list: [1] }, null, 2);
  const tokens = jsonTokens(json);
  assert.equal(tokens.map((t) => t.text).join(''), json);
  assert.deepEqual(tokens.filter((t) => t.kind !== 'plain').map((t) => t.kind), ['key', 'text', 'key', 'number', 'key', 'word', 'key', 'word', 'key', 'number']);
  assert.deepEqual(jsonTokens('x'.repeat(10), 5), [{ text: 'x'.repeat(10), kind: 'plain' }]);
});
