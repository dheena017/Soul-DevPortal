import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import PageHeader, { HEADER_BUTTON, HeaderTabs } from '../../components/PageHeader';
import EmptyState from '../../components/EmptyState';
import { Chip, FIELD, PRIMARY_BUTTON, Panel, StatusLine } from '../../components/ToolUi';
import { request } from '../../services/request';
import { formatBytes, timeAgo } from '../../utils/format';
import { AUTH_LABEL, AUTH_TONE, ApiCheck, ApiSummary, CHECK_INFO, categoryLabel } from './ApiHubView';
import CopyText from './CopyText';
import { LANGUAGES, Pair, SnippetLanguage, fullAddress, jsonTokens, looksSecret, snippet } from './snippets';

interface Endpoint {
  id: string;
  name: string;
  url: string;
  method: string;
  description: string;
  params: Record<string, unknown>;
  headers: Record<string, string>;
  body: string | null;
}

interface Field { path: string; type: string; example: string }

interface Detail extends Omit<ApiSummary, 'endpoints'> {
  detailed_description?: string;
  base_url: string;
  cors_supported: boolean;
  https: boolean;
  documentation_url?: string;
  tags?: string[];
  use_cases?: string[];
  features?: string[];
  rate_limit?: string;
  sample_structure: Field[];
  endpoints: Endpoint[];
  similar: Array<{ slug: string; name: string }>;
}

interface Answer {
  status: number;
  milliseconds: number;
  size: number;
  cut: boolean;
  shortened?: boolean;
  moved_to?: string;
  type: string;
  headers: Record<string, string>;
  is_json: boolean;
  structure: Field[];
  text: string;
}

