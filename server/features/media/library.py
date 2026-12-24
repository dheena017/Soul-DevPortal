"""The media library: finds films, series, music, pictures and books in the chosen folders."""

from __future__ import annotations

import atexit
import codecs
import hashlib
import json
import os
import re
import shutil
import stat
import subprocess
import threading
import time
from contextlib import contextmanager
from pathlib import Path
from typing import Any, Iterator, Optional

from database.connection import get_db_connection

KINDS = ("series", "movie", "video", "music", "image", "book", "document", "archive")
_EXTENSIONS = {
    "video": "mp4 m4v webm mov mkv avi flv wmv ts m2ts mpg mpeg 3gp",
    "music": "mp3 m4a aac ogg oga opus wav flac wma",
    "image": "jpg jpeg png webp gif bmp avif",
    "book": "pdf epub mobi azw3 djvu cbz cbr",
    "document": "txt md srt vtt csv json xml html htm svg log doc docx xls xlsx ppt pptx py js ts java c cpp css sql ipynb",
    "archive": "zip rar 7z tar gz",
}
KIND_OF = {ext: kind for kind, names in reversed(_EXTENSIONS.items()) for ext in names.split()}
# The only types sent to the browser to show; everything else could carry a script
INLINE = {
    "mp4": "video/mp4", "m4v": "video/mp4", "webm": "video/webm", "mov": "video/mp4",
    "mp3": "audio/mpeg", "m4a": "audio/mp4", "aac": "audio/aac", "ogg": "audio/ogg", "oga": "audio/ogg", "opus": "audio/ogg",
    "wav": "audio/wav", "flac": "audio/flac",
    "jpg": "image/jpeg", "jpeg": "image/jpeg", "png": "image/png", "webp": "image/webp", "gif": "image/gif", "bmp": "image/bmp",
    "avif": "image/avif", "pdf": "application/pdf",
}
TEXT = set("txt md srt vtt csv json xml html htm svg log py js java c cpp css sql ipynb".split())
OPENABLE = {"series", "movie", "video", "music", "image", "book"}
MAX_FILES = 20_000
TEXT_LIMIT = 200_000
CACHE_LIMIT = 10 * 1024 ** 3
_JUNCTION = getattr(stat, "IO_REPARSE_TAG_MOUNT_POINT", -1)
_HIDDEN = {"creationflags": subprocess.CREATE_NO_WINDOW} if os.name == "nt" else {}

_EPISODE = re.compile(r"\bS(\d{1,2})\s*[ ._-]?\s*EP?\s*(\d{1,4})(?!\d)|\b(\d{1,2})x(\d{2,3})\b|\bEP(?:ISODE)?[ ._-]*(\d{1,4})\b", re.IGNORECASE)
_YEAR = re.compile(r"\b(19[3-9]\d|20[0-4]\d)\b")
_QUALITY = re.compile(r"\b(2160|1440|1080|720|576|480|360)p\b|\b(4K)\b", re.IGNORECASE)
_NOISE = re.compile(r"\b(?:web[- ]?dl|web[- ]?rip|blu[- ]?ray|br[- ]?rip|hd[- ]?rip|dvd[- ]?rip|x26[45]|h\.?26[45]|hevc|aac|10bit)\b.*$", re.IGNORECASE)

SCHEMA = """
CREATE TABLE IF NOT EXISTS state (id TEXT PRIMARY KEY, position REAL NOT NULL DEFAULT 0, duration REAL NOT NULL DEFAULT 0,
    favorite INTEGER NOT NULL DEFAULT 0, opened_at REAL);
CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
"""


class MediaError(Exception):
    def __init__(self, message: str, status: int = 400):
        super().__init__(message)
        self.message, self.status = message, status


