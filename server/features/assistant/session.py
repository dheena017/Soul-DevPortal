"""
What the AI Assistant page and the desktop robot share:
  - the desktop control switch (saved, off until the user turns it on)
  - the history of requests (saved, with secrets removed)
  - the live stage the assistant is in, and the robot's buttons sent back to the page (in memory only)
"""

from __future__ import annotations

import threading
import time
import uuid
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from shared.paths import DATA_DIR
from shared.redact import redact

SETTINGS_FILE = DATA_DIR / "assistant_settings.json"
TURNS_FILE = DATA_DIR / "assistant_turns.json"
TURNS_LIMIT = 300
PAGE_ALIVE_SECONDS = 3.0
START_WAITS_SECONDS = 30.0  # "start" pressed while no page is open waits this long for one
OFF: Dict[str, Any] = {"page": "", "stage": "off", "role": "", "text": "", "question": "", "ask_id": "", "kind": ""}


class AssistantSession:
    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._live: Dict[str, Any] = dict(OFF)
        self._pages: Dict[str, Dict[str, Any]] = {}  # page id -> when it was last seen, and commands for it
        self._start_until = 0.0

    # -- desktop control & internet access switches
    @staticmethod
    def _settings() -> Dict[str, Any]:
        from features.assistant.service import _read_json

        saved = _read_json(SETTINGS_FILE, {})
        return saved if isinstance(saved, dict) else {}

    @staticmethod
    def control_enabled() -> bool:
        return AssistantSession._settings().get("desktop_control") is True

    def set_control(self, enabled: bool) -> bool:
        from features.assistant.service import _write_json

        with self._lock:
            saved = self._settings()
            saved["desktop_control"] = bool(enabled)
            _write_json(SETTINGS_FILE, saved)
        return bool(enabled)

    @staticmethod
    def internet_enabled() -> bool:
        return AssistantSession._settings().get("internet_access", True) is not False

    def set_internet(self, enabled: bool) -> bool:
        from features.assistant.service import _write_json

        with self._lock:
            saved = self._settings()
            saved["internet_access"] = bool(enabled)
            _write_json(SETTINGS_FILE, saved)
        return bool(enabled)

    # -- history
    @staticmethod
    def turns() -> List[Dict[str, Any]]:
        from features.assistant.service import _read_json

        saved = _read_json(TURNS_FILE, [])
        return saved if isinstance(saved, list) else []

    def recent_talk(self) -> str:
        """The last few requests and answers of the past ten minutes, so a follow-up makes sense to the AI."""
        now = datetime.now(timezone.utc)
        fresh: List[Dict[str, Any]] = []
        for t in self.turns()[-6:]:
            if not isinstance(t, dict):
                continue
            try:
                ts = datetime.fromisoformat(str(t.get("time", "")))
                if ts.tzinfo is None:
                    ts = ts.replace(tzinfo=timezone.utc)
                if (now - ts).total_seconds() < 600:
                    fresh.append(t)
            except (TypeError, ValueError):
                continue
        return "\n".join(f"User: {str(t.get('request', ''))[:300]}\nYou: {str(t.get('reply', ''))[:300]}" for t in fresh[-3:])

    def add_turn(self, request: str, reply: str, result: str, steps: List[str], spoken: bool, source: str) -> Dict[str, Any]:
        from features.assistant.service import _write_json

        turn = {
            "id": uuid.uuid4().hex[:12],
            "time": datetime.now(timezone.utc).isoformat(),
            "request": redact(request)[:4000],
            "reply": redact(reply)[:8000],
            "result": result,
            "steps": [redact(s)[:400] for s in steps],
            "spoken": spoken,
            "source": source,
        }
        with self._lock:
            _write_json(TURNS_FILE, (self.turns() + [turn])[-TURNS_LIMIT:])
        return turn

    def delete_turns(self, turn_id: Optional[str] = None) -> List[Dict[str, Any]]:
        from features.assistant.service import _write_json

        with self._lock:
            left = [t for t in self.turns() if turn_id and t.get("id") != turn_id]
            _write_json(TURNS_FILE, left)
        return left

    # -- live stage and the robot's buttons
    def _alive(self, page: str) -> bool:
        seen = self._pages.get(page)
        return bool(seen) and time.monotonic() - seen["at"] < PAGE_ALIVE_SECONDS

    def publish(self, live: Dict[str, Any]) -> None:
        now = time.monotonic()
        with self._lock:
            if live.get("page"):
                self._pages.setdefault(live["page"], {"at": now, "queue": []})["at"] = now
            # A second open page that does nothing must not hide the one that is working
            if live["stage"] == "off" and self._live["page"] not in ("", live["page"]) and self._alive(self._live["page"]):
                return
            self._live = {**OFF, **live}

    def live(self) -> Dict[str, Any]:
        with self._lock:
            return dict(self._live) if self._alive(self._live["page"]) else dict(OFF)

    def command(self, kind: str, ask_id: str = "", value: str = "") -> bool:
        """Passes a press on the robot to the page. False when no page is open to take it."""
        with self._lock:
            open_pages = sorted((p for p in self._pages if self._alive(p)), key=lambda p: -self._pages[p]["at"])
            page = self._live["page"] if self._alive(self._live["page"]) and self._live["stage"] != "off" else next(iter(open_pages), None)
            if page is None:
                if kind == "start":
                    self._start_until = time.monotonic() + START_WAITS_SECONDS
                return False
            self._pages[page]["queue"].append({"kind": kind, "ask_id": ask_id, "value": value})
            return True

    def busy(self) -> bool:
        return self.live()["stage"] not in ("off", "done", "error")

    def acting(self, summary: str) -> None:
        """Tells the working page that the plan is ready and this step is being done now."""
        with self._lock:
            page = self._pages.get(self._live["page"])
            if page:
                page["queue"].append({"kind": "acting", "ask_id": "", "value": summary})

    def take(self, page: str) -> List[Dict[str, str]]:
        """Marks the page as open and hands over what the robot sent since the last look."""
        now = time.monotonic()
        with self._lock:
            self._pages = {p: s for p, s in self._pages.items() if now - s["at"] < 60}
            seen = self._pages.setdefault(page, {"at": now, "queue": []})
            seen["at"] = now
            commands, seen["queue"] = seen["queue"], []
            if self._start_until > now:
                self._start_until = 0.0
                commands.append({"kind": "start", "ask_id": "", "value": ""})
        return commands

    def leave(self, page: str) -> None:
        with self._lock:
            self._pages.pop(page, None)
            if self._live["page"] == page:
                self._live = dict(OFF)


assistant_session = AssistantSession()
