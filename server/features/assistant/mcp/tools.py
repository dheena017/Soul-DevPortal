"""MCP tool registry: 20 Soul Assistant tools across 7 categories."""

from __future__ import annotations

import json
from dataclasses import dataclass
from typing import Any, Callable, Dict, List

from features.assistant import github_tool, screen_reader, web_lookup
from features.assistant.audio import audio_service
from features.assistant.brain import robot_brain
from features.assistant.desktop_controller import desktop_controller
from features.assistant.routines import routine_store
from features.assistant.service import assistant_service
from features.assistant.session import assistant_session
from features.assistant.soul_jobs import soul_jobs
from features.laptop import controls
from features.laptop.service import laptop_service
from shared.redact import redact


@dataclass(frozen=True)
class ToolDef:
    name: str
    category: str
    description: str
    input_schema: Dict[str, Any]
    requires_control: bool
    handler: Callable[[Dict[str, Any]], Any]


def _require_control() -> None:
    if not assistant_session.control_enabled():
        raise PermissionError("Desktop control is off. Turn it on in the assistant settings first.")


def _str(args: Dict[str, Any], key: str, default: str = "") -> str:
    val = args.get(key)
    return default if val is None else str(val).strip()


def _int(args: Dict[str, Any], key: str, default: int, lo: int | None = None, hi: int | None = None) -> int:
    val = args.get(key)
    out = default if val is None else int(val)
    if lo is not None:
        out = max(lo, out)
    if hi is not None:
        out = min(hi, out)
    return out


def _float(args: Dict[str, Any], key: str, default: float, lo: float | None = None, hi: float | None = None) -> float:
    val = args.get(key)
    out = default if val is None else float(val)
    if lo is not None:
        out = max(lo, out)
    if hi is not None:
        out = min(hi, out)
    return out


def _str_list(args: Dict[str, Any], key: str, limit: int = 20) -> List[str]:
    val = args.get(key)
    if val is None:
        return []
    if not isinstance(val, list):
        raise ValueError(f"'{key}' must be an array of strings.")
    return [str(x) for x in val[:limit]]


def _safe_text(val: Any) -> str:
    return redact(json.dumps(val, ensure_ascii=False, indent=2) if not isinstance(val, str) else val)


def _desktop_status(_args: Dict[str, Any]) -> Dict[str, Any]:
    try:
        active = screen_reader.active_window() if screen_reader.IS_WINDOWS else {"hwnd": 0, "title": "", "app": ""}
    except Exception:
        active = {"hwnd": 0, "title": "", "app": ""}
    return {
        **desktop_controller.status(),
        "control_enabled": assistant_session.control_enabled(),
        "active_window": active,
    }


def _desktop_observe(args: Dict[str, Any]) -> Dict[str, Any]:
    _require_control()
    include_shot = bool(args.get("include_screenshot", False))
    max_width = _int(args, "max_width", 1280, lo=64, hi=4096)
    quality = _int(args, "quality", 70, lo=10, hi=95)
    seen = desktop_controller.planner.observe()
    from features.assistant.input.win32 import cursor_position

    cx, cy = cursor_position()
    result: Dict[str, Any] = {
        "window": seen["window"],
        "is_portal": seen["is_portal"],
        "elements": seen["elements"][:60],
        "windows": seen["windows"],
        "cursor": {"x": int(cx), "y": int(cy)},
    }
    if include_shot:
        shot = desktop_controller.screenshot(max_width=max_width, quality=quality)
        data_url = shot.pop("image_data_url", "")
        b64 = data_url.split(",", 1)[1] if "," in data_url else data_url
        result["_mcp_content"] = [
            {"type": "text", "text": _safe_text({**result, "screenshot": shot})},
            {"type": "image", "data": b64, "mimeType": "image/jpeg"},
        ]
    return result


def _desktop_displays(_args: Dict[str, Any]) -> Dict[str, Any]:
    displays = desktop_controller.displays()
    return {"count": len(displays), "displays": displays}


def _desktop_act(args: Dict[str, Any]) -> Dict[str, Any]:
    dry_run = bool(args.get("dry_run", False))
    if not dry_run:
        _require_control()
    modifiers = _str_list(args, "modifiers", limit=6) if args.get("modifiers") is not None else None
    return desktop_controller.act(
        action=_str(args, "action"),
        x=args.get("x"),
        y=args.get("y"),
        x2=args.get("x2"),
        y2=args.get("y2"),
        button=_str(args, "button", "left") or "left",
        text=args.get("text"),
        key=args.get("key"),
        modifiers=modifiers,
        dx=_int(args, "dx", 0, lo=-20, hi=20),
        dy=_int(args, "dy", 0, lo=-20, hi=20),
        dry_run=dry_run,
    )


