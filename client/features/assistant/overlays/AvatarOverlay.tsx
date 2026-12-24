import React, { useCallback, useEffect, useRef, useState } from 'react';
import { DEMO_TYPING_PHRASES } from '../avatarKeys';
import { avatarMusic } from '../avatarMusic';
import { type AvatarState, SoulBotAvatar } from '../AvatarStage';
import { BOT_SIZE, FullBodyPhysics } from './avatarPhysics';
import { type AvatarToolsState, getOverlayBridge } from './bridge';

const STAGE_FACE: Record<string, AvatarState> = {
  off: 'idle',
  listening: 'listening',
  thinking: 'thinking',
  acting: 'acting',
  waiting: 'confirm',
  speaking: 'success',
  done: 'success',
  error: 'error',
};

const STAGE_ROLE: Record<string, string> = {
  listening: 'Listening',
  thinking: 'Thinking',
  acting: 'Working',
  waiting: 'Confirm',
  speaking: 'Soul',
  done: 'Done',
  error: 'Error',
};

const STAGE_COLOR: Record<string, string> = {
  listening: '#6ee7b7',
  thinking: '#c4b5fd',
  acting: '#7dd3fc',
  waiting: '#fde047',
  speaking: '#86efac',
  done: '#86efac',
  error: '#fda4af',
  idle: '#e4e4e7',
};

interface LiveResponse {
  stage?: string;
  role?: string;
  text?: string;
  question?: string;
  ask_id?: string;
  kind?: string;
  work?: { n?: number; action?: string } | null;
  avatar?: Partial<AvatarToolsState> | null;
  brain?: { n?: number; act?: string; mood?: string; say?: string } | null;
}

/**
 * Floating Windows Desktop AI Avatar with full articulated body, arms, hands, legs,
 * real gravity (toggleable zero-G), music/song playback with beat-reactive dancing,
 * keyboard & mouse action visualization, and hover mini-controls.
 */
