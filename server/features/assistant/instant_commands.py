"""Instant local desktop commands matched without calling any LLM.

Handles scrolling, page navigation, repeating the last scroll, tab switching,
zooming, browser shortcuts (only when a browser is active), global undo,
key chords, and clicks at the current pointer position.
"""

from __future__ import annotations

import math
import re
import time
import unicodedata
from dataclasses import dataclass
from typing import Any, Dict, Optional, Tuple

from features.assistant.input.keys import parse_combo

REPEAT_WINDOW_S = 15.0
DEFAULT_SCROLL_LINES = 5
MAX_SCROLL_LINES = 40
PAGE_SCROLL_LINES = 14
MAX_PAGES = 10

_POLITE = re.compile(r"^(?:(?:hey|hi|ok|okay)\s+)?(?:soul[,\s]+)?(?:please\s+|can you\s+|could you\s+)*", re.I)
_PLEASE_SUFFIX = re.compile(r"\s+please[.!]*$", re.I)
_SCROLL = re.compile(
    r"^scroll\s+(up|down)(?:\s+(?:by\s+)?(\d{1,3})(?:\s+(?:times|notches|steps|lines))?|\s+(a\s+(?:little\s+)?bit|a\s+little|a\s+lot|more))?$",
    re.I,
)
_NUM = {"a": 1, "one": 1, "1": 1, "two": 2, "three": 3, "four": 4, "five": 5}
_PAGE_SCROLL = re.compile(
    r"^(?:scroll|go|move)\s+(up|down)\s+(?:by\s+)?"
    r"(?:(half)\s+(?:a\s+|of\s+a\s+)?|(a|one|two|three|four|five|\d{1,2})\s+(?:full\s+|whole\s+|entire\s+)?)"
    r"(?:page|screen)s?$",
    re.I,
)
_PAGE_KEY = re.compile(r"^page\s+(up|down)$", re.I)
_ANOTHER_PAGE = re.compile(r"^(?:another|one\s+more|next)\s+(?:full\s+)?(?:page|screen)$|^another(?:\s+one)?$", re.I)
_TAB = re.compile(r"^(?:(?:go|switch)\s+to\s+)?(?:the\s+)?(next|previous|prev)\s+tab$", re.I)
_ZOOM = re.compile(r"^zoom\s+(in|out)$", re.I)
_CLICK = re.compile(r"^(?:(double|right)[\s-]+)?click(?:\s+(?:here|there|it|that))?$", re.I)
_REPEAT = re.compile(
    r"^(?:(again|once\s+more|one\s+more\s+time|keep\s+going|keep\s+scrolling|scroll\s+more|more)"
    r"|((?:a\s+)?(?:little|tiny|bit|wee)(?:\s+bit)?\s+more))$",
    re.I,
)

_SHORTCUT_PHRASES = {
    "find": r"find|find\s+(?:on|in)\s+(?:this\s+|the\s+)?page|(?:open|show)\s+(?:the\s+)?find(?:\s+bar)?|search\s+(?:on\s+)?(?:this|the)\s+page",
    "back": r"(?:go\s+)?back|go\s+back\s+a\s+page",
    "forward": r"go\s+forward",
    "reload": r"(?:reload|refresh)(?:\s+(?:the|this)\s+page)?",
    "new_tab": r"(?:open\s+)?(?:a\s+)?new\s+tab",
    "undo": r"undo(?:\s+(?:that|it|this))?",
    "redo": r"redo(?:\s+(?:that|it|this))?",
}
_SHORTCUT = re.compile("^(?:" + "|".join(f"(?P<{name}>{rx})" for name, rx in _SHORTCUT_PHRASES.items()) + ")$", re.I)
BROWSER_ONLY = frozenset({"find", "back", "forward", "reload", "new_tab"})

_BROWSER_NAMES = frozenset({
    "chrome", "msedge", "edge", "arc", "orion", "zen", "zen browser", "duckduckgo",
    "librewolf", "tor browser", "mullvad browser", "waterfox", "floorp", "vivaldi",
    "sigmaos", "dia", "comet", "thorium", "yandex", "whale", "naver whale",
    "epiphany", "gnome web", "konqueror",
})
_BROWSER_FAMILY = re.compile(
    r"^(?:google\s+chrome|chromium|microsoft\s+edge|mozilla\s+firefox|firefox|safari|brave(?:\s+browser)?|opera)(?:\s.*)?$"
)


def is_browser(app: str | None) -> bool:
    """True when `app` (window process or name) is a known web browser."""
    if not isinstance(app, str):
        return False
    name = re.sub(r"\.exe$", "", app.strip().lower()).strip()
    return name in _BROWSER_NAMES or bool(_BROWSER_FAMILY.match(name))


def _shortcut_combo(name: str) -> str:
    if name == "back":
        return "alt+left"
    if name == "forward":
        return "alt+right"
    key = {"find": "f", "reload": "r", "new_tab": "t", "undo": "z", "redo": "y"}[name]
    return f"ctrl+{key}"


@dataclass(frozen=True)
class InstantAction:
    kind: str  # scroll | key | click | double_click | right_click
    key: str = ""
    dx: int = 0
    dy: int = 0
    summary: str = ""


def _scaled(v: int, k: float) -> int:
    if not v:
        return 0
    return int(math.copysign(max(1, round(abs(v) * k)), v))


