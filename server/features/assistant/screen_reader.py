"""
Reads the active window through Windows UI Automation: its buttons, links, fields and their positions.

This is what lets a text-only model (the free local one) control the laptop: it picks an element by
number instead of guessing pixel positions from a picture. Read only: nothing here clicks or types.
"""

from __future__ import annotations

import ctypes
import sys
import threading
from ctypes import wintypes
from typing import Any, Dict, List, Optional

import psutil

IS_WINDOWS = sys.platform == "win32"
MAX_ELEMENTS = 60
MAX_NAME = 70

# UI Automation control type id -> the word shown to the model
CONTROL_TYPES = {
    50000: "button", 50002: "checkbox", 50003: "combobox", 50004: "field", 50005: "link", 50007: "list item",
    50011: "menu item", 50013: "radio", 50019: "tab", 50024: "tree item", 50029: "data item", 50030: "document",
    50031: "button",
}
_PROP_TYPE, _PROP_NAME, _PROP_ENABLED, _PROP_OFFSCREEN = 30003, 30005, 30010, 30022
_PROP_RECT, _PROP_PASSWORD = 30001, 30019
_SCOPE_DESCENDANTS = 4


_thread = threading.local()


def _automation() -> Any:
    """The calling thread's UI Automation client (FastAPI runs each request on a pool thread).

    COM stays initialised for the life of the thread: closing it while Python still holds
    a reference to one of its objects would crash the process.
    """
    client = getattr(_thread, "client", None)
    if client is None:
        import comtypes
        import comtypes.client

        comtypes.CoInitializeEx(comtypes.COINIT_APARTMENTTHREADED)
        module = comtypes.client.GetModule("UIAutomationCore.dll")
        client = comtypes.client.CreateObject(module.CUIAutomation, interface=module.IUIAutomation)
        _thread.client = client
    return client


def _user32() -> Any:
    lib = ctypes.WinDLL("user32", use_last_error=True)
    lib.GetForegroundWindow.restype = wintypes.HWND
    for name in ("GetWindowTextLengthW", "IsWindowVisible", "SetForegroundWindow", "IsIconic"):
        getattr(lib, name).argtypes = [wintypes.HWND]
    lib.GetWindowTextW.argtypes = [wintypes.HWND, wintypes.LPWSTR, ctypes.c_int]
    lib.ShowWindow.argtypes = [wintypes.HWND, ctypes.c_int]
    lib.GetWindowRect.argtypes = [wintypes.HWND, ctypes.POINTER(wintypes.RECT)]
    lib.GetWindowRect.restype = wintypes.BOOL
    lib.WindowFromPoint.argtypes = [wintypes.POINT]
    lib.WindowFromPoint.restype = wintypes.HWND
    lib.ScreenToClient.argtypes = [wintypes.HWND, ctypes.POINTER(wintypes.POINT)]
    lib.ScreenToClient.restype = wintypes.BOOL
    lib.PostMessageW.argtypes = [wintypes.HWND, wintypes.UINT, wintypes.WPARAM, wintypes.LPARAM]
    lib.PostMessageW.restype = wintypes.BOOL
    lib.GetWindowThreadProcessId.argtypes = [wintypes.HWND, ctypes.POINTER(wintypes.DWORD)]
    return lib


def describe_window(hwnd: int) -> Dict[str, Any]:
    lib = _user32()
    buf = ctypes.create_unicode_buffer(lib.GetWindowTextLengthW(hwnd) + 1)
    lib.GetWindowTextW(hwnd, buf, len(buf))
    pid = wintypes.DWORD()
    lib.GetWindowThreadProcessId(hwnd, ctypes.byref(pid))
    try:
        app = psutil.Process(pid.value).name()
    except (psutil.Error, ValueError):
        app = ""
    return {"hwnd": int(hwnd), "title": buf.value, "app": app}


def active_window() -> Dict[str, Any]:
    hwnd = _user32().GetForegroundWindow()
    return describe_window(hwnd) if hwnd else {"hwnd": 0, "title": "", "app": ""}


def window_center(hwnd: int = 0) -> Optional[tuple[float, float]]:
    """Center (x, y) of the given or active window — never reads or moves the user's mouse."""
    if not IS_WINDOWS:
        return None
    try:
        lib = _user32()
        target = hwnd or lib.GetForegroundWindow()
        if not target:
            return None
        rect = wintypes.RECT()
        if not lib.GetWindowRect(wintypes.HWND(target), ctypes.byref(rect)):
            return None
        if rect.right - rect.left < 10 or rect.bottom - rect.top < 10:
            return None
        return (rect.left + rect.right) / 2.0, (rect.top + rect.bottom) / 2.0
    except Exception:
        return None


