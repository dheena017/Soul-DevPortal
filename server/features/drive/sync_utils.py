"""Helpers borrowed from Tele2Drive: smart category sorting, three-way index merge, rotating log, and preview cache."""

from __future__ import annotations

import hashlib
import logging
import json
import os
import re
import threading
import time
import unicodedata
from datetime import datetime, timezone
from logging.handlers import RotatingFileHandler
from pathlib import Path
from typing import Optional

CATEGORIES = ("Photos", "Videos", "Music", "Documents", "Programs", "Archives", "Other")

_EXT_CATEGORY = {
    # Photos
    ".jpg": "Photos", ".jpeg": "Photos", ".png": "Photos", ".gif": "Photos",
    ".webp": "Photos", ".bmp": "Photos", ".heic": "Photos", ".heif": "Photos",
    ".avif": "Photos", ".svg": "Photos", ".tiff": "Photos", ".tif": "Photos", ".raw": "Photos",
    # Videos
    ".mp4": "Videos", ".mkv": "Videos", ".webm": "Videos", ".mov": "Videos",
    ".avi": "Videos", ".wmv": "Videos", ".flv": "Videos", ".m4v": "Videos", ".3gp": "Videos",
    # Music
    ".mp3": "Music", ".flac": "Music", ".wav": "Music", ".ogg": "Music",
    ".opus": "Music", ".m4a": "Music", ".aac": "Music", ".wma": "Music", ".mid": "Music",
    # Documents
    ".pdf": "Documents", ".doc": "Documents", ".docx": "Documents", ".xls": "Documents",
    ".xlsx": "Documents", ".ppt": "Documents", ".pptx": "Documents", ".odt": "Documents",
    ".ods": "Documents", ".txt": "Documents", ".md": "Documents", ".rtf": "Documents",
    ".csv": "Documents", ".json": "Documents", ".xml": "Documents", ".epub": "Documents",
    # Programs
    ".exe": "Programs", ".msi": "Programs", ".apk": "Programs", ".dmg": "Programs",
    ".pkg": "Programs", ".deb": "Programs", ".rpm": "Programs", ".appimage": "Programs",
    ".bat": "Programs", ".ps1": "Programs", ".sh": "Programs", ".py": "Programs",
    ".js": "Programs", ".ts": "Programs", ".jar": "Programs",
    # Archives
    ".zip": "Archives", ".rar": "Archives", ".7z": "Archives", ".tar": "Archives",
    ".gz": "Archives", ".bz2": "Archives", ".xz": "Archives", ".iso": "Archives", ".tgz": "Archives",
}


def classify_file(name: str, mime: Optional[str] = None) -> str:
    """Classifies a file into one of Tele2Drive's category folders."""
    ext = Path(name or "").suffix.lower()
    if ext in _EXT_CATEGORY:
        return _EXT_CATEGORY[ext]
    base = (mime or "").split(";")[0].strip().lower()
    if base.startswith("image/"):
        return "Photos"
    if base.startswith("video/"):
        return "Videos"
    if base.startswith("audio/"):
        return "Music"
    if base in ("application/pdf", "application/json", "application/xml") or base.startswith("text/"):
        return "Documents"
    if any(token in base for token in ("zip", "rar", "7z", "tar", "gzip", "bzip", "compressed", "archive")):
        return "Archives"
    if any(token in base for token in ("executable", "installer", "android.package", "x-msdownload", "x-sh")):
        return "Programs"
    return "Other"


def _name_key(name: str) -> str:
    return unicodedata.normalize("NFC", unicodedata.normalize("NFC", name).casefold())


def _unique_name(name: str, used: set[str]) -> str:
    key = _name_key(name)
    if key not in used:
        return name
    stem = Path(name).stem
    suffix = Path(name).suffix
    if len(suffix) > 100:
        stem, suffix = name, ""
    for idx in [*range(2, 10000), int(time.time())]:
        tail = f" ({idx}){suffix}"
        candidate = stem[:255 - len(tail)] + tail  # names may have at most 255 characters
        if _name_key(candidate) not in used:
            return candidate
    return candidate


def _parse_ts(value: Optional[str]) -> float:
    if not value:
        return 0.0
    try:
        dt = datetime.fromisoformat(value.replace("Z", "+00:00"))
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return dt.timestamp()
    except Exception:
        return 0.0


def _fingerprint(node: dict) -> str:
    """Changes whenever the node is renamed, moved or gets other content."""
    parts = [p.get("msg_id") for p in node.get("parts") or [] if isinstance(p, dict)]
    text = json.dumps([node.get(k) for k in ("parent_id", "name", "kind", "size", "mime", "iv")] + [parts], default=str)
    return hashlib.blake2b(text.encode("utf-8", "surrogatepass"), digest_size=8).hexdigest()


def fingerprints(nodes: list[dict]) -> dict[str, str]:
    """What both computers last agreed on, kept small: node id -> fingerprint."""
    return {node["id"]: _fingerprint(node) for node in nodes if isinstance(node, dict) and node.get("id")}