def match_instant(
    text: str,
    *,
    last_scroll: Optional[Tuple[float, int, int]] = None,
    now: Optional[float] = None,
    app: Optional[str] = None,
) -> Optional[InstantAction]:
    """Match a short desktop phrase to an instant local action, or None to fall back to AI."""
    if not isinstance(text, str) or "\n" in text.strip() or len(text) > 160:
        return None
    request = _POLITE.sub("", text.strip())
    if please := _PLEASE_SUFFIX.search(request):
        request = request[: please.start()].rstrip().removesuffix(",")
    s = request.replace("’", "'").rstrip(" .!").strip()
    if not s:
        return None
    low = unicodedata.normalize("NFC", s.lower()).lstrip("¡¿").strip()
    now_t = time.monotonic() if now is None else now

    # Quoted words are text, not shortcuts
    if not any(q in s for q in "\"'“”‘«»"):
        m = _SHORTCUT.match(low)
        if m and m.lastgroup:
            if m.lastgroup in BROWSER_ONLY and not is_browser(app):
                return None
            combo = _shortcut_combo(m.lastgroup)
            return InstantAction(kind="key", key=combo, summary=f"Press {combo}")

    m = _SCROLL.match(low)
    if m:
        # Windows wheel: negative dy scrolls down, positive dy scrolls up
        sign = -1 if m.group(1) == "down" else 1
        lines = DEFAULT_SCROLL_LINES
        if m.group(2):
            lines = int(m.group(2))
            if not 1 <= lines <= MAX_SCROLL_LINES:
                return None
        elif m.group(3):
            word = m.group(3)
            lines = 12 if "lot" in word else DEFAULT_SCROLL_LINES if word == "more" else 2
        return InstantAction(kind="scroll", dy=sign * lines, summary=f"Scroll {m.group(1).lower()} ({lines})")

    m = _PAGE_SCROLL.match(low)
    if m:
        sign = -1 if m.group(1) == "down" else 1
        if m.group(2):
            lines = max(2, PAGE_SCROLL_LINES // 2)
            return InstantAction(kind="scroll", dy=sign * lines, summary=f"Scroll {m.group(1).lower()} half a page")
        n = _NUM.get(m.group(3)) or int(m.group(3))
        if not 1 <= n <= MAX_PAGES:
            return None
        lines = min(MAX_SCROLL_LINES, n * PAGE_SCROLL_LINES)
        return InstantAction(kind="scroll", dy=sign * lines, summary=f"Scroll {m.group(1).lower()} {n} page{'s' if n != 1 else ''}")

    m = _PAGE_KEY.match(low)
    if m:
        direction = m.group(1).lower()
        key = "pagedown" if direction == "down" else "pageup"
        return InstantAction(kind="key", key=key, summary=f"Page {direction}")

    if _ANOTHER_PAGE.match(low):
        if last_scroll is not None:
            t, dx, dy = last_scroll
            if 0 <= now_t - t <= REPEAT_WINDOW_S and (dx or dy):
                return InstantAction(kind="scroll", dx=dx, dy=dy, summary="Scroll again")
        if low.startswith("another") and "page" not in low and "screen" not in low:
            return None
        return InstantAction(kind="scroll", dy=-PAGE_SCROLL_LINES, summary="Scroll down a page")

    m = _TAB.match(low)
    if m:
        combo = "ctrl+tab" if m.group(1) == "next" else "ctrl+shift+tab"
        return InstantAction(kind="key", key=combo, summary="Next tab" if m.group(1) == "next" else "Previous tab")

    m = _ZOOM.match(low)
    if m:
        direction = m.group(1).lower()
        combo = "ctrl+=" if direction == "in" else "ctrl+-"
        return InstantAction(kind="key", key=combo, summary=f"Zoom {direction}")

    verb_match = re.match(r"^press\s+(.+)$", s, re.I)
    if verb_match:
        chord = re.sub(r"^(?:the\s+)", "", verb_match.group(1), flags=re.I)
        chord = re.sub(r"\s+(?:key|keys)$", "", chord, flags=re.I).strip()
        words = chord.replace("+", " ").split()
        if not words or len(words) > 5:
            return None
        combo = "+".join(words)
        if not parse_combo(combo):
            return None
        return InstantAction(kind="key", key=combo.lower(), summary=f"Press {combo.lower()}")

    m = _CLICK.match(low)
    if m:
        mod = (m.group(1) or "").lower()
        if mod == "double":
            return InstantAction(kind="double_click", summary="Double-click here")
        if mod == "right":
            return InstantAction(kind="right_click", summary="Right-click here")
        return InstantAction(kind="click", summary="Click here")

    m = _REPEAT.match(low)
    if m and last_scroll is not None:
        t, dx, dy = last_scroll
        if 0 <= now_t - t <= REPEAT_WINDOW_S and (dx or dy):
            scale = 0.5 if m.group(2) else 1.0
            sdx, sdy = _scaled(dx, scale), _scaled(dy, scale)
            return InstantAction(kind="scroll", dx=sdx, dy=sdy, summary="Scroll a little more" if scale < 1 else "Scroll again")

    return None


def execute_instant(controller: Any, action: InstantAction, dry_run: bool = False) -> Dict[str, Any]:
    """Execute a matched InstantAction on the DesktopController."""
    if action.kind in {"click", "double_click", "right_click"}:
        from features.assistant.input.win32 import cursor_position

        cx, cy = cursor_position()
        res = controller.act(action.kind, x=cx, y=cy, dry_run=dry_run)
    elif action.kind == "scroll":
        res = controller.act("scroll", dx=action.dx, dy=action.dy, dry_run=dry_run)
    elif action.kind == "key":
        res = controller.act("key", key=action.key, dry_run=dry_run)
    else:
        return {"matched": False, "summary": "", "action": action.kind, "result": {}}
    return {"matched": True, "summary": action.summary, "action": action.kind, "result": res}