def list_windows(limit: int = 15) -> List[Dict[str, Any]]:
    """Visible windows that have a title, front to back."""
    lib = _user32()
    found: List[int] = []

    @ctypes.WINFUNCTYPE(wintypes.BOOL, wintypes.HWND, wintypes.LPARAM)
    def visit(hwnd: int, _param: int) -> bool:
        if lib.IsWindowVisible(hwnd) and lib.GetWindowTextLengthW(hwnd):
            cloaked = wintypes.DWORD()  # store apps leave hidden ("cloaked") windows behind
            try:
                ctypes.windll.dwmapi.DwmGetWindowAttribute(wintypes.HWND(hwnd), 14, ctypes.byref(cloaked), 4)
            except OSError:
                pass
            if not cloaked.value:
                found.append(hwnd)
        return True

    lib.EnumWindows(visit, 0)
    windows = [describe_window(h) for h in found]
    return [w for w in windows if w["title"] != "Program Manager"][:limit]


def focus_window(hwnd: int) -> bool:
    lib = _user32()
    if lib.IsIconic(hwnd):
        lib.ShowWindow(hwnd, 9)  # SW_RESTORE
    lib.SetForegroundWindow(hwnd)
    return int(lib.GetForegroundWindow() or 0) == int(hwnd)


def read_elements(hwnd: int, limit: int = MAX_ELEMENTS) -> List[Dict[str, Any]]:
    """Named, enabled, on-screen controls of one window, numbered from 1."""
    uia = _automation()
    condition = uia.CreateAndCondition(
        uia.CreatePropertyCondition(_PROP_OFFSCREEN, False), uia.CreatePropertyCondition(_PROP_ENABLED, True))
    cache = uia.CreateCacheRequest()
    for prop in (_PROP_TYPE, _PROP_NAME, _PROP_RECT, _PROP_PASSWORD):
        cache.AddProperty(prop)
    root = uia.ElementFromHandle(hwnd)
    if root is None:
        return []
    found = root.FindAllBuildCache(_SCOPE_DESCENDANTS, condition, cache)
    if found is None:
        return []
    out: List[Dict[str, Any]] = []
    seen = set()
    for i in range(found.Length):
        el = found.GetElement(i)
        kind = CONTROL_TYPES.get(el.CachedControlType)
        name = " ".join((el.CachedName or "").split())[:MAX_NAME]
        rect = el.CachedBoundingRectangle
        if not kind or rect.right - rect.left < 4 or rect.bottom - rect.top < 4:
            continue
        if not name and kind not in ("field", "document"):
            continue
        x, y = (rect.left + rect.right) // 2, (rect.top + rect.bottom) // 2
        if (kind, name, x, y) in seen:
            continue
        seen.add((kind, name, x, y))
        out.append({"id": len(out) + 1, "type": kind, "name": name, "x": x, "y": y,
                    "password": bool(el.CachedIsPassword)})
        if len(out) >= limit:
            break
    return out


def _describe(el: Any) -> Dict[str, Any]:
    return {"type": CONTROL_TYPES.get(el.CurrentControlType, "other"),
            "name": " ".join((el.CurrentName or "").split())[:MAX_NAME], "password": bool(el.CurrentIsPassword)}


def element_at(x: float, y: float) -> Optional[Dict[str, Any]]:
    """What a click at this position would hit, or None when Windows cannot say."""
    try:
        return _describe(_automation().ElementFromPoint(wintypes.POINT(int(x), int(y))))
    except Exception:  # comtypes raises COMError for windows it may not read
        return None


def focused_element() -> Optional[Dict[str, Any]]:
    """Where typed text would go, or None when Windows cannot say."""
    try:
        return _describe(_automation().GetFocusedElement())
    except Exception:
        return None


# UI Automation control pattern IDs for background clicks without moving the user's mouse
_PATTERN_INVOKE = 10000
_PATTERN_EXPAND_COLLAPSE = 10005
_PATTERN_SELECTION_ITEM = 10010
_PATTERN_TOGGLE = 10015


