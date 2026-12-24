"""Native desktop input layer (Win32 SendInput, DPI-aware multi-monitor geometry, Esc-twice hook)."""

from .events import HeldState, OSEvent
from .interrupt import ESC_KEYCODE, UserInputMonitor
from .keys import KEY_CODES, MODIFIERS, flags_for, normalize_key, parse_combo
from .mapping import Mapping
from .win32 import OUR_TAG, DisplayGeometry, cursor_position, ensure_dpi_aware, list_displays

__all__ = [
    "DisplayGeometry",
    "ESC_KEYCODE",
    "HeldState",
    "KEY_CODES",
    "MODIFIERS",
    "Mapping",
    "OSEvent",
    "OUR_TAG",
    "UserInputMonitor",
    "cursor_position",
    "ensure_dpi_aware",
    "flags_for",
    "list_displays",
    "normalize_key",
    "parse_combo",
]
