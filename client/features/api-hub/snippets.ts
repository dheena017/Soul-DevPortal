/** Ready-to-paste code for one request, and the address it goes to. */
export interface ApiRequest {
  method: string;
  url: string;
  headers: Record<string, string>;
  body: string;
}

export type SnippetLanguage = 'curl' | 'powershell' | 'javascript' | 'python';
export type Pair = [string, string];

export const LANGUAGES: ReadonlyArray<{ id: SnippetLanguage; label: string }> = [
  { id: 'curl', label: 'cURL' },
  { id: 'powershell', label: 'PowerShell' },
  { id: 'javascript', label: 'JavaScript' },
  { id: 'python', label: 'Python' },
];

// The same characters the server leaves as they are; everything else is escaped, so the code and the tester send one address
const UNSAFE = /[^A-Za-z0-9_.\-~%/:@!$&'()*+,;=?[\]|]/gu;

const escapeChar = (char: string) => {
  try {
    return encodeURIComponent(char);
  } catch {
    return char; // a broken half character; the server refuses it with a clear message
  }
};

function readName(part: string): string {
  const name = part.split('=')[0].replace(/\+/g, ' ');
  try {
    return decodeURIComponent(name);
  } catch {
    return name;
  }
}

/**
 * The address with its parameters. The address stays as written (some APIs treat "a,b" and "a%2Cb" differently);
 * spaces and other unsafe characters are escaped, and a parameter replaces those of the same name already in it.
 */
export function fullAddress(url: string, params: ReadonlyArray<Pair> | Record<string, string> = []): string {
  const pairs = (Array.isArray(params) ? params : Object.entries(params)).filter(([key]) => key !== '');
  const base = url.trim().split('#')[0].replace(UNSAFE, escapeChar);
  if (!pairs.length) return base;
  const at = base.indexOf('?');
  const path = at < 0 ? base : base.slice(0, at);
  const names = new Set(pairs.map(([key]) => key));
  const kept = (at < 0 ? '' : base.slice(at + 1)).split('&').filter((part) => part && !names.has(readName(part)));
  const added = pairs.map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(value)}`);
  return `${path}?${[...kept, ...added].join('&')}`;
}

/** Header or parameter names that usually carry a key, so their values are hidden and the code gets a warning. */
export const looksSecret = (name: string) => /key|token|secret|auth|pass|sign|session|cookie|bearer/i.test(name);

const hasBody = (r: ApiRequest) => Boolean(r.body) && !['GET', 'HEAD'].includes(r.method);
// Shell: inside single quotes nothing is special, apart from the single quote itself
const shell = (text: string) => `'${text.replace(/'/g, `'\\''`)}'`;
// PowerShell also ends a single-quoted text at the curly quotes, so all of them are doubled
const ps = (text: string) => `'${text.replace(/['\u2018\u2019\u201a\u201b]/g, '$&$&')}'`;
// JSON text is also a valid string in JavaScript and Python, including the escapes it writes
const quote = (text: string) => JSON.stringify(text);

function curl(r: ApiRequest, headers: Pair[]): string {
  const flags = r.method === 'HEAD' ? ' --head' : r.method === 'GET' ? '' : ` -X ${r.method}`;
  return [
    // -g: square and curly brackets in the address are sent as they are, not read as a range
    `curl${flags}${/[[\]{}]/.test(r.url) ? ' -g' : ''} ${shell(r.url)}`,
    // "Name;" sends an empty header; "Name:" would remove it
    ...headers.map(([k, v]) => `  -H ${shell(v === '' ? `${k};` : `${k}: ${v}`)}`),
    // --data-raw: a body that starts with @ is sent, not read from a file
    ...(hasBody(r) ? [`  --data-raw ${shell(r.body)}`] : []),
  ].join(' \\\n');
}

