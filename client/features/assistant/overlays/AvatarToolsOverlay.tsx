import React, { useEffect, useRef, useState } from 'react';
import { KEY_ROWS, formatKeyLabel, normalizeKeyIds } from '../avatarKeys';
import { type AvatarToolsState, getOverlayBridge } from './bridge';

const EMPTY_STATE: AvatarToolsState = {
  visible: false,
  x: 0,
  y: 0,
  action: '',
  active_tool: '',
  source: '',
  clicking: false,
  button: 'left',
  scroll_dy: 0,
  typing: false,
  last_key: '',
  key_events: [],
  seq: 0,
  mouse_seq: 0,
  key_seq: 0,
  pinned: false,
  typed_text: '',
};

const IDLE_RESET_MS = 6000;
const REPLAY_STEP_MS = 52;

/**
 * Soul's unified dark-obsidian Virtual Keyboard, Virtual Mouse card, and floating AI Pointer.
 * - Independent mouse/keyboard sequence tracking + FIFO keystroke replay queue so fast Win32
 *   typing animates every single key cleanly.
 * - Clearly distinguishes AI control (sky/rose/emerald/amber glow) vs User live input vs Standby.
 * - Shows a floating AI Mouse cursor with target beacon, click ripple, motion trail, and
 *   a live typing beacon right where the AI last clicked.
 */