export default function AvatarOverlay() {
  const bridge = getOverlayBridge();
  const physicsRef = useRef(new FullBodyPhysics());

  const [mood, setMood] = useState<AvatarState>('idle');
  const [pose, setPose] = useState(physicsRef.current.pose);
  const [facing, setFacing] = useState<1 | -1>(1);
  const [dragging, setDragging] = useState(false);
  const [emerging, setEmerging] = useState(false);
  const [activeWork, setActiveWork] = useState(false);
  const [gravityOn, setGravityOn] = useState(true);
  const [musicPlaying, setMusicPlaying] = useState(false);
  const [dancing, setDancing] = useState(false);
  const [beatEnergy, setBeatEnergy] = useState(0);
  const [typingKey, setTypingKey] = useState('');
  const [caption, setCaption] = useState<{ role: string; color: string; text: string } | null>(null);
  const [askId, setAskId] = useState<string | null>(null);
  const [shiftX, setShiftX] = useState(0);

  const askIdRef = useRef<string | null>(null);
  const faceRef = useRef<AvatarState>('idle');
  const liveRef = useRef<LiveResponse>({ stage: 'off' });
  const answeredRef = useRef('');
  const solidRef = useRef(false);
  const flyingRef = useRef(false);
  const bornRef = useRef(false);
  const toolsPinnedRef = useRef(false);
  const liveCursorRef = useRef({ x: 0, y: 0 });
  const lastBackendToolsRef = useRef<Partial<AvatarToolsState> | null>(null);
  const dragRef = useRef({ active: false, moved: false, startX: 0, startY: 0 });
  const clickTimerRef = useRef<number | null>(null);
  const hideTimerRef = useRef<number | null>(null);
  const demoTypeRef = useRef<number | null>(null);
  const demoMouseRef = useRef<number | null>(null);
  const workSeenRef = useRef(0);
  const workActionRef = useRef('');
  const brainSeenRef = useRef<number | null>(null);
  const startingRef = useRef(false);
  const captionRef = useRef<HTMLDivElement>(null);

  askIdRef.current = askId;

  const pushTools = useCallback((patch?: Partial<AvatarToolsState> | null) => {
    const base = patch ?? lastBackendToolsRef.current ?? {};
    const useAiCursor = Boolean(base.visible);
    const curX = useAiCursor && typeof base.x === 'number' ? base.x : liveCursorRef.current.x;
    const curY = useAiCursor && typeof base.y === 'number' ? base.y : liveCursorRef.current.y;
    bridge?.tools({
      visible: useAiCursor,
      x: curX,
      y: curY,
      action: base.action || '',
      active_tool: base.active_tool || (base.typing ? 'keyboard' : useAiCursor ? 'mouse' : ''),
      source: base.source || (base.typing || useAiCursor ? 'ai' : 'user'),
      clicking: Boolean(base.clicking),
      button: base.button || 'left',
      scroll_dy: base.scroll_dy ?? 0,
      typing: Boolean(base.typing),
      last_key: base.last_key || '',
      key_events: base.key_events || [],
      seq: base.seq ?? 0,
      mouse_seq: base.mouse_seq ?? 0,
      key_seq: base.key_seq ?? 0,
      pinned: toolsPinnedRef.current,
      typed_text: base.typed_text || '',
    });
  }, [bridge]);

  const showCaption = useCallback((role: string, color: string, text: string, holdMs = 0) => {
    if (hideTimerRef.current !== null) {
      window.clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
    setCaption({ role, color, text });
    window.setTimeout(() => {
      if (captionRef.current) captionRef.current.scrollTop = captionRef.current.scrollHeight;
    }, 10);
    if (holdMs > 0) {
      hideTimerRef.current = window.setTimeout(() => {
        setCaption(null);
        if ((liveRef.current.stage || 'off') === 'off') {
          faceRef.current = 'idle';
          setMood('idle');
        }
      }, holdMs);
    }
  }, []);

  const callApi = useCallback(async <T = Record<string, unknown>>(path: string, body?: unknown) => {
    if (!bridge) throw new Error('Overlay bridge unavailable.');
    const res = await bridge.api<T>(path, body);
    if (!res.ok) throw new Error(res.error || 'Request failed.');
    return res.data as T;
  }, [bridge]);

  const triggerEmerge = useCallback(() => {
    setEmerging(true);
    window.setTimeout(() => setEmerging(false), 380);
    physicsRef.current.emerge();
  }, []);

  const runDemoTyping = useCallback(() => {
    if (demoTypeRef.current !== null) {
      window.clearTimeout(demoTypeRef.current);
      demoTypeRef.current = null;
    }
    const phrase = DEMO_TYPING_PHRASES[Math.floor(Math.random() * DEMO_TYPING_PHRASES.length)];
    let i = 0;
    let typed = '';
    showCaption('Soul', '#7dd3fc', 'Typing on virtual keyboard…', 3200);
    const step = () => {
      if (i >= phrase.length) {
        setTypingKey('');
        pushTools({ typing: false, last_key: '', typed_text: typed });
        return;
      }
      const ch = phrase[i];
      i += 1;
      typed += ch;
      const key = ch === ' ' ? 'space' : ch;
      setTypingKey(key);
      physicsRef.current.triggerTyping(key);
      pushTools({ typing: true, active_tool: 'keyboard', source: 'ai', last_key: key, seq: i + 1000, key_seq: i + 1000, typed_text: typed });
      demoTypeRef.current = window.setTimeout(step, 85);
    };
    step();
  }, [pushTools, showCaption]);

  const runDemoMouse = useCallback(() => {
    if (demoMouseRef.current !== null) {
      window.clearInterval(demoMouseRef.current);
      demoMouseRef.current = null;
    }
    const cx = physicsRef.current.x + BOT_SIZE.width / 2;
    const cy = physicsRef.current.y + BOT_SIZE.height / 2;
    let tick = 0;
    showCaption('Soul', '#7dd3fc', 'Demonstrating AI mouse control…', 3600);
    demoMouseRef.current = window.setInterval(() => {
      tick += 1;
      const ang = tick * 0.35;
      const x = Math.max(40, cx + Math.cos(ang) * 180);
      const y = Math.max(40, cy - 80 + Math.sin(ang) * 110);
      const clicking = tick % 8 === 0;
      physicsRef.current.avatarCursor = { x, y };
      physicsRef.current.work(clicking ? 'click' : 'move');
      pushTools({
        visible: true,
        x,
        y,
        action: clicking ? 'click' : 'move',
        active_tool: 'mouse',
        source: 'ai',
        clicking,
        button: tick % 16 === 0 ? 'right' : 'left',
        seq: 2000 + tick,
        mouse_seq: 2000 + tick,
      });
      if (tick >= 24) {
        if (demoMouseRef.current !== null) window.clearInterval(demoMouseRef.current);
        demoMouseRef.current = null;
        physicsRef.current.work(null);
        pushTools({ visible: false, clicking: false, action: '' });
      }
    }, 110);
  }, [pushTools, showCaption]);

  const toggleMusic = useCallback(() => {
    avatarMusic.toggle();
    const snap = avatarMusic.snapshot();
    showCaption('Music', snap.track.accent, snap.playing ? `Playing: ${snap.track.title} (${snap.track.bpm} BPM)` : 'Music paused', 2600);
  }, [showCaption]);

  const toggleDance = useCallback(() => {
    const next = !physicsRef.current.danceLocked;
    physicsRef.current.setDanceLocked(next);
    setDancing(next);
    showCaption('Soul', '#f9a8d4', next ? 'Dance mode ON!' : 'Dance mode stopped', 2000);
  }, [showCaption]);

  const toggleGravity = useCallback(() => {
    const next = !physicsRef.current.gravityEnabled;
    physicsRef.current.setGravity(next);
    setGravityOn(next);
    showCaption('Physics', next ? '#6ee7b7' : '#c4b5fd', next ? 'Gravity ON — dropping down!' : 'Zero-G ON — floating!', 2200);
  }, [showCaption]);

  const toggleToolsPin = useCallback(() => {
    const next = !toolsPinnedRef.current;
    toolsPinnedRef.current = next;
    if (next) {
      pushTools({
        visible: false,
        x: liveCursorRef.current.x,
        y: liveCursorRef.current.y,
        action: 'move',
        typing: false,
        last_key: '',
      });
      showCaption('KB & Mouse', '#7dd3fc', 'Keyboard & Mouse ON (tracking live cursor)', 2400);
    } else {
      pushTools(null);
      showCaption('KB & Mouse', '#94a3b8', 'Keyboard & Mouse auto-hide', 2000);
    }
  }, [pushTools, showCaption]);

  const startAssistant = async () => {
    if (startingRef.current) return;
    startingRef.current = true;
    try {
      await callApi('/assistant/control', { enabled: true }).catch(() => {});
      await callApi('/assistant/agent/reset', {}).catch(() => {});
      physicsRef.current.activate();
      bridge?.glow('listening', 'move');
      bridge?.focusTopbar();
      faceRef.current = 'listening';
      setMood('listening');
      showCaption('Soul', STAGE_COLOR.listening, 'Windows control is ON · Type in the top bar or speak', 3200);
      window.setTimeout(() => {
        if ((liveRef.current.stage || 'off') === 'off') bridge?.glow('off', '');
      }, 3200);
    } catch (err) {
      faceRef.current = 'error';
      setMood('error');
      showCaption('Error', STAGE_COLOR.error, (err as Error).message, 5000);
    } finally {
      startingRef.current = false;
    }
  };

  const stopAssistant = () => {
    void callApi('/assistant/live/command', { kind: 'stop' }).catch((err) => {
      faceRef.current = 'error';
      setMood('error');
      showCaption('Error', STAGE_COLOR.error, (err as Error).message, 5000);
    });
  };

  const answerConfirm = (value: 'yes' | 'no') => {
    const id = liveRef.current.ask_id;
    if (!id) return;
    answeredRef.current = id;
    setAskId(null);
    void callApi('/assistant/live/command', { kind: 'answer', ask_id: id, value }).catch(() => {});
  };

  const updateSolid = (x: number, y: number) => {
    const waiting = Boolean(askIdRef.current);
    const hit = (document.elementFromPoint(x, y) as Element | null)?.closest('[data-avatar-solid]');
    const over = dragRef.current.active || ((physicsRef.current.mode !== 'fly' || waiting) && Boolean(hit));
    if (over !== solidRef.current) {
      solidRef.current = over;
      bridge?.solid(over);
    }
  };

  // Sync music engine with floating desktop avatar
  useEffect(() => {
    const unsub = avatarMusic.subscribe((snap) => {
      setMusicPlaying(snap.playing);
      setBeatEnergy(snap.beat);
      physicsRef.current.setMusic(snap.playing, snap.track.bpm, snap.beat);
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    if (!bridge) {
      // Standalone browser preview fallback
      const p = physicsRef.current;
      p.setWorld({ x: 0, y: 0, width: window.innerWidth, height: window.innerHeight }, null, false);
      p.x = (window.innerWidth - BOT_SIZE.width) / 2;
      p.y = 24;
      p.enter('fall');
      let raf = 0;
      let before = performance.now();
      const step = (now: number) => {
        p.tick(Math.min(0.08, (now - before) / 1000));
        before = now;
        setPose(p.pose);
        setFacing(p.facing);
        setMood(p.getMood(faceRef.current));
        raf = window.requestAnimationFrame(step);
      };
      raf = window.requestAnimationFrame(step);
      return () => window.cancelAnimationFrame(raf);
    }

    const calmMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const physics = physicsRef.current;

    const unWorld = bridge.onWorld(({ area, robot, cursor, away, stayPut, emerged }) => {
      if (!bornRef.current) {
        bornRef.current = true;
        physics.x = robot.x;
        physics.y = robot.y;
        physics.setWorld(area, cursor, away);
        if (emerged) {
          triggerEmerge();
          showCaption('Soul', STAGE_COLOR.idle, 'Ready on your Windows desktop!', 2600);
        } else {
          physics.enter('fall');
        }
      }
      physics.still = stayPut || calmMotion.matches;
      physics.setWorld(area, cursor, away && brainSeenRef.current === null);
      liveCursorRef.current = cursor;
      if (toolsPinnedRef.current && demoMouseRef.current === null && !lastBackendToolsRef.current?.visible) {
        pushTools({
          visible: false,
          x: cursor.x,
          y: cursor.y,
          action: lastBackendToolsRef.current?.action || '',
          active_tool: lastBackendToolsRef.current?.active_tool || '',
          source: lastBackendToolsRef.current?.source || 'user',
          clicking: Boolean(lastBackendToolsRef.current?.clicking),
          button: lastBackendToolsRef.current?.button || 'left',
          scroll_dy: lastBackendToolsRef.current?.scroll_dy ?? 0,
          typing: Boolean(lastBackendToolsRef.current?.typing),
          last_key: lastBackendToolsRef.current?.last_key || '',
          key_events: lastBackendToolsRef.current?.key_events || [],
          seq: lastBackendToolsRef.current?.seq ?? 0,
          mouse_seq: lastBackendToolsRef.current?.mouse_seq ?? 0,
          key_seq: lastBackendToolsRef.current?.key_seq ?? 0,
        });
      }
      const middle = physics.x + BOT_SIZE.width / 2;
      const shift = Math.max(0, area.x + 156 - middle) - Math.max(0, middle + 156 - area.x - area.width);
      setShiftX(Math.round(shift));
      updateSolid(
        cursor.x - Math.round(physics.x) + (window.innerWidth - BOT_SIZE.width) / 2,
        cursor.y - Math.round(physics.y) + window.innerHeight - BOT_SIZE.height
      );
    });

    const unAct = bridge.onAct((name) => {
      if (name === 'assistant') void ((liveRef.current.stage || 'off') === 'off' ? startAssistant() : stopAssistant());
      else if (name === 'emerge') triggerEmerge();
      else if (name === 'activate') physics.activate();
      else if (name === 'gravity') toggleGravity();
      else if (name === 'drop') {
        physics.dropFromTop();
        setGravityOn(true);
      } else if (name === 'song-toggle') toggleMusic();
      else if (name === 'dance') toggleDance();
      else if (name === 'song-next') {
        avatarMusic.next();
        const snap = avatarMusic.snapshot();
        showCaption('Music', snap.track.accent, `Track: ${snap.track.title}`, 2400);
      } else if (name === 'tools-pin') toggleToolsPin();
      else if (name === 'demo-type') runDemoTyping();
      else if (name === 'demo-mouse') runDemoMouse();
      else if ((liveRef.current.stage || 'off') === 'off') physics.act(name);
    });

    const onMouseMove = (e: MouseEvent) => updateSolid(e.clientX, e.clientY);
    const onMouseLeave = () => {
      if (!dragRef.current.active && solidRef.current) {
        solidRef.current = false;
        bridge.solid(false);
      }
    };
    const onPointerMoveWin = (e: PointerEvent) => {
      if (e.buttons === 0 && dragRef.current.active) {
        dragRef.current.active = false;
        setDragging(false);
        if (dragRef.current.moved) physics.release();
      }
    };
    window.addEventListener('mousemove', onMouseMove);
    document.addEventListener('mouseleave', onMouseLeave);
    window.addEventListener('pointermove', onPointerMoveWin, true);

    let sentX: number | null = null;
    let sentY: number | null = null;
    let saved = true;
    let lastMood: AvatarState = 'idle';
    let lastFacing: 1 | -1 = 1;
    let before = performance.now();
    let frameTimer = 0;

    const tickFrame = () => {
      const now = performance.now();
      const dt = Math.min(0.1, (now - before) / 1000);
      before = now;
      if (bornRef.current) {
        physics.attention = solidRef.current || Boolean(askIdRef.current);
        physics.busy = (liveRef.current.stage || 'off') === 'off' ? null : liveRef.current.stage || null;
        physics.tick(dt);

        if ((physics.mode === 'fly') !== flyingRef.current) {
          flyingRef.current = !flyingRef.current;
          bridge.flying(flyingRef.current);
        }

        const x = Math.round(physics.x);
        const y = Math.round(physics.y);
        if (x !== sentX || y !== sentY) {
          bridge.moveTo((sentX = x), (sentY = y));
          saved = false;
        } else if (!saved && !physics.moving) {
          saved = true;
          bridge.drop();
        }

        setPose(physics.pose);
        if (physics.facing !== lastFacing) {
          lastFacing = physics.facing;
          setFacing(physics.facing);
        }

        const nextMood = physics.getMood(faceRef.current);
        if (nextMood !== lastMood) {
          lastMood = nextMood;
          setMood(nextMood);
        }
      }
      frameTimer = window.setTimeout(tickFrame, physics.frameDelay);
    };

    let pollAlive = true;
    let pollTimer = 0;
    const pollLive = async () => {
      try {
        const data = await callApi<LiveResponse>('/assistant/live?robot=1');
        if (!pollAlive) return;
        const { work, avatar, brain, ...stage } = data;
        const aiPointerOn = Boolean(avatar?.visible);
        const aiTypingOn = Boolean(avatar?.typing || avatar?.active_tool === 'keyboard');
        const liveAction = aiTypingOn ? 'type' : aiPointerOn ? (avatar?.action || 'move') : (work?.action || '');
        workActionRef.current = liveAction;
        const shouldFly = aiPointerOn || aiTypingOn || (work?.action && ['move', 'click', 'double_click', 'right_click', 'drag', 'scroll', 'type', 'key'].includes(work.action));
        if (!liveAction || (!shouldFly && (stage.stage || 'off') === 'off')) {
          physics.work(null);
          setActiveWork(Boolean(liveAction && (stage.stage || 'off') !== 'off'));
        } else {
          setActiveWork(true);
          if (shouldFly && (work?.n !== workSeenRef.current || aiPointerOn || aiTypingOn)) {
            physics.work(liveAction);
          } else if (!shouldFly) {
            physics.work(null);
          }
          if ((stage.stage || 'off') === 'off' && (aiPointerOn || aiTypingOn)) {
            bridge.glow('acting', liveAction);
          }
        }
        workSeenRef.current = work?.n ?? workSeenRef.current;

        if ((stage.stage || 'off') === 'off') {
          if (!brain) {
            if (brainSeenRef.current !== null) physics.feel(null);
            brainSeenRef.current = null;
          } else if (brain.n !== brainSeenRef.current) {
            brainSeenRef.current = brain.n ?? null;
            if (brain.act) physics.act(brain.act);
            physics.feel(brain.mood || null);
            if (brain.say) showCaption('Soul', '#c4b5fd', brain.say, 8000);
          }
        }

        if (JSON.stringify(stage) !== JSON.stringify(liveRef.current)) {
          const prevStage = liveRef.current.stage || 'off';
          const wasOn = prevStage !== 'off';
          liveRef.current = stage;
          const nextStage = stage.stage || 'off';
          const waiting = stage.kind === 'confirm' && stage.ask_id && stage.ask_id !== answeredRef.current;
          setAskId(waiting ? stage.ask_id! : null);
          bridge.glow(nextStage, workActionRef.current);
          if (nextStage !== 'off') {
            if (!wasOn && ['listening', 'thinking', 'acting'].includes(nextStage)) physics.activate();
            const f = STAGE_FACE[nextStage] || 'idle';
            faceRef.current = f;
            setMood(f);
            showCaption(stage.role || STAGE_ROLE[nextStage] || 'Soul', STAGE_COLOR[nextStage] || '#e4e4e7', stage.question || stage.text || '…');
          } else if (wasOn) {
            setCaption(null);
            faceRef.current = 'idle';
            setMood('idle');
          }
        }

        if ((avatar?.typing || avatar?.active_tool === 'keyboard') && avatar.last_key) {
          physics.triggerTyping(avatar.last_key);
          setTypingKey(avatar.last_key);
        } else if (demoTypeRef.current === null) {
          setTypingKey('');
        }
        if (avatar?.clicking || avatar?.action === 'scroll' || (avatar?.active_tool === 'mouse' && avatar?.visible)) {
          physics.triggerMouse(avatar.action || 'click');
        }

        physics.avatarCursor = avatar?.visible && typeof avatar.x === 'number' && typeof avatar.y === 'number'
          ? { x: avatar.x, y: avatar.y }
          : null;
        lastBackendToolsRef.current = avatar || null;
        if (demoTypeRef.current === null && demoMouseRef.current === null) {
          pushTools(avatar || null);
        }
      } catch {
        if (!pollAlive) return;
        liveRef.current = { stage: 'off' };
        setAskId(null);
        setActiveWork(false);
        physics.work(null);
        physics.avatarCursor = null;
        lastBackendToolsRef.current = null;
        if (demoTypeRef.current === null && demoMouseRef.current === null) pushTools(null);
        bridge.glow('off', '');
      }
      if (pollAlive) pollTimer = window.setTimeout(pollLive, (liveRef.current.stage || 'off') === 'off' ? 1200 : 180);
    };

    tickFrame();
    bridge.ready();
    void pollLive();

    // Let Soul's open-source local AI (Ollama) drive its own idle actions, moods & thoughts!
    let aiBusy = false;
    const aiTimer = window.setInterval(async () => {
      if (!pollAlive || aiBusy || !bornRef.current) return;
      if ((liveRef.current.stage || 'off') !== 'off' || brainSeenRef.current !== null) return;
      if (physics.held || physics.mode === 'fly' || physics.busy || physics.userAway || physics.still) return;
      aiBusy = true;
      try {
        const decision = await callApi<{ ok?: boolean; action?: string; mood?: string; say?: string; model?: string }>(
          '/assistant/brain/autonomy',
          {
            energy: Math.round(physics.energy),
            gravity: physics.gravityEnabled,
            mode: physics.mode,
            music: physics.musicPlaying || physics.danceLocked,
          },
        );
        if (!pollAlive || !decision?.ok || !decision.action) return;
        if ((liveRef.current.stage || 'off') !== 'off' || physics.held) return;
        physics.applyAiDecision(decision.action, decision.mood);
        if (decision.say) showCaption('Soul AI', '#c4b5fd', decision.say, 5200);
      } catch {
        // Silently fall back to local physics autonomy when Ollama is stopped
      } finally {
        aiBusy = false;
      }
    }, 52_000);

    return () => {
      pollAlive = false;
      window.clearInterval(aiTimer);
      unWorld();
      unAct();
      if (hideTimerRef.current !== null) window.clearTimeout(hideTimerRef.current);
      if (clickTimerRef.current !== null) window.clearTimeout(clickTimerRef.current);
      if (demoTypeRef.current !== null) window.clearTimeout(demoTypeRef.current);
      if (demoMouseRef.current !== null) window.clearInterval(demoMouseRef.current);
      window.clearTimeout(frameTimer);
      window.clearTimeout(pollTimer);
      window.removeEventListener('mousemove', onMouseMove);
      document.removeEventListener('mouseleave', onMouseLeave);
      window.removeEventListener('pointermove', onPointerMoveWin, true);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bridge]);

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    dragRef.current = { active: true, moved: false, startX: e.screenX, startY: e.screenY };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current.active) return;
    if (!dragRef.current.moved && Math.hypot(e.screenX - dragRef.current.startX, e.screenY - dragRef.current.startY) > 4) {
      dragRef.current.moved = true;
      setDragging(true);
      physicsRef.current.grab(e.screenX, e.screenY);
    }
    if (dragRef.current.moved) physicsRef.current.drag(e.screenX, e.screenY);
  };

  const letGo = () => {
    if (!dragRef.current.active) return;
    dragRef.current.active = false;
    setDragging(false);
    if (dragRef.current.moved) {
      physicsRef.current.release();
    } else if (!physicsRef.current.poke() && !askId && bridge) {
      if (clickTimerRef.current !== null) window.clearTimeout(clickTimerRef.current);
      clickTimerRef.current = window.setTimeout(() => {
        void ((liveRef.current.stage || 'off') === 'off' ? startAssistant() : stopAssistant());
      }, 260);
    }
  };

  return (
    <div className="flex h-full w-full flex-col items-center justify-end gap-1.5 overflow-hidden bg-transparent pb-0 select-none">
      <style>{`
        @keyframes ovAvatarEmerge {
          0% { opacity: 0; transform: scale(0.6) translateY(26px); }
          100% { opacity: 1; transform: scale(1) translateY(0); }
        }
        @media (prefers-reduced-motion: reduce) {
          .ov-avatar-emerge { animation: none !important; }
        }
      `}</style>

      {caption && caption.text && (
        <div
          ref={captionRef}
          data-avatar-solid=""
          role="status"
          style={{ left: `${shiftX}px` }}
          className="relative z-[2] max-h-[84px] max-w-[290px] overflow-y-auto whitespace-pre-wrap break-words rounded-xl border border-white/[0.1] bg-[#111218]/96 px-3 py-1.5 text-[11px] leading-snug text-zinc-100 shadow-[6px_8px_20px_rgba(0,0,0,0.9),inset_0_1px_0_rgba(255,255,255,0.07)]"
        >
          <span className="mr-1.5 text-[9px] font-bold uppercase tracking-[0.06em]" style={{ color: caption.color }}>
            {caption.role}
          </span>
          <span>{caption.text}</span>
        </div>
      )}

      {askId && (
        <div data-avatar-solid="" style={{ left: `${shiftX}px` }} className="relative z-[2] flex w-[256px] justify-center gap-1.5">
          <button
            type="button"
            onClick={() => answerConfirm('yes')}
            className="h-7 cursor-pointer rounded-lg border border-white bg-white px-3 text-[11px] font-bold text-[#09090c] shadow-[3px_4px_10px_rgba(0,0,0,0.85)]"
          >
            Yes, do it
          </button>
          <button
            type="button"
            onClick={() => answerConfirm('no')}
            className="h-7 cursor-pointer rounded-lg border border-white/10 bg-[#16171f] px-3 text-[11px] font-semibold text-zinc-200 shadow-[3px_4px_10px_rgba(0,0,0,0.85)]"
          >
            Cancel
          </button>
        </div>
      )}

      {/* Full-body articulated AI avatar (controls live in the Top Command Bar) */}
      <div
        data-avatar-solid=""
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={letGo}
        onPointerCancel={letGo}
        onDoubleClick={() => {
          if (clickTimerRef.current !== null) window.clearTimeout(clickTimerRef.current);
          bridge?.openPortal();
        }}
        onContextMenu={(e) => {
          e.preventDefault();
          bridge?.menu();
        }}
        title="Drag & throw · Click to start or stop · Double-click for portal · Right-click for menu"
        className={`flex h-[138px] w-[120px] shrink-0 items-end justify-center touch-none ${dragging ? 'cursor-grabbing' : 'cursor-grab'} ${emerging ? 'ov-avatar-emerge' : ''}`}
        style={emerging ? { animation: 'ovAvatarEmerge 0.3s cubic-bezier(0.22, 1, 0.36, 1) forwards' } : undefined}
      >
        <SoulBotAvatar
          state={mood}
          size={112}
          mode="full"
          pose={pose}
          facing={facing}
          musicPlaying={musicPlaying || dancing}
          beatEnergy={musicPlaying ? beatEnergy : dancing ? 0.55 : 0}
          typingKey={typingKey}
          zeroGravity={!gravityOn}
          controlling={activeWork}
          decorative
        />
      </div>
    </div>
  );
}
