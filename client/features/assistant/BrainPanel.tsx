import React, { useCallback, useEffect, useRef, useState } from 'react';
import { HEADER_BUTTON } from '../../components/PageHeader';
import {
  addBrainTopic, fetchBrain, forgetBrain, giveFreeTime, setBrainModel, stopFreeTime,
  type BrainState,
} from '../../services/assistantStore';
import { fetchLocalModels, type LocalModel } from '../../services/localModelsStore';
import { MODEL_PRESETS, shortProviderLabel } from './assistantModels';
import type { SettingsPageId } from './AssistantSettings';
import SoulJob from './SoulJob';
import { FIELD } from './settingsStyles';
import type { Assistant } from './useAssistant';

const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
const day = (time: string) => new Date(time).toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

/** The robot's own space: its free time, what it likes and what it has learned. Its brain is separate from the assistant. */
export default function BrainPanel({
  assistant: a,
  embedded = false,
  onOpenSettings,
  refreshKey = 0,
}: {
  assistant: Assistant;
  embedded?: boolean;
  onOpenSettings?: (page?: SettingsPageId) => void;
  refreshKey?: number;
}) {
  const [brain, setBrain] = useState<BrainState | null>(null);
  const [localModels, setLocalModels] = useState<LocalModel[]>([]);
  const [savingModel, setSavingModel] = useState(false);
  const [savingBrainModel, setSavingBrainModel] = useState(false);
  const [customModel, setCustomModel] = useState(a.model);
  const [editingCustom, setEditingCustom] = useState(false);
  const [topic, setTopic] = useState('');
  const [factQuery, setFactQuery] = useState('');
  const [problem, setProblem] = useState('');
  const [all, setAll] = useState(false);
  const [memoryTab, setMemoryTab] = useState<'learned' | 'curious'>('learned');
  const reqSeqRef = useRef(0);
  const running = Boolean(brain?.running);
  const quick = running || brain?.job?.status === 'working' || brain?.job?.status === 'asking';

  useEffect(() => {
    setCustomModel(a.model);
    setEditingCustom(false);
  }, [a.provider, a.model]);

  useEffect(() => {
    let alive = true;
    fetchLocalModels().then(
      (res) => { if (alive) setLocalModels(res.models.filter((m) => m.installed)); },
      () => { if (alive) setLocalModels([]); },
    );
    return () => { alive = false; };
  }, [refreshKey, a.provider, a.model, a.online]);

  const pickModel = async (nextProvider: string, nextModel: string) => {
    setSavingModel(true);
    setProblem('');
    try {
      await a.chooseModel(nextProvider, nextModel);
      setEditingCustom(false);
    } catch (err) {
      setProblem(err instanceof TypeError ? 'The portal backend is not running.' : (err as Error).message);
    } finally {
      setSavingModel(false);
    }
  };

  const pickBrainModel = async (nextModel: string) => {
    setSavingBrainModel(true);
    setProblem('');
    try {
      setBrain(await setBrainModel(nextModel));
    } catch (err) {
      setProblem(err instanceof TypeError ? 'The portal backend is not running.' : (err as Error).message);
    } finally {
      setSavingBrainModel(false);
    }
  };

  const selectableProviders = a.providers.filter((p) => p.kind !== 'cli');
  const presets = MODEL_PRESETS[a.provider] ?? [];

  const attempt = useCallback(async (work: Promise<BrainState>) => {
    const seq = ++reqSeqRef.current;
    try {
      const next = await work;
      if (seq >= reqSeqRef.current) {
        setBrain(next);
        setProblem('');
      }
    } catch (err) {
      if (seq >= reqSeqRef.current) {
        setProblem(err instanceof TypeError ? 'The portal backend is not running.' : (err as Error).message);
      }
    }
  }, []);

  useEffect(() => {
    void attempt(fetchBrain());
    const timer = window.setInterval(() => { if (!document.hidden) void attempt(fetchBrain()); }, quick ? 1000 : 5000);
    return () => window.clearInterval(timer);
  }, [attempt, quick]);

  if (!brain) {
    if (problem) {
      return (
        <section
          aria-labelledby="brain-error-title"
          className={embedded ? 'flex h-full flex-col items-center justify-center gap-3 p-6 text-center' : 'flex flex-col items-center justify-center gap-3 rounded-2xl border border-white/[0.08] bg-[#111115] p-6 text-center'}
        >
          <h2 id="brain-error-title" className="text-sm font-semibold text-zinc-100">Could not load Soul&apos;s space</h2>
          <p role="alert" className="max-w-md text-xs text-amber-300">{problem}</p>
          <button type="button" className={HEADER_BUTTON} onClick={() => void attempt(fetchBrain())}>Try again</button>
        </section>
      );
    }
    return <section aria-busy="true" className={embedded ? 'h-full p-4' : 'h-40 rounded-2xl border border-white/[0.08] bg-[#111115]'} />;
  }

  const wantedFact = factQuery.trim().toLowerCase();
  const filteredFacts = brain.facts.filter((f) => !wantedFact || `${f.text} ${f.topic}`.toLowerCase().includes(wantedFact));
  const facts = embedded || all ? filteredFacts : filteredFacts.slice(0, 4);
  const selectedBrainModel = brain.brain_model ?? '';

  return (
    <section
      aria-labelledby="brain-title"
      className={embedded ? 'flex h-full min-h-0 flex-col gap-3 p-3.5' : 'space-y-4 rounded-2xl border border-white/[0.08] bg-[#111115] p-5'}
    >
      <header className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-2">
        <div className="min-w-[160px] flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 id="brain-title" className="text-sm font-semibold text-zinc-100">Soul&apos;s own space</h2>
            {running && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-violet-500/20 px-2 py-0.5 text-[11px] font-medium text-violet-100" role="status">
                <span className="tabular-nums font-semibold" aria-label="Time left">{clock(brain.seconds_left)}</span>
                <span className="max-w-[200px] truncate">{brain.doing}</span>
              </span>
            )}
          </div>
          {!embedded && (
            <p className="mt-0.5 text-xs text-zinc-400">
              Soul has a small AI of its own on this laptop. Give it jobs, or free time to read, think and play.
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-1.5 text-[11px] text-zinc-400">
            <span className="hidden sm:inline">Brain</span>
            <select
              aria-label="Soul local brain model"
              disabled={savingBrainModel || !a.online}
              value={localModels.some((m) => m.name === selectedBrainModel) ? selectedBrainModel : ''}
              onChange={(e) => void pickBrainModel(e.target.value)}
              className={`${FIELD} !h-8 !w-auto max-w-[170px] !px-2 text-xs`}
            >
              <option value="" className="bg-zinc-950 text-zinc-100">Auto (smallest)</option>
              {localModels.map((m) => (
                <option key={m.name} value={m.name} className="bg-zinc-950 text-zinc-100">{m.name}</option>
              ))}
            </select>
          </label>
          {running ? (
            <button type="button" className={HEADER_BUTTON} onClick={() => void attempt(stopFreeTime())}>End free time</button>
          ) : (
            <button type="button" className={HEADER_BUTTON} onClick={() => void attempt(giveFreeTime())}>Give {brain.minutes} min</button>
          )}
        </div>
      </header>

      {(problem || brain.problem) && <p role="alert" className="shrink-0 text-xs text-amber-300">{problem || brain.problem}</p>}

      <div className={embedded ? 'grid min-h-0 flex-1 gap-3 md:grid-cols-2' : 'space-y-4'}>
        <div className={embedded ? 'custom-scrollbar flex min-h-0 flex-col overflow-y-auto rounded-xl border border-white/[0.07] bg-white/[0.02] p-3.5' : ''}>
          <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-zinc-300">Jobs on this laptop</h3>
            {a.providerProblem && onOpenSettings && (
              <button type="button" onClick={() => onOpenSettings('ai')} className="min-h-6 cursor-pointer text-xs text-amber-300 hover:underline">
                Fix provider
              </button>
            )}
          </div>
          {selectableProviders.length > 0 && (
            <div className="mb-3 grid gap-2 sm:grid-cols-2">
              <label className="text-[11px] font-medium text-zinc-400">
                Desktop AI
                <select
                  aria-label="Soul job AI provider"
                  disabled={savingModel || !a.online}
                  value={a.provider}
                  onChange={(e) => {
                    const next = selectableProviders.find((p) => p.id === e.target.value);
                    if (!next) return;
                    const nextModel = next.id === 'ollama' && localModels[0] ? localModels[0].name : next.default_model;
                    void pickModel(next.id, nextModel);
                  }}
                  className={`${FIELD} mt-1 !h-8 text-xs font-normal`}
                >
                  {selectableProviders.map((p) => (
                    <option key={p.id} value={p.id} className="bg-zinc-950 text-zinc-100">
                      {shortProviderLabel(p.label)}
                      {p.kind === 'local' ? (p.status === 'available' ? '' : ' (Not installed)') : p.has_key || p.id === 'openai_compat' ? '' : ' (Needs key)'}
                    </option>
                  ))}
                </select>
              </label>

              <div className="text-[11px] font-medium text-zinc-400">
                <span className="block">Model</span>
                {a.provider === 'ollama' ? (
                  localModels.length > 0 ? (
                    <select
                      aria-label="Soul job local model"
                      disabled={savingModel || !a.online}
                      value={localModels.some((m) => m.name === a.model) ? a.model : ''}
                      onChange={(e) => void pickModel('ollama', e.target.value)}
                      className={`${FIELD} mt-1 !h-8 text-xs font-normal`}
                    >
                      {!localModels.some((m) => m.name === a.model) && (
                        <option value="" disabled className="bg-zinc-950 text-zinc-100">{a.model || 'Choose a model'}</option>
                      )}
                      {localModels.map((m) => (
                        <option key={m.name} value={m.name} className="bg-zinc-950 text-zinc-100">{m.name}</option>
                      ))}
                    </select>
                  ) : (
                    <div className="mt-1 flex h-8 items-center gap-2">
                      <span className="truncate text-xs font-normal text-amber-300">No local models</span>
                      {onOpenSettings && (
                        <button type="button" onClick={() => onOpenSettings('models')} className="min-h-6 cursor-pointer text-xs font-medium text-zinc-200 hover:underline">
                          Install models
                        </button>
                      )}
                    </div>
                  )
                ) : presets.length > 0 && !editingCustom ? (
                  <select
                    aria-label="Soul job model"
                    disabled={savingModel || !a.online}
                    value={presets.includes(a.model) ? a.model : '__current__'}
                    onChange={(e) => {
                      if (e.target.value === '__custom__') {
                        setCustomModel(a.model);
                        setEditingCustom(true);
                      } else if (e.target.value !== '__current__') {
                        void pickModel(a.provider, e.target.value);
                      }
                    }}
                    className={`${FIELD} mt-1 !h-8 text-xs font-normal`}
                  >
                    {presets.map((m) => <option key={m} value={m} className="bg-zinc-950 text-zinc-100">{m}</option>)}
                    {!presets.includes(a.model) && <option value="__current__" className="bg-zinc-950 text-zinc-100">{a.model || 'Custom'}</option>}
                    <option value="__custom__" className="bg-zinc-950 text-zinc-300">Custom model…</option>
                  </select>
                ) : (
                  <form
                    className="mt-1 flex gap-1.5"
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (customModel.trim()) void pickModel(a.provider, customModel.trim());
                    }}
                  >
                    <input
                      aria-label="Soul job custom model"
                      value={customModel}
                      onChange={(e) => setCustomModel(e.target.value)}
                      placeholder="Model name"
                      className={`${FIELD} !h-8 text-xs font-normal`}
                    />
                    <button type="submit" disabled={savingModel || !customModel.trim()} className={`${HEADER_BUTTON} shrink-0`}>
                      Apply
                    </button>
                    {presets.length > 0 && (
                      <button type="button" className={`${HEADER_BUTTON} shrink-0`} onClick={() => setEditingCustom(false)}>
                        List
                      </button>
                    )}
                  </form>
                )}
              </div>
            </div>
          )}
          <SoulJob assistant={a} job={brain.job} attempt={attempt} />
          {a.provider === 'openai_compat' && onOpenSettings && (
            <p className="mt-2 text-[11px] text-zinc-500">
              Using custom endpoint.{' '}
              <button type="button" onClick={() => onOpenSettings('ai')} className="min-h-6 cursor-pointer text-zinc-200 hover:underline">
                Configure server URL
              </button>
            </p>
          )}
        </div>

        <div className={embedded ? 'flex min-h-0 flex-col overflow-hidden rounded-xl border border-white/[0.07] bg-white/[0.02]' : 'space-y-4'}>
          {embedded && (
            <div role="tablist" aria-label="Soul memory" className="flex shrink-0 items-center gap-1 border-b border-white/[0.07] px-2.5 py-1.5">
              <button
                type="button"
                role="tab"
                aria-selected={memoryTab === 'learned'}
                onClick={() => setMemoryTab('learned')}
                className={`min-h-7 cursor-pointer rounded-md px-2.5 text-xs font-semibold transition-colors ${
                  memoryTab === 'learned' ? 'bg-white/[0.09] text-white' : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                Learned ({brain.fact_count})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={memoryTab === 'curious'}
                onClick={() => setMemoryTab('curious')}
                className={`min-h-7 cursor-pointer rounded-md px-2.5 text-xs font-semibold transition-colors ${
                  memoryTab === 'curious' ? 'bg-white/[0.09] text-white' : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                Curious ({brain.topics.length})
              </button>
              <span className="ml-auto text-[11px] text-zinc-500 tabular-nums">
                {brain.days} {brain.days === 1 ? 'day' : 'days'}
              </span>
            </div>
          )}

          {(!embedded || memoryTab === 'learned') && (
            <div className={embedded ? 'flex min-h-0 flex-1 flex-col gap-2 p-3' : ''}>
              {!embedded && (
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-zinc-200">
                    What it has learned <span className="font-normal text-zinc-500">{brain.fact_count} in {brain.days} {brain.days === 1 ? 'day' : 'days'}</span>
                  </h3>
                  {filteredFacts.length > 4 && (
                    <button type="button" className="min-h-6 cursor-pointer text-xs text-zinc-200 hover:underline" onClick={() => setAll(!all)}>{all ? 'Show less' : 'Show all'}</button>
                  )}
                </div>
              )}
              {embedded && brain.facts.length > 6 && (
                <input
                  type="search"
                  aria-label="Search learned facts"
                  value={factQuery}
                  onChange={(e) => setFactQuery(e.target.value)}
                  placeholder="Filter learned facts…"
                  className="h-8 w-full shrink-0 rounded-lg border border-white/[0.08] bg-[#09090c] px-2.5 text-xs text-zinc-100 outline-none placeholder:text-zinc-500 focus:border-white/25"
                />
              )}
              {facts.length === 0 ? (
                <p className="text-xs text-zinc-400">{factQuery.trim() ? 'No facts match your filter.' : 'Nothing learned yet. Give it some free time.'}</p>
              ) : (
                <ul className={`custom-scrollbar ${embedded ? 'min-h-0 flex-1 divide-y divide-white/[0.06] overflow-y-auto pr-1' : 'mt-1 divide-y divide-white/[0.06]'}`}>
                  {facts.map((f) => (
                    <li key={f.id} className="flex items-start gap-2.5 py-2 text-xs">
                      <div className="min-w-0 flex-1">
                        <p className="break-words leading-relaxed text-zinc-200">{f.text}</p>
                        <p className="mt-0.5 break-words text-[11px] text-zinc-500">
                          {f.kind === 'idea' ? 'Its own idea, may be wrong' : f.topic} · {day(f.time)}
                          {f.source && <> · <a href={f.source.url} target="_blank" rel="noreferrer" className="text-zinc-200 underline decoration-white/30 hover:text-white">{f.source.title}</a></>}
                        </p>
                      </div>
                      <button
                        type="button"
                        aria-label={`Forget: ${f.text}`}
                        onClick={() => void attempt(forgetBrain(f.id))}
                        className="inline-flex min-h-6 shrink-0 cursor-pointer items-center rounded px-1.5 text-[11px] text-zinc-400 hover:bg-rose-500/15 hover:text-rose-200 focus-visible:outline-2 focus-visible:outline-rose-300"
                      >
                        Forget
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {(!embedded || memoryTab === 'curious') && (
            <div className={embedded ? 'flex min-h-0 flex-1 flex-col gap-2.5 p-3' : ''}>
              {!embedded && <h3 className="text-sm font-semibold text-zinc-200">What it is curious about</h3>}
              <div className={embedded ? 'custom-scrollbar flex min-h-0 flex-1 flex-wrap content-start gap-1.5 overflow-y-auto pr-1' : 'flex flex-wrap gap-1.5'}>
                {brain.topics.length === 0 && <p className="text-xs text-zinc-400">No topics yet.</p>}
                {brain.topics.map((t) => (
                  <button
                    key={t}
                    type="button"
                    title="Remove"
                    aria-label={`Remove ${t}`}
                    onClick={() => void attempt(forgetBrain(t))}
                    className="inline-flex min-h-6 max-w-full cursor-pointer items-center truncate rounded-full bg-white/[0.06] px-2.5 py-0.5 text-xs text-zinc-300 hover:bg-rose-500/20 hover:text-rose-100 focus-visible:outline-2 focus-visible:outline-rose-300"
                  >
                    {t} ×
                  </button>
                ))}
              </div>
              <form
                className="flex shrink-0 gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!topic.trim()) return;
                  void attempt(addBrainTopic(topic.trim()));
                  setTopic('');
                }}
              >
                <input
                  aria-label="Topic for Soul"
                  value={topic}
                  maxLength={80}
                  onChange={(e) => setTopic(e.target.value)}
                  placeholder="Add a topic, for example cricket"
                  className="h-8 min-w-0 flex-1 rounded-lg border border-white/[0.08] bg-[#09090c] px-2.5 text-xs text-zinc-100 outline-none placeholder:text-zinc-500 focus:border-white/25"
                />
                <button type="submit" disabled={!topic.trim()} className={`${HEADER_BUTTON} shrink-0`}>Add</button>
              </form>
              <p className="shrink-0 text-[11px] leading-relaxed text-zinc-500">It reads about these topics on Wikipedia. Topics you searched online with the assistant are added too.</p>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
