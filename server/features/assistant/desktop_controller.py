"""
Native Soul desktop controller (server/features/assistant/desktop_controller.py).

Provides DPI-aware multi-display screen capture with perceptual change gating,
mouse & keyboard control via Win32 SendInput, instant local command execution,
cross-process acting lock, Esc-twice emergency stop, and rich live action
telemetry for the animated AI avatar.
"""

from __future__ import annotations

import base64
import ctypes
import ctypes.wintypes
import io
import math
import sys
import threading
import time
from typing import Any, Dict, List, Optional, Tuple

from features.assistant import instant_commands, screen_reader
from features.assistant.capture import ChangeGate, Frame, FrameRing
from features.assistant.input.events import OSEvent
from features.assistant.input.keys import MODIFIERS, normalize_key, parse_combo
from features.assistant.input.win32 import ensure_dpi_aware, list_displays
from features.assistant.safety.acting_lock import AgentActing, LockUnavailable, acting_lock
from features.assistant.safety.killswitch import KillSwitch
from features.assistant.screen_planner import MAX_TYPE_CHARS, AgentError, ScreenPlanner, stopped_error

IS_WINDOWS = sys.platform == "win32"
MONITOR_IDLE_SECONDS = 300

_ACTION_LABELS = {
    "move": "Moving mouse",
    "click": "Clicking",
    "double_click": "Double-clicking",
    "right_click": "Right-clicking",
    "drag": "Dragging",
    "scroll": "Scrolling",
    "type": "Typing",
    "key": "Pressing key",
    "observe": "Seeing screen",
    "open": "Opening app",
    "open_url": "Opening website",
    "focus": "Switching window",
    "wait": "Waiting",
}


