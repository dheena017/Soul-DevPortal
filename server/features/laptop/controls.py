"""
Sound, screen brightness and media keys.

Everything here goes straight to Windows, so it works without an AI and without looking at the screen.
"""

from __future__ import annotations

import ctypes
import re
import sys
from typing import Any, Callable, Dict, Optional, Tuple

IS_WINDOWS = sys.platform == "win32"
STEP = 10  # per cent, for "up" and "down"
LEVELS = ("volume", "brightness")
_KEYS = {"play": 0xB3, "next": 0xB0, "previous": 0xB1}
_KEY_UP = 2


class ControlError(Exception):
    """Something this laptop cannot do, in words for the user."""


def _with_com(work: Callable[[], Any]) -> Any:
    """Windows' COM has to be started and ended on every server thread that uses it."""
    if not IS_WINDOWS:
        raise ControlError("This works on Windows only.")
    import comtypes

    comtypes.CoInitialize()
    try:
        return work()
    except (OSError, comtypes.COMError) as exc:
        raise ControlError("This laptop does not allow that right now.") from exc
    finally:
        comtypes.CoUninitialize()


# -- sound

def _speaker() -> Any:
    """The volume of the speaker or headphones in use (Windows' IAudioEndpointVolume)."""
    import comtypes
    from comtypes import COMMETHOD, GUID, HRESULT, IUnknown
    from ctypes import POINTER, c_float, c_int, c_uint, c_void_p

    class Volume(IUnknown):
        _iid_ = GUID("{5CDF2C82-841E-4546-9722-0CF74078229A}")
        _methods_ = [
            COMMETHOD([], HRESULT, "RegisterControlChangeNotify", (["in"], c_void_p, "notify")),
            COMMETHOD([], HRESULT, "UnregisterControlChangeNotify", (["in"], c_void_p, "notify")),
            COMMETHOD([], HRESULT, "GetChannelCount", (["out"], POINTER(c_uint), "count")),
            COMMETHOD([], HRESULT, "SetMasterVolumeLevel", (["in"], c_float, "level"), (["in"], c_void_p, "context")),
            COMMETHOD([], HRESULT, "SetMasterVolumeLevelScalar", (["in"], c_float, "level"), (["in"], c_void_p, "context")),
            COMMETHOD([], HRESULT, "GetMasterVolumeLevel", (["out"], POINTER(c_float), "level")),
            COMMETHOD([], HRESULT, "GetMasterVolumeLevelScalar", (["out"], POINTER(c_float), "level")),
            COMMETHOD([], HRESULT, "SetChannelVolumeLevel", (["in"], c_uint, "n"), (["in"], c_float, "level"), (["in"], c_void_p, "context")),
            COMMETHOD([], HRESULT, "SetChannelVolumeLevelScalar", (["in"], c_uint, "n"), (["in"], c_float, "level"), (["in"], c_void_p, "context")),
            COMMETHOD([], HRESULT, "GetChannelVolumeLevel", (["in"], c_uint, "n"), (["out"], POINTER(c_float), "level")),
            COMMETHOD([], HRESULT, "GetChannelVolumeLevelScalar", (["in"], c_uint, "n"), (["out"], POINTER(c_float), "level")),
            COMMETHOD([], HRESULT, "SetMute", (["in"], c_int, "mute"), (["in"], c_void_p, "context")),
            COMMETHOD([], HRESULT, "GetMute", (["out"], POINTER(c_int), "mute")),
        ]

    class Device(IUnknown):
        _iid_ = GUID("{D666063F-1587-4E43-81F1-B948E807363F}")
        _methods_ = [COMMETHOD([], HRESULT, "Activate", (["in"], POINTER(GUID), "iid"), (["in"], c_uint, "where"),
                               (["in"], c_void_p, "params"), (["out"], POINTER(POINTER(IUnknown)), "found"))]

    class Devices(IUnknown):
        _iid_ = GUID("{A95664D2-9614-4F35-A746-DE8DB63617E6}")
        _methods_ = [
            COMMETHOD([], HRESULT, "EnumAudioEndpoints", (["in"], c_uint, "flow"), (["in"], c_uint, "mask"), (["out"], POINTER(c_void_p), "found")),
            COMMETHOD([], HRESULT, "GetDefaultAudioEndpoint", (["in"], c_uint, "flow"), (["in"], c_uint, "role"), (["out"], POINTER(POINTER(Device)), "found")),
        ]

    devices = comtypes.CoCreateInstance(GUID("{BCDE0395-E52F-467C-8E3D-C4579291692E}"), Devices, comtypes.CLSCTX_INPROC_SERVER)
    device = devices.GetDefaultAudioEndpoint(0, 1)
    return device.Activate(ctypes.byref(Volume._iid_), comtypes.CLSCTX_INPROC_SERVER, None).QueryInterface(Volume)


def get_volume() -> Tuple[int, bool]:
    def read() -> Tuple[int, bool]:
        speaker = _speaker()
        return round(speaker.GetMasterVolumeLevelScalar() * 100), bool(speaker.GetMute())
    return _with_com(read)


def set_volume(value: int) -> None:
    def write() -> None:
        speaker = _speaker()
        speaker.SetMasterVolumeLevelScalar(value / 100, None)
        speaker.SetMute(0, None)  # asking for a volume means wanting to hear it
    _with_com(write)


def set_mute(mute: bool) -> None:
    _with_com(lambda: _speaker().SetMute(int(mute), None))


# -- screen

def _monitor(kind: str) -> Any:
    import comtypes.client

    for found in comtypes.client.CoGetObject("winmgmts:root/wmi", dynamic=True).ExecQuery(f"SELECT * FROM {kind}"):
        return found
    raise ControlError("This screen has no brightness control. Use the buttons on the screen itself.")


