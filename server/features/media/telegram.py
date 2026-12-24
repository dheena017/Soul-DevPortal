"""Reads the user's own Telegram chats and downloads their files into the library."""

from __future__ import annotations

import asyncio
import errno
import json
import os
import re
import shutil
import time
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from typing import Any, AsyncIterator, Awaitable, Callable, Optional

from features.drive.index_store import DriveError
from features.media.library import Library, MediaError

BLOCK = 512 * 1024
KEEP_JOBS = 500
MAX_WORKERS = 4
MAX_WAIT = 300  # seconds Telegram may ask for before a download gives up
PAGE = 50
MAX_PAGES = 40  # when everything that matches is wanted
OFFLINE = {"offline", "not_signed_in", "signed_out"}  # the next file would fail in the same way
LONGEST_PATH = 250
OPEN = ("waiting", "running", "paused")
_RESERVED = re.compile(r"^(?:con|prn|aux|nul|com\d|lpt\d)(?:\.|$)", re.IGNORECASE)


def safe_part(name: str, fallback: str, longest: int = 120) -> str:
    """A file or folder name that Windows accepts and that cannot leave its folder."""
    name = re.sub(r'[<>:"/\\|?*\x00-\x1f]+', " ", name)
    name = re.sub(r"\s+", " ", name).strip(" .")
    if not name or _RESERVED.match(name):
        return fallback
    stem, dot, ext = name.rpartition(".")
    if dot and len(ext) <= 8:
        return f"{stem[:longest].rstrip(' .')}.{ext}"
    return name[:longest].rstrip(" .")


def day(value: str, after: int = 0) -> Optional[datetime]:
    """The start of a day such as 2026-12-21, `after` days later."""
    if not value:
        return None
    try:
        return datetime.combine(date.fromisoformat(value) + timedelta(days=after), datetime.min.time(), timezone.utc)
    except (ValueError, OverflowError):
        raise DriveError("This date is not valid.", 422, "bad_request") from None


