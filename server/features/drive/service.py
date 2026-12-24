"""
Drive Service.
Uses a private channel in the user's own Telegram account as cloud storage.
The file index lives in a local database and is backed up into the same channel.
"""

from __future__ import annotations

import asyncio
import base64
import json
import logging
import mimetypes
import os
import re
import secrets
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import AsyncIterator, Callable, Optional

from features.drive import qr, vault
from features.drive.gateway import BACKUP_MARK, StreamReader, TelegramGateway, one_chunk
from features.drive.index_store import DriveError, IndexStore, clean_name
from features.drive.secret_box import SecretBox
from features.drive.sync_utils import DriveLog, PreviewCache, _unique_name, classify_file, fingerprints, three_way_merge

log = logging.getLogger("drive")

MB = 1024 * 1024
APP = "soul-drive"
FORMAT = 1
DEFAULT_PART_MB = 500
DEFAULT_PREVIEW_CACHE_MB = 512
SYNC_INTERVALS = {
    "off": 0,
    "5m": 300,
    "15m": 900,
    "30m": 1800,
    "1h": 3600,
    "6h": 21600,
    "24h": 86400,
}
MAX_INDEX_BYTES = 512 * MB
QR_LIFETIME = 600
RECONNECT_DELAYS = (2, 5, 10, 15)
# Everything that belongs to one channel; message ids mean nothing in another one
# "unfinished": parts of uploads still running; after a crash they are removed
PER_DRIVE = {"channel": None, "vault": None, "encrypt_new": False, "extra": 0,
             "known_backup": None, "save_tag": None, "last_saved_at": None, "garbage": [], "unfinished": []}
CACHE_MAX_FILE = 16 * MB  # small plain files are kept on this computer for quick previews
MAX_ZIP_ITEMS = 100_000

# A private table: the shared one reads the Windows registry, so it differs between computers
_TYPES = mimetypes.MimeTypes()
for _ext in (".ts .tsx .jsx .py .md .yml .yaml .toml .ini .cfg .conf .log .sh .ps1 .bat .env .sql .rs .go .java .c .h "
             ".cpp .cs .rb .php .kt .swift .vue .srt .vtt").split():
    _TYPES.add_type("text/plain", _ext)
for _ext, _type in {".webp": "image/webp", ".avif": "image/avif", ".mkv": "video/x-matroska", ".flac": "audio/flac",
                    ".ogg": "audio/ogg", ".m4a": "audio/mp4", ".opus": "audio/ogg"}.items():
    _TYPES.add_type(_type, _ext)

_INLINE = {
    "image": {"image/png", "image/jpeg", "image/gif", "image/webp", "image/bmp", "image/avif"},
    "video": {"video/mp4", "video/webm", "video/ogg", "video/quicktime", "video/x-matroska"},
    "audio": {"audio/mpeg", "audio/mp4", "audio/ogg", "audio/wav", "audio/x-wav", "audio/flac", "audio/aac",
              "audio/webm", "audio/x-m4a"},
    "pdf": {"application/pdf"},
}
_TEXT = {"application/json", "application/javascript", "application/x-sh", "application/toml", "application/yaml"}


def guess_mime(name: str) -> str:
    kind, packed = _TYPES.guess_type(name)
    return kind if kind and not packed else "application/octet-stream"


def base_mime(mime: Optional[str]) -> str:
    return (mime or "").split(";")[0].strip().lower()


def preview_kind(mime: Optional[str]) -> Optional[str]:
    """What the browser may show inside the portal; None means download only."""
    mime = base_mime(mime)
    for kind, allowed in _INLINE.items():
        if mime in allowed:
            return kind
    if mime in _TEXT or (mime.startswith("text/") and "html" not in mime and "xml" not in mime):
        return "text"
    return None


def safe_name(name: str) -> str:
    """Makes a name from someone else's chat usable as a file name."""
    name = re.sub(r'[\x00-\x1f\x7f-\x9f/\\:*?"<>|]', "_", name).strip()[-200:].strip()
    return name if name.strip(".") else "file"


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


def usable_folder(text: str) -> Path:
    """A full folder path that exists or can be made; raises a clear 422 otherwise."""
    bad = DriveError("Choose a full folder path, for example C:\\Cache\\Drive.", 422, "bad_cache_dir")
    try:
        folder = Path(text)
        if not folder.is_absolute():
            raise bad
        folder.mkdir(parents=True, exist_ok=True)
        if not folder.is_dir():
            raise bad
    except (OSError, ValueError):
        raise bad from None
    return folder


def _mask(phone: Optional[str]) -> Optional[str]:
    return f"•••• {phone[-2:]}" if phone else None


def _mask_api_id(api_id: Optional[str]) -> Optional[str]:
    if not api_id:
        return None
    text = str(api_id).strip()
    if len(text) <= 4:
        return f"••{text[-1:]}"
    return f"{text[:2]}••••{text[-2:]}"


def _env_api_credentials() -> tuple[Optional[str], Optional[str]]:
    for id_var, hash_var in (
        ("TELEGRAM_API_ID", "TELEGRAM_API_HASH"),
        ("TELEDISCO_API_ID", "TELEDISCO_API_HASH"),
    ):
        raw_id = (os.environ.get(id_var) or "").strip()
        raw_hash = (os.environ.get(hash_var) or "").strip().lower()
        if raw_id.isdigit() and int(raw_id) > 0 and re.fullmatch(r"[0-9a-f]{32}", raw_hash):
            return raw_id, raw_hash
    return None, None


