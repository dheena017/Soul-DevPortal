"""
Laptop control: opens apps, folders, editors, Windows Settings pages and power actions on this computer.

The browser only ever sends an item id. The command that runs comes from the catalog built here, never from
the request. Risky items run only after a second request carrying a single-use token that this module issued.
"""

from __future__ import annotations

import hashlib
import json
import os
import re
import secrets
import subprocess
import sys
import threading
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Callable, Dict, List, Optional, Tuple

import psutil

from features.laptop import controls
from shared.extractors.manifest_reader import read_json_manifest
from shared.paths import DATA_DIR, ROOT_PROJECTS_JSON, WORKSPACE_ROOT
from shared.process_env import build_workspace_env
from shared.project_registry import PORTAL_ID, resolve_project_dir

HISTORY_FILE = DATA_DIR / "laptop_history.json"
HISTORY_LIMIT = 200
TOKEN_SECONDS = 60
APPS_CACHE_SECONDS = 300
IS_WINDOWS = sys.platform == "win32"
UNSUPPORTED = "Laptop control works on Windows only, so nothing is listed here."

_NO_WINDOW = getattr(subprocess, "CREATE_NO_WINDOW", 0)
_DETACHED = getattr(subprocess, "DETACHED_PROCESS", 0)

Item = Dict[str, Any]  # public fields plus "args" (the command) and "question" (risky items)


def _now() -> float:
    return time.monotonic()


def _item(id: str, kind: str, title: str, category: str, args: List[str], risky: bool = False,
          question: str = "", wait: bool = False) -> Item:
    return {"id": id, "kind": kind, "title": title, "category": category, "risky": risky,
            "args": args, "question": question, "wait": wait}


def public(item: Item) -> Dict[str, Any]:
    return {k: item[k] for k in ("id", "kind", "title", "category", "risky")}


# -- apps ----------------------------------------------------------------------------------------

_SKIP_APP = re.compile(
    r"uninstall|document|manual|web ?site|release notes|\bfaq|installation notes|^visit |online help|"
    r"check for updates|reload configuration|^get help$|^get started$", re.I)
_RISKY_APP = re.compile(
    r"registry editor|command prompt|powershell|^terminal$|windows terminal|\bcmd\b|git bash|\bwsl\b|"
    r"^run$|^services$|task scheduler|computer management|system configuration|component services|"
    r"\bsql shell|event viewer|windows tools|odbc data|iscsi|administrative tools|security policy|"
    r"group policy|disk management|advanced security|recovery drive|disk cleanup|developer shell", re.I)
_CATEGORIES: List[Tuple[str, re.Pattern]] = [(name, re.compile(rf"\b({words})\b", re.I)) for name, words in [
    ("Terminal", r"terminal|command prompt|powershell|cmd|bash|wsl|psql|shell"),
    ("Video", r"video|clipchamp|premiere|davinci|capcut|obs|vlc|media player|movie|kdenlive|filmora"),
    ("Image", r"paint|photos?|photoshop|gimp|canva|figma|snipping|illustrator|krita|inkscape|lightroom|camera"),
    ("Browser", r"chrome|edge|firefox|brave|opera|vivaldi|browser"),
    ("Office", r"word|excel|powerpoint|outlook|onenote|office|wps|teams|microsoft to do|sticky notes|notepad"),
    ("Coding", r"code|ide|visual studio|android studio|antigravity|cursor|python|idle|node\.js|git|docker|pgadmin|"
              r"copilot|jupyter|ollama|intellij|pycharm|webstorm|sublime|dev home"),
]]


def categorize(name: str) -> str:
    for category, pattern in _CATEGORIES:
        if pattern.search(name):
            return category
    return "Other"


