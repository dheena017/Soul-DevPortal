"""
Soul's hands: jobs that the user gives to the robot itself, which then run without the assistant page.

  1. Plain requests ("open Notepad and type hello", "volume 30") are understood by rules and done at once.
  2. Other requests that fit known tools are planned by Soul's own small AI on this computer. It only picks from a list.
  3. Everything else (clicking, closing, working inside an app) is done step by step by looking at the screen, with the AI
     that the user chose for the assistant.

Jobs need the desktop control switch, stop with Esc twice, and ask before anything risky, just like the assistant.
"""

from __future__ import annotations

import re
import threading
import time
import urllib.parse
import uuid
import webbrowser
from typing import Any, Callable, Dict, List, Optional

from features.assistant import screen_reader
from features.assistant.brain import robot_brain
from features.assistant.desktop_controller import AgentError, desktop_controller
from features.assistant.risk import question_for
from features.assistant.screen_planner import is_portal_window
from features.assistant.service import AssistantError
from features.assistant.session import assistant_session
from features.laptop import controls
from features.laptop.service import LaptopError, laptop_service

MAX_SCREEN_STEPS = 15
ANSWER_SECONDS = 120
SHOWN_SECONDS = 8  # the robot shows the result this long
SEARCH_PAGES = {"google": "https://www.google.com/search?q=", "youtube": "https://www.youtube.com/results?search_query="}
STAGES = {"working": "acting", "asking": "waiting", "done": "done", "failed": "error", "stopped": "done"}

# Work inside a window needs eyes; a small AI that cannot say so would pick something that looks similar
_NEEDS_EYES = re.compile(r"\b(close|click|press|scroll|delete|remove|rename|move|copy|paste|send|reply|select|drag|save|fill|log ?in|sign ?in|"
                         r"download|upload|install|calculate|read|find|minimi[sz]e|maximi[sz]e|switch)\b", re.I)
_POLITE = re.compile(r"^(?:(?:hey|hi|ok|okay)\s+)?(?:soul\b[\s,.!:]*)?(?:(?:please|can you|could you|would you|will you)\b[\s,]*)*", re.I)
_SPLIT = re.compile(r"\s*(?:[,;]\s*(?:and\s+)?(?:then\s+)?|\band then\b|\bthen\b|\band\b)\s*", re.I)
_SITE = re.compile(r"(?:https?://)?(?:[a-z0-9-]+\.)+[a-z]{2,}(?:[/?#]\S*)?", re.I)

Step = Dict[str, Any]


class Stopped(Exception):
    pass


def _words(text: str) -> List[str]:
    return re.findall(r"\w+", text.lower())


def _url_step(url: str, text: str) -> Step:
    return {"do": "url", "url": url, "text": text}


def _search_step(words: str, site: str = "google") -> Step:
    return _url_step(SEARCH_PAGES[site] + urllib.parse.quote_plus(words[:200]), f"Search {site.capitalize()} for “{words[:80]}”")


def _item_step(item: Dict[str, Any]) -> Step:
    return {"do": "item", "item": item, "text": item["title"] if item["kind"] in ("power", "control", "project") else f"Open {item['title']}"}


_APP_ALIASES = {
    "vscode": "visual studio code",
    "code": "visual studio code",
    "vs code": "visual studio code",
    "cmd": "command prompt",
    "explorer": "file explorer",
    "calc": "calculator",
    "edge": "microsoft edge",
    "chrome": "google chrome",
    "wt": "windows terminal",
}


def find_item(name: str, items: List[Dict[str, Any]]) -> Optional[Dict[str, Any]]:
    """The one thing on the laptop with this name; None when none or several fit."""
    aliased = _APP_ALIASES.get(name.strip().lower(), name)
    wanted = [w for w in _words(aliased) if w not in ("the", "my", "app", "folder")]
    if not wanted:
        return None
    exact = [i for i in items if _words(i["title"]) == _words(name) or _words(i["title"]) == _words(aliased) or _words(i["title"]) == wanted]
    if exact:
        return exact[0]
    fits = [i for i in items if i["kind"] != "power" and all(any(t.startswith(w) for t in _words(i["title"])) for w in wanted)]
    return fits[0] if len(fits) == 1 else None