class DriveService:
    def __init__(self, data_dir: Path, gateway_factory: Callable = TelegramGateway, save_delay: float = 5.0):
        self._dir = Path(data_dir)
        self._factory = gateway_factory
        self._save_delay = save_delay
        self._index: Optional[IndexStore] = None
        self._secrets: Optional[SecretBox] = None
        self._meta: dict = {}
        self._has_key = False
        self._api_key_source: Optional[str] = None
        self._api_id_hint: Optional[str] = None
        self._has_session = False
        self._master: Optional[bytes] = None

        self._gw = None  # signed-in connection
        self._login_gw = None  # connection of an unfinished sign-in
        self._login: Optional[str] = None  # code_sent | password_needed | qr
        self._qr = {"status": "error", "url": None, "expires_at": None, "message": "Start the sign-in first."}
        self._qr_task: Optional[asyncio.Task] = None
        self._link = "connecting"  # connecting | offline | online
        self._message: Optional[str] = None
        self._drive_ok = True

        self._start_lock = asyncio.Lock()
        self._meta_lock = asyncio.Lock()
        self._connect_lock = asyncio.Lock()
        self._login_lock = asyncio.Lock()
        self._save_lock = asyncio.Lock()  # backup and switching drives; always taken before _lock
        self._lock = asyncio.Lock()  # changes to the index; never held during long transfers
        self._epoch = 0  # grows when another drive is opened
        self._uploads = 0
        self._tasks: set[asyncio.Task] = set()
        self._connect_task: Optional[asyncio.Task] = None
        self._save_task: Optional[asyncio.Task] = None
        self._changed_at = 0.0
        self._sync_state: Optional[str] = None  # saving | conflict | error
        self._sync_message: Optional[str] = None
        self._import = self._import_info("idle")
        self._import_task: Optional[asyncio.Task] = None
        self._import_stop = asyncio.Event()
        self._log: Optional[DriveLog] = None
        self._preview_cache: Optional[PreviewCache] = None
        self._schedule_task: Optional[asyncio.Task] = None
        self._shutdown_hooks: list[Callable] = []

    def add_shutdown_hook(self, hook: Callable) -> None:
        """`hook()` returns an awaitable; it runs when the portal closes, e.g. to remove a drive letter."""
        self._shutdown_hooks.append(hook)

    # Start, connection, shutdown

    async def _start(self) -> None:
        if self._index is None:
            async with self._start_lock:
                if self._index is None:
                    await asyncio.to_thread(self._load)
        if self._has_session and self._gw is None and (self._connect_task is None or self._connect_task.done()):
            self._link = "connecting"
            self._connect_task = self._spawn(self._connect_loop())
        self._ensure_schedule_task()

    def _load(self) -> None:
        self._dir.mkdir(parents=True, exist_ok=True)
        self._log = DriveLog(self._dir / "registro.log")
        index = IndexStore(self._dir / "index.db")
        box = SecretBox(self._dir / "secrets.json")
        defaults = {
            **PER_DRIVE,
            "account": None,
            "part_size_mb": DEFAULT_PART_MB,
            "sync_schedule": "off",
            "preview_cache_mb": DEFAULT_PREVIEW_CACHE_MB,
            "cache_dir": "",
            "saved_mark": [0, 0],
        }
        self._meta = {key: index.meta_get(key, value) for key, value in defaults.items()}
        cache_base = Path(self._meta["cache_dir"]) if self._meta["cache_dir"] else self._dir / "previews"
        self._preview_cache = PreviewCache(cache_base, self._meta["preview_cache_mb"])
        api_id, api_hash, source = self._read_api_credentials(box)
        self._has_key = bool(api_id and api_hash)
        self._api_key_source = source
        self._api_id_hint = _mask_api_id(api_id)
        self._has_session = self._has_key and bool(box.get("session"))
        remembered, wrapped = box.get("master"), self._meta["vault"]
        if remembered and wrapped:
            master = base64.b64decode(remembered)
            if vault.key_id(master) == wrapped.get("key_id"):
                self._master = master
        self._secrets, self._index = box, index
        self._log.write(f"Drive loaded (key_source={source or 'none'}, session={self._has_session})")

    def _ensure_schedule_task(self, restart: bool = False) -> None:
        if restart and self._schedule_task is not None:
            self._schedule_task.cancel()  # it may be sleeping for the old, longer time
            self._schedule_task = None
        schedule = self._meta.get("sync_schedule", "off")
        if SYNC_INTERVALS.get(schedule, 0) > 0:
            if self._schedule_task is None or self._schedule_task.done():
                self._schedule_task = self._spawn(self._scheduled_sync_loop())

    async def _scheduled_sync_loop(self) -> None:
        while True:
            interval = SYNC_INTERVALS.get(self._meta.get("sync_schedule", "off"), 0)
            if interval <= 0:
                return
            await asyncio.sleep(interval)
            if self._gw is None or not self._meta.get("channel") or self._sync_state == "conflict":
                continue
            if self._meta.get("vault") and self._master is None:
                continue
            try:
                await self.sync("merge")
            except DriveError:
                pass

    def _spawn(self, coro) -> asyncio.Task:
        task = asyncio.ensure_future(coro)
        self._tasks.add(task)
        task.add_done_callback(self._finished)
        return task

    def _finished(self, task: asyncio.Task) -> None:
        self._tasks.discard(task)
        if not task.cancelled() and task.exception() and not isinstance(task.exception(), DriveError):
            log.error("Drive background task failed: %s", type(task.exception()).__name__)

    async def _put(self, **values) -> None:
        """Changes settings in memory and in the database."""
        self._meta.update(values)
        async with self._meta_lock:
            def write():
                for key in values:
                    self._index.meta_set(key, self._meta[key])
            await asyncio.to_thread(write)

    async def _secret(self, name: str, value: Optional[str]) -> None:
        await asyncio.to_thread(self._secrets.set, name, value)

    @staticmethod
    def _read_api_credentials(box: SecretBox) -> tuple[Optional[str], Optional[str], Optional[str]]:
        saved_id = box.get("api_id")
        saved_hash = box.get("api_hash")
        if saved_id and saved_hash:
            return saved_id, saved_hash, "saved"
        env_id, env_hash = _env_api_credentials()
        if env_id and env_hash:
            return env_id, env_hash, "env"
        return None, None, None

    async def _new_gateway(self, with_session: bool = False):
        if not self._has_key:
            raise DriveError("Save your Telegram API key first.", 409, "needs_key")

        def read():
            self._factory.warm_up()
            api_id, api_hash, _ = self._read_api_credentials(self._secrets)
            if not api_id or not api_hash:
                raise DriveError("Save your Telegram API key first.", 409, "needs_key")
            session = self._secrets.get("session") if with_session else None
            return int(api_id), api_hash, session
        return self._factory(*await asyncio.to_thread(read))

    async def _connect_loop(self) -> None:
        attempt = 0
        while self._has_session:
            gateway = None
            try:
                gateway = await self._new_gateway(with_session=True)
                await gateway.connect()
                me = await gateway.me()
                if me is None:
                    raise DriveError("Telegram ended this sign-in. Please sign in again.", 401, "signed_out")
                self._gw, self._link, self._message = gateway, "online", None
                await self._opened()
                return
            except asyncio.CancelledError:
                await self._close(gateway)
                raise
            except Exception as exc:
                error = exc if isinstance(exc, DriveError) else DriveError("Could not connect to Telegram.", 503, "offline")
                self._gw = None
                await self._close(gateway)
                if error.code == "signed_out":
                    await self.session_lost(error)
                    return
                self._link, self._message = "offline", error.message
                delay = RECONNECT_DELAYS[min(attempt, len(RECONNECT_DELAYS) - 1)]
                # Asking again before Telegram's wait is over only makes the wait longer
                delay = max(delay, min(getattr(error, "retry_after", 0) or 0, 3600))
            await asyncio.sleep(delay)
            attempt += 1

    async def _opened(self) -> None:
        """After connecting: check the drive channel and whether another computer saved something newer."""
        async with self._save_lock:
            if not self._meta["channel"]:
                return
            try:
                channel = await self._gw.open_channel(self._meta["channel"])
            except DriveError as error:
                if error.code != "drive_gone":
                    raise
                self._drive_ok, self._message = False, error.message
                return
            self._drive_ok = True
            if channel != self._meta["channel"]:
                await self._put(channel=channel)
            latest = await self._gw.latest_backup(channel)
            if self._is_foreign(latest):
                try:
                    if await self._dirty():
                        raise DriveError("Both computers changed this drive.", 409, "conflict")
                    await self._adopt(channel, latest, expect_clean=True)
                except DriveError as error:
                    if error.code in ("offline", "signed_out", "flood"):
                        raise
                    self._set_conflict()
            if self._meta["unfinished"] and not self._uploads:
                # Parts of uploads cut off when the portal stopped
                await self._put(garbage=sorted({*self._meta["garbage"], *self._meta["unfinished"]}), unfinished=[])
            await self._flush_garbage(channel)
        if await self._dirty():
            self._schedule_save()

    async def session_lost(self, error: DriveError) -> None:
        """Telegram no longer accepts the saved session: forget it, keep the index."""
        gateway, self._gw = self._gw, None
        self._has_session = False
        self._message = error.message
        await self._secret("session", None)
        await self._close(gateway)

    @staticmethod
    async def _close(gateway) -> None:
        if gateway is not None:
            try:
                await gateway.disconnect()
            except Exception:
                pass

    async def _online(self):
        await self._start()
        if not self._has_session:
            raise DriveError("Sign in to Telegram first.", 409, "not_signed_in")
        gateway = self._gw
        if gateway is None:
            raise DriveError(self._message or "Still connecting to Telegram. Try again in a moment.", 503, "offline")
        if not gateway.connected:
            async with self._connect_lock:
                if not gateway.connected:
                    await gateway.connect()
        return gateway

    async def telegram(self):
        """The signed-in Telegram connection, for other features such as the media library."""
        return await self._online()

    def _channel(self) -> dict:
        if not self._meta["channel"]:
            raise DriveError("Choose a drive first.", 409, "needs_drive")
        return self._meta["channel"]

    def _writable(self) -> None:
        self._channel()
        if self._meta["vault"] and self._master is None:
            raise DriveError("This drive is locked. Enter its password first.", 423, "locked")

    async def shutdown(self) -> None:
        for hook in self._shutdown_hooks:
            try:
                await hook()
            except Exception as exc:
                log.error("Drive shutdown step failed: %s", type(exc).__name__)
        if self._index is None:
            return
        self._import_stop.set()
        if self._import_task and not self._import_task.done():
            # Let the running batch finish, so no forwarded message is left without a file
            await asyncio.wait({self._import_task}, timeout=5)
        try:
            if self._gw is not None and self._sync_state != "conflict" and await self._dirty():
                await asyncio.wait_for(self.sync(), 8)
        except Exception:
            pass
        tasks = list(self._tasks)
        for task in tasks:
            task.cancel()
        await asyncio.gather(*tasks, return_exceptions=True)
        await self._close(self._login_gw)
        await self._close(self._gw)
        self._gw = self._login_gw = None
        index, self._index = self._index, None
        await asyncio.to_thread(index.close)
        if self._log:
            self._log.close()

    # Status

    def _phase(self) -> str:
        if not self._has_key:
            return "needs_key"
        if not self._has_session:
            return self._login or "signed_out"
        if self._link != "online":
            return self._link
        return "ready" if self._meta["channel"] and self._drive_ok else "needs_drive"

    async def status(self) -> dict:
        await self._start()
        meta = self._meta
        stats = await asyncio.to_thread(self._index.stats)
        account = meta["account"] if self._has_session else None
        state, message = self._sync_state, self._sync_message
        if state is None:
            state = "pending" if await self._dirty() else "saved"
            if state == "pending" and meta["vault"] and self._master is None:
                message = "Unlock the drive to save the latest changes."
        return {
            "phase": self._phase(),
            "message": self._message,
            "api_key_saved": self._has_key,
            "api_key_source": self._api_key_source,
            "api_id_hint": self._api_id_hint,
            "account": {key: account.get(key) for key in ("name", "username", "phone_masked")} if account else None,
            "drive": {"title": meta["channel"]["title"]} if meta["channel"] else None,
            "encryption": {"has_vault": bool(meta["vault"]), "unlocked": self._master is not None,
                           "encrypt_new": bool(meta["encrypt_new"])},
            "settings": {
                "part_size_mb": meta["part_size_mb"],
                "sync_schedule": meta.get("sync_schedule", "off"),
                "preview_cache_mb": meta.get("preview_cache_mb", DEFAULT_PREVIEW_CACHE_MB),
                "cache_dir": meta.get("cache_dir", ""),
            },
            "preview_cache": await asyncio.to_thread(self._preview_cache.stats) if self._preview_cache else None,
            "stats": stats,
            "sync": {"state": state, "last_saved_at": meta["last_saved_at"], "message": message},
            "import": dict(self._import),
        }

    # API key and sign-in

    async def set_credentials(self, api_id: int, api_hash: str) -> dict:
        await self._start()
        async with self._login_lock:
            if self._has_session:
                raise DriveError("Sign out before changing the API key.", 409, "signed_in")
            await self._cancel_login()
            await self._secret("api_id", str(api_id))
            await self._secret("api_hash", api_hash.strip().lower())
            self._has_key = True
            self._api_key_source = "saved"
            self._api_id_hint = _mask_api_id(str(api_id))
            self._message = None
        return await self.status()

    async def remove_credentials(self, force: bool) -> dict:
        await self.logout(force)
        await asyncio.to_thread(self._secrets.clear)
        env_id, env_hash = _env_api_credentials()
        if env_id and env_hash:
            self._has_key = True
            self._api_key_source = "env"
            self._api_id_hint = _mask_api_id(env_id)
        else:
            self._has_key = False
            self._api_key_source = None
            self._api_id_hint = None
        return await self.status()

    async def _begin_login(self):
        await self._start()
        if self._has_session:
            raise DriveError("You are already signed in.", 409, "signed_in")
        await self._cancel_login()
        gateway = await self._new_gateway()
        try:
            await gateway.connect()
        except BaseException:
            await self._close(gateway)
            raise
        self._login_gw, self._message = gateway, None
        return gateway

    async def _cancel_login(self) -> None:
        task, self._qr_task = self._qr_task, None
        if task is not None and task is not asyncio.current_task():
            task.cancel()
            await asyncio.gather(task, return_exceptions=True)
        gateway, self._login_gw, self._login = self._login_gw, None, None
        await self._close(gateway)

    def _login_step(self, step: str):
        if self._login_gw is None or self._login != step:
            raise DriveError("This sign-in is over. Start again.", 409, "no_login")
        return self._login_gw

    async def login_phone(self, phone: str) -> dict:
        digits = re.sub(r"\D", "", phone)
        if not 7 <= len(digits) <= 15:
            raise DriveError("Type the full phone number with the country code.", 422, "bad_phone")
        async with self._login_lock:
            gateway = await self._begin_login()
            try:
                await gateway.send_code(f"+{digits}")
            except BaseException:
                await self._cancel_login()
                raise
            self._login = "code_sent"
        return await self.status()

    async def login_code(self, code: str) -> dict:
        async with self._login_lock:
            gateway = self._login_step("code_sent")
            if await gateway.sign_in_code(re.sub(r"[\s-]", "", code)) == "password":
                self._login = "password_needed"
            else:
                await self._signed_in()
        return await self.status()

    async def login_password(self, password: str) -> dict:
        async with self._login_lock:
            await self._login_step("password_needed").sign_in_password(password)
            await self._signed_in()
            self._qr["status"] = "done"
        return await self.status()

    async def login_cancel(self) -> dict:
        await self._start()
        async with self._login_lock:
            await self._cancel_login()
        return await self.status()

    async def login_qr(self) -> dict:
        async with self._login_lock:
            gateway = await self._begin_login()
            self._login = "qr"
            self._qr = {"status": "waiting", "url": None, "expires_at": None, "message": None}
            shown = asyncio.Event()

            def on_code(url, expires):
                self._qr.update(url=url, expires_at=expires.isoformat())
                shown.set()

            self._qr_task = task = self._spawn(self._qr_wait(gateway, on_code))
            waiting = asyncio.ensure_future(shown.wait())
            await asyncio.wait({task, waiting}, return_when=asyncio.FIRST_COMPLETED)
            waiting.cancel()
        return await self.status()

    async def _qr_wait(self, gateway, on_code) -> None:
        state = self._qr
        try:
            result = await asyncio.wait_for(gateway.qr_login(on_code), QR_LIFETIME)
            if result == "password":
                self._login = "password_needed"
                state["status"] = "password_needed"
            else:
                await self._signed_in()
                state["status"] = "done"
        except asyncio.TimeoutError:
            await self._qr_failed(state, "Nobody scanned the code. Start again.")
        except DriveError as error:
            await self._qr_failed(state, error.message)
        finally:
            state["url"] = None

    async def _qr_failed(self, state: dict, message: str) -> None:
        state.update(status="error", message=message)
        self._message = message
        if self._login == "qr":
            await self._cancel_login()

    async def qr_state(self) -> dict:
        await self._start()
        state = dict(self._qr)
        url = state["url"]
        return {
            "status": state["status"], "expires_at": state["expires_at"] if url else None,
            "matrix": await asyncio.to_thread(qr.matrix, url) if url else None, "message": state["message"],
        }

    async def _signed_in(self) -> None:
        gateway = self._login_gw
        me = await gateway.me()
        if me is None:
            raise DriveError("Telegram did not complete the sign-in. Start again.", 502, "telegram")
        before = self._meta["account"]
        if before and before["id"] != me["id"]:
            async with self._save_lock, self._lock:
                await self._forget_drive()
        await self._secret("session", gateway.session())
        await self._put(account={"id": me["id"], "name": me["name"], "username": me["username"],
                                 "phone_masked": _mask(me["phone"])})
        self._gw, self._login_gw, self._login = gateway, None, None
        self._link, self._message, self._has_session = "online", None, True
        try:
            await self._opened()
        except DriveError as error:
            self._message = error.message

    async def logout(self, force: bool) -> dict:
        await self._start()
        async with self._login_lock:
            await self._cancel_login()
        async with self._save_lock:
            await self._release(force)
            if self._connect_task is not None:
                self._connect_task.cancel()
            gateway, self._gw = self._gw, None
            left_open, self._has_session = self._has_session, False
            if gateway is not None:
                try:
                    await gateway.log_out()
                    left_open = False
                except DriveError:
                    pass
                await self._close(gateway)
            self._message = ("Signed out here, but Telegram could not be told. End this session in Telegram > "
                             "Settings > Devices.") if left_open else None
            async with self._lock:
                await self._forget_drive()
            await self._secret("session", None)
            await self._put(account=None)
        return await self.status()

    # Choosing the drive channel

    async def list_channels(self) -> list[dict]:
        gateway = await self._online()
        current = (self._meta["channel"] or {}).get("id")
        return [{"id": item["id"], "title": item["title"], "is_current": item["id"] == current}
                for item in await gateway.channels()]

    async def create_channel(self, title: str, force: bool = False) -> dict:
        title = title.strip()
        if not title:
            raise DriveError("Type a name for the drive.", 422, "bad_name")
        gateway = await self._online()
        async with self._save_lock:
            await self._release(force)
            channel = await gateway.create_channel(title)
            async with self._lock:
                await self._forget_drive()
                await self._put(channel=channel)
            self._message = None
        return await self.status()

    async def select_channel(self, channel_id: str, password: Optional[str], force: bool) -> dict:
        gateway = await self._online()
        current = self._meta["channel"]
        if current and current["id"] == channel_id and self._drive_ok:
            return await self.status()
        channel = next((item for item in await gateway.channels() if item["id"] == channel_id), None)
        if channel is None:
            raise DriveError("This channel was not found in your account.", 404, "not_found")
        async with self._save_lock:
            latest = await gateway.latest_backup(channel)
            backup = await self._read_backup(channel, latest, password) if latest else None
            await self._release(force)
            if backup:
                await self._load_backup(channel, latest, *backup)
            else:
                async with self._lock:
                    await self._forget_drive()
                    await self._put(channel=channel)
            self._message = None
        return await self.status()

    async def leave_channel(self, force: bool) -> dict:
        await self._start()
        async with self._save_lock:
            await self._release(force)
            async with self._lock:
                await self._forget_drive()
            self._message = None
        return await self.status()

    async def _release(self, force: bool) -> None:
        """Before closing the current drive: stop work on it and save it. Needs _save_lock."""
        if not self._meta["channel"]:
            return
        if self._uploads and not force:
            raise DriveError("Wait for the uploads to finish, or cancel them first.", 409, "busy")
        await self._stop_import()
        for _ in range(5):  # something may change while the save is running
            if not await self._dirty():
                return
            try:
                await self._save()
            except DriveError as error:
                if not force:
                    raise DriveError(f"The latest changes are not saved to Telegram. {error.message}", 409, "unsaved") from None
                return

    async def _forget_drive(self) -> None:
        """Clears local data only; nothing in Telegram is touched. Needs _lock."""
        self._epoch += 1
        self._master, self._sync_state, self._sync_message, self._drive_ok = None, None, None, True
        self._import = self._import_info("idle")
        values = {**PER_DRIVE, "saved_mark": [0, 0]}
        # List and settings in one step: half of each would later save the wrong list into a channel
        async with self._meta_lock:
            await asyncio.to_thread(self._index.reset, {**values, "base": None})
        self._meta.update(values)
        await self._secret("master", None)
        if self._preview_cache:
            await asyncio.to_thread(self._preview_cache.clear)

    # Index backup

    async def _mark(self) -> list[int]:
        return [await asyncio.to_thread(self._index.revision), self._meta["extra"]]

    async def _dirty(self) -> bool:
        return bool(self._meta["channel"]) and await self._mark() != self._meta["saved_mark"]

    def _is_foreign(self, latest: Optional[dict]) -> bool:
        return bool(latest) and latest["id"] != self._meta["known_backup"] and latest["tag"] != self._meta["save_tag"]

    def _set_conflict(self) -> None:
        self._sync_state = "conflict"
        self._sync_message = "Another computer saved a different version of this drive. Choose which one to keep."

    def _schedule_save(self) -> None:
        self._changed_at = time.monotonic()
        if self._save_task is None or self._save_task.done():
            self._save_task = self._spawn(self._autosave())

    async def _autosave(self) -> None:
        first = time.monotonic()
        while True:
            # Wait for a quiet moment, but not forever while many files arrive
            while (wait := min(self._changed_at + self._save_delay, first + 60) - time.monotonic()) > 0:
                await asyncio.sleep(wait)
            seen = self._changed_at
            if self._sync_state == "conflict":
                return
            if not await self._dirty():
                if seen == self._changed_at:
                    return
                continue  # a change came in while checking
            if self._meta["vault"] and self._master is None:
                return
            try:
                async with self._save_lock:
                    if await self._dirty():
                        await self._save()
            except DriveError as error:
                if error.code == "signed_out":
                    await self.session_lost(error)
                if error.code == "conflict" or not self._has_session:
                    return
                await asyncio.sleep(max(30, min(getattr(error, "retry_after", 0), 900)))
            first = time.monotonic()

    async def _save(self, overwrite: bool = False) -> None:
        """Uploads the index if it changed. Needs _save_lock."""
        channel = self._channel()
        try:
            self._writable()
            gateway = await self._online()
            self._sync_state, self._sync_message = "saving", None
            latest = await gateway.latest_backup(channel)
            if self._is_foreign(latest) and not overwrite:
                self._set_conflict()
                raise DriveError(self._sync_message, 409, "conflict")
            if not overwrite and not await self._dirty():
                return
            async with self._lock:
                mark = await self._mark()
                nodes = await asyncio.to_thread(self._index.export_nodes)
                wrapped, master = self._meta["vault"], self._master
                head = {"app": APP, "format": FORMAT, "rev": mark[0], "saved_at": _now(), "vault": wrapped,
                        "settings": {"part_size_mb": self._meta["part_size_mb"],
                                     "encrypt_new": bool(self._meta["encrypt_new"])}}
            data = await asyncio.to_thread(self._pack, head, nodes, master if wrapped else None)
            # The tag lets us recognise our own backup even if we stop before noting its id
            tag = secrets.token_hex(8)
            old = {self._meta["known_backup"], latest["id"] if latest else None} - {None}
            await self._put(save_tag=tag)
            reader = StreamReader(one_chunk(data)).start_part(len(data))
            msg_id = await gateway.upload(channel, reader, len(data), "soul-drive-index.json", "application/json",
                                          caption=f"{BACKUP_MARK} {tag}")
            await self._put(known_backup=msg_id, saved_mark=mark, last_saved_at=head["saved_at"])
            await asyncio.to_thread(self._index.meta_set, "base", self._base(nodes, wrapped))
            try:
                await gateway.pin(channel, msg_id)
            except DriveError:
                pass  # recent messages are searched too
            await self._remove_messages(channel, sorted(old - {msg_id}))
            await self._flush_garbage(channel)
        except DriveError as error:
            if error.code != "conflict":
                self._sync_state, self._sync_message = (None, None) if error.code == "locked" else ("error", error.message)
            raise
        finally:
            if self._sync_state == "saving":
                self._sync_state = None

    @staticmethod
    def _base(nodes: list, wrapped: Optional[dict]) -> dict:
        """What this computer and Telegram last agreed on; a merge uses it to tell changes from deletions."""
        return {"nodes": fingerprints(nodes), "vault": (wrapped or {}).get("salt")}

    @staticmethod
    def _pack(head: dict, nodes: list, master: Optional[bytes]) -> bytes:
        if master is None:
            body = {"nodes": nodes}
        else:
            body = {"sealed": vault.seal(master, json.dumps(nodes, separators=(",", ":")).encode())}
        return json.dumps({**head, **body}, separators=(",", ":")).encode()

    async def _read_backup(self, channel: dict, latest: dict, password: Optional[str] = None, same_key: bool = False):
        """Downloads and opens a backup: (head, nodes, master or None). Changes nothing.
        `same_key`: refuse a backup locked with another key than this drive's own."""
        if latest["size"] > MAX_INDEX_BYTES:
            raise DriveError("The saved index is too large.", 422, "bad_backup")
        gateway, data = await self._online(), bytearray()
        async for chunk in gateway.read(channel, latest["id"], 0, latest["size"]):
            data += chunk

        def unpack():
            try:
                head = json.loads(bytes(data))
                if head["app"] != APP or not isinstance(head["rev"], int):
                    raise ValueError
                if head["format"] > FORMAT:
                    raise DriveError("This drive was saved by a newer version of the portal.", 409, "newer_format")
                wrapped, master = head.get("vault"), None
                mine = self._meta["vault"]
                if same_key and wrapped and mine and wrapped.get("key_id") != mine.get("key_id"):
                    raise DriveError("Both computers turned on encryption with separate passwords, so the lists cannot "
                                     "be merged. Keep one of the two versions instead.", 409, "different_keys")
                if wrapped:
                    if password:
                        master = vault.open_vault(wrapped, password)
                    elif self._master and vault.key_id(self._master) == wrapped["key_id"]:
                        master = self._master
                    else:
                        raise DriveError("This drive is encrypted. Enter its password.", 423, "locked")
                nodes = json.loads(vault.unseal(master, head["sealed"])) if wrapped else head["nodes"]
            except DriveError:
                raise
            except Exception:
                raise DriveError("The saved index of this drive is damaged.", 422, "bad_backup") from None
            return head, nodes, master
        return await asyncio.to_thread(unpack)

    async def _adopt(self, channel: dict, latest: dict, password: Optional[str] = None, expect_clean: bool = False) -> None:
        await self._load_backup(channel, latest, *await self._read_backup(channel, latest, password),
                                expect_clean=expect_clean)

    async def _load_backup(self, channel: dict, latest: dict, head: dict, nodes: list, master: Optional[bytes],
                           expect_clean: bool = False) -> None:
        """Replaces the index; `expect_clean` refuses when something changed here while the backup was read."""
        async with self._lock:
            if expect_clean and await self._dirty():
                raise DriveError("Both computers changed this drive.", 409, "conflict")
            before = self._meta["channel"]
            same = bool(before) and before["id"] == channel["id"]
            old_key, new_key = (self._meta["vault"] or {}).get("key_id"), (head.get("vault") or {}).get("key_id")
            settings = head.get("settings") or {}
            size = settings.get("part_size_mb")
            if not isinstance(size, int) or not 1 <= size <= 1900:
                size = self._meta["part_size_mb"]
            values = {**PER_DRIVE, "channel": channel, "vault": head.get("vault"), "part_size_mb": size,
                      "encrypt_new": bool(head.get("vault")) and bool(settings.get("encrypt_new")),
                      "known_backup": latest["id"], "save_tag": latest["tag"],
                      "last_saved_at": head.get("saved_at"), "saved_mark": [head["rev"], 0]}
            if same:  # messages still waiting to be removed belong to this channel
                values.update(garbage=self._meta["garbage"], unfinished=self._meta["unfinished"])
            base = self._base(nodes, head.get("vault"))
            # Checked and swapped in one step: a bad backup leaves the current index alone
            async with self._meta_lock:
                await asyncio.to_thread(self._index.import_nodes, nodes, head["rev"], {**values, "base": base})
            self._meta.update(values)
            if not same or old_key != new_key:
                self._epoch += 1  # uploads still running belong to the old drive or key
            if not same:
                self._import = self._import_info("idle")
                await self._secret("master", None)
            self._master, self._sync_state, self._sync_message, self._drive_ok = master, None, None, True

    async def sync(self, resolve: Optional[str] = None, password: Optional[str] = None) -> dict:
        await self._start()
        async with self._save_lock:
            channel = self._channel()
            if resolve == "remote":
                latest = await (await self._online()).latest_backup(channel)
                if latest is None:
                    raise DriveError("There is no saved version in Telegram.", 404, "not_found")
                await self._adopt(channel, latest, password)
            elif resolve == "merge":
                try:
                    await self._merge_with_remote(channel, password)
                except DriveError as error:
                    if error.code != "conflict":
                        raise
            else:
                try:
                    await self._save(overwrite=resolve == "local")
                except DriveError as error:
                    if error.code != "conflict":
                        raise
        return await self.status()

    async def _merge_with_remote(self, channel: dict, password: Optional[str] = None) -> None:
        """Three-way merge of the local index and the remote backup. Needs _save_lock."""
        self._writable()
        gateway = await self._online()
        latest = await gateway.latest_backup(channel)
        if not latest or not self._is_foreign(latest):
            if await self._dirty():
                await self._save(overwrite=False)
            return
        if not await self._dirty():
            try:
                return await self._adopt(channel, latest, password, expect_clean=True)  # nothing new here
            except DriveError as error:
                if error.code != "conflict":
                    raise
        head, remote_nodes, master = await self._read_backup(channel, latest, password, same_key=True)
        async with self._lock:
            local_nodes = await asyncio.to_thread(self._index.export_nodes)
            base = await asyncio.to_thread(self._index.meta_get, "base") or {}
            merged_nodes, stats = await asyncio.to_thread(three_way_merge, local_nodes, remote_nodes, base.get("nodes"))
            next_rev = max(await asyncio.to_thread(self._index.revision), head["rev"]) + 1
            await asyncio.to_thread(self._index.import_nodes, merged_nodes, next_rev)
            mine, theirs = self._meta["vault"], head.get("vault")
            values = {"known_backup": latest["id"], "save_tag": latest["tag"]}  # what was merged in
            if theirs and (not mine or mine.get("salt") == base.get("vault")):
                # Encryption turned on there, or its password changed there
                values["vault"] = theirs
                if not mine:
                    values["encrypt_new"] = bool((head.get("settings") or {}).get("encrypt_new", True))
            if master is not None:
                self._master = master
            await self._put(**values)
            self._sync_state, self._sync_message = None, None
            if self._log:
                self._log.write(f"Three-way merge complete: {stats}")
        # Not forced: if a third computer saved meanwhile, this becomes a conflict again instead of losing its work
        await self._save()

    async def sync_folder_channels(self) -> dict:
        """Mirrors top-level Drive folders and private Telegram channels (two-way, non-destructive)."""
        await self._start()
        self._writable()
        gateway = await self._online()
        drive_channel = self._channel()
        channels = await gateway.channels()
        existing_by_key = {ch["title"].strip().casefold(): ch for ch in channels if ch["id"] != drive_channel["id"]}
        created_folders = 0
        created_channels = 0

        async with self._lock:
            top_items = await asyncio.to_thread(self._index.children, "root", "name")
            top_folders = [item for item in top_items if item["kind"] == "folder"]
            folder_keys = {item["name"].strip().casefold() for item in top_folders}

            for ch in channels:
                if ch["id"] == drive_channel["id"]:
                    continue
                title = ch["title"].strip()
                if title and title.casefold() not in folder_keys:
                    try:
                        await asyncio.to_thread(self._index.create_folder, "root", clean_name(title), True)
                        folder_keys.add(title.casefold())
                        created_folders += 1
                    except DriveError:
                        pass

        for folder in top_folders:
            key = folder["name"].strip().casefold()
            if key not in existing_by_key:
                try:
                    await gateway.create_channel(folder["name"])
                    created_channels += 1
                except DriveError as error:
                    if error.code == "signed_out":
                        raise
                    if error.code in ("flood", "offline"):
                        break  # trying the rest now would only make Telegram wait longer

        if created_folders:
            await self._touch()
        if self._log:
            self._log.write(
                f"Folder-channel sync: +{created_folders} folders from Telegram, +{created_channels} channels created."
            )
        return {
            "created_folders": created_folders,
            "created_channels": created_channels,
            "status": await self.status(),
        }

    async def read_log(self, lines: int = 80) -> dict:
        await self._start()
        entries = await asyncio.to_thread(self._log.tail, lines) if self._log else []
        return {"lines": entries, "path": str(self._log.path) if self._log else ""}

    async def clear_preview_cache(self) -> dict:
        await self._start()
        stats = await asyncio.to_thread(self._preview_cache.clear) if self._preview_cache else {"files": 0, "bytes": 0, "limit_mb": 0, "dir": ""}
        if self._log:
            self._log.write("Preview cache cleared.")
        return {"preview_cache": stats, "status": await self.status()}

    async def _touch(self, extra: bool = False) -> None:
        if extra:
            await self._put(extra=self._meta["extra"] + 1)
        self._schedule_save()

    # Removing messages

    async def _remove_messages(self, channel: dict, msg_ids: list[int]) -> None:
        """Deletes messages; what fails is kept for later."""
        if not msg_ids:
            return
        try:
            await (await self._online()).delete(channel, list(msg_ids))
        except BaseException as error:
            current = self._meta["channel"]
            if current and current["id"] == channel["id"]:
                await self._put(garbage=sorted({*self._meta["garbage"], *msg_ids}))
            if not isinstance(error, Exception):
                raise

    async def _drop(self, channel: dict, msg_ids: list[int]) -> None:
        """Removes messages no file uses any more. In a conflict the other version may still use them, so later."""
        if not msg_ids:
            return
        if self._preview_cache:
            await asyncio.to_thread(self._preview_cache.remove, [f"{channel['id']}:{item}" for item in msg_ids])
        if self._sync_state == "conflict":
            await self._put(garbage=sorted({*self._meta["garbage"], *msg_ids}))
        else:
            await self._remove_messages(channel, msg_ids)

    async def _flush_garbage(self, channel: dict) -> None:
        """Tries the failed deletions again. Needs _save_lock."""
        waiting = list(self._meta["garbage"])
        if not waiting or self._sync_state == "conflict":
            return
        used = await asyncio.to_thread(self._index.all_msg_ids) | {self._meta["known_backup"]}
        drop = [item for item in waiting if item not in used]
        try:
            if drop:
                await (await self._online()).delete(channel, drop)
        except Exception:
            return  # still noted; tried again after the next save
        # Only what was handled here: more may have been added meanwhile
        await self._put(garbage=[item for item in self._meta["garbage"] if item not in waiting])

    # Browsing

    @staticmethod
    def _item(node: dict) -> dict:
        item = {key: node[key] for key in ("id", "parent_id", "name", "kind", "size", "mime", "created_at", "modified_at")}
        return {**item, "encrypted": bool(node["iv"]), "part_count": len(node["parts"] or []),
                "preview": preview_kind(node["mime"]) if node["kind"] == "file" else None}

    async def _ask(self, action):
        """Runs `action(index)` in a thread."""
        await self._start()
        self._channel()
        return await asyncio.to_thread(action, self._index)

    @staticmethod
    def _folder(index: IndexStore, node_id: str) -> dict:
        node = index.get(node_id)
        if node["kind"] != "folder":
            raise DriveError("This is not a folder.", 400, "not_folder")
        return node

    async def list_nodes(self, parent_id: str, sort: str) -> dict:
        def read(index):
            return {"folder": self._item(self._folder(index, parent_id)), "breadcrumbs": index.breadcrumbs(parent_id),
                    "items": [self._item(node) for node in index.children(parent_id, sort)]}
        return await self._ask(read)

    async def search(self, text: str) -> list[dict]:
        def read(index):
            found = []
            for node in index.search(text) if text.strip() else []:
                names = [crumb["name"] for crumb in index.breadcrumbs(node["parent_id"])]
                found.append({**self._item(node), "path": "/" + "/".join(filter(None, names))})
            return found
        return await self._ask(read)

    # Changing the tree

    async def _change(self, action):
        """Runs `action(index)` -> (result, orphan message ids), then saves and cleans up."""
        await self._start()
        async with self._lock:
            self._writable()
            channel = self._channel()
            result, orphans = await asyncio.to_thread(action, self._index)
        await self._touch()
        await self._drop(channel, orphans)
        return result

    async def create_folder(self, parent_id: str, name: str, exist_ok: bool) -> dict:
        return self._item(await self._change(lambda index: (index.create_folder(parent_id, name, exist_ok=exist_ok), [])))

    async def rename(self, node_id: str, name: str) -> dict:
        # A new extension may tell the type, e.g. "download.tmp" saved as "report.pdf"
        mime = guess_mime(clean_name(name))
        mime = None if mime == "application/octet-stream" else mime
        return self._item(await self._change(lambda index: (index.rename(node_id, name, mime), [])))

    async def place(self, node_id: str, parent_id: str, name: str, overwrite: bool, copy: bool) -> tuple[dict, bool]:
        """Moves or copies one item to exactly this folder and name. Returns (item, a file was replaced)."""
        def act(index):
            node, orphans, replaced = index.place(node_id, parent_id, name, overwrite, copy)
            return (node, replaced), orphans
        node, replaced = await self._change(act)
        return self._item(node), replaced

    async def move(self, ids: list[str], parent_id: str, on_conflict: str) -> list[dict]:
        return [self._item(node) for node in await self._change(lambda index: index.move(ids, parent_id, on_conflict))]

    async def copy(self, ids: list[str], parent_id: str, on_conflict: str) -> list[dict]:
        return [self._item(node) for node in await self._change(lambda index: index.copy(ids, parent_id, on_conflict))]

    async def delete(self, ids: list[str]) -> int:
        def remove(index):
            before = index.stats()
            orphans = index.delete(ids)
            after = index.stats()
            return sum(before[key] - after[key] for key in ("files", "folders")), orphans
        return await self._change(remove)

    # Upload

    async def upload(self, source: AsyncIterator[bytes], parent_id: str, name: str, size: int, on_conflict: str) -> dict:
        gateway = await self._online()
        self._writable()
        name = clean_name(name)

        def check(index):
            self._folder(index, parent_id)
            clash = index.find_child(parent_id, name)
            if clash and (on_conflict == "error" or (on_conflict == "replace" and clash["kind"] == "folder")):
                raise DriveError(f"“{name}” already exists here.", 409, "exists")
        await self._ask(check)

        self._writable()
        channel, epoch = self._channel(), self._epoch
        mime = guess_mime(name)
        encrypt = bool(self._meta["vault"] and self._meta["encrypt_new"])
        iv = vault.new_iv() if encrypt else None
        reader = StreamReader(source, vault.ctr(self._master, iv, 0) if encrypt else None)
        part_size = self._meta["part_size_mb"] * MB
        parts: list[dict] = []
        committing = False
        self._uploads += 1
        try:
            count = -(-size // part_size)
            for number in range(count):
                length = min(part_size, size - number * part_size)
                if encrypt:
                    sent_name, sent_mime = secrets.token_hex(16) + ".bin", "application/octet-stream"
                else:
                    sent_name, sent_mime = name if count == 1 else f"{name}.{number + 1:03d}", mime
                msg_id = await gateway.upload(channel, reader.start_part(length), length, sent_name, sent_mime)
                parts.append({"msg_id": msg_id, "size": length})
                await self._unfinished(add=[msg_id])
            if not await reader.at_end():
                raise DriveError("The file is larger than its stated size.", 400, "size_mismatch")
            committing = True
            # Finishes even if the browser goes away now, so the index and Telegram stay in step
            return await asyncio.shield(self._spawn(
                self._commit(channel, epoch, parent_id, name, size, mime, parts, iv, on_conflict)))
        except BaseException:
            if not committing:
                await asyncio.shield(self._spawn(self._remove_messages(channel, [part["msg_id"] for part in parts])))
            raise
        finally:
            self._uploads -= 1
            await self._unfinished(drop=[part["msg_id"] for part in parts])

    async def _unfinished(self, add=(), drop=()) -> None:
        current = self._meta["unfinished"]
        if self._meta["channel"] and (add or set(drop) & set(current)):
            await self._put(unfinished=[item for item in current if item not in drop] + list(add))

    async def _commit(self, channel, epoch, parent_id, name, size, mime, parts, iv, on_conflict, source=None) -> dict:
        try:
            async with self._lock:
                if epoch != self._epoch:
                    raise DriveError("The drive was changed meanwhile.", 409, "drive_changed")
                node, orphans = await asyncio.to_thread(
                    self._index.add_file, parent_id, name, size, mime, parts, iv, on_conflict, source)
        except Exception:
            await self._remove_messages(channel, [part["msg_id"] for part in parts])
            raise
        await self._touch()
        await self._drop(channel, orphans)
        return self._item(node)

    # Download

    async def open_file(self, node_id: str) -> dict:
        node = await self._ask(lambda index: index.get(node_id))
        if node["kind"] != "file":
            raise DriveError("This is a folder, not a file.", 400, "not_file")
        self._readable(node)
        return node

    def _readable(self, node: dict) -> None:
        if node["iv"] and self._master is None:
            raise DriveError("This file is encrypted. Unlock the drive first.", 423, "locked")

    def _cache_key(self, node: dict) -> Optional[str]:
        """Only small plain files: a decrypted copy must never be left on disk."""
        cache = self._preview_cache
        if (cache is None or not cache.limit_mb or node["iv"] or len(node["parts"]) != 1
                or not 0 < node["size"] <= CACHE_MAX_FILE or not self._meta["channel"]):
            return None
        return f"{self._meta['channel']['id']}:{node['parts'][0]['msg_id']}"

    async def content(self, node: dict, start: int, length: int) -> AsyncIterator[bytes]:
        """Yields bytes [start, start + length) of a file, across its parts."""
        key = self._cache_key(node)
        if key:
            kept = await asyncio.to_thread(self._preview_cache.get, key)
            if kept is not None and len(kept) == node["size"]:
                yield kept[start:start + length]
                return
        if key and start == 0 and length == node["size"]:
            data = bytearray()
            async for chunk in self._from_telegram(node, start, length):
                data += chunk
                yield chunk
            if len(data) == node["size"]:
                await asyncio.to_thread(self._preview_cache.put, key, bytes(data))
            return
        async for chunk in self._from_telegram(node, start, length):
            yield chunk

    async def _from_telegram(self, node: dict, start: int, length: int) -> AsyncIterator[bytes]:
        gateway, channel = await self._online(), self._channel()
        self._readable(node)
        cipher = vault.ctr(self._master, node["iv"], start) if node["iv"] else None
        position = 0
        for part in node["parts"]:
            skip = max(0, start - position)
            position += part["size"]
            take = min(part["size"] - skip, length)
            if take <= 0:
                continue
            chunks = gateway.read(channel, part["msg_id"], skip, take)
            try:
                async for chunk in chunks:
                    yield cipher.update(chunk) if cipher else chunk
            finally:
                await chunks.aclose()
            length -= take

    async def zip_entries(self, ids: list[str]) -> tuple[str, list[tuple[str, dict]]]:
        """For a zip download: (suggested name, [(path inside the zip, node)]), folders end with "/"."""
        def plan(index):
            entries, used = [], set()
            for node_id in dict.fromkeys(ids):
                tree = index.subtree(node_id)
                if tree[0]["parent_id"] is None:
                    raise DriveError("Choose folders or files, not the whole drive.", 400, "root")
                top = _unique_name(tree[0]["name"], used)
                used.add(top.casefold())
                paths = {tree[0]["id"]: top}
                for node in tree:
                    path = paths[node["id"]] if node["id"] in paths else f"{paths[node['parent_id']]}/{node['name']}"
                    paths[node["id"]] = path
                    entries.append((path + "/" if node["kind"] == "folder" else path, node))
                    if len(entries) > MAX_ZIP_ITEMS:
                        raise DriveError("There are too many items for one download.", 422, "too_many")
            return entries
        entries = await self._ask(plan)
        for _, node in entries:
            if node["kind"] == "file":
                self._readable(node)
        name = entries[0][0].rstrip("/") if len(ids) == 1 else "Telegram Drive"
        return name, entries

    # Settings and encryption

    async def set_part_size(self, part_size_mb: int) -> dict:
        await self._start()
        self._writable()
        await self._put(part_size_mb=part_size_mb)
        await self._touch(extra=True)
        return await self.status()

    async def update_settings(
        self,
        part_size_mb: Optional[int] = None,
        sync_schedule: Optional[str] = None,
        preview_cache_mb: Optional[int] = None,
        cache_dir: Optional[str] = None,
    ) -> dict:
        await self._start()
        updates: dict = {}
        extra = False
        if part_size_mb is not None:
            self._writable()
            updates["part_size_mb"] = part_size_mb
            extra = True
        if sync_schedule is not None:
            if sync_schedule not in SYNC_INTERVALS:
                raise DriveError("Unknown sync schedule.", 422, "bad_schedule")
            updates["sync_schedule"] = sync_schedule
        if preview_cache_mb is not None:
            updates["preview_cache_mb"] = max(0, min(int(preview_cache_mb), 10240))
        if cache_dir is not None:
            updates["cache_dir"] = cache_dir.strip()
            if updates["cache_dir"]:
                await asyncio.to_thread(usable_folder, updates["cache_dir"])
        if updates:
            await self._put(**updates)
            if self._preview_cache and ("preview_cache_mb" in updates or "cache_dir" in updates):
                target_dir = Path(self._meta["cache_dir"]) if self._meta["cache_dir"] else self._dir / "previews"
                await asyncio.to_thread(self._preview_cache.configure, target_dir, self._meta["preview_cache_mb"])
            if "sync_schedule" in updates:
                self._ensure_schedule_task(restart=True)
            if extra:
                await self._touch(extra=True)
        return await self.status()

    async def encryption_enable(self, password: str, remember: bool) -> dict:
        await self._start()
        async with self._lock:
            self._channel()
            created = not self._meta["vault"]
            if created:
                self._master, wrapped = await asyncio.to_thread(vault.create_vault, password)
                await self._put(vault=wrapped, encrypt_new=True)
            else:
                self._master = await asyncio.to_thread(vault.open_vault, self._meta["vault"], password)
                await self._put(encrypt_new=True)
            await self._remember(remember)
        await self._touch(extra=True)
        if created:
            await self._try_save()  # the wrapped key must not exist on this computer only
        return await self.status()

    async def encryption_unlock(self, password: str, remember: bool) -> dict:
        await self._start()
        async with self._lock:
            self._channel()
            self._master = await asyncio.to_thread(vault.open_vault, self._need_vault(), password)
            await self._remember(remember)
        if await self._dirty():
            self._schedule_save()
        return await self.status()

    def _need_vault(self) -> dict:
        if not self._meta["vault"]:
            raise DriveError("Set an encryption password first.", 409, "no_vault")
        return self._meta["vault"]

    async def _remember(self, remember: bool) -> None:
        await self._secret("master", base64.b64encode(self._master).decode() if remember else None)

    async def encryption_lock(self) -> dict:
        await self._start()
        if self._meta["vault"] and self._master is not None:
            if await self._dirty():
                await self._try_save()
            async with self._lock:
                self._master = None
                await self._secret("master", None)
        return await self.status()

    async def encryption_mode(self, encrypt_new: bool) -> dict:
        await self._start()
        self._writable()
        self._need_vault()
        await self._put(encrypt_new=encrypt_new)
        await self._touch(extra=True)
        return await self.status()

    async def encryption_password(self, current: str, new: str) -> dict:
        await self._start()
        async with self._lock:
            self._channel()
            master = await asyncio.to_thread(vault.open_vault, self._need_vault(), current)
            await self._put(vault=await asyncio.to_thread(vault.rewrap, master, new))
            self._master = master
        await self._touch(extra=True)
        await self._try_save()
        return await self.status()

    async def _try_save(self) -> None:
        if self._sync_state == "conflict":
            return
        try:
            async with self._save_lock:
                await self._save()
        except DriveError:
            pass  # shown in the sync state; tried again in the background

    # Import from other chats

    @staticmethod
    def _import_info(state: str) -> dict:
        return {"state": state, "done": 0, "total": None, "skipped": 0, "duplicates": 0, "message": None}

    async def chats(self, text: str) -> list[dict]:
        gateway, channel = await self._online(), self._channel()
        text = text.strip().casefold()
        return [chat for chat in await gateway.chats()
                if text in chat["title"].casefold() and not self._is_drive(chat["id"], channel)][:200]

    @staticmethod
    def _is_drive(chat_id: str, channel: dict) -> bool:
        return chat_id in (channel["id"], f"-100{channel['id']}")

    async def start_import(self, chat_id: str, parent_id: str, limit: int, sort_categories: bool = False) -> dict:
        await self._online()
        self._writable()
        if self._is_drive(chat_id, self._channel()):
            raise DriveError("This chat is the drive itself.", 400, "same_chat")
        await self._ask(lambda index: self._folder(index, parent_id))
        if self._import_task and not self._import_task.done():
            raise DriveError("An import is already running.", 409, "busy")
        self._import, self._import_stop = self._import_info("running"), asyncio.Event()
        self._import_task = self._spawn(
            self._run_import(self._import, self._import_stop, chat_id, parent_id, limit, sort_categories)
        )
        return await self.status()

    async def cancel_import(self) -> dict:
        await self._start()
        await self._stop_import()
        return await self.status()

    async def _stop_import(self) -> None:
        if self._import_task and not self._import_task.done():
            self._import_stop.set()
            await asyncio.gather(self._import_task, return_exceptions=True)

    async def _run_import(
        self,
        info: dict,
        stop: asyncio.Event,
        chat_id: str,
        parent_id: str,
        limit: int,
        sort_categories: bool = False,
    ) -> None:
        channel, epoch = self._channel(), self._epoch
        category_folders: dict[str, str] = {}
        try:
            files = await (await self._online()).media(chat_id, limit)
            # Files of this chat that are already in the drive are not copied again
            have = await asyncio.to_thread(self._index.sources)
            fresh = [file for file in files if f"{chat_id}:{file['id']}" not in have]
            info["duplicates"], files = len(files) - len(fresh), fresh
            info["total"] = len(files)
            queue = [files[at:at + 50] for at in range(0, len(files), 50)]
            while queue:
                if stop.is_set():
                    info["message"] = "Import cancelled."
                    break
                batch = queue.pop(0)
                try:
                    sent = await (await self._online()).forward(channel, chat_id, [file["id"] for file in batch])
                except DriveError as error:
                    wait = getattr(error, "retry_after", None)
                    if wait is not None and wait <= 600:
                        info["message"] = f"Telegram asks to wait {wait} seconds."
                        try:
                            await asyncio.wait_for(stop.wait(), wait + 1)
                        except asyncio.TimeoutError:
                            info["message"] = None
                        queue.insert(0, batch)
                        continue
                    if wait is not None or error.code in ("offline", "signed_out"):
                        raise
                    if len(batch) > 1 and error.code != "protected":
                        queue[:0] = [[file] for file in batch]  # find out which one it was
                    else:
                        info["skipped"] += len(batch)
                    continue
                for position, (file, msg_id) in enumerate(zip(batch, sent)):
                    if msg_id is None:
                        info["skipped"] += 1
                        continue
                    committing = False
                    try:
                        target_parent = parent_id
                        if sort_categories:
                            category = classify_file(file["name"], file.get("mime"))
                            if category not in category_folders:
                                folder = await self._change(
                                    lambda index, cat=category: (index.create_folder(parent_id, cat, exist_ok=True), [])
                                )
                                category_folders[category] = folder["id"]
                            target_parent = category_folders[category]
                        committing = True  # from here _commit takes back its own message if it fails
                        await self._commit(channel, epoch, target_parent, safe_name(file["name"]), file["size"],
                                           file["mime"], [{"msg_id": msg_id, "size": file["size"]}], None, "rename",
                                           f"{chat_id}:{file['id']}")
                        info["done"] += 1
                    except BaseException:
                        # The folder or drive is gone: take back the rest of this batch
                        rest = [item for item in sent[position + 1:] if item]
                        await self._remove_messages(channel, rest if committing else [msg_id, *rest])
                        raise
            info["state"] = "done"
            if info["duplicates"]:
                info["message"] = f"{info['duplicates']} files were already in the drive, so they were not copied again."
        except DriveError as error:
            info.update(state="error", message=error.message)
            if error.code == "signed_out":
                await self.session_lost(error)
        except asyncio.CancelledError:
            info.update(state="error", message="Import stopped.")
            raise
        except Exception as exc:
            log.error("Drive import failed: %s", type(exc).__name__)
            info.update(state="error", message="The import failed.")