def parse_start_apps(text: str) -> List[Dict[str, str]]:
    """Reads `Get-StartApps | ConvertTo-Json`, which prints one object, not a list, when there is only one app."""
    text = (text or "").lstrip("\ufeff").strip()
    if not text:
        return []
    try:
        data = json.loads(text)
    except ValueError:
        return []
    if isinstance(data, dict):
        data = [data]
    if not isinstance(data, list):
        return []
    found: List[Dict[str, str]] = []
    seen: set = set()
    for entry in data:
        if not isinstance(entry, dict):
            continue
        name, app_id = entry.get("Name"), entry.get("AppID")
        if not isinstance(name, str) or not isinstance(app_id, str):
            continue
        name, app_id = name.strip(), app_id.strip()
        key = name.lower()
        if not name or not app_id or key in seen or _SKIP_APP.search(name) or any(ord(c) < 32 for c in app_id):
            continue
        seen.add(key)  # a few apps are listed twice; the first one is enough
        found.append({"name": name, "id": app_id})
    return sorted(found, key=lambda a: a["name"].lower())


def _app_items(apps: List[Dict[str, str]]) -> List[Item]:
    items = []
    for app in apps:
        digest = hashlib.sha1(app["id"].encode("utf-8")).hexdigest()[:10]
        risky = bool(_RISKY_APP.search(app["name"]))
        items.append(_item(
            f"app:{digest}", "app", app["name"], categorize(app["name"]),
            ["explorer.exe", f"shell:AppsFolder\\{app['id']}"], risky,
            f"Open {app['name']}? It is an administrator tool that can change this computer's settings." if risky else "",
        ))
    return items


def _read_start_apps() -> List[Dict[str, str]]:
    result = subprocess.run(
        ["powershell.exe", "-NoProfile", "-NonInteractive", "-Command",
         "[Console]::OutputEncoding=[Text.Encoding]::UTF8; Get-StartApps | ConvertTo-Json -Compress"],
        capture_output=True, timeout=30, creationflags=_NO_WINDOW)
    return parse_start_apps(result.stdout.decode("utf-8", errors="replace"))


# -- folders and editors -------------------------------------------------------------------------

_KNOWN_FOLDERS = [
    ("desktop", "Desktop", "B4BFCC3A-DB2C-424C-B029-7FE99A87C641"),
    ("documents", "Documents", "FDD39AD0-238F-46AF-ADB4-6C85480369C7"),
    ("downloads", "Downloads", "374DE290-123F-4565-9164-39C4925E467B"),
    ("pictures", "Pictures", "33E28130-4E1E-4676-835A-98395C3BC3BB"),
    ("videos", "Videos", "18989B1D-99B5-455B-841C-AB7C74E4DDFC"),
    ("music", "Music", "4BD8D571-6D19-48D3-BE97-422220080E43"),
]


def known_folder(name: str, guid: str) -> Path:
    """The real location, which Windows may have moved to OneDrive."""
    try:
        import ctypes
        import uuid

        class _Guid(ctypes.Structure):
            _fields_ = [("bytes", ctypes.c_ubyte * 16)]

        ref = _Guid.from_buffer_copy(uuid.UUID(guid).bytes_le)
        out = ctypes.c_wchar_p()
        if ctypes.windll.shell32.SHGetKnownFolderPath(ctypes.byref(ref), 0, None, ctypes.byref(out)) == 0:
            try:
                return Path(out.value)
            finally:
                ctypes.windll.ole32.CoTaskMemFree(out)
    except Exception:
        pass
    return Path.home() / name


def _folder_items() -> List[Item]:
    places = [(f"folder:{key}", title, known_folder(title, guid)) for key, title, guid in _KNOWN_FOLDERS]
    places += [("folder:home", "Home folder", Path.home()), ("folder:workspace", "Soul workspace", WORKSPACE_ROOT)]
    return [_item(id, "folder", title, "Folders", ["explorer.exe", str(path)])
            for id, title, path in places if path.is_dir()]


# Standard install places under %LOCALAPPDATA%\Programs and Program Files. An editor not found here is left out.
_EDITORS = [
    ("vscode", "VS Code", ["Microsoft VS Code/Code.exe"]),
    ("cursor", "Cursor", ["cursor/Cursor.exe", "Cursor/Cursor.exe"]),
    ("antigravity", "Antigravity", ["Antigravity/Antigravity.exe", "Antigravity IDE/Antigravity.exe",
                                    "Antigravity IDE/Antigravity IDE.exe"]),
]