def _pick(local: Optional[dict], remote: Optional[dict], base: Optional[str]):
    """Which side's node wins; None = deleted, "folder?" = deleted, but it may still hold new things."""
    if local and remote:
        local_changed, remote_changed = _fingerprint(local) != base, _fingerprint(remote) != base
        if remote_changed and not local_changed:
            return remote
        if remote_changed and _parse_ts(remote.get("modified_at")) > _parse_ts(local.get("modified_at")):
            return remote
        return local
    node = local or remote
    if base is None:
        return node  # new on that side
    # Deleted on the other side; a file's messages went with it
    return "folder?" if node.get("kind") == "folder" else None


def three_way_merge(local_nodes: list[dict], remote_nodes: list[dict],
                    base: Optional[dict[str, str]] = None) -> tuple[list[dict], dict]:
    """
    Merges two exported Drive node lists.
    With `base` (fingerprints of the last saved list) renames, moves and deletions of either side are kept.
    Without it: same node id keeps the newer modified_at record, and nothing is deleted.
    Nodes whose folder is gone go to the main folder; same names in one folder get a number.
    """
    by_id: dict[str, dict] = {}
    stats = {"kept_local": 0, "kept_remote": 0, "renamed": 0, "merged": 0, "deleted": 0}
    if base is not None:
        local = {n["id"]: n for n in local_nodes if isinstance(n, dict) and n.get("id")}
        remote = {n["id"]: n for n in remote_nodes if isinstance(n, dict) and n.get("id")}
        maybe: dict[str, dict] = {}
        for nid in [*local, *(key for key in remote if key not in local)]:
            chosen = _pick(local.get(nid), remote.get(nid), base.get(nid))
            if chosen == "folder?":
                maybe[nid] = dict(local.get(nid) or remote[nid])
            elif chosen is None:
                stats["deleted"] += 1
            else:
                stats["kept_local" if chosen is local.get(nid) else "kept_remote"] += 1
                by_id[nid] = dict(chosen)
        # Bring back a deleted folder only when something kept is still inside it
        waiting = list(by_id.values())
        while waiting:
            parent = maybe.pop(waiting.pop().get("parent_id"), None)
            if parent is not None:
                by_id[parent["id"]] = parent
                waiting.append(parent)
        stats["deleted"] += len(maybe)
        return _tidy(by_id, stats)

    for node in local_nodes:
        if isinstance(node, dict) and node.get("id"):
            by_id[node["id"]] = dict(node)
            stats["kept_local"] += 1

    for node in remote_nodes:
        if not isinstance(node, dict) or not node.get("id"):
            continue
        nid = node["id"]
        if nid not in by_id:
            by_id[nid] = dict(node)
            stats["kept_remote"] += 1
        else:
            existing = by_id[nid]
            if _parse_ts(node.get("modified_at")) > _parse_ts(existing.get("modified_at")):
                by_id[nid] = dict(node)
                stats["kept_remote"] += 1
                stats["kept_local"] = max(0, stats["kept_local"] - 1)
            stats["merged"] += 1
    return _tidy(by_id, stats)


def _tidy(by_id: dict[str, dict], stats: dict) -> tuple[list[dict], dict]:
    # Ensure every non-root node points to an existing folder
    valid_folders = {nid for nid, n in by_id.items() if n.get("kind") == "folder"}
    ordered = sorted(
        by_id.values(),
        key=lambda n: (0 if n.get("kind") == "folder" else 1, _parse_ts(n.get("created_at")), n.get("id", "")),
    )

    # Two crossed moves can make a loop: such a folder goes to the main folder
    for node in ordered:
        seen, at = {node["id"]}, node.get("parent_id")
        while at in valid_folders:
            if at in seen:
                if at == node["id"]:
                    node["parent_id"] = "root"
                break
            seen.add(at)
            at = by_id[at].get("parent_id")

    # Deduplicate (parent_id, name_key) pairs safely
    used_by_parent: dict[str, set[str]] = {}
    merged: list[dict] = []
    for node in ordered:
        parent_id = node.get("parent_id")
        if parent_id != "root" and parent_id not in valid_folders:
            parent_id = "root"
            node["parent_id"] = "root"
        used = used_by_parent.setdefault(parent_id or "root", set())
        original_name = str(node.get("name") or "file")
        chosen_name = _unique_name(original_name, used)
        if chosen_name != original_name:
            node["name"] = chosen_name
            stats["renamed"] += 1
        used.add(_name_key(chosen_name))
        merged.append(node)

    return merged, stats