function powershell(r: ApiRequest, headers: Pair[]): string {
  const special = (name: string) => headers.find(([k]) => k.toLowerCase() === name)?.[1];
  const rest = headers.filter(([k]) => !['content-type', 'user-agent'].includes(k.toLowerCase()));
  const method = r.method.charAt(0) + r.method.slice(1).toLowerCase();
  const parts = [
    `-Uri ${ps(r.url)}`,
    `-Method ${method}`,
    ...(rest.length ? [`-Headers @{ ${rest.map(([k, v]) => `${ps(k)} = ${ps(v)}`).join('; ')} }`] : []),
    ...(special('content-type') !== undefined ? [`-ContentType ${ps(special('content-type')!)}`] : []),
    ...(special('user-agent') !== undefined ? [`-UserAgent ${ps(special('user-agent')!)}`] : []),
    // Sent as UTF-8 bytes; Windows PowerShell would otherwise change characters outside English
    ...(hasBody(r) ? [`-Body ([Text.Encoding]::UTF8.GetBytes(${ps(r.body)}))`] : []),
    '-UseBasicParsing',
    '-TimeoutSec 15',
  ];
  return [
    `$response = Invoke-WebRequest ${parts.join(' `\n  ')}`,
    r.method === 'HEAD' ? '$response.Headers' : '$response.Content',
  ].join('\n');
}

function python(r: ApiRequest, headers: Pair[]): string {
  const pairs = headers.map(([k, v]) => `${quote(k)}: ${quote(v)}`).join(', ');
  return [
    'import requests',
    '',
    `response = requests.request(${quote(r.method)}, ${quote(r.url)}${pairs ? `, headers={${pairs}}` : ''}${hasBody(r) ? `, data=${quote(r.body)}.encode()` : ''}, timeout=15)`,
    'print(response.status_code)',
    ...(r.method === 'HEAD'
      ? ['print(response.headers)']
      : ['try:', '    print(response.json())', 'except ValueError:', '    print(response.text)']),
  ].join('\n');
}

function javascript(r: ApiRequest, headers: Pair[]): string {
  const pairs = headers.map(([k, v]) => `${quote(k)}: ${quote(v)}`).join(', ');
  const options = [
    ...(r.method === 'GET' ? [] : [`method: ${quote(r.method)}`]),
    ...(pairs ? [`headers: { ${pairs} }`] : []),
    ...(hasBody(r) ? [`body: ${quote(r.body)}`] : []),
  ];
  return [
    `const response = await fetch(${quote(r.url)}${options.length ? `, { ${options.join(', ')} }` : ''});`,
    'console.log(response.status);',
    r.method === 'HEAD'
      ? 'console.log(Object.fromEntries(response.headers));'
      : "console.log(response.headers.get('content-type')?.includes('json') ? await response.json() : await response.text());",
  ].join('\n');
}

export function snippet(language: SnippetLanguage, r: ApiRequest): string {
  const headers = Object.entries(r.headers).filter(([k]) => k !== '');
  if (language === 'curl') return curl(r, headers);
  if (language === 'powershell') return powershell(r, headers);
  if (language === 'python') return python(r, headers);
  return javascript(r, headers);
}

export type JsonToken = { text: string; kind: 'key' | 'text' | 'number' | 'word' | 'plain' };

/** Splits formatted JSON into coloured parts. Larger answers are returned as one plain part, to stay fast. */
export function jsonTokens(json: string, limit = 120_000): JsonToken[] {
  if (json.length > limit) return [{ text: json, kind: 'plain' }];
  const tokens: JsonToken[] = [];
  const pattern = /("(?:\\.|[^"\\])*")(\s*:)?|\b(?:true|false|null)\b|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/g;
  let last = 0;
  for (const match of json.matchAll(pattern)) {
    const at = match.index ?? 0;
    if (at > last) tokens.push({ text: json.slice(last, at), kind: 'plain' });
    if (match[1] !== undefined) {
      tokens.push({ text: match[1], kind: match[2] ? 'key' : 'text' });
      if (match[2]) tokens.push({ text: match[2], kind: 'plain' });
    } else {
      tokens.push({ text: match[0], kind: /^[tfn]/.test(match[0]) ? 'word' : 'number' });
    }
    last = at + match[0].length;
  }
  if (last < json.length) tokens.push({ text: json.slice(last), kind: 'plain' });
  return tokens;
}