def find_editors() -> Dict[str, Tuple[str, Path]]:
    roots = [Path(os.environ[v]) / sub for v, sub in
             (("LOCALAPPDATA", "Programs"), ("ProgramFiles", ""), ("ProgramFiles(x86)", "")) if os.environ.get(v)]
    found: Dict[str, Tuple[str, Path]] = {}
    for key, title, candidates in _EDITORS:
        for root in roots:
            exe = next((root / c for c in candidates if (root / c).is_file()), None)
            if exe:
                found[key] = (title, exe)
                break
    return found


def _project_items() -> List[Item]:
    items: List[Item] = []
    editors = find_editors()
    try:
        registry = read_json_manifest(ROOT_PROJECTS_JSON)
    except Exception:
        return items
    for pid, spec in registry.items():
        if pid == PORTAL_ID or not isinstance(spec, dict):
            continue
        try:
            folder = resolve_project_dir(pid, spec)
        except ValueError:
            continue
        if not folder.is_dir():
            continue
        name = str(spec.get("title") or pid)
        items.append(_item(f"folder:project:{pid}", "folder", f"{name} folder", "Projects", ["explorer.exe", str(folder)]))
        for key, (editor, exe) in editors.items():
            items.append(_item(f"project:{pid}:{key}", "project", f"Open {name} in {editor}", "Projects",
                               [str(exe), str(folder)]))
    return items


# -- settings and power --------------------------------------------------------------------------

_SETTINGS = [
    ("display", "Display", "display"), ("sound", "Sound", "sound"), ("bluetooth", "Bluetooth and devices", "bluetooth"),
    ("wifi", "Wi-Fi", "network-wifi"), ("network", "Network and internet", "network"),
    ("vpn", "VPN", "network-vpn"), ("battery", "Battery", "batterysaver"), ("power", "Power and sleep", "powersleep"),
    ("apps", "Installed apps", "appsfeatures"), ("default-apps", "Default apps", "defaultapps"),
    ("startup-apps", "Startup apps", "startupapps"), ("updates", "Windows Update", "windowsupdate"),
    ("storage", "Storage", "storagesense"), ("notifications", "Notifications", "notifications"),
    ("personalization", "Personalization", "personalization"), ("taskbar", "Taskbar", "taskbar"),
    ("privacy", "Privacy and security", "privacy"), ("date-time", "Date and time", "dateandtime"),
    ("language", "Language and region", "regionlanguage"), ("mouse", "Mouse", "mousetouchpad"),
    ("night-light", "Night light", "nightlight"), ("about", "About this PC", "about"),
]


def _settings_items() -> List[Item]:
    return [_item(f"settings:{key}", "settings", f"{title} settings", "Settings", ["explorer.exe", f"ms-settings:{page}"])
            for key, title, page in _SETTINGS]


def _robot_items() -> List[Item]:
    """The floating robot, when Electron is installed in this workspace."""
    exe = WORKSPACE_ROOT / "node_modules" / "electron" / "dist" / "electron.exe"
    script = WORKSPACE_ROOT / "electron" / "avatar-standalone.cjs"
    if not (exe.is_file() and script.is_file()):
        return []
    return [_item("robot:desktop", "app", "Soul robot on the desktop", "Other", [str(exe), str(script)])]


def _robot_processes() -> List[psutil.Process]:
    """Running Electron processes hosting avatar-standalone.cjs."""
    found: List[psutil.Process] = []
    for process in psutil.process_iter(["name"]):
        if (process.info["name"] or "").lower() != "electron.exe":
            continue
        try:
            if any(Path(arg).name == "avatar-standalone.cjs" for arg in process.cmdline()):
                found.append(process)
        except psutil.Error:
            continue  # it closed meanwhile, or belongs to someone else
    return found


def robot_running() -> bool:
    """Whether the robot started by _robot_items (or `npm run avatar`) is on the desktop now."""
    return bool(_robot_processes())