def _desktop_instant(args: Dict[str, Any]) -> Dict[str, Any]:
    dry_run = bool(args.get("dry_run", False))
    if not dry_run:
        _require_control()
    phrase = _str(args, "phrase")
    if not phrase:
        raise ValueError("phrase is required.")
    return desktop_controller.instant(phrase, dry_run=dry_run)


def _desktop_focus_window(args: Dict[str, Any]) -> Dict[str, Any]:
    hwnd = args.get("hwnd")
    title = _str(args, "title").lower()
    if not hwnd and not title:
        return {"windows": screen_reader.list_windows() if screen_reader.IS_WINDOWS else []}
    _require_control()
    if hwnd is not None and hwnd != "":
        desktop_controller.planner.bring_to_front(int(hwnd))
        return {"focused": int(hwnd)}
    windows = screen_reader.list_windows() if screen_reader.IS_WINDOWS else []
    match = next((w for w in windows if title in w["title"].lower() or title in w["app"].lower()), None)
    if not match:
        raise ValueError(f"No open window matching '{title}'.")
    desktop_controller.planner.bring_to_front(match["hwnd"])
    return {"focused": match}


def _desktop_plan_step(args: Dict[str, Any]) -> Dict[str, Any]:
    _require_control()
    goal = _str(args, "goal")
    if not goal:
        raise ValueError("goal is required.")
    return desktop_controller.plan_step(
        goal=goal,
        provider=args.get("provider"),
        model=args.get("model"),
        dry_run=bool(args.get("dry_run", True)),
        history=_str_list(args, "history", limit=20),
    )


def _desktop_confirm(args: Dict[str, Any]) -> Dict[str, Any]:
    _require_control()
    token = _str(args, "token")
    if not token:
        raise ValueError("token is required.")
    return desktop_controller.confirm(token)


def _desktop_stop(args: Dict[str, Any]) -> Dict[str, Any]:
    soul_jobs.stop()
    return desktop_controller.stop(_str(args, "reason", "Stopped via MCP") or "Stopped via MCP")


def _audio_status(_args: Dict[str, Any]) -> Dict[str, Any]:
    return audio_service.status()


def _audio_listen(args: Dict[str, Any]) -> Dict[str, Any]:
    return audio_service.listen_once(
        max_seconds=_float(args, "max_seconds", 12.0, lo=2.0, hi=30.0),
        silence_timeout_s=_float(args, "silence_timeout_s", 6.0, lo=2.0, hi=20.0),
        engine=args.get("engine"),
        language=args.get("language"),
    )


def _audio_transcribe(args: Dict[str, Any]) -> Dict[str, Any]:
    audio_b64 = _str(args, "audio_base64")
    if not audio_b64:
        raise ValueError("audio_base64 is required.")
    return audio_service.transcribe_base64(
        audio_b64,
        engine=args.get("engine"),
        language=args.get("language"),
    )


def _laptop_list_items(args: Dict[str, Any]) -> Dict[str, Any]:
    query = _str(args, "query").lower()
    kind = _str(args, "kind").lower()
    items = laptop_service.items().get("items", [])
    if kind:
        items = [i for i in items if i.get("kind") == kind]
    if query:
        items = [i for i in items if query in i.get("title", "").lower() or query in i.get("category", "").lower()]
    return {"count": len(items), "items": items[:100]}


def _laptop_control(args: Dict[str, Any]) -> Dict[str, Any]:
    _require_control()
    phrase = _str(args, "phrase")
    item_id = _str(args, "item_id")
    if phrase:
        parsed = controls.understand(phrase)
        if not parsed:
            raise ValueError(f"Could not understand control phrase: '{phrase}'.")
        return {"status": "done", "message": controls.apply(parsed)}
    if item_id:
        token = args.get("token")
        return laptop_service.run(item_id, str(token) if token is not None else None)
    raise ValueError("Provide either 'phrase' or 'item_id'.")


def _assistant_ask(args: Dict[str, Any]) -> Dict[str, Any]:
    prompt = _str(args, "prompt")
    if not prompt:
        raise ValueError("prompt is required.")
    provider = _str(args, "provider") or None
    model = _str(args, "model") or None
    return web_lookup.converse(
        assistant_service.ask,
        prompt,
        lambda _q: None,
        recent=assistant_session.recent_talk(),
        local=(provider or assistant_service.get_config()["provider"]) == "ollama",
        provider=provider,
        model=model,
        skill=_str(args, "skill", "general") or "general",
    )


