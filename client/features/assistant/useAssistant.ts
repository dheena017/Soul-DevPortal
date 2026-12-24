import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AgentScreenshot,
  AssistantProvider,
  AssistantStage,
  AudioMode,
  AudioStatus,
  LiveState,
  SavedTurn,
  TurnResult,
  askAssistant,
  captureAgentScreenshot,
  confirmAgentStep,
  deleteRoutine,
  deleteTurns,
  fetchAssistantProviders,
  fetchAudioStatus,
  fetchDesktopControl,
  fetchInternetAccess,
  fetchRoutines,
  fetchTurns,
  leaveLive,
  listenBackendAudio,
  publishLive,
  resetAgentStop,
  runAgentAction,
  runAgentPlanStep,
  saveAssistantConfig,
  saveDesktopControl,
  saveInternetAccess,
  saveRoutine,
  saveTurn,
  stopAssistant,
  stopBackendAudio,
  takeAssistantStart,
  waitForCommands,
} from '../../services/assistantStore';
import { request as portalRequest } from '../../services/request';
import { LaptopItem, fetchLaptopItems, fetchRobotRunning, launchRobot, runLaptopItem, runLaptopPhrase, stopRobot } from '../../services/laptopStore';
import { VoiceSession, isVoiceSupported, listen } from '../../services/voiceInput';
import type { DesktopActionKind } from './AvatarStage';
import { isGoodbye, isScreenshotCommand, matchLaptopCommand, matchWebCommand, matchWebSearch, mayBeControl, needsDesktop, tidyRequest } from './assistantCommands';

const MAX_AGENT_STEPS = 12;
const TURNS_SHOWN = 20;
const APP_NOTES_KEY = 'soul_app_notes_v1';
const RESULT_SHOWN_MS = 4000;

export interface Step {
  text: string;
  state: 'active' | 'done' | 'failed';
}

export interface Turn {
  id: number;
  request: string;
  spoken: boolean;
  steps: Step[];
  reply: string;
  result: 'running' | TurnResult;
  source: string;
  time: Date;
  links?: Array<{ title: string; url: string }>;
  shot?: AgentScreenshot;
}

/** Something the assistant needs from the user before it can go on. */
export interface Question {
  id: string;
  kind: 'confirm' | 'text' | 'control';
  text: string;
  reason?: string;
  yes: string;
  no: string;
}

interface Outcome {
  reply: string;
  source: string;
  result?: TurnResult;
  links?: Turn['links'];
  shot?: AgentScreenshot;
}

/** Thrown to leave a request that was stopped; nothing of it may be shown any more. */
class Stopped extends Error {}

const message = (err: unknown) =>
  err instanceof TypeError ? 'The portal backend is not running. Start it, then try again.' : (err as Error).message;

function readJson<T>(key: string, fallback: T): T {
  try {
    const value = JSON.parse(localStorage.getItem(key) ?? 'null');
    return value ?? fallback;
  } catch {
    return fallback;
  }
}

function store(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // private windows: the choice lasts until the page closes
  }
}

export interface VoiceOptions {
  /** What the user speaks; empty for the browser's own language. */
  language: string;
  voice: string;
  rate: number;
}
const VOICE_OPTIONS: VoiceOptions = { language: '', voice: '', rate: 1 };
export const SPEECH_LANGUAGES: Array<[code: string, name: string]> = [
  ['', 'Same as the browser'], ['en-IN', 'English (India)'], ['en-US', 'English (United States)'], ['en-GB', 'English (United Kingdom)'],
  ['en-AU', 'English (Australia)'], ['ta-IN', 'Tamil'], ['hi-IN', 'Hindi'], ['te-IN', 'Telugu'], ['ml-IN', 'Malayalam'], ['kn-IN', 'Kannada'],
];

/** Reads a text aloud. Always ends, also in browsers that never report the end. */
export function speakAloud(text: string, options: VoiceOptions): Promise<void> {
  return new Promise((resolve) => {
    if (!text || !window.speechSynthesis) return resolve();
    const spoken = text.replace(/```[\s\S]*?```/g, ' ').slice(0, 260);
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(spoken);
    u.rate = options.rate;
    const voice = window.speechSynthesis.getVoices().find((v) => v.voiceURI === options.voice);
    if (voice) {
      u.voice = voice;
      u.lang = voice.lang;
    }
    u.onend = u.onerror = () => resolve();
    window.setTimeout(resolve, (spoken.length * 95) / Math.min(1, options.rate) + 2500);
    window.speechSynthesis.speak(u);
  });
}

