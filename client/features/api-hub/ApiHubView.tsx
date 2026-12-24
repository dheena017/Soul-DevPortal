import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import PageHeader, { HeaderSearch, HeaderTabs, HeaderToolbar } from '../../components/PageHeader';
import EmptyState from '../../components/EmptyState';
import ScrollRow from '../../components/ScrollRow';
import { Chip, FIELD, MoreButton, StatusLine, Tone } from '../../components/ToolUi';
import { query, request } from '../../services/request';
import ApiDetail from './ApiDetail';

export interface ApiCheck {
  state: 'works' | 'online' | 'down';
  status: number | null;
  milliseconds: number | null;
  message: string;
  at: number;
}

export interface ApiSummary {
  slug: string;
  name: string;
  description: string | null;
  category: string;
  auth_type: 'none' | 'api_key' | 'oauth';
  documented: boolean;
  endpoints: number;
  host?: string;
  favorite: boolean;
  check?: ApiCheck | null;
}

interface Listing {
  items: ApiSummary[];
  total: number;
  all: number;
  categories: Array<{ name: string; count: number }>;
}

type Only = '' | 'documented' | 'working' | 'favorites';

export const AUTH_LABEL: Record<string, string> = { none: 'No key needed', api_key: 'Needs a free key', oauth: 'Needs sign-in (OAuth)' };
export const AUTH_TONE: Record<string, Tone> = { none: 'good', api_key: 'warn', oauth: 'warn' };
export const CHECK_INFO: Record<ApiCheck['state'], { label: string; tone: Tone }> = {
  works: { label: 'Works', tone: 'good' },
  online: { label: 'Online', tone: 'plain' },
  down: { label: 'Not answering', tone: 'bad' },
};
const ONLY_LABEL: Record<Only, string> = { '': 'All', documented: 'Ready to try', working: 'Tested and working', favorites: 'Favourites' };
const PAGE = 48;

export const categoryLabel = (name: string) => name.replace(/-/g, ' ').replace(/\bai ml\b/, 'AI and ML').replace(/\bcrypto web3\b/, 'crypto and web3')
  .replace(/^\w/, (c) => c.toUpperCase());

function readSlug(text: string): string {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
}

/** The box that scrolls the page, so the list can come back to the same place. */
function scroller(element: Element | null): HTMLElement | null {
  for (let el = element?.parentElement; el; el = el.parentElement) {
    if (/(auto|scroll)/.test(getComputedStyle(el).overflowY) && el.scrollHeight > el.clientHeight) return el;
  }
  return null;
}

function Skeleton() {
  return (
    <ul className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3" aria-hidden="true">
      {Array.from({ length: 9 }, (_, i) => (
        <li key={i} className="neu-card bg-[#111115] border border-white/[0.06] rounded-2xl p-4 flex flex-col gap-3 animate-pulse">
          <div className="h-4 w-2/3 rounded bg-white/[0.07]" />
          <div className="h-3 w-full rounded bg-white/[0.05]" />
          <div className="h-3 w-5/6 rounded bg-white/[0.05]" />
          <div className="flex gap-1.5 pt-1"><div className="h-4 w-20 rounded bg-white/[0.06]" /><div className="h-4 w-16 rounded bg-white/[0.06]" /></div>
        </li>
      ))}
    </ul>
  );
}

function Star({ on, name, busy, onClick }: { on: boolean; name: string; busy?: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={on ? `Remove ${name} from favourites` : `Add ${name} to favourites`}
      title={on ? 'Remove from favourites' : 'Add to favourites'}
      disabled={busy}
      onClick={onClick}
      className={`w-8 h-8 shrink-0 rounded-lg flex items-center justify-center text-base transition-colors cursor-pointer disabled:opacity-50 ${on ? 'text-amber-300 hover:bg-amber-300/10' : 'text-zinc-500 hover:text-zinc-200 hover:bg-white/[0.06]'}`}
    >
      <span aria-hidden="true">{on ? '★' : '☆'}</span>
    </button>
  );
}

function ApiCard({ api, onOpen, onFavorite }: { key?: React.Key; api: ApiSummary; onOpen: (button: HTMLElement) => void; onFavorite: () => void }) {
  return (
    <li className="relative min-w-0 group">
      <div className="h-full neu-card bg-[#111115] border border-white/[0.08] group-hover:border-white/[0.22] group-focus-within:border-white/[0.3] rounded-2xl p-4 flex flex-col gap-2.5 transition-colors">
        <div className="flex items-start gap-2 min-w-0">
          <div className="flex-1 min-w-0">
            <h3 className="text-sm font-bold text-white break-words leading-snug">
              {/* The whole card opens the API; the star stays a separate button above it */}
              <button type="button" onClick={(e) => onOpen(e.currentTarget)} className="text-left cursor-pointer outline-none after:absolute after:inset-0 after:rounded-2xl focus-visible:after:ring-2 focus-visible:after:ring-zinc-300">
                {api.name}
              </button>
            </h3>
            {api.host && <p className="text-[11px] text-zinc-500 font-mono truncate" title={api.host}>{api.host}</p>}
          </div>
          <div className="relative z-10 -mr-1.5 -mt-1.5"><Star on={api.favorite} name={api.name} onClick={onFavorite} /></div>
        </div>
        <p className="text-xs text-zinc-400 leading-relaxed line-clamp-3 flex-1 break-words">{api.description || 'No description yet.'}</p>
        <div className="flex flex-wrap gap-1.5">
          <Chip tone={AUTH_TONE[api.auth_type]}>{AUTH_LABEL[api.auth_type]}</Chip>
          <Chip>{categoryLabel(api.category)}</Chip>
          {api.documented && <Chip tone="good" title="Has endpoints you can try here">Ready to try</Chip>}
          {api.check && <Chip tone={CHECK_INFO[api.check.state].tone} title={api.check.message}>{CHECK_INFO[api.check.state].label}</Chip>}
        </div>
      </div>
    </li>
  );
}

