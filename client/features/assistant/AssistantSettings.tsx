import React, { useEffect, useRef, useState } from 'react';
import { HEADER_BUTTON } from '../../components/PageHeader';
import { testAssistantConnection, type AssistantProvider } from '../../services/assistantStore';
import { MODEL_PRESETS, isValidServerUrl, shortProviderLabel } from './assistantModels';
import LocalModels from './LocalModels';
import { DataPage, McpPage, RoutinesPage, SoulPage, StatusPage, VoicePage } from './SettingsPages';
import Switch from './Switch';
import { FIELD, GROUP, PRIMARY_BUTTON } from './settingsStyles';
import type { Assistant } from './useAssistant';

// Icon paths on a 24 x 24 grid
const PAGES = [
  { id: 'status', label: 'Status', title: 'Status', about: 'What works, and what still needs you.', icon: 'M3 12h4l3-8 4 16 3-8h4' },
  { id: 'ai', label: 'AI provider', title: 'AI provider', about: 'Choose which AI answers your requests.', icon: 'M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9zM19 16v5M16.5 18.5h5' },
  { id: 'models', label: 'Local models', title: 'Local models', about: 'Free AI models that run privately on this computer with Ollama.', icon: 'M7 7h10v10H7zM10 3v4M14 3v4M10 17v4M14 17v4M3 10h4M3 14h4M17 10h4M17 14h4' },
  { id: 'desktop', label: 'Desktop control', title: 'Desktop control', about: 'Decide what the assistant may do in your apps.', icon: 'M3 4h18v12H3zM8 20h8M12 16v4' },
  { id: 'soul', label: 'Soul', title: 'Soul', about: 'The robot, its free time and its memory.', icon: 'M6 8h12v10H6zM12 4v4M9.5 12v1.500M14.500 12v1.500M3 12v3M21 12v3' },
  { id: 'voice', label: 'Voice', title: 'Voice', about: 'How the assistant listens and speaks.', icon: 'M12 3a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM5 11a7 7 0 0 0 14 0M12 18v3' },
  { id: 'mcp', label: 'MCP tools', title: 'MCP tools', about: 'Model Context Protocol server exposing 20 desktop, audio, web, and workspace tools.', icon: 'M12 3l8 4.5v9L12 21l-8-4.5v-9L12 3zM12 12l8-4.5M12 12v9M12 12L4 7.5' },
  { id: 'routines', label: 'Routines', title: 'Routines', about: 'Several requests under one name. Say “run” and the name.', icon: 'M4 6h3M4 12h3M4 18h3M10 6h10M10 12h10M10 18h10' },
  { id: 'notes', label: 'App notes', title: 'App notes', about: 'Tips about your apps. The AI reads them when it works on the desktop.', icon: 'M6 3h9l4 4v14H6zM9 11h7M9 15h7' },
  { id: 'data', label: 'Your data', title: 'Your data', about: 'Export or clear saved history, app notes, and preferences.', icon: 'M12 3c4.5 0 8 1.3 8 3s-3.5 3-8 3-8-1.3-8-3 3.5-3 8-3zM4 6v12c0 1.7 3.5 3 8 3s8-1.3 8-3V6M4 12c0 1.7 3.5 3 8 3s8-1.3 8-3' },
] as const;

export type SettingsPageId = (typeof PAGES)[number]['id'];

const KINDS = { local: 'On this computer', api: 'Online', cli: 'Command line tools' };

/** What the provider still needs, in plain words. */
function providerState(p: AssistantProvider): [string, string] {
  if (p.kind === 'cli') return ['Not supported yet', 'text-zinc-400'];
  if (p.kind === 'local') return p.status === 'available' ? ['Ready', 'text-emerald-300'] : ['Not installed', 'text-amber-300'];
  if (p.has_key) return ['Ready', 'text-emerald-300'];
  return p.id === 'openai_compat' ? ['Your own server', 'text-zinc-400'] : ['Needs a key', 'text-amber-300'];
}