export default function AvatarToolsOverlay() {
  const [state, setState] = useState<AvatarToolsState>(EMPTY_STATE);
  const [ringKey, setRingKey] = useState(0);
  const [litKeys, setLitKeys] = useState<Set<string>>(() => new Set());
  const [displayKey, setDisplayKey] = useState('');
  const [keyCount, setKeyCount] = useState(0);
  const [clickCount, setClickCount] = useState(0);
  const [wpm, setWpm] = useState(0);
  const [ticker, setTicker] = useState('');
  const [moveDir, setMoveDir] = useState({ dx: 0, dy: 0 });
  const [trail, setTrail] = useState<Array<{ x: number; y: number; id: number }>>([]);
  const [lastClickPos, setLastClickPos] = useState<{ x: number; y: number; at: number } | null>(null);
  const [aiTypingActive, setAiTypingActive] = useState(false);

  const lastMouseSeqRef = useRef(-1);
  const lastKeySeqRef = useRef(-1);
  const lastQueuedKeySeqRef = useRef(0);
  const lastPosRef = useRef<{ x: number; y: number } | null>(null);
  const trailIdRef = useRef(0);
  const timestampsRef = useRef<number[]>([]);
  const keyQueueRef = useRef<string[]>([]);
  const replayTimerRef = useRef<number | null>(null);
  const litClearTimerRef = useRef<number | null>(null);
  const idleResetTimerRef = useRef<number | null>(null);
  const moveClearTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const scheduleIdleReset = () => {
      if (idleResetTimerRef.current !== null) window.clearTimeout(idleResetTimerRef.current);
      idleResetTimerRef.current = window.setTimeout(() => {
        setTicker('');
        setDisplayKey('');
        setKeyCount(0);
        setWpm(0);
        setAiTypingActive(false);
        timestampsRef.current = [];
      }, IDLE_RESET_MS);
    };

    const emitKey = (rawKey: string, explicitText?: string, isAi = false) => {
      const parts = normalizeKeyIds(rawKey);
      setLitKeys(new Set(parts));
      setDisplayKey(formatKeyLabel(rawKey));
      setKeyCount((c) => c + 1);
      if (isAi) setAiTypingActive(true);

      const now = Date.now();
      timestampsRef.current = [...timestampsRef.current.filter((t) => now - t < 10_000), now];
      setWpm(Math.round((timestampsRef.current.length / 5) * 6));

      if (typeof explicitText === 'string' && explicitText.length > 0) {
        setTicker(explicitText.slice(-34));
      } else {
        const first = parts[0];
        if (first === 'backspace') setTicker((t) => t.slice(0, -1));
        else if (first === 'space') setTicker((t) => (t + ' ').slice(-34));
        else if (first === 'enter') setTicker((t) => (t + ' ↵ ').slice(-34));
        else if (first === 'tab') setTicker((t) => (t + ' ⇥ ').slice(-34));
        else if (first === 'numpad_decimal') setTicker((t) => (t + '.').slice(-34));
        else if (first && first.length === 1) setTicker((t) => (t + first).slice(-34));
        else if (rawKey.includes('+')) setTicker(rawKey.toUpperCase().slice(-24));
      }

      if (litClearTimerRef.current !== null) window.clearTimeout(litClearTimerRef.current);
      litClearTimerRef.current = window.setTimeout(() => setLitKeys(new Set()), 220);
      scheduleIdleReset();
    };

    const drainQueue = () => {
      if (replayTimerRef.current !== null) return;
      const step = () => {
        const nextKey = keyQueueRef.current.shift();
        if (!nextKey) {
          replayTimerRef.current = null;
          return;
        }
        emitKey(nextKey, undefined, true);
        replayTimerRef.current = window.setTimeout(step, REPLAY_STEP_MS);
      };
      step();
    };

    const bridge = getOverlayBridge();
    if (!bridge) return;
    return bridge.onTools((next) => {
      if (!next) return;
      setState(next);

      const mSeq = typeof next.mouse_seq === 'number' && next.mouse_seq > 0 ? next.mouse_seq : next.seq;
      const kSeq = typeof next.key_seq === 'number' && next.key_seq > 0 ? next.key_seq : next.seq;

      // Track live movement direction & AI cursor trail
      if (Number.isFinite(next.x) && Number.isFinite(next.y)) {
        const prev = lastPosRef.current;
        if (prev) {
          const dx = next.x - prev.x;
          const dy = next.y - prev.y;
          if (Math.hypot(dx, dy) > 2) {
            setMoveDir({ dx, dy });
            if (moveClearTimerRef.current !== null) window.clearTimeout(moveClearTimerRef.current);
            moveClearTimerRef.current = window.setTimeout(() => setMoveDir({ dx: 0, dy: 0 }), 320);
          }
        }
        lastPosRef.current = { x: next.x, y: next.y };
      }

      if (next.visible && Number.isFinite(next.x) && Number.isFinite(next.y)) {
        if (next.action === 'drag' || next.action === 'move') {
          trailIdRef.current += 1;
          const id = trailIdRef.current;
          setTrail((prev) => [...prev.slice(-8), { x: next.x, y: next.y, id }]);
        }
      } else {
        setTrail([]);
      }

      // Independent mouse action trigger (click, double-click, right-click, drag, scroll)
      const isClickAction =
        next.clicking
        || (next.visible && (next.action === 'click' || next.action === 'double_click' || next.action === 'right_click' || next.action === 'drag'));
      if (isClickAction && mSeq !== lastMouseSeqRef.current) {
        lastMouseSeqRef.current = mSeq;
        setRingKey((k) => k + 1);
        setClickCount((c) => c + 1);
        setLastClickPos({ x: next.x, y: next.y, at: Date.now() });
      }

      // Independent keyboard trigger: prefer FIFO replay queue for fast AI typing
      const incomingEvents = Array.isArray(next.key_events) ? next.key_events : [];
      if (incomingEvents.length > 0) {
        const fresh = incomingEvents.filter((ev) => ev && ev.seq > lastQueuedKeySeqRef.current && ev.key);
        if (fresh.length > 0) {
          lastQueuedKeySeqRef.current = fresh[fresh.length - 1].seq;
          for (const ev of fresh) keyQueueRef.current.push(ev.key);
          drainQueue();
        }
      } else if (next.last_key && (next.typing || kSeq !== lastKeySeqRef.current)) {
        if (kSeq !== lastKeySeqRef.current) {
          lastKeySeqRef.current = kSeq;
          emitKey(next.last_key, next.typed_text, next.source === 'ai');
        }
      } else if (!next.typing && !next.last_key && keyQueueRef.current.length === 0) {
        setLitKeys(new Set());
      }
    });
  }, []);

  useEffect(() => () => {
    if (replayTimerRef.current !== null) window.clearTimeout(replayTimerRef.current);
    if (litClearTimerRef.current !== null) window.clearTimeout(litClearTimerRef.current);
    if (idleResetTimerRef.current !== null) window.clearTimeout(idleResetTimerRef.current);
    if (moveClearTimerRef.current !== null) window.clearTimeout(moveClearTimerRef.current);
  }, []);

  const isAiSource = state.source === 'ai';
  const kbLit = litKeys.size > 0;
  const kbActive = state.typing || aiTypingActive || kbLit || (state.active_tool === 'keyboard' && Boolean(state.last_key));
  const mouseActive = state.visible || state.active_tool === 'mouse';
  const showKeyboard = kbActive || Boolean(state.pinned);
  const showMouse = mouseActive || Boolean(state.pinned);

  const isRight = state.button === 'right' || state.action === 'right_click';
  const isDouble = state.action === 'double_click';
  const isMiddle = state.button === 'middle';
  const isScroll = state.action === 'scroll';
  const isDrag = state.action === 'drag';
  const scrollUp = isScroll && (state.scroll_dy ?? 0) > 0;
  const scrollDown = isScroll && (state.scroll_dy ?? 0) < 0;

  const kbFocused = kbActive || (!mouseActive && kbLit);
  const mouseFocused = mouseActive && !kbFocused;

  const mouseAccent =
    isRight ? { border: 'border-rose-400/55', dot: 'bg-rose-400 shadow-[0_0_8px_#fb7185]', text: 'text-rose-200', ring: 'border-rose-400/80 bg-rose-400/15' }
      : isScroll ? { border: 'border-emerald-400/55', dot: 'bg-emerald-400 shadow-[0_0_8px_#34d399]', text: 'text-emerald-200', ring: 'border-emerald-400/80 bg-emerald-400/15' }
        : isDrag ? { border: 'border-amber-400/55', dot: 'bg-amber-400 shadow-[0_0_8px_#fbbf24]', text: 'text-amber-200', ring: 'border-amber-400/80 bg-amber-400/15' }
          : isDouble ? { border: 'border-violet-400/55', dot: 'bg-violet-400 shadow-[0_0_8px_#a78bfa]', text: 'text-violet-200', ring: 'border-violet-400/80 bg-violet-400/15' }
            : mouseActive ? { border: 'border-sky-400/55', dot: 'bg-sky-400 shadow-[0_0_8px_#38bdf8]', text: 'text-sky-200', ring: 'border-sky-400/80 bg-sky-400/15' }
              : state.pinned ? { border: 'border-white/[0.12]', dot: 'bg-emerald-400/80', text: 'text-zinc-200', ring: 'border-white/40 bg-white/10' }
                : { border: 'border-white/[0.1]', dot: 'bg-zinc-600', text: 'text-zinc-400', ring: 'border-white/30 bg-white/10' };

  const mouseLabel =
    scrollUp ? 'Scroll ↑'
      : scrollDown ? 'Scroll ↓'
        : isScroll ? 'Scrolling'
          : state.clicking ? (isRight ? 'Right-click' : isDouble ? 'Double-click' : 'AI Click')
            : isDrag ? 'AI Drag'
              : state.visible ? (isRight ? 'Right-click' : isDouble ? 'Double-click' : state.action === 'click' ? 'AI Click' : 'AI Move')
                : state.pinned ? 'Live Cursor'
                  : 'Standby';

  const kbStatusText =
    (isAiSource && kbActive) || aiTypingActive
      ? (state.action === 'key' ? 'AI KEY' : 'AI TYPING')
      : kbLit
        ? 'LIVE'
        : state.pinned
          ? 'STANDBY'
          : 'IDLE';

  const kbAccentBorder =
    (isAiSource && kbActive) || aiTypingActive
      ? 'border-sky-400/55'
      : kbLit
        ? 'border-emerald-400/40'
        : 'border-white/[0.12]';

  const keyBadge = displayKey || (state.last_key ? formatKeyLabel(state.last_key) : 'READY');
  const showTypingBeacon =
    ((isAiSource && kbActive) || aiTypingActive)
    && lastClickPos !== null
    && Date.now() - lastClickPos.at < 4500
    && !state.visible;

  // Compute subtle directional indicator for Mouse card
  const dirArrow =
    Math.hypot(moveDir.dx, moveDir.dy) < 3
      ? ''
      : Math.abs(moveDir.dx) > Math.abs(moveDir.dy)
        ? (moveDir.dx > 0 ? '→' : '←')
        : (moveDir.dy > 0 ? '↓' : '↑');

  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 overflow-hidden select-none">
      <style>{`
        @keyframes soulToolRingPop {
          0% { opacity: 0.95; transform: scale(0.32); }
          100% { opacity: 0; transform: scale(2.05); }
        }
        @keyframes soulToolWheelUp {
          from { transform: translateY(2px); }
          to { transform: translateY(-2.4px); }
        }
        @keyframes soulToolWheelDown {
          from { transform: translateY(-2px); }
          to { transform: translateY(2.4px); }
        }
        @media (prefers-reduced-motion: reduce) {
          .soul-tool-anim { animation: none !important; transition: none !important; }
        }
      `}</style>

      {/* Motion trail dots for AI mouse */}
      {state.visible && trail.map((pt, idx) => {
        const ratio = (idx + 1) / trail.length;
        return (
          <span
            key={pt.id}
            className="fixed left-0 top-0 -translate-x-1/2 -translate-y-1/2 rounded-full bg-sky-400"
            style={{
              width: `${Math.round(3 + ratio * 5)}px`,
              height: `${Math.round(3 + ratio * 5)}px`,
              transform: `translate3d(${Math.round(pt.x)}px, ${Math.round(pt.y)}px, 0)`,
              opacity: ratio * 0.55,
            }}
          />
        );
      })}

      {/* Live AI typing indicator right where Soul last clicked */}
      {showTypingBeacon && lastClickPos && (
        <div
          className="fixed left-0 top-0 z-10 flex items-center gap-1.5 rounded-lg border border-sky-400/55 bg-[#101117]/95 px-2 py-1 text-[10px] font-semibold text-sky-200 shadow-[0_8px_22px_rgba(0,0,0,0.85)] backdrop-blur-md"
          style={{
            transform: `translate3d(${Math.round(lastClickPos.x + 12)}px, ${Math.round(lastClickPos.y + 12)}px, 0)`,
          }}
        >
          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-sky-400" />
          <span className="font-mono uppercase">{keyBadge}</span>
        </div>
      )}

      {/* Soul's Floating AI Mouse Pointer */}
      <div
        className="soul-tool-anim fixed left-0 top-0 z-10 flex items-start gap-1.5 will-change-transform"
        style={{
          opacity: state.visible ? 1 : 0,
          transform: `translate3d(${Math.round(state.x)}px, ${Math.round(state.y)}px, 0)`,
          transition: 'transform 0.085s linear, opacity 0.18s ease',
        }}
      >
        <div className="relative h-7 w-6">
          {/* Active desktop target beacon ring */}
          {state.visible && (
            <span
              className={`soul-tool-anim pointer-events-none absolute -left-3.5 -top-3.5 h-8 w-8 rounded-full border ${mouseAccent.ring}`}
              style={{ animation: 'soulToolRingPop 1.15s ease-out infinite' }}
            />
          )}
          {/* Double click/press impact ripple */}
          {ringKey > 0 && (
            <>
              <span
                key={`r1-${ringKey}`}
                className={`soul-tool-anim pointer-events-none absolute -left-4 -top-4 h-9 w-9 rounded-full border-2 ${mouseAccent.ring}`}
                style={{ animation: 'soulToolRingPop 0.36s ease-out forwards' }}
              />
              <span
                key={`r2-${ringKey}`}
                className={`soul-tool-anim pointer-events-none absolute -left-6 -top-6 h-[52px] w-[52px] rounded-full border ${mouseAccent.ring}`}
                style={{ animation: 'soulToolRingPop 0.56s ease-out forwards' }}
              />
            </>
          )}
          <svg viewBox="0 0 24 28" width="24" height="28" className="drop-shadow-[0_3px_8px_rgba(0,0,0,0.92)]">
            <path
              d="M2.5 2.5 L2.5 22 L7.8 16.8 L12.2 25.2 L15.4 23.6 L11.1 15.2 L18.8 15.2 Z"
              fill="#101117"
              stroke={isRight ? '#fda4af' : isScroll ? '#6ee7b7' : isDrag ? '#fcd34d' : isDouble ? '#c4b5fd' : '#7dd3fc'}
              strokeWidth="1.9"
              strokeLinejoin="round"
            />
          </svg>
        </div>
        <div className={`mt-4 flex items-center gap-1.5 rounded-xl border bg-[#101117]/95 py-1 pl-2 pr-2.5 text-[10px] font-semibold tracking-wide text-zinc-100 shadow-[0_8px_22px_rgba(0,0,0,0.85)] backdrop-blur-md ${mouseAccent.border}`}>
          <span className={`h-1.5 w-1.5 rounded-full ${mouseAccent.dot}`} />
          <span className={mouseAccent.text}>{mouseLabel}</span>
          <span className="font-mono text-[9.5px] text-zinc-400">
            {Math.round(Math.max(0, state.x))},{Math.round(Math.max(0, state.y))}
          </span>
        </div>
      </div>

      {/* Bottom Unified Dock: Matched-height Virtual Keyboard + Mouse Status Card */}
      <div
        className="soul-tool-anim fixed bottom-7 left-1/2 z-[9] flex max-w-[calc(100vw-24px)] items-stretch gap-2.5"
        style={{
          opacity: showKeyboard || showMouse ? 1 : 0,
          transform: showKeyboard || showMouse ? 'translate(-50%, 0) scale(1)' : 'translate(-50%, 16px) scale(0.97)',
          transition: 'opacity 0.2s ease, transform 0.22s cubic-bezier(0.22, 1, 0.36, 1)',
        }}
      >
        {/* Full Dark-Obsidian Virtual Keyboard */}
        <div
          className={`w-[604px] max-w-[calc(100vw-166px)] rounded-2xl border bg-[#101117]/95 px-3 pb-3 pt-2.5 shadow-[0_14px_34px_rgba(0,0,0,0.82),inset_0_1px_0_rgba(255,255,255,0.08)] backdrop-blur-md transition-all duration-200 ${kbAccentBorder} ${
            mouseFocused ? 'opacity-70' : 'opacity-100'
          }`}
          style={{ display: showKeyboard ? 'block' : 'none' }}
        >
          <div className="mb-2 flex items-center justify-between gap-2 px-0.5">
            <div className="flex min-w-0 items-center gap-2">
              <span
                className={`h-2 w-2 shrink-0 rounded-full ${
                  (isAiSource && kbActive) || aiTypingActive
                    ? 'bg-sky-400 shadow-[0_0_8px_#38bdf8]'
                    : kbLit
                      ? 'bg-emerald-400 shadow-[0_0_8px_#34d399]'
                      : 'bg-zinc-600'
                }`}
              />
              <span className="text-[11px] font-semibold tracking-wide text-zinc-100">Soul Keyboard</span>
              <span
                className={`rounded-md border px-1.5 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-wider ${
                  (isAiSource && kbActive) || aiTypingActive
                    ? 'border-sky-400/40 bg-sky-500/15 text-sky-200'
                    : kbLit
                      ? 'border-emerald-400/35 bg-emerald-500/15 text-emerald-200'
                      : 'border-white/[0.08] bg-white/[0.04] text-zinc-400'
                }`}
              >
                {kbStatusText}
              </span>
              {keyCount > 0 && (
                <span className="hidden font-mono text-[10px] tabular-nums text-zinc-500 sm:inline">
                  {keyCount} keys · {wpm} WPM
                </span>
              )}
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              {ticker && (
                <span className="max-w-[180px] truncate rounded-md border border-white/[0.08] bg-[#08090c] px-2 py-0.5 font-mono text-[10px] text-zinc-200">
                  {ticker}
                </span>
              )}
              <span
                className={`min-h-[18px] rounded-md border px-2 py-0.5 font-mono text-[10px] font-bold uppercase ${
                  kbLit
                    ? 'border-sky-300/60 bg-sky-500/20 text-sky-100'
                    : 'border-white/[0.1] bg-[#08090c] text-zinc-400'
                }`}
              >
                {keyBadge}
              </span>
            </div>
          </div>

          <div className="flex flex-col gap-1">
            {KEY_ROWS.map((row, rowIdx) => (
              <div key={rowIdx} className="flex justify-center gap-1">
                {row.map((k) => {
                  const hit = litKeys.has(k.id) || (k.id === 'shift_r' && litKeys.has('shift'));
                  return (
                    <span
                      key={k.id}
                      className={`inline-flex h-[24px] min-w-[30px] items-center justify-center rounded-[6px] border px-1.5 font-mono text-[9.5px] font-semibold uppercase transition-all duration-75 ${k.cls ?? ''} ${
                        hit
                          ? 'translate-y-[1.5px] border-sky-200 bg-white text-[#09090c] shadow-[0_0_12px_rgba(125,211,252,0.7)]'
                          : 'border-white/[0.08] bg-[#181922] text-zinc-300 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]'
                      }`}
                    >
                      {k.label}
                    </span>
                  );
                })}
              </div>
            ))}
          </div>
        </div>

        {/* Matched-Height Hardware Mouse Status Card */}
        <div
          className={`flex w-[138px] shrink-0 flex-col items-center justify-between gap-2 rounded-2xl border bg-[#101117]/95 px-3 pb-3 pt-2.5 shadow-[0_14px_34px_rgba(0,0,0,0.82),inset_0_1px_0_rgba(255,255,255,0.08)] backdrop-blur-md transition-all duration-200 ${mouseAccent.border} ${
            kbFocused && !mouseActive ? 'opacity-70' : 'opacity-100'
          }`}
          style={{ display: showMouse ? 'flex' : 'none' }}
        >
          <div className="flex w-full items-center justify-between">
            <span className="text-[11px] font-semibold tracking-wide text-zinc-100">Mouse</span>
            <span className={`h-2 w-2 rounded-full ${mouseAccent.dot}`} />
          </div>

          <div className="relative flex flex-1 items-center justify-center">
            {dirArrow && (
              <span className="absolute -top-1 rounded-md border border-white/[0.1] bg-[#08090c] px-1.5 py-0.5 font-mono text-[10px] font-bold text-sky-300">
                {dirArrow}
              </span>
            )}
            <svg viewBox="0 0 60 88" className="h-[88px] w-[62px]">
              <rect x="4" y="4" width="52" height="80" rx="26" fill="#08090c" stroke={mouseActive ? 'rgba(125,211,252,0.5)' : 'rgba(255,255,255,0.22)'} strokeWidth="2.2" />
              <path
                d="M 30 6 H 29 C 16 6 7 16 7 30 V 39 H 29 V 6 Z"
                fill={(state.clicking || state.action === 'click' || isDouble) && !isRight && !isMiddle ? (isDouble ? '#c4b5fd' : '#7dd3fc') : isDrag ? '#fcd34d' : '#1b1d26'}
              />
              <path
                d="M 31 6 H 32 C 44 6 53 16 53 30 V 39 H 31 V 6 Z"
                fill={(state.clicking || isRight) && isRight ? '#fda4af' : '#1b1d26'}
              />
              <line x1="7" y1="39.5" x2="53" y2="39.5" stroke="rgba(255,255,255,0.14)" strokeWidth="1.2" />
              <rect
                x="26.5"
                y="15"
                width="7"
                height="18"
                rx="3.5"
                fill={isScroll || isMiddle ? '#6ee7b7' : '#52525b'}
                className="soul-tool-anim"
                style={
                  scrollUp
                    ? { animation: 'soulToolWheelUp 0.35s ease-in-out infinite alternate' }
                    : isScroll
                      ? { animation: 'soulToolWheelDown 0.35s ease-in-out infinite alternate' }
                      : undefined
                }
              />
              <circle
                cx="30"
                cy="60"
                r="4"
                fill={isRight ? '#fb7185' : isScroll ? '#34d399' : isDrag ? '#fbbf24' : mouseActive ? '#38bdf8' : state.pinned ? '#34d399' : '#3f3f46'}
              />
            </svg>
          </div>

          <div className="flex w-full flex-col items-center gap-1">
            <span className={`w-full truncate rounded-md border bg-[#08090c] px-2 py-0.5 text-center font-mono text-[9.5px] font-semibold ${mouseAccent.border} ${mouseAccent.text}`}>
              {mouseLabel}
            </span>
            <span className="font-mono text-[9.5px] tabular-nums text-zinc-400">
              {Math.round(Math.max(0, state.x))}, {Math.round(Math.max(0, state.y))}
              {clickCount > 0 ? ` · ${clickCount}c` : ''}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