class TelegramDownloads:
    """`connect` returns the signed-in Telegram gateway of the Drive page, or raises DriveError."""

    def __init__(self, library: Library, connect: Callable[[], Awaitable[Any]], store: Optional[Path] = None):
        self._library, self._connect, self._store = library, connect, store
        self._chats: dict[str, dict] = {}
        self._pictures = asyncio.Semaphore(4)
        self._jobs: list[dict[str, Any]] = []
        self._busy: set[int] = set()  # jobs whose file is still open
        self._workers: set[asyncio.Task] = set()
        self._limit = 2
        self._hold_until = 0.0
        self._next = 1
        self._load()

    # Kept between restarts

    def _load(self) -> None:
        if not self._store or not self._store.is_file():
            return
        try:
            saved = json.loads(self._store.read_text(encoding="utf-8"))
            jobs = [j for j in saved["jobs"] if {"id", "chat_id", "msg_id", "chat", "name", "size", "state"} <= j.keys()]
            self._limit = min(MAX_WORKERS, max(1, int(saved.get("workers", 2))))
        except (OSError, ValueError, TypeError, KeyError, AttributeError):
            return
        for job in jobs:
            if job["state"] in ("waiting", "running"):
                job.update(state="paused", message="The portal was closed. Resume to continue.")
            job.update(speed=0, done=int(job.get("done") or 0), message=job.get("message") or "")
        self._jobs, self._next = jobs, max((j["id"] for j in jobs), default=0) + 1

    def _save(self) -> None:
        if not self._store:
            return
        fresh = self._store.with_name(self._store.name + ".new")
        try:
            self._store.parent.mkdir(parents=True, exist_ok=True)
            fresh.write_text(json.dumps({"workers": self._limit, "jobs": self._jobs}, ensure_ascii=False), encoding="utf-8")
            os.replace(fresh, self._store)
        except OSError:
            pass  # the downloads go on; only their list is not kept

    # Chats and messages

    async def chats(self, text: str = "") -> list[dict]:
        found = await (await self._connect()).chats()
        self._chats = {c["id"]: c for c in found}
        text = text.strip().casefold()
        return [c for c in found if text in c["title"].casefold()]

    async def _chat(self, chat_id: str) -> dict:
        if chat_id not in self._chats:
            await self.chats()
        if chat_id not in self._chats:
            raise DriveError("This chat was not found.", 404, "not_found")
        return self._chats[chat_id]

    async def messages(self, chat_id: str, filters: dict, before: int = 0, limit: int = PAGE) -> dict:
        """One page of a chat, newest first; `next` continues it, 0 is the end."""
        chat, gateway = await self._chat(chat_id), await self._connect()
        reply = await gateway.page(
            chat_id, filters.get("kind") or "all", (filters.get("q") or "").strip(), before,
            day(filters.get("after") or ""), day(filters.get("until") or "", 1), int(filters.get("min_mb") or 0) * 1024 * 1024, limit)
        files = [(item["id"], item["file"]) for item in reply["items"] if item["file"]]
        targets = [self._target(chat["title"], msg_id, file["name"]) for msg_id, file in files]
        there = await asyncio.to_thread(lambda: [self._size(t) == file["size"] for t, (_, file) in zip(targets, files)])
        jobs = {j["msg_id"]: j for j in self._jobs if j["chat_id"] == chat_id}
        for (msg_id, file), saved in zip(files, there):
            job = jobs.get(msg_id)
            if job and job["state"] == "done" and not saved and self._size(self._target(job["chat"], msg_id, job["name"])) is None:
                job.update(state="failed", done=0, message="The file is no longer in the library. Try again to get it back.")
            file["state"] = "saved" if saved or (job and job["state"] == "done") else job["state"] if job else ""
        return reply

    @staticmethod
    def _size(path: Path) -> Optional[int]:
        try:
            return path.stat().st_size
        except OSError:
            return None

    async def picture(self, chat_id: str, msg_id: Optional[int] = None) -> bytes:
        """The small picture of a chat, or of one file in it."""
        await self._chat(chat_id)
        gateway = await self._connect()
        async with self._pictures:
            data = await (gateway.chat_photo(chat_id) if msg_id is None else gateway.chat_thumb(chat_id, msg_id))
        if not data:
            raise DriveError("There is no picture.", 404, "not_found")
        return data

    async def open(self, chat_id: str, msg_id: int) -> dict:
        """Name, size and type of one file, to show it without saving it."""
        await self._chat(chat_id)
        return await (await self._connect()).chat_file_info(chat_id, msg_id)

    async def saved(self, chat_id: str, msg_id: int) -> dict:
        """The library's entry of a file that was downloaded."""
        job = next((j for j in reversed(self._jobs) if j["chat_id"] == chat_id and j["msg_id"] == msg_id), None)
        if job is None:
            job = {"chat": (await self._chat(chat_id))["title"], "name": (await self.open(chat_id, msg_id))["name"]}
        target = self._target(job["chat"], msg_id, job["name"])
        try:
            return await asyncio.to_thread(self._library.item, target)
        except MediaError:
            if self._size(target) is None:
                raise
            raise MediaError(f"The Library does not show this type of file. It is saved in {target.parent}", 415) from None

    async def stream(self, chat_id: str, msg_id: int, start: int, length: int) -> AsyncIterator[bytes]:
        """Bytes [start, start + length) of a file in a chat."""
        skip = start % BLOCK
        chunks = (await self._connect()).chat_file(chat_id, msg_id, start - skip)
        try:
            async for chunk in chunks:
                data = chunk[skip:skip + length]
                skip = max(0, skip - len(chunk))
                length -= len(data)
                if data:
                    yield data
                if length <= 0:
                    return
        finally:
            await chunks.aclose()

    # The queue

    def jobs(self) -> list[dict]:
        return list(reversed(self._jobs))

    def queue(self) -> dict:
        return {"items": self.jobs(), "workers": self._limit, "folder": str(self._library.download_folder),
                "wait": max(0, round(self._hold_until - time.monotonic()))}

    def _held(self) -> set[tuple]:
        """The files that are still being written, also by a job that was just stopped."""
        return {(j["chat_id"], j["msg_id"]) for j in self._jobs if j["id"] in self._busy}

    def _next_job(self) -> Optional[dict]:
        held = self._held()
        return next((j for j in self._jobs if j["state"] == "waiting" and (j["chat_id"], j["msg_id"]) not in held), None)

    def _drop_partial(self, job: dict) -> None:
        """Deletes the unfinished part of a file that nobody wants any more."""
        if job["state"] == "done" or any((j["chat_id"], j["msg_id"]) == (job["chat_id"], job["msg_id"]) for j in self._jobs):
            return
        target = self._target(job["chat"], job["msg_id"], job["name"])
        try:
            target.with_name(target.name + ".part").unlink(missing_ok=True)
        except OSError:
            pass

    async def add(self, chat_id: str, chat_title: str, files: list[dict]) -> int:
        await self._connect()
        open_jobs = {(j["chat_id"], j["msg_id"]) for j in self._jobs if j["state"] in OPEN}
        again = {f["id"] for f in files} - {msg for chat, msg in open_jobs if chat == chat_id}
        self._jobs = [j for j in self._jobs if j["chat_id"] != chat_id or j["msg_id"] not in again or j["id"] in self._busy]
        added = 0
        for file in files:
            if file["id"] not in again:
                continue
            again.discard(file["id"])
            self._jobs.append({"id": self._next, "chat_id": chat_id, "msg_id": file["id"], "chat": chat_title, "name": file["name"],
                               "size": file["size"], "done": 0, "speed": 0, "state": "waiting", "message": "", "at": time.time()})
            self._next += 1
            added += 1
        finished = [j for j in self._jobs if j["state"] not in OPEN and j["id"] not in self._busy]
        for job in finished[:max(0, len(self._jobs) - KEEP_JOBS)]:
            self._jobs.remove(job)
        self._save()
        self._fill()
        return added

    async def add_all(self, chat_id: str, filters: dict) -> dict:
        """Queues every file that matches, as far back as MAX_PAGES pages reach."""
        chat = await self._chat(chat_id)
        found, protected, before = [], 0, 0
        for _ in range(MAX_PAGES):
            page = await self.messages(chat_id, filters, before, 100)
            for item in page["items"]:
                if item["file"] and item["protected"]:
                    protected += 1
                elif item["file"] and item["file"]["state"] != "saved":
                    found.append({"id": item["id"], "name": item["file"]["name"], "size": item["file"]["size"]})
            before = page["next"]
            if not before:
                break
        return {"added": await self.add(chat_id, chat["title"], found) if found else 0, "protected": protected, "more": bool(before)}

    def change(self, action: str, job_id: Optional[int] = None) -> None:
        """pause, resume (also starts failed ones again), cancel or remove one job, or all of them.
        Removing all leaves the failed ones, so they can be tried again."""
        chosen = [j for j in self._jobs if job_id in (None, j["id"])]
        for job in chosen:
            state = job["state"]
            if action == "pause" and state in ("waiting", "running"):
                job.update(state="paused", message="", speed=0)
            elif action == "resume" and (state in ("paused", "failed") or (job_id and state == "cancelled")):
                job.update(state="waiting", message="")
            elif action == "cancel" and state in OPEN:
                job.update(state="cancelled", speed=0, message="Stopped. Downloading it again continues from here.")
        if action == "remove":
            gone = [j for j in chosen if j["state"] not in OPEN and j["id"] not in self._busy and (job_id or j["state"] != "failed")]
            self._jobs = [j for j in self._jobs if j not in gone]
            for job in gone:
                self._drop_partial(job)
        self._save()
        self._fill()

    def set_workers(self, count: int) -> None:
        self._limit = min(MAX_WORKERS, max(1, count))
        self._save()
        self._fill()

    async def finished(self) -> None:
        """Waits until nothing is being downloaded."""
        while self._workers:
            await asyncio.gather(*self._workers, return_exceptions=True)

    async def shutdown(self) -> None:
        workers = list(self._workers)
        for worker in workers:
            worker.cancel()
        await asyncio.gather(*workers, return_exceptions=True)
        if self._jobs:
            self._save()

    # Work

    def _fill(self) -> None:
        held = self._held()
        waiting = sum(j["state"] == "waiting" and (j["chat_id"], j["msg_id"]) not in held for j in self._jobs)
        for _ in range(min(waiting, self._limit - len(self._workers))):
            worker = asyncio.create_task(self._work())
            self._workers.add(worker)
            worker.add_done_callback(self._stopped)

    def _stopped(self, worker: asyncio.Task) -> None:
        self._workers.discard(worker)
        if not worker.cancelled():
            self._fill()  # two workers can stop at once when there should be fewer

    async def _work(self) -> None:
        while len(self._workers) <= self._limit:
            while (left := self._hold_until - time.monotonic()) > 0:
                await asyncio.sleep(left)
            job = self._next_job()
            if job is None:
                return
            job["state"] = "running"
            self._busy.add(job["id"])
            try:
                await self._download(job)
            except DriveError as error:
                wait = getattr(error, "retry_after", None)
                if job["state"] == "running":
                    again = wait is not None and wait <= MAX_WAIT
                    job.update(state="waiting" if again else "failed", message=error.message)
                    if again:
                        self._hold_until = max(self._hold_until, time.monotonic() + wait + 1)
                    elif error.code in OFFLINE:
                        self._pause_rest("Paused, because Telegram cannot be reached." if error.code == "offline" else "Paused, because you are signed out.")
            except OSError as error:
                if job["state"] == "running":
                    if full := error.errno == errno.ENOSPC:
                        self._pause_rest("Paused, because the disk is full.")
                    job.update(state="failed", message="The disk is full. Free some space, then try again." if full
                               else f"The file could not be saved ({error.strerror or type(error).__name__}).")
            except Exception as error:
                if job["state"] == "running":
                    job.update(state="failed", message=f"The download failed ({type(error).__name__}).")
            finally:
                self._busy.discard(job["id"])
                job["speed"] = 0
            self._save()

    def _pause_rest(self, message: str) -> None:
        for job in self._jobs:
            if job["state"] == "waiting":
                job.update(state="paused", message=message)

    def _target(self, chat: str, msg_id: int, name: str) -> Path:
        folder = self._library.download_folder / safe_part(chat, "Telegram", 80)
        # The message number keeps two files with the same name apart, as TeleVault does.
        # Windows refuses paths over 260 letters, so a long name gets what is left of them.
        room = LONGEST_PATH - len(str(folder)) - len(f"/{msg_id}_.part") - 9
        return folder / f"{msg_id}_{safe_part(name, 'file', min(120, max(20, room)))}"

    async def _download(self, job: dict) -> None:
        target = self._target(job["chat"], job["msg_id"], job["name"])
        if (there := self._size(target)) is not None:
            if there != job["size"]:
                raise DriveError("Another file with this name is already in the library. It was not replaced.", 409, "exists")
            job.update(state="done", done=job["size"], message="Already in the library.")
            return
        target.parent.mkdir(parents=True, exist_ok=True)
        partial = target.with_name(target.name + ".part")
        # Continue an earlier try, from the last whole block
        start = partial.stat().st_size // BLOCK * BLOCK if partial.is_file() else 0
        start = 0 if start >= job["size"] else start
        if shutil.disk_usage(target.parent).free < job["size"] - start:
            raise OSError(errno.ENOSPC, "The disk is full")
        gateway = await self._connect()
        job.update(done=start, message="")
        with partial.open("r+b" if start else "wb") as file:
            file.truncate(start)
            file.seek(start)
            since, arrived = time.monotonic(), 0
            stream = gateway.chat_file(job["chat_id"], job["msg_id"], start)
            try:
                async for chunk in stream:
                    if job["state"] != "running":
                        return
                    await asyncio.to_thread(file.write, chunk)
                    job["done"] += len(chunk)
                    arrived += len(chunk)
                    if (passed := time.monotonic() - since) >= 1:
                        job["speed"] = round(arrived / passed)
                        since, arrived = time.monotonic(), 0
            finally:
                await stream.aclose()
        if job["state"] != "running":
            return
        if job["done"] != job["size"]:
            raise DriveError("Telegram sent a different size than expected.", 502, "size_mismatch")
        partial.replace(target)
        self._library.forget_scan()
        job.update(state="done", message="")