/** The assistant's settings, floating over its page. */
export default function AssistantSettings({
  assistant: a,
  initialPage = 'status',
  onClose,
}: {
  assistant: Assistant;
  initialPage?: SettingsPageId;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const [pageId, setPageId] = useState<SettingsPageId>(initialPage);
  const [provider, setProvider] = useState(a.provider);
  const [model, setModel] = useState(a.model);
  const [baseUrl, setBaseUrl] = useState(a.baseUrl);
  const [showCustomUrl, setShowCustomUrl] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [aiTest, setAiTest] = useState<{ tone: 'good' | 'warn' | 'wait'; text: string } | null>(null);
  const [note, setNote] = useState({ app: '', text: '' });
  const [problem, setProblem] = useState('');
  const page = PAGES.find((p) => p.id === pageId)!;
  const picked = a.providers.find((p) => p.id === provider);
  const changed = provider !== a.provider || model.trim() !== a.model || baseUrl.trim() !== a.baseUrl;
  const urlValid = isValidServerUrl(baseUrl);
  const modelMissing = picked?.id === 'openai_compat' && !model.trim();
  const canSaveAi = changed && urlValid && !modelMissing;
  const notes = Object.entries(a.appNotes);

  useEffect(() => {
    dialog.current?.showModal();
  }, []);

  // The saved choice can arrive after the settings were opened
  useEffect(() => {
    setProvider(a.provider);
    setModel(a.model);
    setBaseUrl(a.baseUrl);
  }, [a.provider, a.model, a.baseUrl]);

  const open = (id: SettingsPageId) => {
    setPageId(id);
    setProblem('');
    setSavedNotice(false);
    setAiTest(null);
    body.current?.scrollTo(0, 0);
  };

  const attempt = async (work: Promise<unknown>) => {
    setProblem('');
    try {
      await work;
      return true;
    } catch (err) {
      setProblem(err instanceof TypeError ? 'The portal backend is not running.' : (err as Error).message);
      return false;
    }
  };

  const saveProvider = async () => {
    if (!urlValid) {
      setProblem('Server URL must start with http:// or https://.');
      return false;
    }
    if (modelMissing) {
      setProblem('Enter a model name for the custom OpenAI-compatible server.');
      return false;
    }
    setSavedNotice(false);
    const ok = await attempt(a.chooseModel(provider, model, baseUrl));
    if (ok) setSavedNotice(true);
    return ok;
  };

  const testProvider = async () => {
    if (!urlValid) {
      setProblem('Server URL must start with http:// or https://.');
      return;
    }
    if (modelMissing) {
      setProblem('Enter a model name before testing.');
      return;
    }
    setProblem('');
    setAiTest({ tone: 'wait', text: 'Testing connection…' });
    try {
      const res = await testAssistantConnection({
        provider,
        model: model.trim() || undefined,
        base_url: baseUrl.trim() || undefined,
      });
      setAiTest({ tone: 'good', text: `Connected (${res.model}) in ${(res.ms / 1000).toFixed(1)}s.` });
    } catch (err) {
      setAiTest({ tone: 'warn', text: err instanceof TypeError ? 'The portal backend is not running.' : (err as Error).message });
    }
  };

  const pageProps = { assistant: a, attempt, open: (id: string) => open(id as SettingsPageId), close: () => dialog.current?.close() };

  const addNote = (e: React.FormEvent) => {
    e.preventDefault();
    const app = note.app.trim();
    const text = note.text.trim();
    if (!app || !text) return;
    a.setAppNotes({ ...a.appNotes, [app]: text });
    setNote({ app: '', text: '' });
  };

  const providerGroup = (kind: keyof typeof KINDS) => {
    const rows = a.providers.filter((p) => p.kind === kind);
    return rows.length > 0 && (
      <fieldset key={kind}>
        <legend className="mb-2 text-sm font-semibold text-zinc-200">{KINDS[kind]}</legend>
        <div className={GROUP}>
          {rows.map((p) => {
            const [state, color] = providerState(p);
            const off = p.kind === 'cli' && p.id !== a.provider;
            return (
              <label key={p.id} className={`flex items-center gap-3 px-4 py-3 text-sm ${off ? 'text-zinc-400' : 'cursor-pointer hover:bg-white/[0.03]'} ${provider === p.id ? 'bg-[#7c9cff]/10' : ''}`}>
                <input
                  type="radio"
                  name="assistant-provider"
                  value={p.id}
                  checked={provider === p.id}
                  disabled={off}
                  onChange={() => {
                    setProvider(p.id);
                    setModel(p.id === a.provider ? a.model : p.default_model);
                    setBaseUrl(p.id === a.provider ? a.baseUrl : p.default_base_url);
                    setShowCustomUrl(false);
                    setSavedNotice(false);
                    setProblem('');
                    setAiTest(null);
                  }}
                  className="h-4 w-4 shrink-0 accent-[#7c9cff]"
                />
                <span className="min-w-0 flex-1 font-medium">{shortProviderLabel(p.label)}</span>
                <span className={`text-xs ${color}`}>{state}</span>
              </label>
            );
          })}
        </div>
      </fieldset>
    );
  };

  return (
    <dialog
      ref={dialog}
      aria-labelledby="assistant-settings-title"
      onClose={onClose}
      onClick={(e) => e.target === e.currentTarget && dialog.current?.close()}
      className="m-auto w-[min(920px,calc(100vw-24px))] max-w-none overflow-hidden rounded-2xl border border-white/[0.12] bg-[#111115] p-0 text-zinc-100 shadow-2xl backdrop:bg-black/70"
    >
      <div className="flex h-[min(680px,calc(100dvh-32px))] flex-col">
        <header className="flex shrink-0 items-center justify-between border-b border-white/[0.08] px-5 py-3">
          <h2 id="assistant-settings-title" className="text-base font-bold">Assistant settings</h2>
          <button type="button" className={HEADER_BUTTON} onClick={() => dialog.current?.close()}>Close</button>
        </header>

        <div className="flex min-h-0 flex-1 flex-col md:flex-row">
          <nav aria-label="Settings pages" className="flex shrink-0 gap-1 overflow-x-auto border-b border-white/[0.08] p-2 md:w-52 md:flex-col md:overflow-visible md:border-b-0 md:border-r md:p-3">
            {PAGES.map((p) => {
              const warn = (p.id === 'status' && (!a.online || !!a.providerProblem)) || (p.id === 'ai' && (changed || !!a.providerProblem));
              return (
                <button
                  key={p.id}
                  type="button"
                  aria-current={p.id === pageId ? 'page' : undefined}
                  onClick={() => open(p.id)}
                  className={`flex h-9 shrink-0 !shadow-none cursor-pointer items-center gap-2.5 whitespace-nowrap rounded-lg px-3 text-left text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-[#7c9cff] ${
                    p.id === pageId ? 'bg-white/[0.09] text-white' : 'text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-100'}`}
                >
                  <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={p.icon} /></svg>
                  <span className="flex-1">{p.label}</span>
                  {warn && <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-amber-400" />}
                </button>
              );
            })}
          </nav>

          <div ref={body} className="custom-scrollbar min-h-0 min-w-0 flex-1 overflow-y-auto px-5 py-5 md:px-7 md:py-6">
            <h3 className="text-lg font-bold">{page.title}</h3>
            <p className="mb-5 mt-0.5 text-sm text-zinc-400">{page.about}</p>
            {problem && <p role="alert" className="mb-4 rounded-lg border border-rose-400/40 bg-rose-500/10 px-3 py-2 text-sm text-rose-200">{problem}</p>}

            {pageId === 'ai' && (
              <form
                className="space-y-5"
                onSubmit={(e) => {
                  e.preventDefault();
                  void saveProvider();
                }}
              >
                {providerGroup('local')}
                {providerGroup('api')}

                {picked && picked.kind !== 'cli' && (
                  <div className="space-y-3">
                    <div>
                      <p className="mb-2 text-sm font-semibold text-zinc-200">Model</p>
                      {picked.kind === 'local' ? (
                        <div className="flex items-center gap-3">
                          <p className="min-w-0 flex-1 break-all text-sm text-zinc-300">{model || 'None selected'}</p>
                          <button type="button" className={HEADER_BUTTON} onClick={() => open('models')}>Choose a local model</button>
                        </div>
                      ) : (
                        <>
                          <input
                            aria-label="Model"
                            value={model}
                            onChange={(e) => { setModel(e.target.value); setSavedNotice(false); setAiTest(null); }}
                            placeholder="Model name"
                            className={FIELD}
                          />
                          {MODEL_PRESETS[picked.id] && (
                            <div className="mt-2 flex flex-wrap gap-1.5">
                              {MODEL_PRESETS[picked.id].map((preset) => (
                                <button
                                  key={preset}
                                  type="button"
                                  onClick={() => { setModel(preset); setSavedNotice(false); setAiTest(null); }}
                                  className={`min-h-6 cursor-pointer rounded-md border px-2.5 py-0.5 text-xs transition-colors ${
                                    model.trim() === preset
                                      ? 'border-[#7c9cff] bg-[#7c9cff]/20 text-white'
                                      : 'border-white/10 bg-white/[0.03] text-zinc-400 hover:border-white/20 hover:text-zinc-200'
                                  }`}
                                >
                                  {preset}
                                </button>
                              ))}
                            </div>
                          )}
                          {modelMissing && (
                            <p className="mt-2 text-xs text-amber-300">Enter a model name for your custom server.</p>
                          )}
                        </>
                      )}
                      {picked.key_env && !picked.has_key && picked.id !== 'openai_compat' && (
                        <p className="mt-2 text-xs text-amber-300">Add {picked.key_env} to the .env file, then restart the portal.</p>
                      )}
                    </div>

                    {picked.kind === 'api' && (picked.id === 'openai_compat' || showCustomUrl || (baseUrl && baseUrl !== picked.default_base_url)) ? (
                      <div>
                        <div className="mb-1.5 flex items-center justify-between">
                          <label htmlFor="assistant-base-url" className="text-sm font-semibold text-zinc-200">Server URL</label>
                          {picked.default_base_url && baseUrl !== picked.default_base_url && (
                            <button
                              type="button"
                              onClick={() => { setBaseUrl(picked.default_base_url); setSavedNotice(false); }}
                              className="min-h-6 cursor-pointer text-xs text-[#9cb5ff] hover:underline"
                            >
                              Reset to default
                            </button>
                          )}
                        </div>
                        <input
                          id="assistant-base-url"
                          aria-label="Server URL"
                          value={baseUrl}
                          onChange={(e) => { setBaseUrl(e.target.value); setSavedNotice(false); setAiTest(null); }}
                          placeholder={picked.default_base_url || 'http://localhost:8080/v1'}
                          className={`${FIELD} ${!urlValid ? '!border-rose-400/60' : ''}`}
                        />
                        {!urlValid ? (
                          <p className="mt-1.5 text-xs text-rose-300">Server URL must start with http:// or https://.</p>
                        ) : picked.id === 'openai_compat' && (
                          <p className="mt-1.5 text-xs text-zinc-400">Any OpenAI-compatible endpoint (LM Studio, vLLM, LocalAI, etc.).</p>
                        )}
                      </div>
                    ) : picked.kind === 'api' && (
                      <button
                        type="button"
                        onClick={() => setShowCustomUrl(true)}
                        className="min-h-6 cursor-pointer text-xs text-zinc-400 hover:text-zinc-200 hover:underline"
                      >
                        Use a custom server URL…
                      </button>
                    )}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-end gap-3">
                  {aiTest && (
                    <span className={`mr-auto text-xs ${aiTest.tone === 'good' ? 'text-emerald-300' : aiTest.tone === 'warn' ? 'text-amber-300' : 'text-zinc-400'}`}>
                      {aiTest.text}
                    </span>
                  )}
                  {changed && <span className="text-xs text-amber-300">Not saved yet</span>}
                  {!changed && savedNotice && <span className="text-xs text-emerald-300">Saved</span>}
                  <button
                    type="button"
                    disabled={!a.online || aiTest?.tone === 'wait' || !urlValid || modelMissing || (picked?.kind === 'cli')}
                    className={HEADER_BUTTON}
                    onClick={() => void testProvider()}
                  >
                    Test connection
                  </button>
                  <button type="submit" disabled={!canSaveAi} className={PRIMARY_BUTTON}>Save</button>
                </div>

                {providerGroup('cli')}

                <p className="border-t border-white/[0.08] pt-4 text-xs leading-relaxed text-zinc-400">
                  Questions about news, weather and other current things are also searched on Google News, Bing, Wikipedia or Open-Meteo.{' '}
                  {a.provider === 'ollama'
                    ? 'The local AI is free and private but slow: one step on the desktop can take over a minute. Everything else stays on this computer. The browser may send your voice to its maker to turn it into text.'
                    : `Your requests go to ${a.providerLabel || 'the chosen AI'}. With desktop control on, so do the names of windows and buttons, and for some providers a picture of the screen. If it fails, the local AI answers.`}
                </p>
              </form>
            )}

            {pageId === 'models' && (
              <LocalModels
                active={a.provider === 'ollama'}
                onUse={(name) => a.chooseModel('ollama', name)}
              />
            )}

            {pageId === 'desktop' && (
              <>
                {!a.online && (
                  <p className="mb-3 rounded-lg border border-amber-400/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
                    Start the portal backend to change desktop control.
                  </p>
                )}
                <div className={GROUP}>
                  <Switch
                    flat
                    checked={a.control}
                    disabled={!a.online}
                    onChange={(on) => void attempt(a.setControl(on))}
                    label="Let the assistant and Soul control the desktop"
                    hint="They can see the screen and use the mouse and keyboard in your apps. Turning this off stops them at once."
                  />
                  <Switch
                    flat
                    checked={a.previewOnly}
                    onChange={a.setPreviewOnly}
                    label="Preview only"
                    hint="Shows the first step it would take on the desktop, and does nothing."
                  />
                </div>
                <div className="mt-5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/[0.08] bg-white/[0.02] px-4 py-3 text-xs text-zinc-400">
                  <span>Add app-specific shortcuts or tips in App notes so the AI navigates them better.</span>
                  <button type="button" className={HEADER_BUTTON} onClick={() => open('notes')}>Open App notes</button>
                </div>
                <h4 className="mb-2 mt-6 text-sm font-semibold text-zinc-200">Safety</h4>
                <ul className="list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-zinc-400">
                  <li>Sending, deleting, paying, signing in and similar steps always ask you first.</li>
                  <li>It never types into password fields.</li>
                  <li>Press Esc twice in any window to stop it.</li>
                </ul>
              </>
            )}

            {pageId === 'status' && <StatusPage {...pageProps} />}
            {pageId === 'soul' && <SoulPage {...pageProps} />}
            {pageId === 'voice' && <VoicePage {...pageProps} />}
            {pageId === 'mcp' && <McpPage {...pageProps} />}
            {pageId === 'routines' && <RoutinesPage {...pageProps} />}
            {pageId === 'data' && <DataPage {...pageProps} />}

            {pageId === 'notes' && (
              <>
                <form onSubmit={addNote} className="flex flex-col gap-2 sm:flex-row">
                  <input aria-label="App" value={note.app} onChange={(e) => setNote({ ...note, app: e.target.value })} placeholder="App (e.g. Chrome)" className={`${FIELD} sm:max-w-44`} />
                  <input aria-label="What to know about it" value={note.text} onChange={(e) => setNote({ ...note, text: e.target.value })} placeholder="Tip (e.g. Ctrl+L focuses address bar)" className={FIELD} />
                  <button type="submit" disabled={!note.app.trim() || !note.text.trim()} className={PRIMARY_BUTTON}>
                    {note.app.trim() && Object.prototype.hasOwnProperty.call(a.appNotes, note.app.trim()) ? 'Update' : 'Add'}
                  </button>
                </form>
                {notes.length === 0 ? <p className="mt-5 text-sm text-zinc-400">No notes yet.</p> : (
                  <ul className={`${GROUP} mt-5`}>
                    {notes.map(([app, text]) => (
                      <li key={app} className="flex items-center gap-2 px-4 py-3 text-sm">
                        <span className="min-w-0 flex-1 break-words">
                          <strong className="block">{app}</strong>
                          <span className="text-zinc-400">{text}</span>
                        </span>
                        <button
                          type="button"
                          aria-label={`Edit the note about ${app}`}
                          className={HEADER_BUTTON}
                          onClick={() => setNote({ app, text })}
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          aria-label={`Remove the note about ${app}`}
                          className={HEADER_BUTTON}
                          onClick={() => a.setAppNotes(Object.fromEntries(notes.filter(([name]) => name !== app)))}
                        >
                          Remove
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </dialog>
  );
}