def launch_robot(spawn_x: Optional[int] = None, spawn_y: Optional[int] = None) -> Dict[str, Any]:
    """Launches the floating desktop robot, optionally emerging from (spawn_x, spawn_y)."""
    if not IS_WINDOWS:
        raise LaptopError(404, UNSUPPORTED)
    exe = WORKSPACE_ROOT / "node_modules" / "electron" / "dist" / "electron.exe"
    script = WORKSPACE_ROOT / "electron" / "avatar-standalone.cjs"
    if not (exe.is_file() and script.is_file()):
        raise LaptopError(404, "The desktop robot is not available because Electron is not installed in this workspace.")
    if robot_running():
        return {"running": True, "launched": False}
    args = [str(exe), str(script)]
    if spawn_x is not None and spawn_y is not None:
        args.extend([f"--spawn-x={int(spawn_x)}", f"--spawn-y={int(spawn_y)}"])
    ok, err = _spawn(args)
    if not ok:
        raise LaptopError(500, f"Could not launch the desktop robot: {err or 'unknown error'}.")
    return {"running": True, "launched": True}


def stop_robot() -> Dict[str, Any]:
    """Closes any running desktop robot so it returns to the portal website."""
    procs = _robot_processes()
    for proc in procs:
        try:
            proc.terminate()
        except psutil.Error:
            continue
    return {"running": False, "stopped": bool(procs)}


def _power_items() -> List[Item]:
    return [
        _item("power:lock", "power", "Lock laptop", "Power", ["rundll32.exe", "user32.dll,LockWorkStation"]),
        # Not rundll32 SetSuspendState: that ignores its arguments and can hibernate instead
        _item("power:sleep", "power", "Sleep laptop", "Power", ["powershell.exe", "-NoProfile", "-NonInteractive", "-Command",
              "Add-Type -AssemblyName System.Windows.Forms; "
              "[void][System.Windows.Forms.Application]::SetSuspendState('Suspend', $false, $false)"],
              True, "Put the laptop to sleep now? Anything running will pause."),
        _item("power:restart", "power", "Restart laptop", "Power", ["shutdown.exe", "/r", "/t", "30"], True,
              "Restart the laptop in 30 seconds? Save your work first. You can cancel with “cancel shutdown”.", True),
        _item("power:shutdown", "power", "Shut down laptop", "Power", ["shutdown.exe", "/s", "/t", "30"], True,
              "Shut down the laptop in 30 seconds? Save your work first. You can cancel with “cancel shutdown”.", True),
        _item("power:cancel", "power", "Cancel shutdown", "Power", ["shutdown.exe", "/a"], wait=True),
    ]


_CONTROLS = [
    ("volume-up", "Volume up"), ("volume-down", "Volume down"), ("mute", "Mute sound"), ("unmute", "Unmute sound"),
    ("play", "Play or pause"), ("next", "Next track"), ("previous", "Previous track"),
    ("brightness-up", "Brightness up"), ("brightness-down", "Brightness down"), ("desktop", "Show desktop"),
]


def _control_items() -> List[Item]:
    return [_item(f"control:{key}", "control", title, "Quick controls", [key]) for key, title in _CONTROLS]


# -- the service ---------------------------------------------------------------------------------