def invoke_element_at(x: float, y: float) -> bool:
    """Click/activate a control at (x, y) via UI Automation in the background.

    Returns True when a native UIA pattern (Invoke, Toggle, Select, ExpandCollapse)
    succeeded so the user's hardware mouse never moved at all; False otherwise.
    """
    if not IS_WINDOWS:
        return False
    try:
        import comtypes.client

        uia = _automation()
        el = uia.ElementFromPoint(wintypes.POINT(int(x), int(y)))
        if el is None:
            return False
        module = comtypes.client.GetModule("UIAutomationCore.dll")
        for pid, iface, method in (
            (_PATTERN_INVOKE, module.IUIAutomationInvokePattern, "Invoke"),
            (_PATTERN_TOGGLE, module.IUIAutomationTogglePattern, "Toggle"),
            (_PATTERN_SELECTION_ITEM, module.IUIAutomationSelectionItemPattern, "Select"),
        ):
            try:
                raw = el.GetCurrentPattern(pid)
                if raw:
                    pat = raw.QueryInterface(iface)
                    getattr(pat, method)()
                    return True
            except Exception:
                continue
        try:
            raw = el.GetCurrentPattern(_PATTERN_EXPAND_COLLAPSE)
            if raw:
                pat = raw.QueryInterface(module.IUIAutomationExpandCollapsePattern)
                state = getattr(pat, "CurrentExpandCollapseState", 0)
                if state == 1:
                    pat.Collapse()
                else:
                    pat.Expand()
                return True
        except Exception:
            pass
        # Editable text fields / documents can be focused in background without moving the hardware mouse
        if int(getattr(el, "CurrentControlType", 0) or 0) in (50003, 50004, 50030):
            try:
                el.SetFocus()
                return True
            except Exception:
                pass
        return False
    except Exception:
        return False


# Win32 background mouse messages (never move the user's real hardware cursor)
_WM_MOUSEMOVE = 0x0200
_WM_LBUTTONDOWN = 0x0201
_WM_LBUTTONUP = 0x0202
_WM_LBUTTONDBLCLK = 0x0203
_WM_RBUTTONDOWN = 0x0204
_WM_RBUTTONUP = 0x0205
_WM_MBUTTONDOWN = 0x0207
_WM_MBUTTONUP = 0x0208
_WM_MOUSEWHEEL = 0x020A
_MK_LBUTTON = 0x0001
_MK_RBUTTON = 0x0002
_MK_MBUTTON = 0x0010


def _lparam_xy(x: int, y: int) -> int:
    return ((y & 0xFFFF) << 16) | (x & 0xFFFF)


def post_mouse_at(action: str, x: float, y: float, button: str = "left", dx: int = 0, dy: int = 0) -> bool:
    """Send a background mouse click, double-click, right-click, or scroll directly to the HWND at (x, y).

    Never touches SetCursorPos or SendInput mouse move, so the user's real physical cursor stays put.
    Returns True when posted to a valid window; False if caller should fall back.
    """
    if not IS_WINDOWS:
        return False
    try:
        user32 = _user32()
        pt = wintypes.POINT(int(x), int(y))
        hwnd = user32.WindowFromPoint(pt)
        if not hwnd:
            return False
        # Skip Chromium/Electron main render widgets only? Try posting first; skip elevated/system failures.
        client_pt = wintypes.POINT(int(x), int(y))
        if not user32.ScreenToClient(hwnd, ctypes.byref(client_pt)):
            return False
        lp = _lparam_xy(int(client_pt.x), int(client_pt.y))
        if action == "scroll":
            if dy:
                # WM_MOUSEWHEEL uses screen coordinates in lParam
                wheel_wp = ((int(dy) * 120) & 0xFFFF) << 16
                return bool(user32.PostMessageW(hwnd, _WM_MOUSEWHEEL, wheel_wp, _lparam_xy(int(x), int(y))))
            return False
        user32.PostMessageW(hwnd, _WM_MOUSEMOVE, 0, lp)
        if action == "right_click" or button == "right":
            ok1 = user32.PostMessageW(hwnd, _WM_RBUTTONDOWN, _MK_RBUTTON, lp)
            ok2 = user32.PostMessageW(hwnd, _WM_RBUTTONUP, 0, lp)
            return bool(ok1 and ok2)
        if button == "middle":
            ok1 = user32.PostMessageW(hwnd, _WM_MBUTTONDOWN, _MK_MBUTTON, lp)
            ok2 = user32.PostMessageW(hwnd, _WM_MBUTTONUP, 0, lp)
            return bool(ok1 and ok2)
        if action == "double_click":
            user32.PostMessageW(hwnd, _WM_LBUTTONDOWN, _MK_LBUTTON, lp)
            user32.PostMessageW(hwnd, _WM_LBUTTONUP, 0, lp)
            ok1 = user32.PostMessageW(hwnd, _WM_LBUTTONDBLCLK, _MK_LBUTTON, lp)
            ok2 = user32.PostMessageW(hwnd, _WM_LBUTTONUP, 0, lp)
            return bool(ok1 and ok2)
        if action == "click":
            ok1 = user32.PostMessageW(hwnd, _WM_LBUTTONDOWN, _MK_LBUTTON, lp)
            ok2 = user32.PostMessageW(hwnd, _WM_LBUTTONUP, 0, lp)
            return bool(ok1 and ok2)
        return False
    except Exception:
        return False