def get_brightness() -> int:
    return _with_com(lambda: int(_monitor("WmiMonitorBrightness").Properties_.Item("CurrentBrightness").Value))


def set_brightness(value: int) -> None:
    def write() -> None:
        screen = _monitor("WmiMonitorBrightnessMethods")
        params = screen.Methods_.Item("WmiSetBrightness").InParameters.SpawnInstance_()
        params.Properties_.Item("Timeout").Value = 0
        params.Properties_.Item("Brightness").Value = value
        screen.ExecMethod_("WmiSetBrightness", params)
    _with_com(write)


# -- one entry for everything

def set_level(what: str, value: int) -> int:
    if what not in LEVELS:
        raise ControlError("Only the volume and the brightness can be set.")
    value = max(0, min(100, int(value)))
    (set_volume if what == "volume" else set_brightness)(value)
    return value


def _press(code: int) -> None:
    if not IS_WINDOWS:
        raise ControlError("This works on Windows only.")
    ctypes.windll.user32.keybd_event(code, 0, 0, 0)
    ctypes.windll.user32.keybd_event(code, 0, _KEY_UP, 0)


def _show_desktop() -> None:
    import comtypes.client

    _with_com(lambda: comtypes.client.CreateObject("Shell.Application", dynamic=True).ToggleDesktop())


def run(name: str) -> str:
    """Runs one quick control and says what happened."""
    if name in ("volume-up", "volume-down", "brightness-up", "brightness-down"):
        what, way = name.split("-")
        now = get_volume()[0] if what == "volume" else get_brightness()
        return f"{what.capitalize()} {set_level(what, now + (STEP if way == 'up' else -STEP))}%."
    if name in ("mute", "unmute"):
        set_mute(name == "mute")
        return "Sound is off." if name == "mute" else "Sound is on."
    if name in _KEYS:
        _press(_KEYS[name])
        return {"play": "Pressed play or pause.", "next": "Next track.", "previous": "Previous track."}[name]
    if name == "desktop":
        _show_desktop()
        return "Showed the desktop. Do it again to bring the windows back."
    raise ControlError("That control does not exist.")


_LEVEL = re.compile(r"(?:(?:set|change|turn|put|make|raise|lower)\s+)?(?:the\s+|my\s+)?(volume|sound|brightness)\s+(?:level\s+)?(?:up\s+|down\s+)?"
                    r"(?:to\s+|at\s+)?(\d{1,3})\s*(?:%|per ?cent)?$", re.I)
_UP = r"(?:up|increase|raise|louder|higher|brighter)"
_DOWN = r"(?:down|decrease|reduce|lower|quieter|dim)"
_IT = r"(?:the\s+|my\s+)?"
_SOUND, _LIGHT = r"(?:volume|sound)", r"(?:screen\s+)?brightness"
_PHRASES = [(name, re.compile(rf"(?:{words})$", re.I)) for name, words in [
    ("volume-up", rf"(?:turn\s+)?{_UP}\s+{_IT}{_SOUND}|(?:turn\s+)?{_IT}{_SOUND}\s+{_UP}|(?:make it\s+)?louder"),
    ("volume-down", rf"(?:turn\s+)?{_DOWN}\s+{_IT}{_SOUND}|(?:turn\s+)?{_IT}{_SOUND}\s+{_DOWN}|(?:make it\s+)?quieter"),
    ("brightness-up", rf"(?:turn\s+)?{_UP}\s+{_IT}{_LIGHT}|(?:turn\s+)?{_IT}{_LIGHT}\s+{_UP}"),
    ("brightness-down", rf"(?:turn\s+)?{_DOWN}\s+{_IT}{_LIGHT}|(?:turn\s+)?{_IT}{_LIGHT}\s+{_DOWN}|dim\s+{_IT}screen"),
    ("unmute", rf"unmute(?:\s+{_IT}(?:{_SOUND}|laptop|computer))?|(?:turn|switch) on {_IT}sound|(?:turn|switch) {_IT}sound on"),
    ("mute", rf"mute(?:\s+{_IT}(?:{_SOUND}|laptop|computer))?|(?:turn|switch) off {_IT}sound|(?:turn|switch) {_IT}sound off"),
    ("play", rf"(?:play|pause|resume|play or pause|stop)(?:\s+{_IT}(?:music|song|video|track))?"),
    ("next", rf"(?:play\s+)?{_IT}next\s+(?:song|track|video)|skip(?:\s+(?:this|the)\s+(?:song|track))?"),
    ("previous", rf"(?:play\s+)?{_IT}(?:previous|last)\s+(?:song|track|video)"),
    ("desktop", r"(?:show|go to)\s+(?:the\s+|my\s+)?desktop|minimi[sz]e (?:everything|all(?: windows)?)"),
]]


def understand(text: str) -> Optional[Dict[str, Any]]:
    """What a plain phrase such as "volume 30", "mute" or "next song" asks for; None for anything else."""
    text = " ".join(text.split()).strip(" .!?")
    if text.lower() == "stop":  # ends the conversation instead
        return None
    level = _LEVEL.fullmatch(text)
    if level:
        return {"level": "brightness" if level.group(1).lower() == "brightness" else "volume", "value": int(level.group(2))}
    return next(({"run": name} for name, phrase in _PHRASES if phrase.fullmatch(text)), None)


def apply(control: Dict[str, Any]) -> str:
    """Does what `understand` found and says what happened."""
    if "level" in control:
        return f"{control['level'].capitalize()} {set_level(control['level'], control['value'])}%."
    return run(control["run"])