def _spawn(args: List[str], wait: bool = False) -> Tuple[bool, str]:
    """Starts a program without a shell or a console window. The one place that really launches anything."""
    env = build_workspace_env()
    env.pop("ELECTRON_RUN_AS_NODE", None)  # would make VS Code start without its window
    try:
        if wait:
            done = subprocess.run(args, capture_output=True, timeout=10, creationflags=_NO_WINDOW, env=env)
            return done.returncode == 0, ""
        # explorer.exe exits with 1 even when it worked, so the exit code is not checked
        subprocess.Popen(args, creationflags=_NO_WINDOW | _DETACHED, close_fds=True, env=env,
                         stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        return True, ""
    except (OSError, subprocess.SubprocessError) as exc:
        return False, str(exc)


class LaptopError(Exception):
    def __init__(self, status: int, message: str):
        super().__init__(message)
        self.status = status
        self.message = message


class LaptopService:
    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._apps: Optional[List[Item]] = None
        self._apps_at = 0.0
        self._tokens: Dict[str, Tuple[str, float]] = {}  # token -> (item id, expiry)

    def _catalog(self, refresh: bool = False) -> Tuple[List[Item], str]:
        if not IS_WINDOWS:
            return [], UNSUPPORTED
        message = ""
        with self._lock:
            stale = self._apps is None or refresh or _now() - self._apps_at > APPS_CACHE_SECONDS
        if stale:
            try:
                apps = _app_items(_read_start_apps())
                with self._lock:
                    self._apps, self._apps_at = apps, _now()
            except (OSError, subprocess.SubprocessError):
                message = "The list of installed apps could not be read, so only folders, settings and power actions are shown."
        with self._lock:
            apps = list(self._apps or [])
        return apps + _folder_items() + _project_items() + _settings_items() + _robot_items() + _control_items() + _power_items(), message

    def items(self, refresh: bool = False) -> Dict[str, Any]:
        catalog, message = self._catalog(refresh)
        return {"items": [public(i) for i in catalog], "message": message}

    # -- history

    def history(self) -> List[Dict[str, str]]:
        with self._lock:
            return self._read_history()

    @staticmethod
    def _read_history() -> List[Dict[str, str]]:
        try:
            data = json.loads(HISTORY_FILE.read_text(encoding="utf-8"))
            return data if isinstance(data, list) else []
        except (OSError, ValueError):
            return []

    def _log(self, item: Item, result: str) -> None:
        entry = {"time": datetime.now(timezone.utc).isoformat(timespec="seconds"),
                 "title": item["title"], "kind": item["kind"], "result": result}
        with self._lock:
            rows = (self._read_history() + [entry])[-HISTORY_LIMIT:]
            try:
                HISTORY_FILE.parent.mkdir(parents=True, exist_ok=True)
                tmp = HISTORY_FILE.with_suffix(".tmp")
                tmp.write_text(json.dumps(rows), encoding="utf-8")
                tmp.replace(HISTORY_FILE)
            except OSError:
                pass  # a full disk must not stop the action itself

    # -- confirmation tokens

    def _issue_token(self, item_id: str) -> str:
        token = secrets.token_urlsafe(16)
        now = _now()
        with self._lock:
            self._tokens = {t: v for t, v in self._tokens.items() if v[1] > now}
            self._tokens[token] = (item_id, now + TOKEN_SECONDS)
        return token

    def _use_token(self, token: str, item_id: str) -> bool:
        """Single use: the token is gone after the first try, right or wrong item."""
        with self._lock:
            entry = self._tokens.pop(token, None)
        return bool(entry) and entry[0] == item_id and entry[1] > _now()

    # -- run

    def run(self, item_id: str, token: Optional[str] = None) -> Dict[str, Any]:
        catalog, message = self._catalog()
        item = next((i for i in catalog if i["id"] == item_id), None)
        if item is None:
            raise LaptopError(404, message or "That item is not on the list. Refresh the list and try again.")
        if item["kind"] == "control":  # not logged: ten presses on "Volume up" are no history
            try:
                return {"status": "done", "message": controls.run(item["args"][0])}
            except controls.ControlError as exc:
                raise LaptopError(409, str(exc)) from exc
        if item["risky"]:
            if not token:
                self._log(item, "asked")
                return {"status": "confirm", "question": item["question"] or f"Open {item['title']}?",
                        "token": self._issue_token(item_id), "expiresIn": TOKEN_SECONDS}
            if not self._use_token(token, item_id):
                self._log(item, "failed")
                raise LaptopError(403, "That confirmation has expired or does not match. Ask again to get a new one.")
        ok, error = _spawn(item["args"], item["wait"])
        self._log(item, "done" if ok else "failed")
        if not ok:
            hint = "There was nothing to cancel." if item["id"] == "power:cancel" else f"Windows could not do that. {error}".strip()
            raise LaptopError(500, hint)
        return {"status": "done", "message": f"{item['title']}: done."}


laptop_service = LaptopService()
