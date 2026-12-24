"""
Which planned screen actions must be confirmed by the user first. Pure rules, no model involved,
so text on the screen cannot talk its way past them.
"""

from __future__ import annotations

import re
from typing import Any, Dict, List, Optional
from urllib.parse import urlsplit

from features.assistant.safety.command_gate import inspect_terminal_text

_RISKY = re.compile(
    r"\b(delete|remove|erase|discard|format|reset|uninstall|install|send|submit|post|publish|share|reply|tweet|"
    r"pay|buy|purchase|order|checkout|transfer|donate|subscribe|sign ?out|log ?out|sign ?in|log ?in|shut ?down|restart|"
    r"accept|agree|allow|authori[sz]e|approve|grant|confirm|yes|ok|run|execute|don't save|empty|overwrite|replace|"
    r"merge|push|deploy)\b", re.I)
_TERMINALS = {"cmd.exe", "powershell.exe", "pwsh.exe", "windowsterminal.exe", "wt.exe", "conhost.exe", "mintty.exe",
              "bash.exe", "wsl.exe"}
_SEARCH = re.compile(r"search|address|find|url", re.I)
_RISKY_COMBOS = {("option", "f4"), ("control", "w"), ("control", "shift", "w"), ("control", "s")}


def question_for(plan: Dict[str, Any], target: Optional[Dict[str, Any]], app: str, keys: List[str]) -> str:
    """The question to ask before running this action, or '' when it may run straight away."""
    action = plan["action"]
    name = (target or {}).get("name") or ""
    where = f"“{name}”" if name else "a spot on the screen that has no readable name"
    terminal = app.lower() in _TERMINALS

    if action == "open_url":
        parts = urlsplit(plan["url"])
        if parts.query or parts.username or len(plan["url"]) > 120:
            return f"Open this address? {plan['url'][:300]}"
        return ""
    if action in {"click", "double_click", "right_click"}:
        return f"Click {where} in {app or 'this window'}?" if not name or _RISKY.search(name) else ""
    if action == "type":
        text = plan["text"]
        danger = inspect_terminal_text(text)
        if danger:
            return f"Run a potentially risky command ({danger}) in {app or 'this window'}? {text[:300]}"
        if terminal or "\n" in text or "\r" in text:
            return f"Type this into {app or 'this window'}? {text[:300]}"
        return ""
    if action == "drag":
        return ""
    if action == "key":
        if not keys:
            return ""
        shown = "+".join(keys)
        if terminal or tuple(keys) in _RISKY_COMBOS or keys[-1] == "forwarddelete":
            return f"Press {shown} in {app or 'this window'}?"
        if keys[-1] == "return" and not _SEARCH.search(name):
            return f"Press {shown} on {where} in {app or 'this window'}?"
        if keys[-1] == "space" and _RISKY.search(name):
            return f"Press {shown} on {where}?"
    return ""
