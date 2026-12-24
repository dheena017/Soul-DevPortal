"""
Scan Cache.
Folder scans take seconds, so answer with the last result and scan again in the background.
The result is also saved on disk, which makes the first page after a restart fast.
"""

from __future__ import annotations

import json
import threading
import time
from pathlib import Path
from typing import Any, Callable, Dict, List

from shared.extractors.manifest_reader import read_json_manifest
from shared.paths import DATA_DIR

Scan = Callable[[], List[Dict[str, Any]]]


def _scanner_version() -> float:
    """Changes when the scanning code does, so a result in an older format is not used."""
    return max(f.stat().st_mtime for f in (Path(__file__).parent / "extractors").glob("*.py"))


class ScanCache:
    def __init__(self, name: str, ttl_seconds: float = 300.0, folder: Path = DATA_DIR):
        self._file = folder / f"scan-{name}.json"
        self._ttl = ttl_seconds
        self._scan_lock = threading.Lock()
        self._entries: Dict[str, tuple[float, List[Dict[str, Any]]]] = {}

    @property
    def refreshing(self) -> bool:
        return self._scan_lock.locked()

    def get(self, root: Path, scan: Scan, force: bool = False) -> List[Dict[str, Any]]:
        """The last result at once (rescanning in the background when old), or a new scan when forced or first."""
        key = str(root.resolve())
        entry = self._entries.get(key) or self._load(key)
        if entry is None or force:
            with self._scan_lock:
                latest = self._entries.get(key)
                if not force and latest is not None:  # another request scanned while this one waited
                    return latest[1]
                return self._run(key, scan)
        if time.monotonic() - entry[0] >= self._ttl and self._scan_lock.acquire(blocking=False):
            try:
                threading.Thread(target=self._run_and_release, args=(key, scan), daemon=True, name="scan-refresh").start()
            except RuntimeError:
                self._scan_lock.release()
        return entry[1]

    def _run_and_release(self, key: str, scan: Scan) -> None:
        try:
            self._run(key, scan)
        except Exception:
            pass  # keep the last good result; the next request tries again
        finally:
            self._scan_lock.release()

    def _run(self, key: str, scan: Scan) -> List[Dict[str, Any]]:
        result = scan()
        self._entries[key] = (time.monotonic(), result)
        try:
            tmp = self._file.with_suffix(".tmp")
            tmp.write_text(json.dumps({"root": key, "scanner": _scanner_version(), "result": result}), encoding="utf-8")
            tmp.replace(self._file)
        except (OSError, TypeError):
            pass  # the saved copy only speeds up the next start
        return result

    def _load(self, key: str) -> tuple[float, List[Dict[str, Any]]] | None:
        saved = read_json_manifest(self._file)
        if saved.get("root") != key or saved.get("scanner") != _scanner_version():
            return None
        return self._entries.setdefault(key, (float("-inf"), saved["result"]))