export default function ApiHubView({ active, onNavigate }: { active: string; onNavigate: (id: string) => void }) {
  const opened = active.startsWith('apis/') ? readSlug(active.slice(5)) : '';
  const [text, setText] = useState('');
  const [category, setCategory] = useState('');
  const [auth, setAuth] = useState('');
  const [only, setOnly] = useState<Only>('');
  const [list, setList] = useState<Listing | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; isError?: boolean } | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const latest = useRef(0);
  const shown = useRef(PAGE);
  const scrollBack = useRef<{ box: HTMLElement; top: number } | null>(null);

  const load = useCallback((offset: number, limit: number, signal?: AbortSignal) => {
    // Only the newest request may change the list, so a slow old answer cannot replace a newer one
    const ticket = (latest.current += 1);
    setBusy(true);
    return request<Listing>(`/api-hub/apis${query({ q: text.trim(), category, auth, only, offset, limit })}`, 'GET', undefined, signal).then((reply) => {
      if (ticket !== latest.current) return;
      setList((old) => {
        const items = offset && old ? [...old.items, ...reply.items] : reply.items;
        shown.current = Math.max(PAGE, items.length);
        return { ...reply, items };
      });
      setMessage(null);
      setBusy(false);
    }, (err: Error) => {
      if (ticket !== latest.current) return;
      setBusy(false);
      if (err.name !== 'AbortError') setMessage({ text: err.message, isError: true });
    });
  }, [text, category, auth, only]);

  // A filter change starts again from the top; coming back from an API keeps as many items as were shown
  const filters = `${text.trim()}|${category}|${auth}|${only}`;
  const lastFilters = useRef(filters);
  useEffect(() => {
    if (opened) return undefined;
    const changed = lastFilters.current !== filters;
    lastFilters.current = filters;
    const stop = new AbortController();
    const timer = window.setTimeout(() => void load(0, changed ? PAGE : Math.min(1000, shown.current), stop.signal), changed ? 180 : 0);
    return () => { window.clearTimeout(timer); stop.abort(); };
  }, [load, opened, filters]);

  useLayoutEffect(() => {
    const back = scrollBack.current;
    if (!opened && back && list) {
      scrollBack.current = null;
      requestAnimationFrame(() => back.box.scrollTo({ top: back.top }));
    }
  }, [opened, list]);

  useEffect(() => {
    if (opened) return undefined;
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey && !target.closest('input, textarea, select, [contenteditable="true"]')) {
        e.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [opened]);

  const setFavorite = (api: ApiSummary) => {
    const on = !api.favorite;
    const apply = (value: boolean) => setList((old) => old && { ...old, items: old.items.map((i) => (i.slug === api.slug ? { ...i, favorite: value } : i)) });
    apply(on);
    request(`/api-hub/apis/${encodeURIComponent(api.slug)}/favorite`, 'PUT', { on }).catch((err: Error) => {
      apply(!on);
      setMessage({ text: err.message, isError: true });
    });
  };

  const open = (api: ApiSummary, button: HTMLElement) => {
    const box = scroller(button);
    scrollBack.current = box ? { box, top: box.scrollTop } : null;
    onNavigate(`apis/${api.slug}`);
  };

  if (opened) return <ApiDetail key={opened} slug={opened} onBack={() => onNavigate('apis')} onOpen={(slug) => onNavigate(`apis/${slug}`)} />;

  const clear = () => { setText(''); setCategory(''); setAuth(''); setOnly(''); };
  const activeFilters = [
    ...(text.trim() ? [{ id: 'text', label: `“${text.trim()}”`, clear: () => setText('') }] : []),
    ...(category ? [{ id: 'category', label: categoryLabel(category), clear: () => setCategory('') }] : []),
    ...(auth ? [{ id: 'auth', label: AUTH_LABEL[auth], clear: () => setAuth('') }] : []),
    ...(only ? [{ id: 'only', label: ONLY_LABEL[only], clear: () => setOnly('') }] : []),
  ];
  const categoryTotal = list?.categories.reduce((sum, c) => sum + c.count, 0) ?? 0;
  const emptyHint = only === 'working' ? 'Open an API and choose “Test it”. The ones that answer are listed here.'
    : only === 'favorites' && activeFilters.length === 1 ? 'Choose the star on any API to keep it here.'
      : 'Try fewer words or remove a filter.';

  return (
    <div className="w-full flex flex-col gap-4 pb-12 animate-in fade-in duration-300">
      <PageHeader
        title="Free API Hub"
        icon="🔌"
        subtitle="Free APIs for your projects: search, try a request, see the answer, copy the code."
        onBack={() => onNavigate('overview')}
        stats={list ? [{ label: 'APIs', value: list.all.toLocaleString() }] : []}
      >
        <HeaderToolbar>
          <HeaderSearch inputRef={searchRef} value={text} onChange={setText} placeholder="Search by name or topic, such as weather or images" label="Search APIs" />
          <select aria-label="Access" className={`${FIELD} lg:w-48`} value={auth} onChange={(e) => setAuth(e.target.value)}>
            <option value="">Any access</option>
            {Object.entries(AUTH_LABEL).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
          </select>
        </HeaderToolbar>
        <HeaderTabs<Only> label="Show" active={only} onSelect={setOnly} tabs={(Object.keys(ONLY_LABEL) as Only[]).map((id) => ({ id, label: ONLY_LABEL[id] }))} />
      </PageHeader>

      {list && list.categories.length > 0 && (
        <nav aria-label="Categories">
          <ScrollRow gap="gap-1.5" className="py-0.5">
            {[{ name: '', count: categoryTotal }, ...list.categories].map((c) => {
              const selected = c.name === category;
              return (
                <button
                  key={c.name || 'all'}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => setCategory(selected ? '' : c.name)}
                  className={`inline-flex items-center gap-1.5 h-8 px-3 rounded-full border text-xs whitespace-nowrap transition-colors cursor-pointer ${
                    selected ? 'bg-white text-zinc-950 border-white font-bold' : 'bg-[#111115] border-white/[0.08] text-zinc-300 hover:text-white hover:border-white/[0.22]'
                  }`}
                >
                  {c.name ? categoryLabel(c.name) : 'All categories'}
                  <span className={`font-mono text-[10px] tabular-nums ${selected ? 'text-zinc-600' : 'text-zinc-500'}`}>{c.count.toLocaleString()}</span>
                </button>
              );
            })}
            {category && !list.categories.some((c) => c.name === category) && (
              <button type="button" aria-pressed="true" onClick={() => setCategory('')} className="inline-flex items-center gap-1.5 h-8 px-3 rounded-full border text-xs font-bold bg-white text-zinc-950 border-white whitespace-nowrap cursor-pointer">
                {categoryLabel(category)} <span className="font-mono text-[10px] text-zinc-600">0</span>
              </button>
            )}
          </ScrollRow>
        </nav>
      )}

      <div className="flex flex-wrap items-center gap-2 px-1 min-h-7 text-xs text-zinc-400" aria-live="polite">
        {list && <span><strong className="text-zinc-100 font-mono tabular-nums">{list.total.toLocaleString()}</strong> {list.total === 1 ? 'API' : 'APIs'}{activeFilters.length ? ' match' : ''}</span>}
        {busy && list && <span className="text-zinc-500">Updating…</span>}
        {activeFilters.map((f) => (
          <button key={f.id} type="button" onClick={f.clear} aria-label={`Remove filter ${f.label}`} className="inline-flex items-center gap-1.5 h-7 max-w-full pl-2.5 pr-2 rounded-full bg-white/[0.06] border border-white/[0.1] text-zinc-200 hover:text-white hover:border-white/[0.25] cursor-pointer">
            <span className="truncate max-w-48">{f.label}</span><span aria-hidden="true" className="text-zinc-400">✕</span>
          </button>
        ))}
        {activeFilters.length > 1 && <button type="button" onClick={clear} className="h-7 px-2 rounded-lg text-zinc-300 underline-offset-2 hover:underline hover:text-white cursor-pointer">Clear all</button>}
      </div>

      <StatusLine status={message} />
      {list === null && message && (
        <EmptyState title="The catalog could not be loaded" description="Check that the portal backend is running, then try again." actionLabel="Try again" onAction={() => void load(0, PAGE)} />
      )}
      {list === null && !message && <Skeleton />}
      {list?.items.length === 0 && (
        <EmptyState title="No APIs match" description={emptyHint} actionLabel={activeFilters.length ? 'Clear filters' : 'Reload'} onAction={activeFilters.length ? clear : () => void load(0, PAGE)} />
      )}
      {list && list.items.length > 0 && (
        <ul className={`grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3 transition-opacity ${busy ? 'opacity-70' : ''}`} aria-busy={busy}>
          {list.items.map((api) => <ApiCard key={api.slug} api={api} onOpen={(button) => open(api, button)} onFavorite={() => setFavorite(api)} />)}
        </ul>
      )}
      {list && <MoreButton shown={list.items.length} total={list.total} busy={busy} onClick={() => void load(list.items.length, PAGE)} />}
      {list && list.items.length > 0 && list.items.length >= list.total && list.total > PAGE && (
        <p className="text-center text-xs text-zinc-500">All {list.total.toLocaleString()} shown.</p>
      )}
    </div>
  );
}
