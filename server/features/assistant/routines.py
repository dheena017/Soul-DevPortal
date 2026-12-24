"""
Saved multi-step voice/text routines for the AI Assistant.

Inspired by Freefall (ref_py/freefall/tasks/routines.py), MIT License.
Stores simple named lists of commands (e.g. "morning": ["open VS Code", "open Downloads"])
in server/data/assistant_routines.json. Risky steps inside a routine still go through the
portal's normal confirmation token gate when executed by the UI.
"""

from __future__ import annotations

import json
import re
import threading
from pathlib import Path
from typing import Dict, List

from shared.paths import DATA_DIR

ROUTINES_FILE = DATA_DIR / "assistant_routines.json"
MAX_ROUTINES = 50
MAX_STEPS = 12
_NAME_RE = re.compile(r"^[a-z0-9][a-z0-9 _-]{0,39}$")


def _normalize_name(name: str) -> str:
    return re.sub(r"\s+", " ", (name or "").strip().lower())


def _read(path: Path) -> Dict[str, List[str]]:
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
        return data if isinstance(data, dict) else {}
    except (OSError, ValueError):
        return {}


def _write(path: Path, data: Dict[str, List[str]]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(".tmp")
    tmp.write_text(json.dumps(data, indent=2), encoding="utf-8")
    tmp.replace(path)


class RoutineStore:
    def __init__(self) -> None:
        self._lock = threading.Lock()

    def list(self) -> Dict[str, List[str]]:
        with self._lock:
            return _read(ROUTINES_FILE)

    def save(self, name: str, steps: List[str]) -> Dict[str, List[str]]:
        clean_name = _normalize_name(name)
        if not _NAME_RE.match(clean_name):
            raise ValueError("Routine name must be 1-40 letters, numbers, spaces, hyphens or underscores.")
        clean_steps = [s.strip() for s in steps if isinstance(s, str) and s.strip()][:MAX_STEPS]
        if not clean_steps:
            raise ValueError("Add at least one command step for the routine.")
        with self._lock:
            data = _read(ROUTINES_FILE)
            if clean_name not in data and len(data) >= MAX_ROUTINES:
                raise ValueError(f"Maximum of {MAX_ROUTINES} routines reached. Delete one first.")
            data[clean_name] = clean_steps
            _write(ROUTINES_FILE, data)
            return data

    def delete(self, name: str) -> Dict[str, List[str]]:
        clean_name = _normalize_name(name)
        with self._lock:
            data = _read(ROUTINES_FILE)
            if clean_name not in data:
                raise KeyError(f"Routine '{clean_name}' was not found.")
            del data[clean_name]
            _write(ROUTINES_FILE, data)
            return data


routine_store = RoutineStore()