def understand(part: str, items: List[Dict[str, Any]]) -> Optional[Step]:
    """One plain instruction as a step, without any AI. None when it is not plain."""
    part = part.strip(" .!?")
    control = controls.understand(part)
    if control:
        return {"do": "control", "control": control, "text": part[:1].upper() + part[1:]}
    typed = re.match(r"(?:type|write)\s+(.+)$", part, re.I | re.S)
    if typed:
        text = re.sub(r"\s+(?:in|into)\s+(?:it|there)$", "", typed.group(1), flags=re.I).strip(" \"“”'")
        return {"do": "type", "value": text[:500], "text": f"Type “{text[:80]}”"}
    site = re.match(r"search\s+(?:(?:in|on)\s+)?(google|youtube)\s+(?:for\s+)?(.+)$", part, re.I)
    if site:
        return _search_step(site.group(2), site.group(1).lower())
    search = re.match(r"(?:search|google|look up)\s+(?:for\s+)?(.+?)(?:\s+(?:in|on)\s+(google|youtube))?$", part, re.I)
    if search:
        return _search_step(search.group(1), (search.group(2) or "google").lower())
    opened = re.match(r"(?:open|launch|start|run|go to|visit)\s+(.+)$", part, re.I)
    wanted = opened.group(1) if opened else part
    if opened and _SITE.fullmatch(wanted):
        return _url_step(wanted if re.match(r"https?://", wanted, re.I) else f"https://{wanted}", f"Open {wanted[:100]}")
    item = find_item(wanted, items)
    if item and (opened or item["kind"] == "power"):
        return _item_step(item)
    return None


def plain_steps(request: str, items: List[Dict[str, Any]]) -> Optional[List[Step]]:
    """All steps of a plain request, or None when any part of it needs thinking."""
    text = _POLITE.sub("", request.strip())
    typed = re.match(r"(.*?)\b((?:type|write)\s+.+)$", text, re.I | re.S)  # what is typed may itself contain "and" or commas
    parts = [p for p in _SPLIT.split(typed.group(1)) if p] + [typed.group(2)] if typed else None
    for tried in ([text], parts or [p for p in _SPLIT.split(text) if p]):
        steps = [understand(p, items) for p in tried]
        if steps and all(steps) and len(steps) <= 6 and not (steps[0] or {}).get("do") == "type":
            return steps  # type: ignore[return-value]
    return None