def _web_search(args: Dict[str, Any]) -> Dict[str, Any]:
    query = _str(args, "query")
    if not query:
        raise ValueError("query is required.")
    results = web_lookup.look_up(query)
    return {"query": query, "count": len(results), "results": results}


def _github_monitor(args: Dict[str, Any]) -> Dict[str, Any]:
    action = _str(args, "action", "list").lower() or "list"
    words = _str(args, "words")
    return github_tool.run(action, words)


def _routines_manage(args: Dict[str, Any]) -> Dict[str, Any]:
    action = _str(args, "action", "list").lower() or "list"
    name = _str(args, "name")
    if action == "list":
        return {"routines": routine_store.list()}
    if action == "save":
        steps = _str_list(args, "steps", limit=12)
        return {"routines": routine_store.save(name, steps)}
    if action == "delete":
        return {"routines": routine_store.delete(name)}
    raise ValueError("action must be 'list', 'save', or 'delete'.")


def _soul_brain(args: Dict[str, Any]) -> Dict[str, Any]:
    action = _str(args, "action", "status").lower() or "status"
    if action == "status":
        return {**robot_brain.state(), "job": soul_jobs.state()}
    if action == "add_topic":
        topic = _str(args, "topic")
        if not topic:
            raise ValueError("topic is required.")
        robot_brain.hear_topic(topic)
        return robot_brain.state()
    if action == "start_free_time":
        robot_brain.give_free_time()
        return robot_brain.state()
    if action == "stop_free_time":
        robot_brain.stop()
        return robot_brain.state()
    if action == "start_job":
        _require_control()
        if assistant_session.busy():
            raise RuntimeError("The assistant is working. Stop it first, or wait until it finishes.")
        req = _str(args, "request")
        if not req:
            raise ValueError("request is required.")
        soul_jobs.start(req, bool(args.get("preview", False)))
        return {"job": soul_jobs.state()}
    if action == "stop_job":
        soul_jobs.stop()
        return {"job": soul_jobs.state()}
    raise ValueError("action must be status, add_topic, start_free_time, stop_free_time, start_job, or stop_job.")


def _workspace_projects(_args: Dict[str, Any]) -> Dict[str, Any]:
    from shared.paths import ROOT_PROJECTS_JSON

    try:
        data = json.loads(ROOT_PROJECTS_JSON.read_text(encoding="utf-8"))
        if isinstance(data, dict) and "projects" in data:
            return {"projects": data["projects"]}
        return {"projects": data}
    except Exception as exc:
        return {"projects": [], "error": str(exc)}