class DriveLog:
    """Persistent rotating troubleshooting log (`registro.log`) inside the drive data folder."""

    def __init__(self, path: Path, max_bytes: int = 1024 * 1024, backup_count: int = 1):
        self.path = Path(path)
        self._lock = threading.Lock()
        self._handler: Optional[RotatingFileHandler] = None
        self._logger = logging.getLogger("drive")
        self._attach(max_bytes, backup_count)

    def _attach(self, max_bytes: int, backup_count: int) -> None:
        try:
            self.path.parent.mkdir(parents=True, exist_ok=True)
            resolved = str(self.path.resolve())
            for existing in list(self._logger.handlers):
                if isinstance(existing, RotatingFileHandler) and existing.baseFilename == resolved:
                    self._handler = existing
                    return
            handler = RotatingFileHandler(resolved, maxBytes=max_bytes, backupCount=backup_count, encoding="utf-8")
            handler.setFormatter(logging.Formatter("[%(asctime)s] %(levelname)s %(message)s", "%Y-%m-%d %H:%M:%S"))
            self._logger.addHandler(handler)
            if self._logger.level == logging.NOTSET:
                self._logger.setLevel(logging.INFO)
            self._handler = handler
        except OSError:
            self._handler = None

    def write(self, message: str) -> None:
        with self._lock:
            self._logger.info(message)

    def close(self) -> None:
        """Lets go of the file, so the folder can be moved or removed."""
        with self._lock:
            if self._handler is not None:
                self._logger.removeHandler(self._handler)
                self._handler.close()
                self._handler = None

    def tail(self, lines: int = 80) -> list[str]:
        limit = max(1, min(int(lines), 500))
        try:
            if not self.path.exists():
                return []
            text = self.path.read_text("utf-8", errors="replace")
            return text.splitlines()[-limit:]
        except OSError:
            return []


_ENTRY = re.compile(r"[0-9a-f]{64}\.bin")


class PreviewCache:
    """Bounded disk cache for file previews and small downloads.
    The folder may also hold the user's own files, so only files named like ours are ever touched."""

    def __init__(self, cache_dir: Path, limit_mb: int = 512):
        self._dir = Path(cache_dir)
        self._limit_mb = max(0, min(int(limit_mb), 10240))
        self._lock = threading.RLock()

    @property
    def limit_mb(self) -> int:
        return self._limit_mb

    @property
    def directory(self) -> Path:
        return self._dir

    def configure(self, cache_dir: Optional[Path] = None, limit_mb: Optional[int] = None) -> None:
        with self._lock:
            if cache_dir is not None:
                self._dir = Path(cache_dir)
            if limit_mb is not None:
                self._limit_mb = max(0, min(int(limit_mb), 10240))
            self._trim()

    def _entry_path(self, key: str) -> Path:
        digest = hashlib.sha256(key.encode("utf-8")).hexdigest()
        return self._dir / f"{digest}.bin"

    def _entries(self) -> list[Path]:
        return [entry for entry in self._dir.glob("*.bin") if _ENTRY.fullmatch(entry.name)]

    def remove(self, keys) -> None:
        with self._lock:
            for key in keys:
                try:
                    self._entry_path(key).unlink(missing_ok=True)
                except OSError:
                    pass

    def get(self, key: str) -> Optional[bytes]:
        if self._limit_mb <= 0:
            return None
        with self._lock:
            path = self._entry_path(key)
            try:
                data = path.read_bytes()
                now = time.time()
                os.utime(path, (now, now))
                return data
            except OSError:
                return None

    def put(self, key: str, data: bytes) -> None:
        max_bytes = self._limit_mb * 1024 * 1024
        if max_bytes <= 0 or len(data) > min(max_bytes, 16 * 1024 * 1024):
            return
        with self._lock:
            try:
                self._dir.mkdir(parents=True, exist_ok=True)
                path = self._entry_path(key)
                tmp = path.with_suffix(".part")
                tmp.write_bytes(data)
                os.replace(tmp, path)
                self._trim()
            except OSError:
                pass

    def _trim(self) -> None:
        max_bytes = self._limit_mb * 1024 * 1024
        if not self._dir.exists():
            return
        try:
            entries = []
            total = 0
            for entry in self._entries():
                try:
                    stat = entry.stat()
                except OSError:
                    continue
                total += stat.st_size
                entries.append((stat.st_mtime, stat.st_size, entry))
            if total <= max_bytes:
                return
            entries.sort(key=lambda item: item[0])
            for _, size, entry in entries:
                if total <= max_bytes:
                    break
                try:
                    entry.unlink(missing_ok=True)
                    total -= size
                except OSError:
                    pass
        except OSError:
            pass

    def clear(self) -> dict:
        with self._lock:
            if self._dir.exists():
                for entry in self._entries():
                    try:
                        entry.unlink(missing_ok=True)
                    except OSError:
                        pass
            return self.stats()

    def stats(self) -> dict:
        with self._lock:
            files = 0
            total = 0
            if self._dir.exists():
                for entry in self._entries():
                    try:
                        total += entry.stat().st_size
                        files += 1
                    except OSError:
                        pass
            return {
                "files": files,
                "bytes": total,
                "limit_mb": self._limit_mb,
                "dir": str(self._dir),
            }