class SoulJobs:
    def __init__(self, think: Optional[Callable[..., Dict[str, Any]]] = None) -> None:
        self._think = think or robot_brain.think
        self._lock = threading.Lock()
        self._thread: Optional[threading.Thread] = None
        self._job: Dict[str, Any] = {}
        self._answer: Optional[str] = None
        self._answered = threading.Event()
        self._stop = threading.Event()
        self._ended = 0.0

    # -- what others see
    @property
    def active(self) -> bool:
        return self._job.get("status") in ("working", "asking")

    def state(self) -> Optional[Dict[str, Any]]:
        with self._lock:
            return {**self._job, "steps": list(self._job["steps"])} if self._job else None

    def live(self) -> Optional[Dict[str, str]]:
        """The job in the form the desktop robot shows; None when there is nothing to show."""
        with self._lock:
            job = dict(self._job) if self._job else {}
            steps = list(job.get("steps") or [])
            ended = self._ended
            active = job.get("status") in ("working", "asking")
        if not job or (not active and time.monotonic() - ended > SHOWN_SECONDS):
            return None
        stage = "thinking" if job["status"] == "working" and job["thinking"] else STAGES[job["status"]]
        return {"page": "soul", "stage": stage, "role": "Soul", "text": (job["reply"] or (steps or [job["request"]])[-1])[:600],
                "question": job["question"], "ask_id": job["ask_id"], "kind": job["kind"]}

    # -- starting and steering
    def start(self, request: str, preview: bool = False) -> None:
        with self._lock:
            if self._thread and self._thread.is_alive():
                raise AgentError(409, "Soul is still busy with a job. Stop that one first.")
            self._stop.clear()
            desktop_controller.reset_killswitch()  # an earlier Stop was for the earlier job
            self._job = {"id": uuid.uuid4().hex[:10], "request": request, "status": "working", "thinking": True, "steps": [], "question": "",
                         "ask_id": "", "kind": "", "reply": "", "source": "rules"}
            self._thread = threading.Thread(target=self._live, args=(request, preview), daemon=True, name="soul-job")
            self._thread.start()

    def stop(self) -> None:
        if self.active:
            self._stop.set()
            self._answered.set()
            desktop_controller.stop("Stopped by user")

    def answer(self, ask_id: str, value: str) -> bool:
        """False when that question is over. Only "yes" lets a risky step go on."""
        if self._job.get("status") != "asking" or ask_id != self._job["ask_id"]:
            return False
        self._answer = value
        self._answered.set()
        return True

    def _ask(self, question: str, kind: str = "confirm") -> str:
        self._answered.clear()
        self._answer = None
        self._job.update(status="asking", question=question[:600], ask_id=f"soul-{uuid.uuid4().hex[:8]}", kind=kind)
        until = time.monotonic() + ANSWER_SECONDS
        while not self._answered.wait(0.2) and time.monotonic() < until and not desktop_controller.kill.stopped:
            pass
        answer = self._answer
        self._job.update(status="working", question="", ask_id="", kind="")
        self._check()
        if not answer or (kind == "confirm" and answer != "yes"):
            raise Stopped("Cancelled. Nothing more was done." if answer else "Nobody answered, so nothing more was done.")
        return answer

    def _check(self) -> None:
        if self._stop.is_set() or desktop_controller.kill.stopped:
            raise Stopped("Stopped by you.")

    def _note(self, text: str) -> None:
        self._job["steps"] = self._job["steps"] + [text[:300]]

    def _live(self, request: str, preview: bool) -> None:
        job = self._job
        try:
            reply, result = self._work(request, preview), "done"
        except Stopped as exc:
            reply, result = str(exc), "stopped"
        except (AgentError, LaptopError, AssistantError) as exc:
            stopped = self._stop.is_set() or desktop_controller.kill.stopped
            reply, result = ("Stopped by you.", "stopped") if stopped else (exc.message, "failed")
        except controls.ControlError as exc:
            reply, result = str(exc), "failed"
        except Exception as exc:  # the thread must always end with an answer for the user
            reply, result = f"That did not work: {exc}"[:300], "failed"
        self._ended = time.monotonic()
        assistant_session.add_turn(request, reply, "cancelled" if result == "stopped" else result, job["steps"], False, f"Soul · {job['source']}")
        job.update(status=result, reply=reply, thinking=False)

    # -- the work
    def _work(self, request: str, preview: bool) -> str:
        from features.assistant import instant_commands

        try:
            active_app = screen_reader.active_window().get("app", "") if screen_reader.IS_WINDOWS else ""
        except Exception:
            active_app = ""
        instant_match = instant_commands.match_instant(request, last_scroll=desktop_controller._last_scroll, app=active_app)
        if instant_match is not None:
            if preview:
                self._note(f"Would do: {instant_match.summary}")
                return "Nothing was done, because “Preview only” is on."
            self._job["thinking"] = False
            self._note(instant_match.summary)
            res = desktop_controller.instant(request, dry_run=False)
            return str(res.get("summary") or "Done.")
        items = laptop_service.items()["items"]
        steps = plain_steps(request, items) or self._plan(request, items)
        self._check()
        if preview:
            if steps:
                for step in steps:
                    self._note(f"Would do: {step['text']}")
            else:
                self._note(f"Would do: {desktop_controller.plan_step(request, dry_run=True)['summary']}")
            return "Nothing was done, because “Preview only” is on."
        if not steps:
            return self._by_screen(request)
        self._job["thinking"] = False
        window: Dict[str, Any] = {}
        said = ""
        for idx, step in enumerate(steps):
            self._check()
            self._note(step["text"])
            if step["do"] == "type":
                self._type(step["value"], window)
            else:
                before = screen_reader.active_window()["hwnd"]
                said = self._do(step)
                if step["do"] == "item" and any(s["do"] == "type" for s in steps[idx + 1:]):
                    window = self._opened(step["item"]["title"], before)
        return said if len(steps) == 1 and said else "Done."

    def _do(self, step: Step) -> str:
        if step["do"] == "control":
            desktop_controller.note_action("open", label=step["text"])
            return controls.apply(step["control"])
        if step["do"] == "url":
            desktop_controller.note_action("open_url", label=step["text"])
            webbrowser.open(step["url"])
            return f"{step['text']}: done."
        item = step["item"]
        desktop_controller.note_action("open", label=f"Opening {item['title']}")
        res = laptop_service.run(item["id"])
        if res["status"] == "confirm":
            self._ask(res["question"])
            res = laptop_service.run(item["id"], res["token"])
        return res["message"]

    def _opened(self, title: str, before: int) -> Dict[str, Any]:
        """The window of the app that was just opened, in front."""
        names = [w for w in _words(title) if len(w) > 2]
        for _ in range(50):
            self._check()
            time.sleep(0.2)
            window = screen_reader.active_window()
            if window["hwnd"] and (window["hwnd"] != before) and not is_portal_window(window) and any(n in f"{window['title']} {window['app']}".lower() for n in names):
                return window
        for window in screen_reader.list_windows():  # opened behind the others
            if not is_portal_window(window) and any(n in f"{window['title']} {window['app']}".lower() for n in names):
                desktop_controller.planner.bring_to_front(window["hwnd"])
                return window
        raise AgentError(504, f"{title} did not open in time, so nothing was typed.")

    def _type(self, text: str, window: Dict[str, Any]) -> None:
        if not window:
            raise AgentError(400, "Say which app to type in, for example: open Notepad and type hello.")
        question = question_for({"action": "type", "text": text}, None, window["app"], [])
        if question:
            self._ask(question)
            desktop_controller.planner.bring_to_front(window["hwnd"])
        time.sleep(0.6)
        if window["app"].lower() == "notepad.exe":
            desktop_controller.act("key", key="ctrl+t")  # a new tab: Notepad opens the last notes again, which must stay as they are
            time.sleep(0.5)
        now = screen_reader.active_window()
        if now["hwnd"] != window["hwnd"]:
            raise AgentError(409, "The active window changed, so nothing was typed.")
        if (screen_reader.focused_element() or {}).get("password"):
            raise AgentError(403, "This is a password field. Please type the password yourself.")
        desktop_controller.act("type", text=text)

    def _plan(self, request: str, items: List[Dict[str, Any]]) -> Optional[List[Step]]:
        """Soul's own small AI picks steps from a short list. None when the list does not fit the request."""
        asked = {w for w in _words(request) if len(w) > 2}
        if _NEEDS_EYES.search(request):
            return None
        near = [i for i in items if i["kind"] not in ("power", "project") and any(t in asked for t in _words(i["title"]) if len(t) > 2)][:14]
        if not near:
            return None
        tools = {(i["title"] if i["kind"] == "control" else f"Open {i['title']}"): i for i in near}
        choices = [*tools, "Search Google", "Search YouTube", "Type text", "Something else"]
        self._note("Thinking about the steps")
        try:
            steps, model = self._think(
                "You plan what to do on the laptop. Use only the listed actions, in order, as few as possible. `text` is what to search or type, "
                "otherwise empty. If the actions cannot do exactly what is asked, answer only with Something else.",
                f"Actions: {'; '.join(choices)}\nThe user asks: {request[:400]}",
                {"steps": {"type": "array", "minItems": 1, "maxItems": 4, "items": {"type": "object", "required": ["action", "text"], "properties": {
                    "action": {"type": "string", "enum": choices}, "text": {"type": "string"}}}}}, 60)
            found: List[Step] = []
            for step in steps["steps"][:4]:
                action, text = step["action"], " ".join(str(step["text"]).split())
                if action in tools:
                    found.append(_item_step(tools[action]))
                elif action in ("Search Google", "Search YouTube") and text:
                    found.append(_search_step(text, action.split()[1].lower()))
                elif action == "Type text" and text and found and set(_words(text)) <= set(_words(request)):  # only words the user gave
                    found.append({"do": "type", "value": text[:500], "text": f"Type “{text[:80]}”"})
                else:
                    return None
            self._job["source"] = f"{model} on this laptop"
            return found
        except (AssistantError, OSError, ValueError, KeyError, TypeError):
            return None

    def _by_screen(self, request: str) -> str:
        done: List[str] = []
        for _ in range(MAX_SCREEN_STEPS):
            self._check()
            self._job["thinking"] = True
            res = desktop_controller.plan_step(request, dry_run=False, history=done[-20:])
            self._check()
            self._job.update(thinking=False, source=f"{res['provider']} · {res['model']}")
            summary = res["summary"]
            if res["status"] == "done":
                return res["reason"] or "Finished."
            if res["status"] == "ask":
                said = self._ask(res["question"], "text")
                done.append(f"Asked the user: {res['question']} They answered: {said[:300]}")
                continue
            if res["status"] == "confirm":
                self._ask(res["question"])
                summary = desktop_controller.confirm(res["token"])["summary"]
            self._note(summary)
            done.append(summary)
            if len(done) >= 3 and len(set(done[-3:])) == 1:
                raise AgentError(409, "Stopped, because the AI repeated the same step three times. Try a more exact request.")
        raise AgentError(409, f"Stopped after {MAX_SCREEN_STEPS} steps. Ask again to continue.")


soul_jobs = SoulJobs()