TOOLS: List[ToolDef] = [
    # Desktop Vision & Control (9)
    ToolDef("desktop_status", "Desktop", "Get desktop controller status, displays, active window, control switch, killswitch, and recent action.", {"type": "object", "properties": {}}, False, _desktop_status),
    ToolDef("desktop_observe", "Desktop", "Observe active window, visible windows, UIA elements, cursor, and optional JPEG screenshot.", {"type": "object", "properties": {"include_screenshot": {"type": "boolean"}, "max_width": {"type": "integer"}, "quality": {"type": "integer"}}}, True, _desktop_observe),
    ToolDef("desktop_displays", "Desktop", "List connected displays and pixel geometries.", {"type": "object", "properties": {}}, False, _desktop_displays),
    ToolDef("desktop_act", "Desktop", "Execute a mouse or keyboard action (move, click, double_click, right_click, drag, scroll, type, key).", {"type": "object", "required": ["action"], "properties": {"action": {"type": "string", "enum": ["move", "click", "double_click", "right_click", "drag", "scroll", "type", "key"]}, "x": {"type": "number"}, "y": {"type": "number"}, "x2": {"type": "number"}, "y2": {"type": "number"}, "button": {"type": "string"}, "text": {"type": "string"}, "key": {"type": "string"}, "modifiers": {"type": "array", "items": {"type": "string"}}, "dx": {"type": "integer"}, "dy": {"type": "integer"}, "dry_run": {"type": "boolean"}}}, True, _desktop_act),
    ToolDef("desktop_instant", "Desktop", "Run an instant local desktop command (e.g. 'scroll down 5', 'next tab', 'zoom in', 'press ctrl+l').", {"type": "object", "required": ["phrase"], "properties": {"phrase": {"type": "string"}, "dry_run": {"type": "boolean"}}}, True, _desktop_instant),
    ToolDef("desktop_focus_window", "Desktop", "List open windows or bring one to the front by title substring or hwnd.", {"type": "object", "properties": {"title": {"type": "string"}, "hwnd": {"type": "integer"}}}, False, _desktop_focus_window),
    ToolDef("desktop_plan_step", "Desktop", "Observe the screen and ask the configured AI for one desktop action.", {"type": "object", "required": ["goal"], "properties": {"goal": {"type": "string"}, "provider": {"type": "string"}, "model": {"type": "string"}, "dry_run": {"type": "boolean"}, "history": {"type": "array", "items": {"type": "string"}}}}, True, _desktop_plan_step),
    ToolDef("desktop_confirm", "Desktop", "Approve and execute a single pending risky desktop action token.", {"type": "object", "required": ["token"], "properties": {"token": {"type": "string"}}}, True, _desktop_confirm),
    ToolDef("desktop_stop", "Desktop", "Trigger the emergency stop killswitch immediately.", {"type": "object", "properties": {"reason": {"type": "string"}}}, False, _desktop_stop),
    # Audio & Voice (3)
    ToolDef("audio_status", "Audio", "Check microphone availability, VAD state, active STT engine, and supported languages.", {"type": "object", "properties": {}}, False, _audio_status),
    ToolDef("audio_listen", "Audio", "Capture one voice utterance from the laptop microphone via EnergyVAD and transcribe it.", {"type": "object", "properties": {"max_seconds": {"type": "number"}, "silence_timeout_s": {"type": "number"}, "engine": {"type": "string"}, "language": {"type": "string"}}}, False, _audio_listen),
    ToolDef("audio_transcribe", "Audio", "Transcribe base64-encoded 16-bit PCM WAV audio and detect multilingual stop words.", {"type": "object", "required": ["audio_base64"], "properties": {"audio_base64": {"type": "string"}, "engine": {"type": "string"}, "language": {"type": "string"}}}, False, _audio_transcribe),
    # Laptop & System (2)
    ToolDef("laptop_list_items", "Laptop", "List apps, folders, settings, and quick controls available on this laptop.", {"type": "object", "properties": {"query": {"type": "string"}, "kind": {"type": "string"}}}, False, _laptop_list_items),
    ToolDef("laptop_control", "Laptop", "Run a laptop control phrase (volume, brightness, mute, media) or launch an app/folder by item_id.", {"type": "object", "properties": {"phrase": {"type": "string"}, "item_id": {"type": "string"}, "token": {"type": "string"}}}, True, _laptop_control),
    # AI & Web (2)
    ToolDef("assistant_ask", "AI & Web", "Ask the configured AI assistant with live web and GitHub tool routing.", {"type": "object", "required": ["prompt"], "properties": {"prompt": {"type": "string"}, "provider": {"type": "string"}, "model": {"type": "string"}, "skill": {"type": "string"}}}, False, _assistant_ask),
    ToolDef("web_search", "AI & Web", "Search live web results, news, weather, or Wikipedia without needing an API key.", {"type": "object", "required": ["query"], "properties": {"query": {"type": "string"}}}, False, _web_search),
    # GitHub Monitor (1)
    ToolDef("github_monitor", "GitHub", "Use Soul's GitHub Monitor (find, about, watch, unwatch, follow, list, check, open).", {"type": "object", "required": ["action"], "properties": {"action": {"type": "string", "enum": ["find", "about", "watch", "unwatch", "follow", "list", "check", "open"]}, "words": {"type": "string"}}}, False, _github_monitor),
    # Routines & Soul Brain (2)
    ToolDef("routines_manage", "Routines & Brain", "List, save, or delete multi-step voice/text routines.", {"type": "object", "required": ["action"], "properties": {"action": {"type": "string", "enum": ["list", "save", "delete"]}, "name": {"type": "string"}, "steps": {"type": "array", "items": {"type": "string"}}}}, False, _routines_manage),
    ToolDef("soul_brain", "Routines & Brain", "Inspect Soul's memory, add curiosity topics, control free time, or start/stop a Soul laptop job.", {"type": "object", "required": ["action"], "properties": {"action": {"type": "string", "enum": ["status", "add_topic", "start_free_time", "stop_free_time", "start_job", "stop_job"]}, "topic": {"type": "string"}, "request": {"type": "string"}, "preview": {"type": "boolean"}}}, False, _soul_brain),
    # Workspace (1)
    ToolDef("workspace_projects", "Workspace", "List Soul DevPortal projects, ports, stacks, and paths.", {"type": "object", "properties": {}}, False, _workspace_projects),
]

TOOL_MAP: Dict[str, ToolDef] = {t.name: t for t in TOOLS}
