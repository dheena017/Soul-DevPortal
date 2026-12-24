import React, { useCallback, useEffect, useRef, useState } from 'react';
import { getOverlayBridge } from './bridge';

const ACTION_RE = /^(?:\/do\s+|open|launch|start|close|click|double click|right click|press|type|text|write|scroll|zoom|next tab|previous tab|go back|go forward|reload|refresh|new tab|undo|redo|mute|unmute|volume|brightness|play|pause|minimize|maximize|switch|drag|move|rename|save|search (?:google|youtube)|take a? ?screenshot)/i;
const INSTANT_RE = /^(?:scroll |page (?:up|down)|next tab|previous tab|prev tab|zoom (?:in|out)|reload|refresh|go back|go forward|new tab|undo$|redo$|find$)/i;
const CONTROL_PHRASE_RE = /^(?:volume|brightness|mute|unmute|turn (?:up|down)|louder|quieter|play|pause|next song|previous song|show desktop)/i;
const TYPE_RE = /^(?:\/type|type|text|write)\s+([\s\S]+)$/i;
const PRESS_RE = /^(?:press|hotkey|shortcut)\s+(.+)$/i;
const CLICK_XY_RE = /^(double click|right click|click)(?:\s+(\d+)\s*[, ]\s*(\d+))?$/i;
const MOVE_XY_RE = /^move(?:\s+mouse)?\s+(\d+)\s*[, ]\s*(\d+)$/i;
const SEARCH_CMD_RE = /^(?:\/search|search(?:\s+(?:web|the web|online|internet))?|web|lookup|look\s+up)\s+(.+)$/i;
const READ_CMD_RE = /^(?:\/read|read|summarize)\s+(https?:\/\/\S+)/i;

interface WebSource {
  title: string;
  url: string;
}

interface CardState {
  badge: string;
  text: string;
  copy?: boolean;
  spin?: boolean;
  actions?: CardAction[];
  sources?: WebSource[];
}

interface CardAction {
  label: string;
  primary?: boolean;
  onClick: () => void;
}

interface LivePayload {
  stage?: string;
  role?: string;
  text?: string;
  question?: string;
  ask_id?: string;
  kind?: string;
  work?: { action?: string; label?: string };
}

const STAGE_BORDER: Record<string, string> = {
  listening: 'border-emerald-400/60',
  thinking: 'border-violet-400/50',
  acting: 'border-sky-400/55',
  waiting: 'border-amber-400/60',
  error: 'border-rose-400/60',
};

const ORB_DOT: Record<string, string> = {
  listening: '#34d399',
  thinking: '#a78bfa',
  acting: '#38bdf8',
  waiting: '#fbbf24',
  error: '#fb7185',
};

const BADGE_TONE: Record<string, string> = {
  Thinking: 'border-violet-400/30 bg-violet-500/15 text-violet-200',
  Working: 'border-sky-400/30 bg-sky-500/15 text-sky-200',
  Listening: 'border-emerald-400/30 bg-emerald-500/15 text-emerald-200',
  Confirm: 'border-amber-400/35 bg-amber-500/15 text-amber-200',
  Error: 'border-rose-400/35 bg-rose-500/15 text-rose-200',
  'Voice Error': 'border-rose-400/35 bg-rose-500/15 text-rose-200',
  Stopped: 'border-rose-400/30 bg-rose-500/15 text-rose-200',
  Done: 'border-emerald-400/30 bg-emerald-500/15 text-emerald-200',
  Typed: 'border-emerald-400/30 bg-emerald-500/15 text-emerald-200',
  Key: 'border-emerald-400/30 bg-emerald-500/15 text-emerald-200',
  Mouse: 'border-emerald-400/30 bg-emerald-500/15 text-emerald-200',
  Instant: 'border-emerald-400/30 bg-emerald-500/15 text-emerald-200',
};

const TOAST_BADGES = new Set(['KB & Mouse', 'Gravity', 'Free Time', 'Done', 'Typed', 'Key', 'Mouse', 'Instant', 'Stopped']);

function badgeTone(badge: string): string {
  return BADGE_TONE[badge] || 'border-white/[0.1] bg-white/[0.06] text-sky-200';
}