def describe_name(filename: str, kind: str) -> dict[str, Any]:
    """Title, season, episode, year and quality read from a file name."""
    stem = re.sub(r"^\d+_", "", Path(filename).stem)
    text = re.sub(r"[._]+", " ", stem).strip()
    quality = _QUALITY.search(text)
    found: dict[str, Any] = {"title": text or stem or filename, "season": None, "episode": None, "year": None,
                             "quality": quality.group(0).lower() if quality else "", "series": ""}
    if kind != "video":
        return {**found, "kind": kind}
    episode = _EPISODE.search(text)
    if episode:
        season, number = episode.group(1) or episode.group(3), episode.group(2) or episode.group(4) or episode.group(5)
        series = text[:episode.start()].strip(" -[(") or "Unnamed series"
        return {**found, "kind": "series", "season": int(season or 1), "episode": int(number), "series": series}
    years = list(_YEAR.finditer(text))
    # A date such as 2024-05-01 is a recording, not a release year
    year = years[-1] if years and years[-1].start() > 0 and not re.match(r"[- ]?\d\d[- ]?\d\d\b", text[years[-1].end():]) else None
    if not year and not (quality and not re.match(r"(?:video|vid|screen|whatsapp)", text, re.IGNORECASE)):
        return {**found, "kind": "video"}
    cut = min(m.start() for m in (year, quality) if m)
    title = _NOISE.sub("", text[:cut]).strip(" -[(")
    return {**found, "kind": "movie", "title": title or text, "year": int(year.group(1)) if year else None}


def natural(text: str) -> tuple:
    """Sorts "Track 2" before "Track 10"."""
    return tuple((0, int(part), "") if part.isdecimal() else (1, 0, part) for part in re.split(r"(\d+)", text.lower()) if part)


def readable(data: bytes, cut: bool = False) -> str:
    """Text in UTF-8, UTF-16 or, for old files, Windows-1252. `cut` data may end inside a letter."""
    if data.startswith((codecs.BOM_UTF16_LE, codecs.BOM_UTF16_BE)):
        return codecs.getincrementaldecoder("utf-16")("replace").decode(data, not cut)
    try:
        return codecs.getincrementaldecoder("utf-8-sig")().decode(data, not cut)
    except UnicodeDecodeError:
        return data.decode("utf-8-sig" if b"\0" in data else "cp1252", "replace")


def files_below(root: str) -> Iterator[os.DirEntry]:
    """Every file under `root`. Hidden folders, links and folders that cannot be read are left out."""
    waiting = [root]
    while waiting:
        try:
            with os.scandir(waiting.pop()) as found:
                entries = sorted(found, key=lambda e: e.name.lower())
        except OSError:
            continue
        below = []
        for entry in entries:
            if entry.name.startswith((".", "$")):
                continue
            try:
                # A junction can point back to its own parent, which would never end
                if entry.is_symlink() or getattr(entry.stat(follow_symlinks=False), "st_reparse_tag", 0) == _JUNCTION:
                    continue
                if entry.is_dir():
                    if entry.name != "node_modules":
                        below.append(entry.path)
                    continue
            except OSError:
                continue
            yield entry
        waiting.extend(reversed(below))