export function useAssistant() {
  const [stage, setStage] = useState<AssistantStage>('off');
  const [status, setStatus] = useState('');
  const [heard, setHeard] = useState('');
  const [inVoice, setInVoice] = useState(false);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [question, setQuestion] = useState<Question | null>(null);

  const [history, setHistory] = useState<SavedTurn[]>([]);
  const [providers, setProviders] = useState<AssistantProvider[]>([]);
  const [provider, setProvider] = useState('');
  const [model, setModel] = useState('');
  const [baseUrl, setBaseUrl] = useState('');
  const [online, setOnline] = useState(true);
  const [control, setControlState] = useState(false);
  const [internet, setInternetState] = useState(true);
  const [mic, setMic] = useState<PermissionState | 'unsupported'>(isVoiceSupported() ? 'prompt' : 'unsupported');

  const [speakReplies, setSpeakReplies] = useState(() => readJson('soul_speak_replies', true));
  const [keepListening, setKeepListening] = useState(() => readJson('soul_keep_listening', true));
  const [previewOnly, setPreviewOnly] = useState(() => readJson('soul_preview_only', false));
  const [voiceOptions, setVoiceOptions] = useState<VoiceOptions>(() => ({ ...VOICE_OPTIONS, ...readJson('soul_voice_options', {}) }));
  const [voiceSource, setVoiceSource] = useState<AudioMode>(() => readJson<AudioMode>('soul_voice_source', 'auto'));
  const [audioStatus, setAudioStatus] = useState<AudioStatus | null>(null);
  const [activeAction, setActiveAction] = useState<DesktopActionKind>('');
  const [activeActionLabel, setActiveActionLabel] = useState('');
  const [hudRunning, setHudRunning] = useState(false);
  const [portalPhase, setPortalPhase] = useState<'in-portal' | 'emerging' | 'on-desktop' | 'returning'>('in-portal');
  const [controlling, setControlling] = useState(false); // working on the desktop right now
  const [appNotes, setAppNotes] = useState<Record<string, string>>(() => readJson(APP_NOTES_KEY, {}));

  const pageId = useRef(Math.random().toString(36).slice(2, 12)).current;
  const dockElRef = useRef<HTMLElement | null>(null);
  const phaseRef = useRef<'in-portal' | 'emerging' | 'on-desktop' | 'returning'>('in-portal');
  phaseRef.current = portalPhase;
  const phaseTimerRef = useRef<number | null>(null);
  const registerDockElement = useCallback((el: HTMLElement | null) => {
    dockElRef.current = el;
  }, []);
  const getDockSpawnPoint = useCallback(() => {
    const el = dockElRef.current;
    if (!el) return undefined;
    const r = el.getBoundingClientRect();
    return {
      x: Math.round((window.screenX || 0) + r.left + r.width / 2),
      y: Math.round((window.screenY || 0) + r.top + r.height / 2),
    };
  }, []);
  const run = useRef(0); // every start and stop raises it, so older work knows that it is over
  const nextId = useRef(1);
  const turn = useRef<Turn | null>(null);
  const voice = useRef<VoiceSession | null>(null);
  const backendListening = useRef(false);
  const voiceMode = useRef(false);
  const planning = useRef(''); // the last finished step while the next one is planned, otherwise empty
  const answer = useRef<((value: string | null) => void) | null>(null);
  const items = useRef<LaptopItem[]>([]);
  const latest = useRef({ provider, model, control, speakReplies, keepListening, previewOnly, appNotes, voiceOptions, voiceSource, audioStatus });
  latest.current = { provider, model, control, speakReplies, keepListening, previewOnly, appNotes, voiceOptions, voiceSource, audioStatus };

  const check = (id: number) => {
    if (run.current !== id) throw new Stopped();
  };

  const loadHistory = useCallback(() => {
    fetchTurns().then(setHistory, () => {});
  }, []);

  const refresh = useCallback(() => {
    fetchAssistantProviders().then(
      (res) => {
        setOnline(true);
        setProviders(res.providers);
        setProvider(res.selected.provider);
        setModel(res.selected.model);
        setBaseUrl(res.selected.base_url);
      },
      () => setOnline(false)
    );
    fetchDesktopControl().then(setControlState, () => {});
    fetchInternetAccess().then(setInternetState, () => {});
    fetchRobotRunning().then((running) => {
      setHudRunning(running);
      if (phaseRef.current === 'in-portal' && running) setPortalPhase('on-desktop');
      else if (phaseRef.current === 'on-desktop' && !running) setPortalPhase('in-portal');
    }, () => {});
    fetchAudioStatus().then((st) => {
      setAudioStatus(st);
      if (!isVoiceSupported() && st.mic_available && st.stt_ready) setMic('granted');
    }, () => {});
    fetchLaptopItems().then((c) => { items.current = c.items; }, () => {});
    loadHistory();
  }, [loadHistory]);

  // -- the request that is running

  const changeTurn = (change: Partial<Turn>) => {
    if (!turn.current) return;
    const next = { ...turn.current, ...change };
    turn.current = next;
    setTurns((all) => all.map((t) => (t.id === next.id ? next : t)));
  };

  /** Shows what is being done now; whatever was active before it is finished. */
  const step = (text: string) => {
    setStatus(text);
    const steps = (turn.current?.steps ?? []).map((s) => (s.state === 'active' ? { ...s, state: 'done' as const } : s));
    changeTurn({ steps: [...steps, { text, state: 'active' }] });
  };

  /** Replaces the text of the step that is being done with what came out of it. */
  const stepBecame = (text: string) => {
    setStatus(text);
    changeTurn({ steps: (turn.current?.steps ?? []).map((s, i, all) => (i === all.length - 1 ? { text, state: 'done' } : s)) });
  };

  const finish = (out: Outcome) => {
    const result = out.result ?? 'done';
    const steps = (turn.current?.steps ?? []).map((s) =>
      s.state === 'active' ? { ...s, state: result === 'done' ? ('done' as const) : ('failed' as const) } : s);
    changeTurn({ ...out, result, steps });
    const done = turn.current;
    turn.current = null;
    if (!done) return;
    void saveTurn({ request: done.request, reply: out.reply, result, steps: steps.map((s) => s.text), spoken: done.spoken, source: out.source })
      .then(loadHistory, () => {});
  };

  // -- questions and voice

  const useBackendVoice = () => {
    const src = latest.current.voiceSource;
    const st = latest.current.audioStatus;
    const backendReady = Boolean(st?.mic_available && st?.stt_ready);
    if (src === 'backend') return true;
    if (src === 'browser') return false;
    // Whisper turbo on this laptop hears accents far better than browser speech, so Auto prefers it.
    if (backendReady && st?.active_engine === 'whisper') return true;
    return !isVoiceSupported() && backendReady;
  };

  /** One spoken phrase via browser speech (with natural pause detection) or Soul's backend EnergyVAD + STT pipeline. */
  const hear = async () => {
    const runBackend = async () => {
      backendListening.current = true;
      setHeard('Listening via backend mic…');
      try {
        const res = await listenBackendAudio({
          max_seconds: 15,
          silence_timeout_s: 8,
          language: latest.current.voiceOptions.language || undefined,
        });
        if (res.cancelled) return '';
        const text = (res.text || '').trim();
        setHeard(text);
        if (res.is_stop) return 'stop';
        return text;
      } finally {
        backendListening.current = false;
      }
    };

    if (useBackendVoice()) return runBackend();

    const browserResult = await new Promise<{ text: string; problem: string }>((resolve) => {
      let text = '';
      let problem = '';
      setHeard('');
      voice.current = listen({
        onText: (t) => setHeard((text = t)),
        onError: (m) => { problem = m; },
        onEnd: () => {
          voice.current = null;
          resolve({ text: text.trim(), problem });
        },
      }, latest.current.voiceOptions.language);
    });

    if (browserResult.problem && !browserResult.problem.startsWith('Nothing was heard')) {
      // Automatically fall back to backend Whisper/Gemini STT when browser speech fails (e.g. network error)
      const st = latest.current.audioStatus;
      if (st?.mic_available && st?.stt_ready && !browserResult.text) {
        return runBackend();
      }
      throw new Error(browserResult.problem);
    }
    return browserResult.text;
  };

  const say = async (text: string) => {
    if (latest.current.speakReplies) await speakAloud(text, latest.current.voiceOptions);
  };

  /** Shows a question and waits. Null means no. Only a typed or clicked answer allows a risky step. */
  const ask = async (id: number, q: Omit<Question, 'id'>): Promise<string | null> => {
    const reply = new Promise<string | null>((resolve) => {
      answer.current = (value) => {
        answer.current = null;
        voice.current?.cancel();
        voice.current = null;
        if (backendListening.current) {
          backendListening.current = false;
          void stopBackendAudio().catch(() => {});
        }
        window.speechSynthesis?.cancel();
        setQuestion(null);
        resolve(value);
      };
    });
    const mine = answer.current;
    setHeard('');
    setQuestion({ ...q, id: `${pageId}-${nextId.current++}` });
    setStage('waiting');
    setStatus(q.text);
    void (async () => {
      await say(q.text);
      if (q.kind !== 'text' || !voiceMode.current || answer.current !== mine) return;
      const spoken = await hear().catch(() => '');
      if (answer.current === mine && spoken) mine?.(isGoodbye(spoken) ? null : spoken);
    })();
    const value = await reply;
    check(id);
    return value;
  };

  const stop = useCallback((note = 'Stopped') => {
    const wasBusy = Boolean(turn.current);
    run.current += 1;
    voiceMode.current = false;
    setInVoice(false);
    answer.current?.(null);
    voice.current?.cancel();
    voice.current = null;
    if (backendListening.current) {
      backendListening.current = false;
      void stopBackendAudio().catch(() => {});
    }
    window.speechSynthesis?.cancel();
    setControlling(false);
    setActiveAction('');
    setActiveActionLabel('');
    if (wasBusy) {
      finish({ reply: 'Stopped by you.', source: '', result: 'cancelled' });
      void stopAssistant().catch(() => {});
    }
    setHeard('');
    setStage('off');
    setStatus(note);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const setControl = useCallback(async (enabled: boolean) => {
    if (!enabled) stop('Desktop control is off');
    const saved = await saveDesktopControl(enabled);
    latest.current.control = saved;
    setControlState(saved);
    return saved;
  }, [stop]);

  const setInternet = useCallback(async (enabled: boolean) => {
    const saved = await saveInternetAccess(enabled);
    setInternetState(saved);
    return saved;
  }, []);

  // -- what a request can do

  const openItem = async (id: number, item: LaptopItem): Promise<Outcome> => {
    setStage('acting');
    step(`${item.kind === 'power' ? 'Running' : 'Opening'} ${item.title}`);
    const first = await runLaptopItem(item.id);
    check(id);
    if (first.status === 'done') return { reply: first.message, source: 'Laptop' };
    if ((await ask(id, { kind: 'confirm', text: first.question, yes: 'Yes, do it', no: 'No' })) === null) {
      return { reply: `Cancelled. ${item.title} was not run.`, source: 'Laptop', result: 'cancelled' };
    }
    setStage('acting');
    const second = await runLaptopItem(item.id, first.token);
    if (second.status !== 'done') throw new Error('The confirmation was not accepted. Try again.');
    return { reply: second.message, source: 'Laptop' };
  };

  const openWebsite = (url: string): Outcome | null => {
    setStage('acting');
    step(`Opening ${url}`);
    const tab = window.open(url, '_blank');
    if (!tab) return null; // a spoken request is not a click, so the browser may block the new tab
    tab.opener = null;
    return { reply: `Opened ${url}`, source: 'Browser' };
  };

  /** True when the desktop may be used, after asking the user to turn the switch on if it is off. */
  const allowDesktop = async (id: number) => {
    if (latest.current.control) return true;
    const yes = await ask(id, {
      kind: 'control',
      text: 'This needs desktop control. Turn it on?',
      reason: 'The assistant can then see the screen and use the mouse and keyboard. Risky steps still ask first.',
      yes: 'Turn on and continue',
      no: 'Not now',
    });
    if (yes === null) return false;
    return setControl(true);
  };

  /** Looks, plans and acts one step at a time until the goal is reached, stopped or refused. */
  const runGoal = async (id: number, goal: string): Promise<Outcome> => {
    setControlling(true);
    try {
      return await workOnGoal(id, goal);
    } finally {
      if (run.current === id) setControlling(false); // a stopped run must not hide the view of the next one
    }
  };

  const workOnGoal = async (id: number, goal: string): Promise<Outcome> => {
    const notes = Object.entries(latest.current.appNotes).map(([app, text]) => `${app}: ${text}`).join('; ');
    const fullGoal = (notes ? `${goal}\n(The user's notes about their apps: ${notes})` : goal).slice(0, 2000);
    const steps: string[] = [];
    let source = '';
    await resetAgentStop(); // an earlier Stop was for the earlier request
    for (let n = 1; n <= MAX_AGENT_STEPS; n += 1) {
      check(id);
      setStage('thinking');
      step(n === 1 ? 'Looking at the screen and planning' : 'Looking at the screen for the next step');
      planning.current = steps[steps.length - 1] || 'first step';
      const res = await runAgentPlanStep({
        goal: fullGoal,
        provider: latest.current.provider || undefined,
        model: latest.current.model.trim() || undefined,
        dry_run: latest.current.previewOnly,
        history: steps.slice(-20),
      }).finally(() => { planning.current = ''; });
      check(id);
      source = `${res.provider} · ${res.model}${res.note ? ` · ${res.note}` : ''}`;

      if (res.status === 'done') {
        stepBecame('Checked the result');
        return { reply: res.reason || 'Finished.', source };
      }
      if (res.status === 'dry-run') {
        stepBecame(`Would do first: ${res.summary}`);
        return { reply: `${res.reason ? `${res.reason} ` : ''}Nothing was done, because “Preview only” is on.`, source };
      }
      if (res.status === 'ask') {
        stepBecame(res.summary);
        const said = await ask(id, { kind: 'text', text: res.question, yes: 'Send', no: 'Cancel' });
        if (said === null) return { reply: 'Cancelled, because the question was not answered.', source, result: 'cancelled' };
        step(`You answered “${said}”`);
        steps.push(`Asked the user: ${res.question} They answered: ${said}`);
        continue;
      }
      let summary = res.summary;
      if (res.status === 'confirm') {
        stepBecame(`Wants to: ${res.summary}`);
        if ((await ask(id, { kind: 'confirm', text: res.question, reason: res.reason, yes: 'Yes, do it', no: 'No' })) === null) {
          return { reply: `Cancelled: ${res.summary}. Nothing more was done.`, source, result: 'cancelled' };
        }
        setStage('acting');
        step(res.summary);
        summary = (await confirmAgentStep(res.token)).summary;
        check(id);
      }
      setStage('acting');
      stepBecame(summary);
      steps.push(summary);
      if (steps.length >= 3 && steps.slice(-3).every((s) => s === summary)) {
        return { reply: 'Stopped, because the AI repeated the same step three times. Try a more exact request or a stronger model.', source, result: 'failed' };
      }
    }
    return { reply: `Stopped after ${MAX_AGENT_STEPS} steps. Ask again to continue.`, source, result: 'failed' };
  };

  const routineRequest = async (id: number, text: string): Promise<Outcome | null> => {
    const source = 'Routines';
    const save = /^save routine\s+([^:]+):\s*(.+)$/i.exec(text);
    if (save) {
      const steps = save[2].split(';').map((s) => s.trim()).filter(Boolean);
      await saveRoutine(save[1].trim(), steps);
      return { reply: `Saved the routine “${save[1].trim().toLowerCase()}” with ${steps.length} steps.`, source };
    }
    const remove = /^delete routine\s+(.+)$/i.exec(text);
    if (remove) {
      await deleteRoutine(remove[1].trim());
      return { reply: `Deleted the routine “${remove[1].trim().toLowerCase()}”.`, source };
    }
    const list = /^(?:list|show)(?: my)? routines$/i.test(text);
    const start = /^(?:run|start)(?:\s+routine)?\s+(.+)$/i.exec(text);
    if (!list && !start) return null;
    const routines = await fetchRoutines();
    check(id);
    if (list) {
      const names = Object.keys(routines);
      return {
        reply: names.length
          ? names.map((n) => `“${n}”: ${routines[n].join('; ')}`).join('\n')
          : 'No routines are saved yet. Try: save routine morning: open Visual Studio Code; open Downloads',
        source,
      };
    }
    const name = start![1].trim().toLowerCase();
    if (!routines[name]) return null;
    for (const part of routines[name]) {
      const out = await perform(id, part, true);
      check(id);
      if (out.result && out.result !== 'done') return { ...out, reply: `The routine stopped at “${part}”. ${out.reply}` };
    }
    return { reply: `The routine “${name}” is finished (${routines[name].length} steps).`, source };
  };

  const perform = async (id: number, request: string, inRoutine = false): Promise<Outcome> => {
    const text = tidyRequest(request) || request;
    if (isScreenshotCommand(text)) {
      if (!(await allowDesktop(id))) return { reply: 'The screen was not captured, because desktop control is off.', source: 'Screen', result: 'cancelled' };
      setStage('acting');
      step('Capturing the screen');
      const shot = await captureAgentScreenshot();
      return { reply: `This is your screen (${shot.width}×${shot.height}). Click on the picture to click there.`, source: 'Screen', shot };
    }
    const routine = inRoutine ? null : await routineRequest(id, text);
    if (routine) return routine;

    if (mayBeControl(text)) {
      const said = await runLaptopPhrase(text).catch(() => '');
      check(id);
      if (said) return { reply: said, source: 'Laptop' };
    }

    const url = matchWebCommand(text) ?? matchWebSearch(text);
    if (url) {
      const opened = openWebsite(url);
      if (opened) return opened;
      if (!latest.current.control) return { reply: 'Your browser blocked the new tab. Open it here:', source: 'Browser', links: [{ title: url, url }] };
      return runGoal(id, `Open ${url}`);
    }
    // The first look at the installed apps takes some seconds, so a plain question does not wait for it
    const mayBeLocal = needsDesktop(text) || /^(?:run|lock|sleep|restart|shut ?down|cancel)\b/i.test(text);
    if (mayBeLocal && !items.current.length) {
      step('Finding it on your laptop');
      items.current = (await fetchLaptopItems().catch(() => ({ items: [] }))).items;
    }
    check(id);
    const item = matchLaptopCommand(text, items.current);
    if (item) return openItem(id, item);

    if (needsDesktop(text)) {
      if (!(await allowDesktop(id))) return { reply: 'Nothing was done, because desktop control is off.', source: 'Desktop', result: 'cancelled' };
      return runGoal(id, text);
    }
    setStage('thinking');
    step('Understanding what you need');
    planning.current = 'asking'; // the backend may report that it is searching the internet
    const res = await askAssistant({
      prompt: request,
      provider: latest.current.provider || undefined,
      model: latest.current.model.trim() || undefined,
    }).finally(() => { planning.current = ''; });
    check(id);
    if (res.goal) {
      stepBecame(`Understood: ${res.goal}`);
      if (!(await allowDesktop(id))) return { reply: 'Nothing was done, because desktop control is off.', source: 'Desktop', result: 'cancelled' };
      return runGoal(id, res.goal);
    }
    const answeredBy = `${res.provider} · ${res.model}`;
    if (res.download) {
      const { name, question } = res.download;
      stepBecame(`Wants to download ${name}`);
      if ((await ask(id, { kind: 'confirm', text: question, yes: 'Yes, download', no: 'No' })) === null) {
        return { reply: `Cancelled. ${name} was not downloaded.`, source: 'GitHub Monitor', links: res.sources, result: 'cancelled' };
      }
      setStage('acting');
      step(`Downloading ${name}`);
      await portalRequest('/github/downloads', 'POST', { full_name: name });
      return { reply: `The download of ${name} has started. The GitHub Monitor shows when it is finished.`, source: 'GitHub Monitor', links: res.sources };
    }
    if (res.failed) return { reply: res.reply, source: 'GitHub Monitor', result: 'failed' };
    if (res.open) {
      const page = res.open;
      // After the answer is saved, because leaving this page ends the conversation
      window.setTimeout(() => { window.location.hash = page; }, 1200);
      return { reply: res.reply, source: `GitHub Monitor · ${answeredBy}`, links: [{ title: res.reply.replace(/^Opening/, 'Open'), url: `#${page}` }] };
    }
    if (res.sources?.length) step('Read the results and answered');
    else stepBecame(`Answered in ${(res.ms / 1000).toFixed(1)} s`);
    return { reply: res.reply, source: `${res.provider} · ${res.model}${res.note ? ` · ${res.note}` : ''}`, links: res.sources };
  };

  const showThenRest = (next: 'done' | 'error', id: number) => {
    setStage(next);
    window.setTimeout(() => run.current === id && setStage('off'), RESULT_SHOWN_MS);
  };

  /** Does one request from start to end, then listens again when the conversation is by voice. */
  const submit = async (text: string, spoken = false) => {
    const request = text.trim();
    if (!request || turn.current) return;
    const id = ++run.current;
    voice.current?.cancel();
    voice.current = null;
    window.speechSynthesis?.cancel();
    if (!spoken) {
      voiceMode.current = false;
      setInVoice(false);
    }
    setHeard('');
    const fresh: Turn = { id: nextId.current++, request, spoken, steps: [], reply: '', result: 'running', source: '', time: new Date() };
    turn.current = fresh;
    setTurns((all) => [...all.slice(1 - TURNS_SHOWN), fresh]);
    setStage('thinking');
    setStatus('Understanding your request');
    let failed = false;
    let reply = '';
    try {
      const out = await perform(id, request);
      check(id);
      reply = out.reply;
      failed = out.result === 'failed';
      finish(out);
    } catch (err) {
      if (err instanceof Stopped || run.current !== id) return;
      reply = message(err);
      const stopped = /^Agent is stopped/.test(reply); // Esc twice, in any window
      finish({ reply: stopped ? 'Stopped with Esc.' : reply, source: '', result: stopped ? 'cancelled' : 'failed' });
      if (stopped) {
        stop();
        return;
      }
      failed = true;
    }
    setStatus(reply);
    if (voiceMode.current || latest.current.speakReplies) {
      setStage(failed ? 'error' : 'speaking');
      await say(reply);
      if (run.current !== id) return;
    }
    if (voiceMode.current && latest.current.keepListening) void start();
    else {
      voiceMode.current = false;
      setInVoice(false);
      showThenRest(failed ? 'error' : 'done', id);
    }
  };

  const clearPhaseTimer = () => {
    if (phaseTimerRef.current !== null) {
      window.clearTimeout(phaseTimerRef.current);
      phaseTimerRef.current = null;
    }
  };

  const launchHud = useCallback(async (spawnOverride?: { x: number; y: number }) => {
    try {
      if (!latest.current.control) {
        const enabled = await saveDesktopControl(true);
        latest.current.control = enabled;
        setControlState(enabled);
      }
      await resetAgentStop().catch(() => {});

      const running = await fetchRobotRunning().catch(() => false);
      if (running) {
        clearPhaseTimer();
        setHudRunning(true);
        setPortalPhase('on-desktop');
        return true;
      }
      clearPhaseTimer();
      setPortalPhase('emerging');
      const spawn = spawnOverride ?? getDockSpawnPoint();
      try {
        await launchRobot(spawn);
      } catch {
        await runLaptopItem('robot:desktop');
      }
      phaseTimerRef.current = window.setTimeout(() => {
        phaseTimerRef.current = null;
        setHudRunning(true);
        setPortalPhase('on-desktop');
      }, 360);
      return true;
    } catch {
      clearPhaseTimer();
      setPortalPhase('in-portal');
      return false;
    }
  }, [getDockSpawnPoint]);

  const recallHud = useCallback(async () => {
    clearPhaseTimer();
    try {
      await stopRobot();
    } catch {
      // treat as closed locally if backend reports already gone
    }
    setHudRunning(false);
    setPortalPhase('returning');
    phaseTimerRef.current = window.setTimeout(() => {
      phaseTimerRef.current = null;
      setPortalPhase('in-portal');
    }, 380);
  }, []);

  useEffect(() => {
    let alive = true;
    let polling = false;
    const sync = () => {
      if (document.hidden || polling) return;
      polling = true;
      fetchRobotRunning().then((running) => {
        if (!alive) return;
        const cur = phaseRef.current;
        if (cur === 'emerging' || cur === 'returning') return;
        if (running && cur !== 'on-desktop') {
          setHudRunning(true);
          setPortalPhase('on-desktop');
        } else if (!running && cur === 'on-desktop') {
          setHudRunning(false);
          setPortalPhase('returning');
          clearPhaseTimer();
          phaseTimerRef.current = window.setTimeout(() => {
            phaseTimerRef.current = null;
            if (alive) setPortalPhase('in-portal');
          }, 380);
        }
      }, () => {}).finally(() => {
        polling = false;
      });
    };
    const timer = window.setInterval(sync, 5000);
    window.addEventListener('focus', sync);
    return () => {
      alive = false;
      clearPhaseTimer();
      window.clearInterval(timer);
      window.removeEventListener('focus', sync);
    };
  }, []);

  /** Starts the AI assistant, launches Soul out onto the Windows desktop, and begins listening. */
  const start = async () => {
    if (turn.current || voice.current || backendListening.current) return;
    const id = ++run.current;

    // Step Soul out of the website onto Windows and enable desktop control immediately
    void launchHud();
    await resetAgentStop().catch(() => {});

    // Start voice if available; otherwise keep the assistant ready for chatting with Soul on Windows
    const canBackend = Boolean(latest.current.audioStatus?.mic_available && latest.current.audioStatus?.stt_ready);
    if (!useBackendVoice() && !isVoiceSupported() && !canBackend) {
      setStatus('Soul stepped out to Windows · Type your command below or on the top bar');
      (document.getElementById('assistant-chat-input') as HTMLInputElement | null)?.focus();
      setStage('off');
      return;
    }
    voiceMode.current = true;
    setInVoice(true);
    setStage('listening');
    setStatus('Listening… Speak now or type below');
    try {
      const text = await hear();
      if (run.current !== id) return;
      setMic('granted');
      if (!text) return stop('Ready · Type below or click Start AI assistant to talk again');
      if (isGoodbye(text)) return stop('Listening ended');
      await submit(text, true);
    } catch (err) {
      if (run.current !== id) return;
      if (/blocked/.test(message(err))) setMic('denied');
      voiceMode.current = false;
      setInVoice(false);
      setStatus(message(err));
      showThenRest('error', id);
    }
  };

  const clickShot = async (x: number, y: number) => {
    if (turn.current) return;
    try {
      const res = await runAgentAction({ action: 'click', x, y });
      setStatus(`${res.message} (${x}, ${y})`);
    } catch (err) {
      setStatus(message(err));
    }
  };

  // -- settings

  const chooseModel = async (nextProvider: string, nextModel: string, nextBaseUrl?: string) => {
    const payload: { provider: string; model: string; base_url?: string } = {
      provider: nextProvider,
      model: nextModel.trim(),
    };
    if (nextBaseUrl !== undefined) payload.base_url = nextBaseUrl.trim();
    const saved = await saveAssistantConfig(payload);
    setProvider(saved.provider);
    setModel(saved.model);
    setBaseUrl(saved.base_url);
  };
  const clearTurns = useCallback(() => {
    if (!turn.current) setTurns([]);
  }, []);
  const keep = <T,>(key: string, set: (value: T) => void) => (value: T) => {
    set(value);
    store(key, value);
  };

  // -- life of the page

  const acting = (summary: string) => {
    if (!planning.current || planning.current === summary) return; // a late message about a step that is over
    setStage('acting');
    setStatus(summary);
    changeTurn({ steps: (turn.current?.steps ?? []).map((s, i, all) => (i === all.length - 1 ? { ...s, text: summary } : s)) });
  };
  const handlers = useRef({ start, stop, acting });
  handlers.current = { start, stop, acting };
  const shownQuestion = useRef(question);
  shownQuestion.current = question;

  useEffect(refresh, [refresh]);

  useEffect(() => {
    let permission: PermissionStatus | null = null;
    const read = () => permission && setMic(permission.state);
    if (isVoiceSupported()) {
      navigator.permissions?.query({ name: 'microphone' as PermissionName }).then((p) => {
        permission = p;
        read();
        p.addEventListener('change', read);
      }, () => {});
    }
    return () => permission?.removeEventListener('change', read);
  }, []);

  // Buttons on the desktop robot, and Start pressed on another page of the portal
  useEffect(() => {
    const leaving = new AbortController();
    const wanted = window.setTimeout(() => takeAssistantStart() && void handlers.current.start());
    void (async () => {
      while (!leaving.signal.aborted) {
        try {
          for (const c of await waitForCommands(pageId, leaving.signal)) {
            if (c.kind === 'start') void handlers.current.start();
            else if (c.kind === 'stop') handlers.current.stop();
            else if (c.kind === 'acting') handlers.current.acting(c.value);
            else if (c.ask_id === shownQuestion.current?.id && shownQuestion.current.kind !== 'text') answer.current?.(c.value === 'yes' ? 'yes' : null);
          }
        } catch {
          if (!leaving.signal.aborted) await new Promise((done) => window.setTimeout(done, 3000));
        }
      }
    })();
    const leave = () => void leaveLive(pageId).catch(() => {});
    window.addEventListener('pagehide', leave);
    return () => {
      window.clearTimeout(wanted);
      window.removeEventListener('pagehide', leave);
      handlers.current.stop();
      leaving.abort();
      leave();
    };
  }, [pageId]);

  // Tells the robot what is going on. One message at a time, always ending with the newest, and without
  // timers: browsers slow those down in a background tab, which is where this page is while it works
  const live = useRef<LiveState | null>(null);
  const sending = useRef(false);
  useEffect(() => {
    live.current = {
      page: pageId,
      stage,
      role: stage === 'listening' && heard ? 'You' : '',
      text: (stage === 'listening' ? heard || status : status).slice(-600),
      question: (question?.text ?? '').slice(0, 600),
      ask_id: question?.id ?? '',
      kind: question ? (question.kind === 'text' ? 'text' : 'confirm') : '',
    };
    if (sending.current) return;
    sending.current = true;
    void (async () => {
      let sent: LiveState | null = null;
      while (live.current && sent !== live.current) {
        sent = live.current;
        await publishLive(sent).catch(() => {});
      }
      sending.current = false;
    })();
  }, [pageId, stage, heard, status, question]);

  useEffect(() => {
    let before = 0;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      if (e.timeStamp - before < 800) handlers.current.stop();
      before = e.timeStamp;
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const updateAction = useCallback((kind: DesktopActionKind, label: string) => {
    setActiveAction(kind);
    setActiveActionLabel(label);
  }, []);

  const current = providers.find((p) => p.id === provider);
  return {
    stage, status, heard, inVoice, turns, question,
    busy: stage !== 'off' && stage !== 'done' && stage !== 'error',
    start: () => void start(),
    stop: () => stop(),
    submit: (text: string) => void submit(text),
    answer: (value: string | null) => answer.current?.(value),
    clickShot: (x: number, y: number) => void clickShot(x, y),
    online, refresh, mic, control, setControl, internet, setInternet,
    hudRunning, portalPhase, launchHud, recallHud, registerDockElement,
    audioStatus, voiceSource, setVoiceSource: keep('soul_voice_source', setVoiceSource),
    activeAction, activeActionLabel, updateAction,
    providers, provider, model, baseUrl, chooseModel,
    providerProblem: !current ? '' : current.kind === 'cli' ? `${current.label} cannot answer yet. Choose another AI.`
      : current.key_env && !current.has_key && current.id !== 'openai_compat' ? `${current.label} needs ${current.key_env} in the .env file.` : '',
    providerLabel: current?.label ?? provider,
    speakReplies, setSpeakReplies: keep('soul_speak_replies', setSpeakReplies),
    previewOnly, setPreviewOnly: keep('soul_preview_only', setPreviewOnly),
    controlling: controlling && stage !== 'off' && !previewOnly,
    keepListening, setKeepListening: keep('soul_keep_listening', setKeepListening),
    appNotes, setAppNotes: keep(APP_NOTES_KEY, setAppNotes),
    voiceOptions, setVoiceOptions: keep('soul_voice_options', setVoiceOptions),
    resetPreferences: () => {
      keep('soul_speak_replies', setSpeakReplies)(true);
      keep('soul_keep_listening', setKeepListening)(true);
      keep('soul_preview_only', setPreviewOnly)(false);
      keep('soul_voice_options', setVoiceOptions)(VOICE_OPTIONS);
    },
    history,
    clearTurns,
    removeHistory: (id?: string) => deleteTurns(id).then(setHistory),
  };
}

export type Assistant = ReturnType<typeof useAssistant>;