type Row = { id: number; key: string; value: string };
type Part = 'params' | 'headers' | 'body';
const METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD'];
let rowId = 0;
const newRow = (key = '', value = ''): Row => ({ id: (rowId += 1), key, value });
const plain = (value: unknown) => (typeof value === 'boolean' ? String(value) : String(value ?? ''));
const toRows = (values: Record<string, unknown>): Row[] => Object.entries(values).map(([key, value]) => newRow(key, plain(value)));
const toPairs = (rows: Row[]): Pair[] => rows.filter((r) => r.key.trim()).map((r) => [r.key.trim(), r.value]);
const isSafeLink = (url?: string) => Boolean(url && /^https?:\/\//i.test(url));
const STATUS_TEXT: Record<number, string> = {
  200: 'OK', 201: 'Created', 204: 'No content', 301: 'Moved', 302: 'Found', 304: 'Not changed', 400: 'Bad request', 401: 'Needs a key',
  403: 'Not allowed', 404: 'Not found', 405: 'Method not allowed', 422: 'Not accepted', 429: 'Too many requests', 500: 'Server error', 502: 'Bad gateway', 503: 'Unavailable',
};

function statusTone(status: number) {
  return status < 300 ? 'text-emerald-300 bg-emerald-400/10 border-emerald-400/25'
    : status < 400 ? 'text-amber-300 bg-amber-400/10 border-amber-400/25'
      : 'text-rose-300 bg-rose-400/10 border-rose-400/25';
}

function Pairs({ title, rows, onChange, hint }: { title: string; rows: Row[]; onChange: (rows: Row[]) => void; hint: string }) {
  const [visible, setVisible] = useState<Set<number>>(new Set());
  const edit = (id: number, values: Partial<Row>) => onChange(rows.map((r) => (r.id === id ? { ...r, ...values } : r)));
  return (
    <fieldset className="flex flex-col gap-2 min-w-0">
      <legend className="sr-only">{title}</legend>
      {rows.length === 0 && <p className="text-xs text-zinc-500">{hint}</p>}
      {rows.map((row, at) => {
        const secret = looksSecret(row.key);
        const hidden = secret && !visible.has(row.id);
        return (
          <div key={row.id} className="flex gap-2 min-w-0">
            <input aria-label={`${title} ${at + 1}: name`} className={`${FIELD} w-[38%] font-mono`} value={row.key} placeholder="name" spellCheck={false} onChange={(e) => edit(row.id, { key: e.target.value })} />
            <div className="relative flex-1 min-w-0 flex">
              <input
                aria-label={`${title} ${at + 1}: value`}
                type={hidden ? 'password' : 'text'}
                className={`${FIELD} flex-1 font-mono ${secret ? 'pr-12' : ''}`}
                value={row.value}
                placeholder={secret ? 'your key' : 'value'}
                autoComplete="off"
                spellCheck={false}
                onChange={(e) => edit(row.id, { value: e.target.value })}
              />
              {secret && (
                <button type="button" className="absolute right-1 top-1 h-7 px-2 rounded-lg text-[11px] text-zinc-400 hover:text-white cursor-pointer" aria-label={hidden ? `Show ${row.key}` : `Hide ${row.key}`}
                  onClick={() => setVisible((old) => { const next = new Set(old); if (next.has(row.id)) next.delete(row.id); else next.add(row.id); return next; })}>
                  {hidden ? 'Show' : 'Hide'}
                </button>
              )}
            </div>
            <button type="button" aria-label={`Remove ${row.key || `row ${at + 1}`}`} title="Remove" className="w-9 h-9 shrink-0 rounded-xl text-zinc-500 hover:text-white hover:bg-white/[0.08] cursor-pointer" onClick={() => onChange(rows.filter((r) => r.id !== row.id))}>✕</button>
          </div>
        );
      })}
      <button type="button" className={`${HEADER_BUTTON} self-start`} onClick={() => onChange([...rows, newRow()])}>+ Add {title === 'Parameters' ? 'parameter' : 'header'}</button>
    </fieldset>
  );
}

function Structure({ fields }: { fields: Field[] }) {
  return (
    <div className="max-h-[28rem] overflow-auto" tabIndex={0} role="region" aria-label="Fields of the answer">
      <table className="w-full text-xs text-left">
        <thead className="sticky top-0 bg-[#111115]"><tr className="text-zinc-500"><th className="px-4 py-2 font-semibold">Field</th><th className="px-2 py-2 font-semibold">Type</th><th className="px-4 py-2 font-semibold">Example</th></tr></thead>
        <tbody>
          {fields.map((f, i) => (
            <tr key={`${f.path}-${i}`} className="border-t border-white/[0.05] align-top">
              <td className="px-4 py-1.5 font-mono text-zinc-100 break-all">{f.path}</td>
              <td className="px-2 py-1.5 text-zinc-400 whitespace-nowrap">{f.type}</td>
              <td className="px-4 py-1.5 text-zinc-300 break-all">{f.example}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const TOKEN_COLOUR = { key: 'text-zinc-100', text: 'text-emerald-300', number: 'text-amber-300', word: 'text-rose-300', plain: 'text-zinc-500' };

function JsonText({ text }: { text: string }) {
  const tokens = useMemo(() => jsonTokens(text), [text]);
  return <>{tokens.map((t, i) => <span key={i} className={TOKEN_COLOUR[t.kind]}>{t.text}</span>)}</>;
}

function AnswerView({ answer }: { answer: Answer }) {
  const [shown, setShown] = useState<'answer' | 'structure' | 'headers'>('answer');
  const headerText = Object.entries(answer.headers).map(([k, v]) => `${k}: ${v}`).join('\n');
  return (
    <Panel
      title="Answer"
      actions={
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-zinc-400">
          <span className={`px-2 py-0.5 rounded-md border font-mono font-bold ${statusTone(answer.status)}`}>{answer.status}{STATUS_TEXT[answer.status] ? ` ${STATUS_TEXT[answer.status]}` : ''}</span>
          <span><strong className="text-zinc-200 font-mono">{answer.milliseconds.toLocaleString()}</strong> ms</span>
          <span><strong className="text-zinc-200 font-mono">{formatBytes(answer.size)}</strong></span>
          {answer.type && <span className="font-mono truncate max-w-40" title={answer.type}>{answer.type}</span>}
        </div>
      }
    >
      <div className="px-3 pt-3 flex flex-wrap items-center justify-between gap-2">
        <HeaderTabs label="Parts of the answer" active={shown} onSelect={setShown} tabs={[
          { id: 'answer', label: answer.is_json ? 'JSON' : 'Text' },
          { id: 'structure', label: `Fields${answer.structure.length ? ` (${answer.structure.length})` : ''}` },
          { id: 'headers', label: `Headers (${Object.keys(answer.headers).length})` },
        ]} />
        <CopyText text={shown === 'headers' ? headerText : answer.text} label={shown === 'headers' ? 'Copy headers' : 'Copy answer'} />
      </div>
      <div className="px-4 pt-2 flex flex-col gap-1 text-xs empty:hidden">
        {answer.moved_to && <p className="text-zinc-400 break-all">Answered by <span className="font-mono text-zinc-300">{answer.moved_to}</span> after a redirect.</p>}
        {answer.cut && <p className="text-amber-300">The answer was larger than 2 MB, so only the start was read.</p>}
        {answer.shortened && <p className="text-amber-300">The answer is long, so only the start is shown and copied.</p>}
      </div>
      <div className="p-3">
        {shown === 'answer' && (
          <pre tabIndex={0} aria-label="Answer text" className="p-3 max-h-[32rem] overflow-auto rounded-xl bg-[#09090c] border border-white/[0.06] text-xs leading-relaxed text-zinc-200 whitespace-pre-wrap break-all font-mono">
            {answer.text ? (answer.is_json ? <JsonText text={answer.text} /> : answer.text) : <span className="text-zinc-500">The answer is empty.</span>}
          </pre>
        )}
        {shown === 'structure' && (answer.is_json && answer.structure.length
          ? <div className="rounded-xl border border-white/[0.06] overflow-hidden"><Structure fields={answer.structure} /></div>
          : <p className="px-1 py-2 text-xs text-zinc-400">The answer is not JSON, so it has no fields to list.</p>)}
        {shown === 'headers' && (
          <dl className="p-3 max-h-[28rem] overflow-auto rounded-xl bg-[#09090c] border border-white/[0.06] text-xs font-mono" tabIndex={0} aria-label="Answer headers">
            {Object.entries(answer.headers).map(([k, v]) => <div key={k} className="py-0.5 break-all"><dt className="inline text-zinc-500">{k}: </dt><dd className="inline text-zinc-200">{v}</dd></div>)}
          </dl>
        )}
      </div>
    </Panel>
  );
}

function DetailSkeleton() {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 animate-pulse" aria-hidden="true">
      <div className="lg:col-span-2 h-72 rounded-2xl bg-[#111115] border border-white/[0.06]" />
      <div className="h-72 rounded-2xl bg-[#111115] border border-white/[0.06]" />
    </div>
  );
}

export default function ApiDetail({ slug, onBack, onOpen }: { key?: React.Key; slug: string; onBack: () => void; onOpen: (slug: string) => void }) {
  const [api, setApi] = useState<Detail | null>(null);
  const [error, setError] = useState<{ text: string; missing: boolean } | null>(null);
  const [endpoint, setEndpoint] = useState('');
  const [method, setMethod] = useState('GET');
  const [url, setUrl] = useState('');
  const [params, setParams] = useState<Row[]>([]);
  const [headers, setHeaders] = useState<Row[]>([]);
  const [body, setBody] = useState('');
  const [part, setPart] = useState<Part>('params');
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [runError, setRunError] = useState('');
  const [language, setLanguage] = useState<SnippetLanguage>('curl');
  const [running, setRunning] = useState(false);
  const [checking, setChecking] = useState(false);
  const [message, setMessage] = useState<{ text: string; isError?: boolean } | null>(null);
  const sending = useRef<AbortController | null>(null);

  const stopSending = () => {
    sending.current?.abort();
    sending.current = null;
    setRunning(false);
  };

  const choose = useCallback((e: Endpoint) => {
    sending.current?.abort();
    sending.current = null;
    setRunning(false);
    setEndpoint(e.id);
    setMethod(e.method);
    setUrl(e.url);
    setParams(toRows(e.params));
    setHeaders(toRows(e.headers));
    setBody(e.body || '');
    setPart(e.body ? 'body' : 'params');
    setAnswer(null);
    setRunError('');
  }, []);

  const load = useCallback((signal?: AbortSignal) => {
    setError(null);
    request<Detail>(`/api-hub/apis/${encodeURIComponent(slug)}`, 'GET', undefined, signal).then((found) => {
      setApi(found);
      if (found.endpoints[0]) choose(found.endpoints[0]);
      else setUrl(found.base_url);
    }, (err: Error) => {
      if (err.name !== 'AbortError') setError({ text: err.message, missing: /not in the catalog/i.test(err.message) });
    });
  }, [slug, choose]);

  useEffect(() => {
    const stop = new AbortController();
    load(stop.signal);
    return () => { stop.abort(); sending.current?.abort(); };
  }, [load]);

  const address = useMemo(() => fullAddress(url, toPairs(params)), [url, params]);
  const headerValues = useMemo(() => Object.fromEntries(toPairs(headers)), [headers]);
  const code = useMemo(() => snippet(language, { method, url: address, headers: headerValues, body }), [language, method, address, headerValues, body]);
  const hasKey = [...params, ...headers].some((r) => r.value && looksSecret(r.key));

  if (!api) {
    return (
      <div className="w-full flex flex-col gap-4 pb-12">
        <PageHeader title={error ? 'Free API Hub' : 'Loading…'} icon="🔌" onBack={onBack} backLabel="Back to the API list" />
        {error
          ? (error.missing
            ? <EmptyState title="This API is not in the catalog" description="The link may be old. Go back to the list and search for it." actionLabel="Back to the list" onAction={onBack} />
            : <EmptyState title="Not available" description={error.text} actionLabel="Try again" onAction={() => load()} />)
          : <DetailSkeleton />}
      </div>
    );
  }

  const run = async () => {
    if (running || !url.trim()) return;
    const control = new AbortController();
    sending.current = control;
    setRunning(true);
    setRunError('');
    try {
      // The address already holds the parameters, so the tester sends exactly what the code shows
      const reply = await request<Answer>(`/api-hub/apis/${encodeURIComponent(slug)}/run`, 'POST',
        { method, url: address, params: {}, headers: headerValues, body: body && !['GET', 'HEAD'].includes(method) ? body : null }, control.signal);
      if (sending.current !== control) return;
      setAnswer(reply);
    } catch (err) {
      if (sending.current !== control || (err as Error).name === 'AbortError') return;
      setAnswer(null);
      setRunError((err as Error).message);
    } finally {
      if (sending.current === control) {
        sending.current = null;
        setRunning(false);
      }
    }
  };

  const check = async () => {
    setChecking(true);
    setMessage(null);
    try {
      const result = await request<ApiCheck>(`/api-hub/apis/${encodeURIComponent(slug)}/check`, 'POST');
      setApi((old) => old && { ...old, check: result });
    } catch (err) {
      setMessage({ text: (err as Error).message, isError: true });
    } finally {
      setChecking(false);
    }
  };

  const favorite = () => {
    const on = !api.favorite;
    setApi((old) => old && { ...old, favorite: on });
    request(`/api-hub/apis/${encodeURIComponent(slug)}/favorite`, 'PUT', { on }).catch((err: Error) => {
      setApi((old) => old && { ...old, favorite: !on });
      setMessage({ text: err.message, isError: true });
    });
  };

  const current = api.endpoints.find((e) => e.id === endpoint);
  const changed = current && (method !== current.method || url !== current.url || body !== (current.body || '')
    || JSON.stringify(toPairs(params)) !== JSON.stringify(Object.entries(current.params).map(([k, v]) => [k, plain(v)]))
    || JSON.stringify(toPairs(headers)) !== JSON.stringify(Object.entries(current.headers)));
  const withBody = !['GET', 'HEAD'].includes(method);
  const parts: Array<{ id: Part; label: string }> = [
    { id: 'params', label: `Parameters${toPairs(params).length ? ` (${toPairs(params).length})` : ''}` },
    { id: 'headers', label: `Headers${toPairs(headers).length ? ` (${toPairs(headers).length})` : ''}` },
    ...(withBody ? [{ id: 'body' as Part, label: body ? 'Body •' : 'Body' }] : []),
  ];
  const shownPart = part === 'body' && !withBody ? 'params' : part;

  return (
    <div className="w-full flex flex-col gap-4 pb-12 animate-in fade-in duration-300">
      <PageHeader
        title={api.name}
        icon="🔌"
        subtitle={api.description || ''}
        onBack={onBack}
        backLabel="Back to the API list"
        actions={
          <>
            <button type="button" className={HEADER_BUTTON} aria-pressed={api.favorite} onClick={favorite}>
              <span aria-hidden="true" className={api.favorite ? 'text-amber-300' : ''}>{api.favorite ? '★' : '☆'}</span>{api.favorite ? 'Favourite' : 'Add to favourites'}
            </button>
            {isSafeLink(api.documentation_url) && <a className={HEADER_BUTTON} href={api.documentation_url} target="_blank" rel="noreferrer noopener">Documentation ↗</a>}
          </>
        }
      />
      <StatusLine status={message} />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-start">
        <div className="lg:col-span-2 flex flex-col gap-4 min-w-0">
          <Panel title="Try a request" actions={changed ? <button type="button" className="text-xs text-zinc-400 hover:text-white cursor-pointer" onClick={() => current && choose(current)}>Reset</button> : undefined}>
            <form
              className="p-4 flex flex-col gap-4"
              onSubmit={(e) => { e.preventDefault(); void run(); }}
              onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); void run(); } }}
            >
              {!api.documented && (
                <p className="text-xs text-amber-300 leading-relaxed">The catalog lists only this provider's website, not an endpoint. Open its documentation, then type an endpoint's address below.</p>
              )}
              {api.endpoints.length > 1 && (
                <label className="flex flex-col gap-1.5 text-xs font-semibold text-zinc-300">Endpoint
                  <select className={FIELD} value={endpoint} onChange={(e) => { const found = api.endpoints.find((x) => x.id === e.target.value); if (found) choose(found); }}>
                    {api.endpoints.map((e) => <option key={e.id} value={e.id}>{e.method} · {e.name}</option>)}
                  </select>
                </label>
              )}
              {current?.description && <p className="text-xs text-zinc-400 -mt-1">{current.description}</p>}
              <div className="flex flex-col sm:flex-row gap-2">
                <div className="flex gap-2 flex-1 min-w-0">
                  <select aria-label="Method" className={`${FIELD} w-24 shrink-0 font-mono font-bold`} value={method} onChange={(e) => setMethod(e.target.value)}>
                    {METHODS.map((m) => <option key={m}>{m}</option>)}
                  </select>
                  <input aria-label="Address" className={`${FIELD} flex-1 font-mono`} value={url} onChange={(e) => setUrl(e.target.value)} spellCheck={false} autoComplete="off" placeholder="https://…" />
                </div>
                {running
                  ? <button type="button" className={`${PRIMARY_BUTTON} sm:w-24`} onClick={stopSending}>Stop</button>
                  : <button type="submit" className={`${PRIMARY_BUTTON} sm:w-24`} disabled={!url.trim()} title="Send (Ctrl+Enter)">Send</button>}
              </div>
              <div className="flex flex-col gap-3">
                <HeaderTabs<Part> label="Request parts" active={shownPart} onSelect={setPart} tabs={parts} />
                {shownPart === 'params' && <Pairs title="Parameters" rows={params} onChange={setParams} hint="No parameters. Add one to put it in the address, such as ?q=value." />}
                {shownPart === 'headers' && <Pairs title="Headers" rows={headers} onChange={setHeaders} hint="No headers. Add one when the API asks for a key in a header." />}
                {shownPart === 'body' && (
                  <textarea aria-label="Body" rows={7} className={`${FIELD} h-auto py-2 font-mono leading-relaxed resize-y`} value={body} onChange={(e) => setBody(e.target.value)} spellCheck={false} placeholder='{"name": "value"}' />
                )}
              </div>
              <p className="text-[11px] text-zinc-500 break-all"><span className="text-zinc-400">Sends to </span><span className="font-mono">{method} {address || '…'}</span></p>
              {api.auth_type !== 'none' && (
                <p className="text-xs text-zinc-400 leading-relaxed">This API needs a key. Add it as a header or parameter, as its documentation says. Keys you type are sent only to this API and never saved.</p>
              )}
            </form>
          </Panel>

          {running && (
            <div className="neu-card bg-[#111115] border border-white/[0.08] rounded-2xl p-4 flex flex-col gap-2 animate-pulse" role="status" aria-label="Waiting for the answer">
              <div className="h-3 w-40 rounded bg-white/[0.07]" /><div className="h-3 w-full rounded bg-white/[0.05]" /><div className="h-3 w-3/4 rounded bg-white/[0.05]" />
            </div>
          )}
          {!running && runError && (
            <div role="alert" className="rounded-2xl border border-rose-400/25 bg-rose-400/[0.06] px-4 py-3 text-xs text-rose-200 break-words">
              <strong className="block text-rose-300 mb-0.5">The request did not go through</strong>{runError}
            </div>
          )}
          {!running && answer && <AnswerView answer={answer} />}
          {!running && !answer && !runError && api.sample_structure.length > 0 && (
            <Panel title="Fields in a sample answer" count={api.sample_structure.length}><Structure fields={api.sample_structure} /></Panel>
          )}

          <Panel title="Code" actions={<CopyText text={code} label="Copy code" />}>
            <div className="px-3 pt-3"><HeaderTabs<SnippetLanguage> label="Language" active={language} onSelect={setLanguage} tabs={LANGUAGES} /></div>
            {hasKey && <p className="px-4 pt-2 text-xs text-amber-300">This code contains the key you typed. Do not share it.</p>}
            <div className="p-3">
              <pre tabIndex={0} aria-label="Code" className="p-3 overflow-x-auto rounded-xl bg-[#09090c] border border-white/[0.06] text-xs leading-relaxed text-zinc-200 font-mono">{code}</pre>
            </div>
          </Panel>
        </div>

        <div className="flex flex-col gap-4 min-w-0">
          <Panel title="Status">
            <div className="p-4 flex flex-col gap-3 text-xs">
              {api.check ? (
                <div className="flex flex-col gap-1">
                  <p className="flex items-center gap-2">
                    <Chip tone={CHECK_INFO[api.check.state].tone}>{CHECK_INFO[api.check.state].label}</Chip>
                    <span className="text-zinc-500">{api.check.milliseconds !== null ? `${api.check.milliseconds} ms · ` : ''}{timeAgo(api.check.at)}</span>
                  </p>
                  <p className="text-zinc-300">{api.check.message}</p>
                </div>
              ) : <p className="text-zinc-400">Not tested yet. A test sends one request to its first endpoint.</p>}
              <button type="button" className={`${HEADER_BUTTON} self-start`} disabled={checking} onClick={() => void check()}>{checking ? 'Testing…' : api.check ? 'Test again' : 'Test it'}</button>
            </div>
          </Panel>
          <Panel title="About">
            <div className="p-4 flex flex-col gap-3 text-xs text-zinc-300 leading-relaxed">
              <div className="flex flex-wrap gap-1.5">
                <Chip tone={AUTH_TONE[api.auth_type]}>{AUTH_LABEL[api.auth_type]}</Chip>
                <Chip>{categoryLabel(api.category)}</Chip>
                {!api.https && <Chip tone="bad">No HTTPS</Chip>}
                <Chip title="Whether a web page may call it directly">{api.cors_supported ? 'Works from web pages' : 'Needs a backend'}</Chip>
              </div>
              {api.detailed_description && <p className="whitespace-pre-wrap">{api.detailed_description}</p>}
              {api.rate_limit && <p><span className="text-zinc-500">Limits: </span>{api.rate_limit}</p>}
              <div className="flex items-center gap-2 min-w-0">
                <span className="text-zinc-500 shrink-0">Address</span>
                <span className="font-mono text-zinc-200 truncate flex-1 min-w-0" title={api.base_url}>{api.base_url}</span>
                <CopyText text={api.base_url} label="Copy" title="Copy the address" />
              </div>
            </div>
          </Panel>
          {api.features && api.features.length > 0 && (
            <Panel title="Features"><ul className="p-4 pl-8 list-disc flex flex-col gap-1.5 text-xs text-zinc-300">{api.features.map((f) => <li key={f}>{f}</li>)}</ul></Panel>
          )}
          {api.use_cases && api.use_cases.length > 0 && (
            <Panel title="Ideas for using it"><ul className="p-4 pl-8 list-disc flex flex-col gap-1.5 text-xs text-zinc-300">{api.use_cases.map((u) => <li key={u}>{u}</li>)}</ul></Panel>
          )}
          {api.similar.length > 0 && (
            <Panel title="Similar, ready to try">
              <ul className="p-2">
                {api.similar.map((s) => (
                  <li key={s.slug}>
                    <button type="button" className="w-full flex items-center justify-between gap-2 text-left px-2.5 py-2 rounded-lg text-xs text-zinc-200 hover:text-white hover:bg-white/[0.06] cursor-pointer" onClick={() => onOpen(s.slug)}>
                      <span className="truncate">{s.name}</span><span aria-hidden="true" className="text-zinc-500">→</span>
                    </button>
                  </li>
                ))}
              </ul>
            </Panel>
          )}
        </div>
      </div>
    </div>
  );
}