class Library:
    def __init__(self, data_dir: Path, default_folders: list[Path], download_folder: Path):
        self._db_path = data_dir / "media.db"
        self._cache = data_dir / "media_cache"
        self._defaults, self.download_folder = default_folders, download_folder
        self._ready = False
        self._items: dict[str, dict[str, Any]] = {}
        self._paths: dict[str, Path] = {}
        self._scanned = 0.0
        self._changes = 0  # goes up when a search that is still running is already out of date
        self._truncated = False
        self._lock = threading.Lock()
        self._thumbs = threading.BoundedSemaphore(3)
        self._no_picture: set[str] = set()
        self._jobs: dict[str, dict[str, Any]] = {}
        self._jobs_lock = threading.Lock()
        atexit.register(self.stop_preparing)

    @contextmanager
    def _db(self) -> Iterator[Any]:
        conn = get_db_connection(self._db_path)
        try:
            if not self._ready:
                conn.executescript(SCHEMA)
                self._ready = True
            with conn:
                yield conn
        finally:
            conn.close()

    # Folders

    def _added(self) -> list[str]:
        with self._db() as db:
            row = db.execute("SELECT value FROM meta WHERE key = 'folders'").fetchone()
        return json.loads(row[0]) if row else []

    def folders(self) -> list[dict[str, Any]]:
        fixed = [str(p) for p in dict.fromkeys([self.download_folder, *self._defaults]) if os.path.isdir(p)]
        return [{"path": p, "fixed": True, "missing": False} for p in fixed] + [
            {"path": p, "fixed": False, "missing": not os.path.isdir(p)} for p in self._added() if p not in fixed]

    def add_folder(self, value: str) -> None:
        folder = Path(value.strip().strip('"'))
        if not folder.is_absolute() or str(folder).startswith("\\\\"):
            raise MediaError("Type the full path of a folder on this computer, such as D:\\Movies.")
        if not os.path.isdir(folder):
            raise MediaError("This folder was not found. Check the path, or connect the drive it is on.")
        try:
            folder = folder.resolve()
            os.scandir(folder).close()
        except OSError:
            raise MediaError("Windows does not let the portal read this folder.", 403) from None
        if folder == Path(folder.anchor):
            raise MediaError("Choose a folder, not a whole drive.")
        if os.path.normcase(folder) in {os.path.normcase(f["path"]) for f in self.folders()}:
            raise MediaError("This folder is already in the library.", 409)
        self._save_folders([*self._added(), str(folder)])

    def remove_folder(self, value: str) -> None:
        """Only forgets the folder; its files stay where they are."""
        self._save_folders([p for p in self._added() if p != value])

    def _save_folders(self, folders: list[str]) -> None:
        with self._db() as db:
            db.execute("REPLACE INTO meta VALUES ('folders', ?)", (json.dumps(folders),))
        with self._lock:  # files of a folder that was removed must not be served any more
            self._items, self._paths = {}, {}
            self.forget_scan()

    # Files

    def _scan(self) -> None:
        items, paths, changes = {}, {}, self._changes
        truncated = False
        for root in (f["path"] for f in self.folders() if not f["missing"]):
            if truncated:
                break
            for entry in files_below(root):
                name = entry.name
                ext = name.rsplit(".", 1)[-1].lower() if "." in name else ""
                kind = KIND_OF.get(ext)
                if not kind:
                    continue
                path = Path(entry.path)
                key = self._id(path)
                if key in items:
                    continue
                if len(items) >= MAX_FILES:
                    truncated = True
                    break
                try:
                    info = entry.stat(follow_symlinks=False)
                except OSError:
                    continue
                parts = path.relative_to(root).parts
                shown = name.encode("utf-8", "replace").decode()  # half a letter in a name cannot be sent
                items[key] = {"id": key, **describe_name(shown, kind), "name": shown, "ext": ext, "size": info.st_size,
                              "modified": info.st_mtime, "plays": ext in INLINE, "text": ext in TEXT,
                              "collection": (parts[0] if len(parts) > 1 else Path(root).name).encode("utf-8", "replace").decode()}
                paths[key] = path
        self._items, self._paths, self._truncated = items, paths, truncated
        self._scanned = time.time() if changes == self._changes else 0

    def _fresh(self, refresh: bool = False) -> None:
        with self._lock:
            if refresh or time.time() - self._scanned > 120:
                self._scan()

    def forget_scan(self) -> None:
        self._changes += 1
        self._scanned = 0

    def list(self, text: str = "", kind: str = "", collection: str = "", only: str = "", sort: str = "new",
             limit: int = 60, offset: int = 0, refresh: bool = False) -> dict[str, Any]:
        self._fresh(refresh)
        with self._db() as db:
            states = {r["id"]: r for r in db.execute("SELECT * FROM state")}
        words = text.lower().split()
        found, counts, collections = [], dict.fromkeys(KINDS, 0), {}
        for item in self._items.values():
            state = states.get(item["id"])
            full = {**item, "favorite": bool(state and state["favorite"]), "position": state["position"] if state else 0,
                    "duration": state["duration"] if state else 0, "opened_at": state["opened_at"] if state else None}
            if only == "favorites" and not full["favorite"]:
                continue
            if only == "continue" and not 10 < full["position"] < full["duration"] * 0.95:
                continue
            if not all(w in f"{item['title']} {item['name']} {item['collection']}".lower() for w in words):
                continue
            counts[item["kind"]] += 1
            if kind and item["kind"] != kind:
                continue
            collections[item["collection"]] = collections.get(item["collection"], 0) + 1
            if not collection or item["collection"] == collection:
                found.append(full)
        keys = {"name": lambda i: (natural(i["title"]), natural(i["name"])), "size": lambda i: -i["size"],
                "episode": lambda i: (i["series"].lower(), i["season"] or 0, i["episode"] or 0, natural(i["name"]))}
        found.sort(key=keys.get(sort, lambda i: -i["modified"]))
        if only == "continue":
            found.sort(key=lambda i: -(i["opened_at"] or 0))
        page = found[offset:offset + limit]
        for item in page:  # a copy that was made earlier plays at once
            path = self._paths.get(item["id"])
            if path and not item["plays"] and KIND_OF[item["ext"]] == "video":
                item["plays"] = self._converted(item["id"], item["modified"]).is_file()
        return {"items": page, "total": len(found), "counts": counts, "bytes": sum(i["size"] for i in found),
                "collections": [{"name": n, "count": c} for n, c in sorted(collections.items(), key=lambda p: p[0].lower())],
                "folders": self.folders(), "truncated": self._truncated}

    def item(self, path: Path) -> dict[str, Any]:
        """One file of the library, as it appears in the list."""
        self.path(self._id(path))
        found = next((i for i in self.list(limit=1_000_000)["items"] if i["id"] == self._id(path)), None)
        if found is None:
            raise MediaError("This file is no longer there.", 404)
        return found

    @staticmethod
    def _id(path: Path) -> str:
        return hashlib.sha1(os.path.normcase(str(path)).encode("utf-8", "surrogatepass")).hexdigest()[:16]

    def path(self, item_id: str) -> Path:
        if item_id not in self._paths:
            self._fresh()
        path = self._paths.get(item_id)
        if path is None or not os.path.isfile(path):
            raise MediaError("This file is no longer there.", 404)
        return path

    def stream(self, item_id: str) -> tuple[Path, str]:
        path = self.path(item_id)
        ready = self._converted(item_id, path.stat().st_mtime)
        if ready.is_file():
            return ready, "video/mp4"
        kind = INLINE.get(path.suffix[1:].lower())
        if not kind:
            raise MediaError("The browser cannot show this type of file.", 415)
        path.open("rb").close()  # a locked file is refused here, while a clear answer is still possible
        return path, kind

    def text(self, item_id: str) -> dict[str, Any]:
        path = self.path(item_id)
        if path.suffix[1:].lower() not in TEXT:
            raise MediaError("This file is not plain text.", 415)
        with path.open("rb") as file:
            data = file.read(TEXT_LIMIT + 1)
        cut = len(data) > TEXT_LIMIT
        return {"text": readable(data[:TEXT_LIMIT], cut), "cut": cut}

    # Subtitles: Film.srt and Film.en.srt beside Film.mkv

    def _subtitle_files(self, item_id: str) -> list[tuple[str, Path]]:
        path = self.path(item_id)
        if KIND_OF.get(path.suffix[1:].lower()) != "video":
            return []
        stem, found = path.stem.lower(), []
        for entry in sorted(os.scandir(path.parent), key=lambda e: e.name.lower()):
            name, ext = os.path.splitext(entry.name)
            rest = name[len(stem):]
            if ext.lower() in (".srt", ".vtt") and name.lower().startswith(stem) and (not rest or rest[0] in "._- ") and not entry.is_symlink():
                found.append((rest.strip("._- ") or "Subtitles", Path(entry.path)))
        return found

    def subtitles(self, item_id: str) -> list[str]:
        return [label for label, _ in self._subtitle_files(item_id)]

    def subtitle(self, item_id: str, number: int) -> str:
        """One of them as WebVTT, the only kind browsers show."""
        found = self._subtitle_files(item_id)
        if not 0 <= number < len(found):
            raise MediaError("These subtitles are no longer there.", 404)
        with found[number][1].open("rb") as file:
            text = readable(file.read(5_000_000)).replace("\r\n", "\n").lstrip("\n")
        if text.startswith("WEBVTT"):
            return text
        return "WEBVTT\n\n" + re.sub(r"(\d\d:\d\d),(\d{3})", r"\1.\2", text)

    def save_state(self, item_id: str, position: Optional[float], duration: Optional[float], favorite: Optional[bool]) -> None:
        self.path(item_id)
        with self._db() as db:
            db.execute("INSERT OR IGNORE INTO state (id) VALUES (?)", (item_id,))
            if position is not None:
                db.execute("UPDATE state SET position = ?, duration = ?, opened_at = ? WHERE id = ?", (position, duration or 0, time.time(), item_id))
            if favorite is not None:
                db.execute("UPDATE state SET favorite = ? WHERE id = ?", (int(favorite), item_id))

    def open_outside(self, item_id: str, where: str) -> str:
        """Opens the file in the program the computer uses for it, or shows it in its folder."""
        path = self.path(item_id)
        if os.name != "nt":
            raise MediaError("Opening files works on Windows only.", 501)
        if where == "folder":
            subprocess.Popen(f'explorer /select,"{path}"')
            return "The folder is open."
        if KIND_OF.get(path.suffix[1:].lower()) not in OPENABLE:
            raise MediaError("This type is only shown in its folder, because opening it could run something.", 415)
        try:
            os.startfile(path)
        except OSError:
            raise MediaError(f"No program on this computer opens {path.suffix[1:].upper()} files. Use “Show in folder” instead.", 409) from None
        return f"Opened {path.name}."

    # Pictures and conversion, with FFmpeg

    def thumbnail(self, item_id: str) -> Path:
        path = self.path(item_id)
        kind = KIND_OF.get(path.suffix[1:].lower())
        video = kind == "video"
        if not video and kind != "image":
            raise MediaError("There is no picture for this file.", 404)
        target = self._cache / "thumbs" / f"{item_id}-{int(path.stat().st_mtime)}.jpg"
        if target.is_file():
            return target
        if target.name in self._no_picture:
            raise MediaError("No picture could be made from this file.", 404)
        ffmpeg = shutil.which("ffmpeg")
        if not ffmpeg:
            raise MediaError("FFmpeg is not installed, so there are no small pictures.", 404)
        target.parent.mkdir(parents=True, exist_ok=True)
        with self._thumbs:
            if target.is_file():
                return target
            # Its own name, because the same picture can be asked twice at the same time
            partial = target.with_name(f"{target.stem}.{threading.get_ident()}.part.jpg")
            try:
                for seek in (("-ss", "20"), ("-ss", "1"), ()) if video else ((),):
                    self._run([ffmpeg, "-y", "-v", "error", *seek, "-i", str(path), "-frames:v", "1", "-vf", "scale=400:-2", str(partial)], 40)
                    if partial.is_file() and partial.stat().st_size:
                        partial.replace(target)
                        return target
            except PermissionError:
                if target.is_file():  # the other request was faster and its picture is being sent
                    return target
                raise
            finally:
                partial.unlink(missing_ok=True)
            self._no_picture.add(target.name)
        raise MediaError("No picture could be made from this file.", 404)

    @staticmethod
    def _run(command: list[str], timeout: float) -> tuple[int, str]:
        try:
            done = subprocess.run(command, stdin=subprocess.DEVNULL, capture_output=True, timeout=timeout, **_HIDDEN)
            return done.returncode, (done.stdout + done.stderr).decode("utf-8", "replace")
        except (OSError, subprocess.TimeoutExpired):
            return 1, "It took too long."

    def _converted(self, item_id: str, modified: float) -> Path:
        return self._cache / "converted" / f"{item_id}-{int(modified)}.mp4"

    def prepare(self, item_id: str, again: bool = False) -> dict[str, Any]:
        """Makes a copy the browser can play (MKV, AVI…). The first call starts it; later calls report on it.
        `again` also copies a type that normally plays, for a file whose picture or sound the browser does not know."""
        path = self.path(item_id)
        ext = path.suffix[1:].lower()
        target = self._converted(item_id, path.stat().st_mtime)
        if target.is_file() or (ext in INLINE and not again):
            return {"state": "ready", "message": "", "percent": 100}
        if KIND_OF.get(ext) != "video":
            raise MediaError("Only videos can be converted.", 415)
        if not shutil.which("ffmpeg"):
            raise MediaError("FFmpeg is not installed. Use “Open in player” instead.", 503)
        with self._jobs_lock:
            job = self._jobs.get(item_id)
            if job and job["state"] != "ready":
                if job["state"] == "failed":
                    del self._jobs[item_id]
                return {k: job[k] for k in ("state", "message", "percent")}
            if any(j["state"] == "working" for j in self._jobs.values()):
                raise MediaError("Another video is being prepared. Try again when it is done.", 409)
            job = self._jobs[item_id] = {"state": "working", "message": "Preparing the video for the browser…", "percent": 0,
                                         "process": None, "stopped": False}
            reply = {k: job[k] for k in ("state", "message", "percent")}
        threading.Thread(target=self._convert, args=(item_id, path, target, job, again), daemon=True).start()
        return reply

    def stop_preparing(self, item_id: str = "") -> None:
        """Stops making a copy; without an id, whatever is being made."""
        with self._jobs_lock:
            for key, job in self._jobs.items():
                if job["state"] == "working" and item_id in ("", key):
                    job["stopped"] = True
                    if job["process"]:
                        job["process"].kill()

    def _convert(self, item_id: str, path: Path, target: Path, job: dict[str, Any], again: bool) -> None:
        state, message = "failed", "This video could not be prepared. Use “Open in player” instead."
        partial = target.with_suffix(".part.mp4")
        try:
            target.parent.mkdir(parents=True, exist_ok=True)
            probe = self._run([shutil.which("ffprobe") or "ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries",
                               "stream=codec_name:format=duration", "-of", "json", str(path)], 30)[1]
            try:
                found = json.loads(probe)
                codec, seconds = found["streams"][0]["codec_name"], float(found.get("format", {}).get("duration", 0))
            except (ValueError, KeyError, IndexError, TypeError):
                codec, seconds = "", 0.0
            encode = ["-c:v", "libx264", "-preset", "veryfast", "-crf", "22", "-pix_fmt", "yuv420p"]
            copy = ["-c:v", "copy", *(["-tag:v", "hvc1"] if codec == "hevc" else [])]
            # H.264 plays everywhere; the others are only copied when nobody said the browser refused them
            for video in ([copy, encode] if codec == "h264" or (codec in ("hevc", "av1") and not again) else [encode]):
                if self._encode([shutil.which("ffmpeg") or "ffmpeg", "-y", "-v", "error", "-nostats", "-progress", "pipe:1", "-i", str(path),
                                 "-map", "0:v:0", "-map", "0:a:0?", *video, "-c:a", "aac", "-ac", "2", "-b:a", "160k", "-sn", "-dn",
                                 "-movflags", "+faststart", str(partial)], seconds, job) and partial.is_file() and partial.stat().st_size:
                    partial.replace(target)
                    self._trim_cache(target)
                    state, message = "ready", ""
                    break
                if job["stopped"]:
                    break
            if state == "failed" and shutil.disk_usage(target.parent).free < 200 * 1024 ** 2:
                message = "The disk is full. Free some space, then try again."
        except OSError:
            pass
        finally:
            try:
                partial.unlink(missing_ok=True)
            except OSError:
                pass
            with self._jobs_lock:
                job.update(state=state, message=message, percent=100 if state == "ready" else 0, process=None)
                if job["stopped"] and state != "ready":
                    self._jobs.pop(item_id, None)

    def _encode(self, command: list[str], seconds: float, job: dict[str, Any]) -> bool:
        """Runs FFmpeg and keeps job["percent"] up to date."""
        with self._jobs_lock:
            if job["stopped"]:
                return False
            job["process"] = process = subprocess.Popen(command, stdin=subprocess.DEVNULL, stdout=subprocess.PIPE,
                                                        stderr=subprocess.DEVNULL, text=True, encoding="utf-8", errors="replace", **_HIDDEN)
        limit = threading.Timer(3 * 3600, process.kill)
        limit.daemon = True
        limit.start()
        try:
            for line in process.stdout:
                key, _, value = line.partition("=")
                if key == "out_time_us" and seconds and value.strip().isdecimal():
                    job["percent"] = min(99, int(int(value) / 10_000 / seconds))
            return process.wait() == 0
        finally:
            limit.cancel()
            process.stdout.close()

    def _trim_cache(self, keep: Path) -> None:
        """Removes the oldest converted copies once they use more than 10 GB. The originals are never touched."""
        files = sorted(keep.parent.glob("*.mp4"), key=lambda p: p.stat().st_mtime, reverse=True)
        used = 0
        for file in files:
            used += file.stat().st_size
            if used > CACHE_LIMIT and file != keep:
                try:
                    file.unlink(missing_ok=True)
                except OSError:
                    pass  # it is being played