const MOD_MAP: Record<string, string> = {
  ctrl: 'ctrl',
  control: 'ctrl',
  alt: 'alt',
  option: 'alt',
  shift: 'shift',
  win: 'win',
  meta: 'win',
  cmd: 'win',
  super: 'win',
};

function parseKeyCombo(raw: string): { key: string; modifiers: string[] } {
  const parts = raw.split('+').map((p) => p.trim().toLowerCase()).filter(Boolean);
  const modifiers: string[] = [];
  let key = '';
  for (const p of parts) {
    if (MOD_MAP[p]) {
      if (!modifiers.includes(MOD_MAP[p])) modifiers.push(MOD_MAP[p]);
    } else {
      key = p === 'return' ? 'enter' : p;
    }
  }
  return { key: key || modifiers.pop() || 'enter', modifiers };
}

/**
 * Floating top-of-screen dark-obsidian command bar (Ctrl+Shift+Space).
 * Supports full AI chat, voice commands, direct keyboard typing (`type Hello`),
 * key combos (`press ctrl+c`), mouse actions (`click 500 300`, `move`, `scroll`),
 * live typing reflection on Soul's virtual keyboard, and unified avatar/music/gravity controls.
 */
export default function TopbarOverlay() {
  const bridge = getOverlayBridge();
  const inputRef = useRef<HTMLInputElement>(null);
  const solidRef = useRef(false);
  const lastGlowRef = useRef('');
  const answeredAskRef = useRef('');
  const listeningRef = useRef(false);
  const stageRef = useRef('off');
  const seqRef = useRef(500);
  const typingClearRef = useRef<number | null>(null);
  const toastClearRef = useRef<number | null>(null);
  const runIdRef = useRef(0);

  const [collapsed, setCollapsed] = useState(false);
  const [inputValue, setInputValue] = useState('');
  const [stage, setStage] = useState('off');
  const [running, setRunning] = useState(false);
  const [controlOn, setControlOn] = useState(false);
  const [listeningMic, setListeningMic] = useState(false);
  const [kbPinned, setKbPinned] = useState(false);
  const [gravityOn, setGravityOn] = useState(true);
  const [card, setCardState] = useState<CardState | null>(null);

  const setCard = useCallback((next: CardState | null) => {
    if (toastClearRef.current !== null) {
      window.clearTimeout(toastClearRef.current);
      toastClearRef.current = null;
    }
    setCardState(next);
    if (next && TOAST_BADGES.has(next.badge) && !next.actions?.length) {
      toastClearRef.current = window.setTimeout(() => {
        setCardState((curr) => (curr === next ? null : curr));
      }, 4000);
    }
  }, []);

  stageRef.current = stage;
  listeningRef.current = listeningMic;

  const callApi = useCallback(async <T = Record<string, unknown>>(path: string, body?: unknown, method?: string): Promise<T> => {
    if (!bridge) throw new Error('Overlay bridge unavailable.');
    const res = await bridge.api<T>(path, body, method);
    if (!res.ok) throw new Error(res.error || 'Request failed.');
    return res.data as T;
  }, [bridge]);

  const pushGlow = useCallback((nextStage: string, action = '') => {
    const key = `${nextStage}:${action}`;
    if (key === lastGlowRef.current) return;
    lastGlowRef.current = key;
    bridge?.glow(nextStage, action);
  }, [bridge]);

  const flashKeyboard = useCallback((rawKey: string, typedText = '', source: 'ai' | 'user' = 'user') => {
    seqRef.current += 1;
    bridge?.tools({
      typing: true,
      active_tool: 'keyboard',
      source,
      last_key: rawKey,
      typed_text: typedText.slice(-48),
      seq: seqRef.current,
      key_seq: seqRef.current,
    });
    if (typingClearRef.current !== null) window.clearTimeout(typingClearRef.current);
    typingClearRef.current = window.setTimeout(() => {
      bridge?.tools({ typing: false, last_key: '' });
    }, 350);
  }, [bridge]);

  const expandAndFocus = useCallback(() => {
    setCollapsed(false);
    bridge?.focusInput(true);
    window.setTimeout(() => inputRef.current?.focus(), 20);
  }, [bridge]);

  const loadControl = useCallback(async () => {
    try {
      const res = await callApi<{ enabled?: boolean }>('/assistant/control', undefined, 'GET');
      setControlOn(Boolean(res?.enabled));
    } catch {
      // backend may be starting
    }
  }, [callApi]);

  const ensureControl = useCallback(async () => {
    try {
      const res = await callApi<{ enabled?: boolean }>('/assistant/control', undefined, 'GET');
      if (res?.enabled) {
        setControlOn(true);
        return;
      }
      const saved = await callApi<{ enabled?: boolean }>('/assistant/control', { enabled: true });
      setControlOn(Boolean(saved?.enabled));
    } catch {
      // ignore
    }
  }, [callApi]);

  const stopAll = useCallback(async () => {
    runIdRef.current += 1;
    setRunning(false);
    setListeningMic(false);
    void callApi('/assistant/audio/stop', {}).catch(() => {});
    void callApi('/assistant/stop', {}).catch(() => {});
    void callApi('/assistant/brain/job/stop', {}).catch(() => {});
    void callApi('/assistant/live/command', { kind: 'stop' }).catch(() => {});
    pushGlow('off');
    setCard({ badge: 'Stopped', text: 'All Soul actions stopped.' });
  }, [callApi, pushGlow, setCard]);

  const runCommand = useCallback(async (raw: string) => {
    const text = raw.trim();
    if (!text) return;
    const myRun = ++runIdRef.current;
    setInputValue('');
    setRunning(true);
    inputRef.current?.blur();
    bridge?.focusInput(false);
    bridge?.wakeAvatar('activate');
    pushGlow('thinking', 'think');
    setCard({ badge: 'Thinking', text, spin: true });

    try {
      const stripped = text.replace(/^\/do\s+/i, '').trim();

      // Direct keyboard typing command: "type Hello world" / "/type ..." / "text ..."
      const typeMatch = stripped.match(TYPE_RE);
      if (typeMatch) {
        const toType = typeMatch[1];
        await ensureControl();
        pushGlow('acting', 'type');
        setCard({ badge: 'Typing', text: `Typing: ${toType}` });
        // Animate on Soul's keyboard overlay while backend executes SendInput
        const previewChars = toType.slice(0, 60);
        void callApi('/assistant/agent/act', { action: 'type', text: toType })
          .then(() => {
            pushGlow('done');
            setCard({ badge: 'Typed', text: `Typed: "${toType}"`, copy: true });
            window.setTimeout(() => stageRef.current === 'off' && pushGlow('off'), 1600);
          })
          .catch((err) => {
            pushGlow('error');
            setCard({ badge: 'Error', text: (err as Error).message });
          });
        let idx = 0;
        let built = '';
        const tick = () => {
          if (idx >= previewChars.length) return;
          const ch = previewChars[idx];
          idx += 1;
          built += ch;
          flashKeyboard(ch === ' ' ? 'space' : ch, built, 'ai');
          window.setTimeout(tick, 35);
        };
        tick();
        setInputValue('');
        return;
      }

      // Direct key combo command: "press ctrl+c", "press enter", "hotkey alt+tab"
      const pressMatch = stripped.match(PRESS_RE);
      if (pressMatch) {
        const comboRaw = pressMatch[1].trim();
        const { key, modifiers } = parseKeyCombo(comboRaw);
        await ensureControl();
        pushGlow('acting', 'key');
        flashKeyboard(comboRaw, comboRaw, 'ai');
        await callApi('/assistant/agent/act', { action: 'key', key, modifiers });
        setCard({ badge: 'Key', text: `Pressed ${comboRaw.toUpperCase()}` });
        setInputValue('');
        window.setTimeout(() => stageRef.current === 'off' && pushGlow('off'), 1400);
        return;
      }

      // Direct mouse click / double click / right click: "click", "click 500 300", "right click"
      const clickMatch = stripped.match(CLICK_XY_RE);
      if (clickMatch) {
        const kindRaw = clickMatch[1].toLowerCase();
        const action = kindRaw === 'double click' ? 'double_click' : kindRaw === 'right click' ? 'right_click' : 'click';
        const button = action === 'right_click' ? 'right' : 'left';
        const x = clickMatch[2] ? Number(clickMatch[2]) : undefined;
        const y = clickMatch[3] ? Number(clickMatch[3]) : undefined;
        await ensureControl();
        pushGlow('acting', action);
        bridge?.tools({
          visible: typeof x === 'number' && typeof y === 'number',
          ...(typeof x === 'number' && typeof y === 'number' ? { x, y } : {}),
          action,
          active_tool: 'mouse',
          source: 'ai',
          button,
          clicking: true,
          seq: ++seqRef.current,
          mouse_seq: seqRef.current,
        });
        await callApi('/assistant/agent/act', { action, button, x, y });
        setCard({ badge: 'Mouse', text: x !== undefined ? `${action} at (${x}, ${y})` : `Executed ${action}` });
        setInputValue('');
        window.setTimeout(() => {
          bridge?.tools({ clicking: false });
          if (stageRef.current === 'off') pushGlow('off');
        }, 500);
        return;
      }

      // Direct mouse move: "move 800 400"
      const moveMatch = stripped.match(MOVE_XY_RE);
      if (moveMatch) {
        const x = Number(moveMatch[1]);
        const y = Number(moveMatch[2]);
        await ensureControl();
        pushGlow('acting', 'move');
        bridge?.tools({
          visible: true,
          x,
          y,
          action: 'move',
          active_tool: 'mouse',
          source: 'ai',
          clicking: false,
          seq: ++seqRef.current,
          mouse_seq: seqRef.current,
        });
        await callApi('/assistant/agent/act', { action: 'move', x, y });
        setCard({ badge: 'Mouse', text: `Moved AI mouse to (${x}, ${y})` });
        setInputValue('');
        window.setTimeout(() => stageRef.current === 'off' && pushGlow('off'), 1200);
        return;
      }

      // Laptop hardware phrases (volume, brightness, mute, play/pause)
      if (CONTROL_PHRASE_RE.test(stripped)) {
        const ctrl = await callApi<{ message?: string }>('/laptop/say', { text: stripped }).catch(() => null);
        if (ctrl?.message) {
          pushGlow('done');
          setCard({ badge: 'Done', text: ctrl.message });
          window.setTimeout(() => stageRef.current === 'off' && pushGlow('off'), 1800);
          setInputValue('');
          return;
        }
      }

      // Instant local desktop command (scroll, tabs, zoom, reload, undo/redo)
      if (INSTANT_RE.test(stripped)) {
        await ensureControl();
        const inst = await callApi<{ matched?: boolean; action?: string; summary?: string }>('/assistant/agent/instant', { phrase: stripped });
        if (inst?.matched) {
          pushGlow('acting', inst.action || 'click');
          setCard({ badge: 'Instant', text: inst.summary || 'Done.' });
          window.setTimeout(() => stageRef.current === 'off' && pushGlow('off'), 1400);
          setInputValue('');
          return;
        }
      }

      // Saved routines: "run <name>"
      if (/^run\s+/i.test(stripped)) {
        const name = stripped.replace(/^run\s+(?:routine\s+)?/i, '').trim().toLowerCase();
        const r = await callApi<{ routines?: Record<string, string[]> }>('/assistant/routines', undefined, 'GET');
        const steps = r?.routines?.[name];
        if (Array.isArray(steps) && steps.length) {
          await ensureControl();
          for (const step of steps) {
            setCard({ badge: 'Routine', text: `${name}: ${step}` });
            await callApi('/assistant/brain/job', { request: step, preview: false });
          }
          setInputValue('');
          return;
        }
      }

      // Multi-step desktop agent job
      if (/^\/do\s+/i.test(text) || ACTION_RE.test(stripped)) {
        await ensureControl();
        pushGlow('acting', 'move');
        await callApi('/assistant/brain/job', { request: stripped, preview: false });
        setCard({ badge: 'Working', text: `Soul is doing: ${stripped}` });
        setInputValue('');
        return;
      }

      // Explicit live web search ("search ...", "/search ...", "web ...", "lookup ...")
      const searchMatch = !/^search\s+(?:google|youtube)\b/i.test(stripped) ? stripped.match(SEARCH_CMD_RE) : null;
      const readMatch = stripped.match(READ_CMD_RE);
      if (searchMatch || readMatch) {
        const isRead = Boolean(readMatch);
        setCard({ badge: isRead ? 'Reading' : 'Searching', text: stripped, spin: true });
        const reply = await callApi<{ provider?: string; reply?: string; sources?: WebSource[] }>('/assistant/ask', {
          prompt: isRead ? `Summarize ${readMatch![1]}` : searchMatch![1],
          web_search: true,
        });
        if (runIdRef.current !== myRun) return;
        pushGlow('done');
        setCard({
          badge: isRead ? 'Summary' : (reply.provider || 'Web'),
          text: reply.reply || 'Done.',
          copy: true,
          sources: Array.isArray(reply.sources) ? reply.sources.slice(0, 4) : undefined,
        });
        window.setTimeout(() => stageRef.current === 'off' && pushGlow('off'), 2500);
        return;
      }

      // Normal AI conversation / question (may return a desktop goal or live web sources)
      const reply = await callApi<{ goal?: string; provider?: string; reply?: string; sources?: WebSource[] }>('/assistant/ask', { prompt: text });
      if (runIdRef.current !== myRun) return;
      if (reply.goal) {
        await ensureControl();
        if (runIdRef.current !== myRun) return;
        pushGlow('acting', 'move');
        await callApi('/assistant/brain/job', { request: reply.goal, preview: false });
        setCard({ badge: 'Working', text: `Soul is doing: ${reply.goal}`, spin: true });
      } else {
        pushGlow('done');
        setCard({
          badge: reply.provider || 'Soul',
          text: reply.reply || 'Done.',
          copy: true,
          sources: Array.isArray(reply.sources) ? reply.sources.slice(0, 4) : undefined,
        });
        window.setTimeout(() => stageRef.current === 'off' && pushGlow('off'), 2500);
      }
    } catch (err) {
      if (runIdRef.current !== myRun) return;
      pushGlow('error');
      setCard({ badge: 'Error', text: (err as Error).message });
      window.setTimeout(() => stageRef.current === 'off' && pushGlow('off'), 2500);
    } finally {
      if (runIdRef.current === myRun) setRunning(false);
    }
  }, [bridge, callApi, ensureControl, flashKeyboard, pushGlow, setCard]);

  const startVoiceOrAssistant = useCallback(async () => {
    await ensureControl().catch(() => {});
    bridge?.wakeAvatar('activate');
    pushGlow('listening', 'listen');
    setListeningMic(true);
    setCard({ badge: 'Listening', text: 'Speak your command now (type, click, open, ask)…' });
    try {
      const res = await callApi<{ cancelled?: boolean; is_stop?: boolean; text?: string }>('/assistant/audio/listen', { max_seconds: 15, silence_timeout_s: 8 });
      setListeningMic(false);
      if (res.cancelled) {
        pushGlow('off');
        return;
      }
      if (res.is_stop) {
        await stopAll();
        return;
      }
      if (res.text?.trim()) {
        setInputValue(res.text.trim());
        await runCommand(res.text.trim());
      } else {
        pushGlow('off');
        expandAndFocus();
        setCard({ badge: 'Voice', text: 'Nothing heard — check your mic or type your command above.' });
      }
    } catch (err) {
      setListeningMic(false);
      pushGlow('error');
      expandAndFocus();
      setCard({ badge: 'Voice Error', text: (err as Error).message || 'Microphone failed — type your command above.' });
    }
  }, [bridge, callApi, ensureControl, expandAndFocus, pushGlow, runCommand, stopAll]);

  useEffect(() => {
    if (!bridge) return;
    const unFocus = bridge.onFocusInput(expandAndFocus);
    const onMove = (e: MouseEvent) => {
      const over = Boolean((document.elementFromPoint(e.clientX, e.clientY) as Element | null)?.closest('[data-hit]'));
      if (over !== solidRef.current) {
        solidRef.current = over;
        bridge.solid(over);
      }
    };
    const onLeave = () => {
      if (document.activeElement !== inputRef.current && solidRef.current) {
        solidRef.current = false;
        bridge.solid(false);
      }
    };
    window.addEventListener('mousemove', onMove);
    document.addEventListener('mouseleave', onLeave);
    return () => {
      unFocus();
      if (typingClearRef.current !== null) window.clearTimeout(typingClearRef.current);
      if (toastClearRef.current !== null) window.clearTimeout(toastClearRef.current);
      window.removeEventListener('mousemove', onMove);
      document.removeEventListener('mouseleave', onLeave);
    };
  }, [bridge, expandAndFocus]);

  useEffect(() => {
    void loadControl();
    let alive = true;
    let timer = 0;
    const poll = async () => {
      try {
        const data = await callApi<LivePayload>('/assistant/live?robot=1', undefined, 'GET');
        if (!alive) return;
        const nextStage = data.stage || 'off';
        setStage(nextStage);
        if (!listeningRef.current) pushGlow(nextStage, data.work?.action || '');

        if (nextStage === 'waiting' && data.kind === 'confirm' && data.ask_id && data.ask_id !== answeredAskRef.current) {
          const askId = data.ask_id;
          setCard({
            badge: 'Confirm',
            text: data.question || 'Allow this action?',
            actions: [
              {
                label: 'Yes, do it',
                primary: true,
                onClick: () => {
                  answeredAskRef.current = askId;
                  void callApi('/assistant/live/command', { kind: 'answer', ask_id: askId, value: 'yes' });
                },
              },
              {
                label: 'Cancel',
                onClick: () => {
                  answeredAskRef.current = askId;
                  void callApi('/assistant/live/command', { kind: 'answer', ask_id: askId, value: 'no' });
                },
              },
            ],
          });
        } else if (nextStage !== 'off' && nextStage !== 'done' && !(inputRef.current?.value || '').trim()) {
          setCard({ badge: data.work?.label || data.role || nextStage, text: data.question || data.text || 'Working…' });
        }
      } catch {
        // backend may be starting
      }
      if (alive) timer = window.setTimeout(poll, stageRef.current === 'off' ? 1200 : 350);
    };
    void poll();
    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
  }, [callApi, loadControl, pushGlow]);

  const busy = ['listening', 'thinking', 'acting', 'waiting'].includes(stage) || listeningMic || running;
  const chipClass = 'inline-flex h-7 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-white/[0.1] bg-[#181922] px-2.5 text-[11px] font-medium text-zinc-200 transition-colors hover:border-white/25 hover:bg-[#20222e] hover:text-white';
  const iconBtnClass = 'inline-flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-white/[0.1] bg-[#181922] text-zinc-300 transition-colors hover:border-white/25 hover:bg-[#20222e] hover:text-white';
  const ghostIconBtn = 'inline-flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-md text-zinc-400 transition-colors hover:bg-white/[0.08] hover:text-white';

  const toggleKbOverlay = () => {
    const next = !kbPinned;
    setKbPinned(next);
    bridge?.wakeAvatar('tools-pin');
    setCard({ badge: 'KB & Mouse', text: `Keyboard & Mouse overlay ${next ? 'ON' : 'auto-hide'}.` });
  };

  const toggleGravity = () => {
    const next = !gravityOn;
    setGravityOn(next);
    bridge?.wakeAvatar('gravity');
    setCard({ badge: 'Gravity', text: next ? 'Gravity ON (Earth).' : 'Zero-G ON (Floating).' });
  };

  const giveFreeTime = async () => {
    try {
      await callApi('/assistant/brain/free-time', {});
      setCard({ badge: 'Free Time', text: 'Gave Soul 5 minutes of free time!' });
    } catch (err) {
      setCard({ badge: 'Error', text: (err as Error).message });
    }
  };

  return (
    <div className="flex h-full w-full flex-col items-center gap-1.5 pt-1 select-none">
      {collapsed ? (
        <button
          type="button"
          data-hit=""
          onClick={expandAndFocus}
          title="Click or press Ctrl+Shift+Space to open Soul command bar"
          className="!min-h-0 !min-w-0 flex h-5 w-[144px] cursor-pointer items-center justify-center gap-1.5 rounded-full border border-white/[0.15] bg-[#111218] shadow-[0_6px_16px_rgba(0,0,0,0.92),inset_0_1px_0_rgba(255,255,255,0.1)] transition-transform hover:scale-x-105 hover:border-white/30"
        >
          <span className="h-[6px] w-[6px] rounded-full" style={{ backgroundColor: controlOn ? '#34d399' : '#e4e4e7' }} />
          <span className="text-[9.5px] font-bold uppercase tracking-[0.09em] text-zinc-200">Soul Bar</span>
        </button>
      ) : (
        <>
          <form
            data-hit=""
            onSubmit={(e) => {
              e.preventDefault();
              if (busy) void stopAll();
              else if (inputValue.trim()) void runCommand(inputValue);
              else void startVoiceOrAssistant();
            }}
            className={`flex h-[46px] w-[min(700px,calc(100vw-16px))] items-center gap-1.5 rounded-2xl border bg-[#101117]/95 px-2 shadow-[0_12px_30px_rgba(0,0,0,0.75),inset_0_1px_0_rgba(255,255,255,0.08)] backdrop-blur-md transition-colors ${
              STAGE_BORDER[running ? 'thinking' : stage] || 'border-white/[0.12]'
            }`}
          >
            <button
              type="button"
              onClick={() => bridge?.openPortal()}
              title={controlOn ? 'Desktop Control ON · Click to open Soul DevPortal' : 'Open Soul DevPortal'}
              className="!min-h-0 !min-w-0 inline-flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-white/[0.1] bg-[#181922] transition-colors hover:border-white/25"
            >
              <span
                className={`h-2 w-2 rounded-full ${busy ? 'animate-pulse' : ''}`}
                style={{ backgroundColor: ORB_DOT[running ? 'thinking' : stage] || (controlOn ? '#34d399' : '#e4e4e7') }}
              />
            </button>

            <div className="flex h-8 min-w-0 flex-1 items-center rounded-xl border border-white/[0.08] bg-[#08090c] px-2.5 shadow-[inset_0_1px_4px_rgba(0,0,0,0.6)] focus-within:border-sky-400/45">
              <input
                id="topbar-command-input"
                name="topbar-command-input"
                ref={inputRef}
                type="text"
                autoComplete="off"
                value={inputValue}
                onPointerDown={() => bridge?.focusInput(true)}
                onFocus={() => bridge?.focusInput(true)}
                onChange={(e) => setInputValue(e.target.value)}
                onKeyDown={(e) => {
                  const keyName = e.code === 'NumpadDecimal' ? 'NumPad_Decimal' : e.key === ' ' ? 'space' : e.key;
                  flashKeyboard(keyName, (e.currentTarget.value + (e.key.length === 1 ? e.key : '')).slice(-48));
                  if (e.key === 'Escape') {
                    inputRef.current?.blur();
                    bridge?.focusInput(false);
                    setCard(null);
                  }
                }}
                placeholder="Ask Soul, 'search …', 'define …', '100 USD to INR', 'read https://…'"
                className="w-full select-text border-0 bg-transparent text-[12px] text-zinc-100 outline-none placeholder:text-zinc-500"
              />
              {inputValue.trim() && !busy && (
                <button
                  type="button"
                  title="Search the internet with AI"
                  aria-label="Search the internet"
                  onClick={() => void runCommand(`search ${inputValue.trim()}`)}
                  className="ml-1 inline-flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-md text-zinc-400 transition-colors hover:bg-sky-500/15 hover:text-sky-300"
                >
                  <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <circle cx="7" cy="7" r="4.5" />
                    <path d="M10.5 10.5L13.5 13.5" />
                  </svg>
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={toggleKbOverlay}
              title="Toggle Keyboard & Mouse overlay"
              aria-label="Toggle keyboard and mouse overlay"
              className={`${iconBtnClass} ${kbPinned ? '!border-sky-400/55 !bg-sky-500/20 !text-sky-200' : ''}`}
            >
              <svg viewBox="0 0 18 14" className="h-3.5 w-4" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" aria-hidden="true">
                <rect x="1" y="2" width="16" height="10" rx="2" />
                <path d="M4 5h1.5M7.5 5H9M11 5h1.5M14 5h0.5M4.5 8.5h9" strokeLinecap="round" />
              </svg>
            </button>
            <button
              type="button"
              onClick={toggleGravity}
              title={gravityOn ? 'Gravity ON (click for Zero-G)' : 'Zero-G ON (click for Gravity)'}
              aria-label="Toggle gravity"
              className={`${chipClass} ${
                gravityOn
                  ? '!border-emerald-500/45 !bg-emerald-500/15 !text-emerald-200 hover:!bg-emerald-500/22'
                  : '!border-violet-400/50 !bg-violet-500/15 !text-violet-200 hover:!bg-violet-500/22'
              }`}
            >
              {gravityOn ? 'Gravity' : 'Zero-G'}
            </button>
            <button
              type="button"
              onClick={() => void giveFreeTime()}
              title="Give Soul 5 minutes of free time"
              aria-label="Give Soul free time"
              className={chipClass}
            >
              Free Time
            </button>
            <button
              type="button"
              onClick={() => (listeningMic ? void stopAll() : void startVoiceOrAssistant())}
              title="Voice command"
              aria-label="Voice command"
              className={`${iconBtnClass} ${listeningMic ? '!border-emerald-400/65 !bg-emerald-500/20 !text-emerald-200' : ''}`}
            >
              <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M12 3a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM5 11a7 7 0 0 0 14 0M12 18v3" />
              </svg>
            </button>
            <button
              type="submit"
              className={`inline-flex h-7 shrink-0 cursor-pointer items-center justify-center gap-1 rounded-lg border px-3 text-[11px] font-semibold transition-colors ${
                busy
                  ? 'border-rose-500/50 bg-rose-500/20 text-rose-200 hover:bg-rose-500/30'
                  : 'border-white bg-white text-[#09090c] hover:bg-zinc-200'
              }`}
            >
              {busy ? 'Stop' : inputValue.trim() ? (
                <>
                  <span>Run</span>
                  <svg viewBox="0 0 16 16" className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M13 3v5a2 2 0 0 1-2 2H4" />
                    <path d="M7 7L4 10l3 3" />
                  </svg>
                </>
              ) : 'Start'}
            </button>
            <button
              type="button"
              onClick={() => {
                setCollapsed(true);
                bridge?.focusInput(false);
              }}
              title="Minimize to top notch"
              aria-label="Minimize command bar"
              className={iconBtnClass}
            >
              <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
                <path d="M3.5 8h9" />
              </svg>
            </button>
          </form>

          {card && card.text && (
            <div data-hit="" role="status" className="flex w-[min(700px,calc(100vw-16px))] flex-col gap-2 rounded-2xl border border-white/[0.11] bg-[#101117]/95 px-3 py-2 text-xs leading-snug shadow-[0_12px_28px_rgba(0,0,0,0.75),inset_0_1px_0_rgba(255,255,255,0.07)] backdrop-blur-md">
              <div className="flex items-center gap-2">
                <span className={`inline-flex shrink-0 items-center gap-1.5 rounded-md border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.05em] ${badgeTone(card.badge)}`}>
                  {card.spin && (
                    <span className="h-2 w-2 animate-spin rounded-full border border-current border-t-transparent" aria-hidden="true" />
                  )}
                  {card.badge}
                </span>
                <div className="custom-scrollbar max-h-[120px] min-w-0 flex-1 select-text overflow-y-auto whitespace-pre-wrap break-words text-zinc-100">
                  {card.text}
                </div>
                {card.copy && (
                  <button
                    type="button"
                    title="Copy"
                    aria-label="Copy response"
                    onClick={() => void navigator.clipboard?.writeText(card.text)}
                    className={ghostIconBtn}
                  >
                    <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <rect x="5.5" y="5.5" width="7.5" height="7.5" rx="1.5" />
                      <path d="M10.5 5.5V4A1.5 1.5 0 0 0 9 2.5H4A1.5 1.5 0 0 0 2.5 4v5A1.5 1.5 0 0 0 4 10.5h1.5" />
                    </svg>
                  </button>
                )}
                <button
                  type="button"
                  title="Close"
                  aria-label="Dismiss"
                  onClick={() => setCard(null)}
                  className={ghostIconBtn}
                >
                  <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
                    <path d="M4.5 4.5l7 7M11.5 4.5l-7 7" />
                  </svg>
                </button>
              </div>
              {card.sources && card.sources.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 border-t border-white/[0.07] pt-1.5">
                  {card.sources.map((src) => (
                    <a
                      key={src.url}
                      href={src.url}
                      target="_blank"
                      rel="noreferrer"
                      className="max-w-[200px] truncate rounded-md border border-white/[0.09] bg-white/[0.04] px-2 py-0.5 text-[10px] text-sky-300 transition-colors hover:border-sky-400/40 hover:bg-sky-500/10 hover:text-sky-200"
                      title={src.url}
                    >
                      {src.title || src.url}
                    </a>
                  ))}
                </div>
              )}
              {card.actions && card.actions.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  {card.actions.map((a) => (
                    <button
                      key={a.label}
                      type="button"
                      onClick={a.onClick}
                      className={`${chipClass} ${a.primary ? '!border-white !bg-white !font-bold !text-[#09090c]' : ''}`}
                    >
                      {a.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