class DesktopController:
    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._kill = KillSwitch(window_s=1.0)
        self._backend: Any = None
        self._running = False
        self._last_error = ""
        self._monitor: Any = None
        self._monitor_timer: Optional[threading.Timer] = None
        self._planner = ScreenPlanner(self)
        self._ring = FrameRing(size=8)
        self._change_gate = ChangeGate(threshold=1.5, heartbeat_s=2.0)
        self._last_scroll: Optional[Tuple[float, int, int]] = None
        self._displays_cache: List[Dict[str, Any]] = []
        self._displays_at: float = float("-inf")
        self._work: Dict[str, Any] = {"n": 0, "action": "", "label": "", "detail": "", "at": float("-inf")}
        self._avatar: Dict[str, Any] = {
            "visible": False,
            "x": 0.0,
            "y": 0.0,
            "target_x": 0.0,
            "target_y": 0.0,
            "action": "",
            "active_tool": "",
            "clicking": False,
            "button": "left",
            "scroll_dy": 0,
            "typing": False,
            "last_key": "",
            "key_events": [],
            "seq": 0,
            "mouse_seq": 0,
            "key_seq": 0,
            "click_until": float("-inf"),
            "type_until": float("-inf"),
            "at": float("-inf"),
        }

    @property
    def planner(self) -> ScreenPlanner:
        return self._planner

    @property
    def kill(self) -> KillSwitch:
        return self._kill

    @property
    def frame_ring(self) -> FrameRing:
        return self._ring

    def backend(self) -> Any:
        return self._get_backend()

    def note_action(self, action: str, label: str = "", detail: str = "") -> None:
        """Record the latest action kind for live avatar animation (never typed text)."""
        resolved_label = label or _ACTION_LABELS.get(action, action.replace("_", " ").capitalize())
        self._work = {
            "n": self._work["n"] + 1,
            "action": action,
            "label": resolved_label[:60],
            "detail": detail[:80],
            "at": time.monotonic(),
        }

    def _watch_escape(self) -> None:
        """Listen for Esc twice in any window while live input is active."""
        from features.assistant.input.interrupt import UserInputMonitor

        if self._monitor is None:
            monitor = UserInputMonitor(self._kill).start()
            if monitor.error:
                raise AgentError(500, f"The Esc-twice emergency stop could not start, so nothing was done: {monitor.error}")
            self._monitor = monitor
        self._monitor.killswitch = self._kill
        if self._monitor_timer:
            self._monitor_timer.cancel()
        self._monitor_timer = threading.Timer(MONITOR_IDLE_SECONDS, self._unwatch_escape)
        self._monitor_timer.daemon = True
        self._monitor_timer.start()

    def _unwatch_escape(self) -> None:
        with self._lock:
            monitor, self._monitor = self._monitor, None
        if monitor:
            monitor.stop()

    def avatar_state(self, seconds: float = 5.0) -> Dict[str, Any]:
        """Return Soul's independent virtual mouse & keyboard overlay state.

        `clicking` and `typing` reflect exact live state (False once an action finishes),
        while `visible`, `action`, `seq`, and `last_key` persist briefly so the 180ms UI
        poll always catches fast Win32 actions and plays the ripple/key animation right on target.
        """
        av = self._avatar
        now = time.monotonic()
        fresh = self._running or (now - av["at"] < seconds)
        clicking_pulse = now < av.get("click_until", float("-inf"))
        typing_pulse = now < av.get("type_until", float("-inf"))
        if not fresh and not clicking_pulse and not typing_pulse:
            return {
                "visible": False,
                "x": round(av["x"], 1),
                "y": round(av["y"], 1),
                "action": "",
                "active_tool": "",
                "source": "",
                "clicking": False,
                "button": "left",
                "scroll_dy": 0,
                "typing": False,
                "last_key": "",
                "key_events": [],
                "seq": av["seq"],
                "mouse_seq": av.get("mouse_seq", 0),
                "key_seq": av.get("key_seq", 0),
            }
        # Only expose recent key names while the transient typing pulse is active
        key_events = [
            {"seq": ev["seq"], "key": ev["key"]}
            for ev in av.get("key_events", [])
            if now - ev["at"] < 1.8
        ] if typing_pulse or av["typing"] else []
        mouse_on = bool(av["visible"]) or clicking_pulse
        active_tool = av.get("active_tool", "")
        if not active_tool:
            active_tool = "keyboard" if (typing_pulse or av["typing"]) else ("mouse" if mouse_on else "")
        return {
            "visible": mouse_on,
            "x": round(av["x"], 1),
            "y": round(av["y"], 1),
            "action": av["action"],
            "active_tool": active_tool,
            "source": "ai" if (mouse_on or typing_pulse or av["typing"]) else "",
            "clicking": bool(av["clicking"]),
            "button": av["button"],
            "scroll_dy": int(av.get("scroll_dy", 0)) if av["action"] == "scroll" and mouse_on else 0,
            "typing": bool(av["typing"]),
            "last_key": av["last_key"] if typing_pulse or av["typing"] else "",
            "key_events": key_events,
            "seq": av["seq"],
            "mouse_seq": av.get("mouse_seq", 0),
            "key_seq": av.get("key_seq", 0),
        }

    def _record_key(self, key_label: str, hold_s: float = 0.9) -> None:
        """Queue a single key name briefly so the UI replays fast typing smoothly."""
        now = time.monotonic()
        kseq = int(self._avatar.get("key_seq", 0)) + 1
        seq = int(self._avatar.get("seq", 0)) + 1
        events = [ev for ev in self._avatar.get("key_events", []) if now - ev["at"] < 1.8]
        events.append({"seq": kseq, "key": key_label, "at": now})
        self._avatar.update(
            active_tool="keyboard",
            last_key=key_label,
            key_events=events[-24:],
            seq=seq,
            key_seq=kseq,
            type_until=now + hold_s,
            at=now,
        )

    def _update_avatar(self, **fields: Any) -> None:
        self._avatar.update(fields)
        self._avatar["at"] = time.monotonic()

    def _glide_avatar(self, x: float, y: float, kill: KillSwitch) -> None:
        """Smoothly glide ONLY Soul's own virtual mouse — never touches the user's cursor."""
        start_x = self._avatar["x"] if self._avatar["visible"] else x
        start_y = self._avatar["y"] if self._avatar["visible"] else y
        self._update_avatar(visible=True, target_x=float(x), target_y=float(y))
        is_real = hasattr(self._backend, "name") and self._backend.name == "sendinput"
        if not is_real or math.hypot(x - start_x, y - start_y) < 2.0:
            self._update_avatar(x=float(x), y=float(y), visible=True)
            return
        steps = 12
        for i in range(1, steps + 1):
            if kill.stopped:
                raise stopped_error(kill)
            t = i / steps
            ease = t * t * (3 - 2 * t)
            self._update_avatar(
                x=start_x + (x - start_x) * ease,
                y=start_y + (y - start_y) * ease,
                visible=True,
            )
            time.sleep(0.012)

    @staticmethod
    def _save_cursor() -> Optional[Tuple[int, int]]:
        if not IS_WINDOWS:
            return None
        try:
            pt = ctypes.wintypes.POINT()
            if ctypes.windll.user32.GetCursorPos(ctypes.byref(pt)):
                return int(pt.x), int(pt.y)
        except Exception:
            pass
        return None

    @staticmethod
    def _restore_cursor(pos: Optional[Tuple[int, int]]) -> None:
        if not IS_WINDOWS or pos is None:
            return
        try:
            ctypes.windll.user32.SetCursorPos(int(pos[0]), int(pos[1]))
        except Exception:
            pass

    @staticmethod
    def _glide(backend: Any, x: float, y: float, kill: KillSwitch, dragging: bool = False,
               start_x: Optional[float] = None, start_y: Optional[float] = None) -> None:
        """Smooth drag helper between two explicit coordinates (falls back to cursor if omitted)."""
        if start_x is None or start_y is None:
            start = ctypes.wintypes.POINT()
            if IS_WINDOWS:
                ctypes.windll.user32.GetCursorPos(ctypes.byref(start))
            sx, sy = float(start.x), float(start.y)
        else:
            sx, sy = float(start_x), float(start_y)
        steps = 10
        for i in range(1, steps + 1):
            if kill.stopped:
                raise stopped_error(kill)
            t = i / steps
            ease = t * t * (3 - 2 * t)
            backend.post(
                OSEvent(
                    kind="mouse_drag" if dragging else "mouse_move",
                    x=sx + (x - sx) * ease,
                    y=sy + (y - sy) * ease,
                )
            )
            time.sleep(0.01)

    def _get_backend(self) -> Any:
        if not IS_WINDOWS:
            raise AgentError(400, "Mouse and keyboard control currently requires Windows.")
        if self._backend is None:
            from features.assistant.input.windows_backend import WindowsBackend

            self._backend = WindowsBackend()
        return self._backend

    def displays(self) -> List[Dict[str, Any]]:
        now = time.monotonic()
        if self._displays_cache and now - self._displays_at < 10.0:
            return list(self._displays_cache)
        try:
            items = [d.to_dict() for d in list_displays()]
            self._displays_cache = items
            self._displays_at = now
            return list(items)
        except Exception as exc:
            self._last_error = str(exc)
            return list(self._displays_cache)

    def status(self) -> Dict[str, Any]:
        work = self.work(seconds=8.0)
        return {
            "engine": "soul-desktop",
            "version": "1.0.0",
            "platform": sys.platform,
            "supported": IS_WINDOWS,
            "stopped": self._kill.stopped,
            "stop_reason": self._kill.reason,
            "running": self._running,
            "last_error": self._last_error,
            "current_action": work,
            "displays": self.displays(),
            "capabilities": [
                "screenshot",
                "mouse_move",
                "click",
                "double_click",
                "right_click",
                "drag",
                "scroll",
                "type",
                "key",
                "killswitch",
                "instant",
                "multi_display",
                "audio",
                "mcp",
            ],
        }

    def reset_killswitch(self) -> None:
        with self._lock:
            self._kill = KillSwitch(window_s=1.0)
            self._last_error = ""
            if self._monitor is not None:
                self._monitor.killswitch = self._kill

    def stop(self, reason: str = "Stopped by user") -> Dict[str, Any]:
        self._kill.trigger(reason)
        self._planner.clear()
        self._running = False
        self._work = {"n": self._work["n"] + 1, "action": "", "label": "", "detail": "", "at": float("-inf")}
        self._avatar.update(
            visible=False,
            active_tool="",
            clicking=False,
            scroll_dy=0,
            typing=False,
            last_key="",
            key_events=[],
            action="",
            click_until=float("-inf"),
            type_until=float("-inf"),
        )
        try:
            from features.assistant.audio import audio_service

            audio_service.stop_listening()
        except Exception:
            pass
        return {"status": "stopped", "reason": reason}

    def screenshot(self, max_width: int = 1280, quality: int = 75, display_id: int = 1) -> Dict[str, Any]:
        """Capture a display as a downscaled base64 JPEG with change-gate metadata."""
        try:
            import mss
            from PIL import Image
        except ImportError as exc:
            raise AgentError(500, f"Missing screen capture dependency: {exc}") from exc

        try:
            if IS_WINDOWS:
                ensure_dpi_aware()
            with mss.mss() as sct:
                idx = display_id if 1 <= display_id < len(sct.monitors) else (1 if len(sct.monitors) > 1 else 0)
                monitor = sct.monitors[idx]
                raw = sct.grab(monitor)
                img = Image.frombytes("RGB", raw.size, raw.bgra, "raw", "BGRX")
                orig_w, orig_h = img.size
                if orig_w > max_width:
                    scale = max_width / float(orig_w)
                    img = img.resize((max_width, max(1, int(orig_h * scale))), Image.Resampling.LANCZOS)
                now_t = time.monotonic()
                _keep, changed, score = self._change_gate.check(img, now_t)
                buf = io.BytesIO()
                img.save(buf, format="JPEG", quality=max(30, min(95, quality)))
                jpeg_bytes = buf.getvalue()
                frame = self._ring.push(
                    Frame(
                        jpeg=jpeg_bytes,
                        width=img.size[0],
                        height=img.size[1],
                        t=now_t,
                        changed=changed,
                        diff=round(score, 2),
                        display_id=idx,
                    )
                )
                b64 = base64.b64encode(jpeg_bytes).decode("ascii")
                return {
                    "width": orig_w,
                    "height": orig_h,
                    "preview_width": img.size[0],
                    "preview_height": img.size[1],
                    "image_data_url": f"data:image/jpeg;base64,{b64}",
                    "changed": changed,
                    "diff": round(score, 2),
                    "seq": frame.seq,
                    "display_id": idx,
                }
        except Exception as exc:
            self._last_error = str(exc)
            raise AgentError(500, f"Screen capture failed: {exc}") from exc

    def live_screen(self) -> Dict[str, Any]:
        """Screen frame, Soul's separate virtual cursor, live action telemetry, and active window."""
        shot = self.screenshot(max_width=960, quality=55)
        point = ctypes.wintypes.POINT()
        if IS_WINDOWS:
            ctypes.windll.user32.GetCursorPos(ctypes.byref(point))
        av = self.avatar_state()
        work = self.work(seconds=4.0) or {"n": self._work["n"], "action": "", "label": "", "detail": ""}
        try:
            active = screen_reader.active_window() if IS_WINDOWS else {"hwnd": 0, "title": "", "app": ""}
        except Exception:
            active = {"hwnd": 0, "title": "", "app": ""}
        return {
            **shot,
            "cursor_x": av["x"] if av["visible"] else point.x,
            "cursor_y": av["y"] if av["visible"] else point.y,
            "avatar": av,
            "action": work["action"],
            "action_label": work["label"],
            "action_seq": work["n"],
            "active_window": active,
            "displays_count": max(1, len(self.displays())),
        }

    def work(self, seconds: float = 12.0) -> Optional[Dict[str, Any]]:
        """Latest action metadata from the last `seconds` (never includes typed text)."""
        work = self._work
        if time.monotonic() - work["at"] < seconds and work["action"]:
            return {
                "n": work["n"],
                "action": work["action"],
                "label": work["label"],
                "detail": work["detail"],
            }
        return None

    def instant(self, phrase: str, dry_run: bool = False) -> Dict[str, Any]:
        """Try to match and run an instant local desktop command without calling an LLM."""
        try:
            app = screen_reader.active_window().get("app", "") if IS_WINDOWS else ""
        except Exception:
            app = ""
        action = instant_commands.match_instant(phrase, last_scroll=self._last_scroll, app=app)
        if action is None:
            return {"matched": False, "summary": "", "action": "", "result": None}
        return instant_commands.execute_instant(self, action, dry_run=dry_run)

    def act(
        self,
        action: str,
        x: Optional[float] = None,
        y: Optional[float] = None,
        button: str = "left",
        text: Optional[str] = None,
        key: Optional[str] = None,
        modifiers: Optional[List[str]] = None,
        dx: int = 0,
        dy: int = 0,
        dry_run: bool = False,
        x2: Optional[float] = None,
        y2: Optional[float] = None,
    ) -> Dict[str, Any]:
        """Execute a single mouse/keyboard action with KillSwitch, acting lock, and dry-run support."""
        kill = self._kill
        if kill.stopped:
            raise stopped_error(kill)

        action = (action or "").strip().lower()
        supported = {"move", "click", "double_click", "right_click", "drag", "scroll", "type", "key"}
        if action not in supported:
            raise AgentError(400, f"Unsupported action '{action}'. Use one of: {', '.join(sorted(supported))}.")
        if action in {"move", "click", "double_click", "right_click", "drag"} and (x is None or y is None):
            raise AgentError(400, f"Action '{action}' requires x and y coordinates.")
        if action in {"move", "click", "double_click", "right_click", "drag"} and not (math.isfinite(float(x)) and math.isfinite(float(y))):
            raise AgentError(400, f"Action '{action}' requires finite x and y coordinates.")
        if action == "drag" and (x2 is None or y2 is None):
            raise AgentError(400, "Action 'drag' requires x2 and y2 coordinates.")
        if action == "drag" and not (math.isfinite(float(x2)) and math.isfinite(float(y2))):
            raise AgentError(400, "Action 'drag' requires finite x2 and y2 coordinates.")
        if action == "type" and not text:
            raise AgentError(400, "Action 'type' requires text.")
        if action == "type" and len(text or "") > MAX_TYPE_CHARS:
            raise AgentError(400, f"Text is too long to type. The limit is {MAX_TYPE_CHARS} characters.")
        if action == "key" and not key:
            raise AgentError(400, "Action 'key' requires key name.")
        keys = self._keys(key or "", modifiers or []) if action == "key" else []

        if dry_run:
            return {"status": "dry-run", "action": action, "message": f"[Dry run] Would perform {action}"}

        backend = self._get_backend()
        label = f"Pressing {'+'.join(modifiers or []) + '+' if modifiers else ''}{key}" if action == "key" else _ACTION_LABELS.get(action, action)
        detail = f"{int(x)}, {int(y)}" if x is not None and y is not None else ""
        self.note_action(action, label=label, detail=detail)

        with self._lock:
            self._watch_escape()
            try:
                with acting_lock():
                    self._running = True
                    saved_cursor: Optional[Tuple[int, int]] = None
                    is_pointer = action in {"move", "click", "double_click", "right_click", "drag", "scroll"}
                    try:
                        # Scroll without coordinates targets active window center (never reads/moves user's real cursor)
                        if action == "scroll" and (x is None or y is None) and IS_WINDOWS:
                            center = screen_reader.window_center()
                            if center is not None:
                                x, y = float(center[0]), float(center[1])
                        if is_pointer and x is not None and y is not None:
                            self._glide_avatar(x, y, kill)
                            self._update_avatar(
                                action=action,
                                active_tool="mouse",
                                button="right" if action == "right_click" else button,
                                scroll_dy=int(dy) if action == "scroll" else 0,
                                clicking=False,
                                typing=False,
                                last_key="",
                                key_events=[],
                                type_until=float("-inf"),
                                seq=self._avatar["seq"] + 1,
                                mouse_seq=self._avatar.get("mouse_seq", 0) + 1,
                            )
                        if kill.stopped:
                            raise stopped_error(kill)

                        # Zero-hijack AI Mouse pipeline:
                        # 1) UI Automation (Invoke/Toggle/Select/Expand/SetFocus) for left clicks
                        # 2) Win32 background PostMessageW for click/double_click/right_click/scroll
                        # 3) SendInput fallback only when neither background path succeeds (restores user's cursor)
                        is_real_backend = hasattr(backend, "name") and backend.name == "sendinput"
                        if action == "click" and button == "left" and x is not None and y is not None and IS_WINDOWS and is_real_backend:
                            if screen_reader.invoke_element_at(x, y):
                                self._update_avatar(
                                    clicking=True,
                                    button="left",
                                    action="click",
                                    active_tool="mouse",
                                    visible=True,
                                    click_until=time.monotonic() + 0.9,
                                    seq=self._avatar["seq"] + 1,
                                    mouse_seq=self._avatar.get("mouse_seq", 0) + 1,
                                )
                                time.sleep(0.08)
                                self._update_avatar(clicking=False)
                                return {"status": "done", "action": action, "message": "Executed click via Soul's AI mouse (UIA background)."}
                        if action in {"click", "double_click", "right_click", "scroll"} and x is not None and y is not None and IS_WINDOWS and is_real_backend:
                            if screen_reader.post_mouse_at(action, x, y, button=button, dx=dx, dy=dy):
                                self._update_avatar(
                                    clicking=action != "scroll",
                                    button="right" if action == "right_click" else button,
                                    action=action,
                                    active_tool="mouse",
                                    scroll_dy=int(dy) if action == "scroll" else 0,
                                    visible=True,
                                    click_until=time.monotonic() + 0.95,
                                    seq=self._avatar["seq"] + 1,
                                    mouse_seq=self._avatar.get("mouse_seq", 0) + 1,
                                )
                                if action == "scroll":
                                    self._last_scroll = (time.monotonic(), int(dx), int(dy))
                                else:
                                    time.sleep(0.06)
                                    self._update_avatar(clicking=False)
                                return {"status": "done", "action": action, "message": f"Executed {action} via Soul's AI mouse (background)."}

                        # Fallback SendInput: preserve & immediately restore user's physical cursor
                        if is_pointer and is_real_backend:
                            saved_cursor = self._save_cursor()
                        try:
                            if action in {"click", "double_click", "right_click"}:
                                btn = button if button in {"left", "right", "middle"} else "left"
                                btn = "right" if action == "right_click" else btn
                                self._update_avatar(
                                    clicking=True,
                                    button=btn,
                                    action=action,
                                    active_tool="mouse",
                                    visible=True,
                                    click_until=time.monotonic() + 0.9,
                                    seq=self._avatar["seq"] + 1,
                                    mouse_seq=self._avatar.get("mouse_seq", 0) + 1,
                                )
                                for _ in range(2 if action == "double_click" else 1):
                                    backend.post(OSEvent(kind="mouse_down", x=x, y=y, button=btn))
                                    time.sleep(0.03)
                                    backend.post(OSEvent(kind="mouse_up", x=x, y=y, button=btn))
                                    time.sleep(0.04)
                                self._update_avatar(clicking=False)
                            elif action == "drag":
                                self._update_avatar(
                                    clicking=True,
                                    button="left",
                                    action="drag",
                                    active_tool="mouse",
                                    visible=True,
                                    click_until=time.monotonic() + 0.95,
                                    seq=self._avatar["seq"] + 1,
                                    mouse_seq=self._avatar.get("mouse_seq", 0) + 1,
                                )
                                backend.post(OSEvent(kind="mouse_down", x=x, y=y, button="left"))
                                try:
                                    self._glide(backend, x2, y2, kill, dragging=True, start_x=x, start_y=y)
                                    self._update_avatar(x=float(x2), y=float(y2))
                                finally:
                                    backend.post(OSEvent(kind="mouse_up", button="left"))
                                    self._update_avatar(clicking=False)
                            elif action == "scroll":
                                self._update_avatar(
                                    action="scroll",
                                    active_tool="mouse",
                                    scroll_dy=int(dy),
                                    visible=True,
                                    click_until=time.monotonic() + 0.95,
                                    seq=self._avatar["seq"] + 1,
                                    mouse_seq=self._avatar.get("mouse_seq", 0) + 1,
                                )
                                backend.post(OSEvent(kind="scroll", x=x, y=y, dx=int(dx), dy=int(dy)))
                                self._last_scroll = (time.monotonic(), int(dx), int(dy))
                            elif action == "move":
                                self._update_avatar(
                                    action="move",
                                    active_tool="mouse",
                                    visible=True,
                                    click_until=time.monotonic() + 0.8,
                                    seq=self._avatar["seq"] + 1,
                                    mouse_seq=self._avatar.get("mouse_seq", 0) + 1,
                                )
                                # Soul's virtual mouse already glided cleanly without moving the user's cursor
                                if not is_real_backend:
                                    backend.post(OSEvent(kind="mouse_move", x=x, y=y))
                            elif action == "type":
                                self._update_avatar(
                                    typing=True,
                                    action="type",
                                    active_tool="keyboard",
                                    visible=False,
                                    scroll_dy=0,
                                    click_until=float("-inf"),
                                    last_key="",
                                    key_events=[],
                                    type_until=time.monotonic() + 1.2,
                                )
                                for ch in (text or "").replace("\r\n", "\n"):
                                    if kill.stopped:
                                        raise AgentError(409, f"Agent is stopped ({kill.reason}). Only part of the text was typed.")
                                    if ch == "\n":
                                        self._record_key("enter", hold_s=1.0)
                                        backend.post(OSEvent(kind="key_down", key="return"))
                                        backend.post(OSEvent(kind="key_up", key="return"))
                                    elif ch == "\t":
                                        self._record_key("tab", hold_s=1.0)
                                        backend.post(OSEvent(kind="key_down", key="tab"))
                                        backend.post(OSEvent(kind="key_up", key="tab"))
                                    else:
                                        shown_key = "space" if ch == " " else ch.lower()
                                        self._record_key(shown_key, hold_s=1.0)
                                        backend.post(OSEvent(kind="unicode", text=ch))
                                    time.sleep(0.015)
                                self._update_avatar(typing=False)
                            elif action == "key":
                                combo_label = "+".join(modifiers or []) + ("+" if modifiers else "") + (key or "")
                                self._update_avatar(
                                    typing=True,
                                    action="key",
                                    active_tool="keyboard",
                                    visible=False,
                                    scroll_dy=0,
                                    click_until=float("-inf"),
                                    key_events=[],
                                )
                                self._record_key(combo_label.lower(), hold_s=1.1)
                                pressed: List[str] = []
                                try:
                                    for name in keys:
                                        backend.post(OSEvent(kind="key_down", key=name))
                                        pressed.append(name)
                                    time.sleep(0.04)
                                finally:
                                    for name in reversed(pressed):
                                        backend.post(OSEvent(kind="key_up", key=name))
                                self._update_avatar(typing=False)
                        finally:
                            if saved_cursor is not None:
                                self._restore_cursor(saved_cursor)
                    finally:
                        self._running = False
                        self._avatar["clicking"] = False
                        self._avatar["typing"] = False
            except (AgentActing, LockUnavailable) as exc:
                raise AgentError(409, str(exc)) from exc
            except AgentError:
                raise
            except Exception as exc:
                self._last_error = str(exc)
                raise AgentError(500, f"Action '{action}' failed: {exc}") from exc

        return {"status": "done", "action": action, "message": f"Executed {action}."}

    @staticmethod
    def _keys(key: str, modifiers: List[str]) -> List[str]:
        keys: List[str] = []
        for name in modifiers:
            mod = normalize_key(name) if isinstance(name, str) else None
            if mod not in MODIFIERS or mod == "fn":
                raise AgentError(400, f"Unknown modifier '{name}'.")
            keys.append(mod)
        combo = parse_combo(key)
        if not combo or "fn" in combo:
            raise AgentError(400, f"Unknown key '{key}'.")
        return keys + combo

    def plan_step(
        self,
        goal: str,
        provider: Optional[str] = None,
        model: Optional[str] = None,
        dry_run: bool = True,
        history: Optional[List[str]] = None,
    ) -> Dict[str, Any]:
        """Look at the screen, ask the AI for one action, then run it or ask the user to confirm it."""
        return self._planner.step(goal, provider, model, dry_run, history)

    def confirm(self, token: str) -> Dict[str, Any]:
        return self._planner.confirm(token)


desktop_controller = DesktopController()
