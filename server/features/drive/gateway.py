"""
Telegram Gateway.
The only file that talks to Telethon. It is imported on first use, so the portal starts without it.
A "channel" here is a plain dict: {id: str, title, access_hash: str}.
"""

from __future__ import annotations

import asyncio
import base64
import hashlib
import math
import secrets
import sys
from contextlib import contextmanager
from datetime import datetime, timezone
from typing import AsyncIterator, Callable, Optional

from features.drive.index_store import DriveError

BLOCK = 512 * 1024
UPLOAD_WORKERS = 4
BIG_FILE_THRESHOLD = 10 * 1024 * 1024
BACKUP_MARK = "SoulDriveIndex"  # first word of the caption of every index backup
LONGEST_WAIT = 600  # a longer FloodWait ends the transfer with a clear message
RETRIES = 5  # for a dropped connection, in a row
_pause = asyncio.sleep  # tests replace it


def _telethon():
    try:
        import telethon
    except ImportError:
        raise DriveError(
            "The portal is running with a Python that does not have Telethon. Run this, then restart the portal: "
            f'& "{sys.executable}" -m pip install -r server/requirements.txt',
            503, "telethon_missing",
        ) from None
    return telethon


def map_error(exc: Exception) -> DriveError:
    """Turns anything Telethon raises into an error that is safe to show."""
    if isinstance(exc, DriveError):
        return exc
    errors = _telethon().errors
    seconds = getattr(exc, "seconds", None)
    if isinstance(exc, errors.RPCError) and isinstance(seconds, int):
        error = DriveError(f"Telegram asks to wait {seconds} seconds before trying again.", 429, "flood")
        error.retry_after = seconds
        return error
    signed_out = (errors.UnauthorizedError, errors.AuthKeyDuplicatedError, errors.AuthKeyNotFound)
    if isinstance(exc, signed_out) and not isinstance(exc, errors.SessionPasswordNeededError):
        return DriveError("Telegram ended this sign-in. Please sign in again.", 401, "signed_out")
    if isinstance(exc, (OSError, EOFError, asyncio.TimeoutError, errors.ServerError, errors.TimedOutError)):
        return DriveError("Telegram cannot be reached. Check the internet connection.", 503, "offline")
    known = {
        errors.PhoneNumberInvalidError: ("This phone number is not valid.", 400, "bad_phone"),
        errors.PhoneNumberBannedError: ("Telegram has banned this phone number.", 403, "banned"),
        errors.PhoneNumberUnoccupiedError: ("There is no Telegram account with this number.", 404, "no_account"),
        errors.PhoneCodeInvalidError: ("This code is wrong.", 400, "wrong_code"),
        errors.PhoneCodeEmptyError: ("Type the code first.", 400, "wrong_code"),
        errors.PhoneCodeExpiredError: ("This code has expired. Ask for a new one.", 400, "code_expired"),
        errors.PasswordHashInvalidError: ("This password is wrong.", 403, "wrong_password"),
        errors.ApiIdInvalidError: ("Telegram does not accept this API key.", 400, "bad_api_key"),
        errors.ChatForwardsRestrictedError: ("This chat does not allow saving its files.", 403, "protected"),
    }
    for kind, args in known.items():
        if isinstance(exc, kind):
            return DriveError(*args)
    return DriveError(f"Telegram could not do this ({type(exc).__name__}).", 502, "telegram")


async def wait_or_raise(exc: BaseException, tries: int) -> None:
    """After a failed request that is safe to repeat: waits as Telegram asks, or raises a mapped error."""
    error = map_error(exc)
    wait = getattr(error, "retry_after", None)
    if wait is not None and wait <= LONGEST_WAIT and tries < 20:
        await _pause(wait + 1)
    elif error.code == "offline" and tries < RETRIES:
        await _pause(min(2 ** tries, 30))  # Telethon reconnects meanwhile
    else:
        raise error from None


@contextmanager
def mapped():
    try:
        yield
    except Exception as exc:
        raise map_error(exc) from None


class StreamReader:
    """Gives Telethon exact-size reads from an async byte stream; `cipher` encrypts on the way."""

    def __init__(self, source: AsyncIterator[bytes], cipher=None):
        self._source = source
        self._cipher = cipher
        self._buffer = bytearray()
        self._left = 0

    def start_part(self, size: int) -> "StreamReader":
        self._left = size
        return self

    async def _fill(self, size: int) -> None:
        while len(self._buffer) < size:
            try:
                self._buffer += await self._source.__anext__()
            except StopAsyncIteration:
                return

    async def read(self, size: int = -1) -> bytes:
        size = self._left if size is None or size < 0 else min(size, self._left)
        await self._fill(size)
        if len(self._buffer) < size:
            raise DriveError("The file ended before its stated size.", 400, "size_mismatch")
        data = bytes(self._buffer[:size])
        del self._buffer[:size]
        self._left -= size
        return self._cipher.update(data) if self._cipher else data

    async def at_end(self) -> bool:
        await self._fill(1)
        return not self._buffer


async def one_chunk(data: bytes) -> AsyncIterator[bytes]:
    yield data


class TelegramGateway:
    @staticmethod
    def warm_up() -> None:
        """Loads Telethon (slow the first time), or explains that it is missing."""
        _telethon()

    def __init__(self, api_id: int, api_hash: str, session: Optional[str] = None):
        _telethon()
        from telethon import TelegramClient
        from telethon.sessions import StringSession

        self._api = (api_id, api_hash)
        self.client = TelegramClient(
            StringSession(session or ""), api_id, api_hash,
            connection_retries=2, flood_sleep_threshold=10, raise_last_call_error=True,
        )
        self._phone: Optional[str] = None
        self._code_hash: Optional[str] = None
        self._chats: dict[str, dict] = {}
        self._tasks: set[asyncio.Task] = set()

    # Connection and sign-in

    @property
    def connected(self) -> bool:
        return bool(self.client.is_connected())

    async def connect(self) -> None:
        with mapped():
            await self.client.connect()

    async def disconnect(self) -> None:
        with mapped():
            await self.client.disconnect()

    def session(self) -> str:
        return self.client.session.save()

    async def me(self) -> Optional[dict]:
        with mapped():
            user = await self.client.get_me()
        if user is None:
            return None
        name = " ".join(filter(None, (user.first_name, user.last_name)))
        return {"id": str(user.id), "name": name, "username": user.username, "phone": user.phone}

    async def send_code(self, phone: str) -> None:
        with mapped():
            sent = await self.client.send_code_request(phone)
        self._phone, self._code_hash = phone, sent.phone_code_hash

    async def sign_in_code(self, code: str) -> str:
        with mapped():
            try:
                await self.client.sign_in(self._phone, code, phone_code_hash=self._code_hash)
            except _telethon().errors.SessionPasswordNeededError:
                return "password"
        return "done"

    async def sign_in_password(self, password: str) -> None:
        with mapped():
            await self.client.sign_in(password=password)

    async def qr_login(self, on_code: Callable[[str, datetime], None]) -> str:
        """Shows a new code through `on_code` each time one expires; returns "done" or "password"."""
        _telethon()
        from telethon import errors, events
        from telethon.tl import functions, types

        scanned = asyncio.Event()

        async def on_update(_update):
            scanned.set()

        event = events.Raw(types.UpdateLoginToken)
        self.client.add_event_handler(on_update, event)
        try:
            with mapped():
                while True:
                    scanned.clear()
                    try:
                        answer = await self.client(functions.auth.ExportLoginTokenRequest(*self._api, []))
                        if isinstance(answer, types.auth.LoginTokenMigrateTo):
                            await self.client._switch_dc(answer.dc_id)
                            answer = await self.client(functions.auth.ImportLoginTokenRequest(answer.token))
                    except errors.SessionPasswordNeededError:
                        return "password"
                    if isinstance(answer, types.auth.LoginTokenSuccess):
                        await self.client._on_login(answer.authorization.user)
                        return "done"
                    token = base64.urlsafe_b64encode(answer.token).decode().rstrip("=")
                    on_code(f"tg://login?token={token}", answer.expires)
                    left = (answer.expires - datetime.now(timezone.utc)).total_seconds()
                    try:
                        await asyncio.wait_for(scanned.wait(), max(1.0, left))
                    except asyncio.TimeoutError:
                        pass
        finally:
            self.client.remove_event_handler(on_update, event)

    async def log_out(self) -> None:
        with mapped():
            await self.client.log_out()

    # Channels

    @staticmethod
    def _peer(channel: dict):
        from telethon.tl.types import InputPeerChannel
        return InputPeerChannel(int(channel["id"]), int(channel["access_hash"]))

    @staticmethod
    def _channel(entity) -> dict:
        return {"id": str(entity.id), "title": entity.title, "access_hash": str(entity.access_hash)}

    async def channels(self) -> list[dict]:
        """Private broadcast channels the user owns."""
        from telethon.tl.types import Channel
        found = []
        with mapped():
            async for dialog in self.client.iter_dialogs():
                entity = dialog.entity
                if (isinstance(entity, Channel) and entity.creator and entity.broadcast
                        and not entity.username and not getattr(entity, "usernames", None)):
                    found.append(self._channel(entity))
        return found

    async def create_channel(self, title: str) -> dict:
        from telethon.tl.functions.channels import CreateChannelRequest
        with mapped():
            result = await self.client(CreateChannelRequest(title=title, about="", broadcast=True))
            return self._channel(result.chats[0])

    async def open_channel(self, channel: dict) -> dict:
        """Checks that a saved channel still opens; looks it up again when its saved key is stale."""
        from telethon import errors
        from telethon.tl import functions, types
        with mapped():
            try:
                key = types.InputChannel(int(channel["id"]), int(channel["access_hash"]))
                chats = (await self.client(functions.channels.GetChannelsRequest([key]))).chats
                if chats and isinstance(chats[0], types.Channel) and not chats[0].left:
                    return self._channel(chats[0])
            except (errors.BadRequestError, errors.ForbiddenError):
                pass
        for found in await self.channels():
            if found["id"] == channel["id"]:
                return found
        raise DriveError("The Telegram channel of this drive can no longer be opened.", 410, "drive_gone")

    # Messages

    async def _upload_parallel(self, reader, size: int, file_name: str = "data.bin"):
        """Uploads 512 KB parts concurrently using MTProto SaveFilePart / SaveBigFilePart."""
        from telethon.tl import functions, types

        part_count = math.ceil(size / BLOCK)
        is_big = size > BIG_FILE_THRESHOLD
        file_id = int.from_bytes(secrets.token_bytes(8), "big", signed=True)
        md5_hash = hashlib.md5() if not is_big else None
        read_lock = asyncio.Lock()
        next_part = 0
        errors: list[BaseException] = []

        async def worker():
            nonlocal next_part
            while not errors:
                async with read_lock:
                    if next_part >= part_count:
                        return
                    part_index = next_part
                    next_part += 1
                    chunk_size = min(BLOCK, size - part_index * BLOCK)
                    data = await reader.read(chunk_size)
                    if md5_hash is not None:
                        md5_hash.update(data)
                if is_big:
                    request = functions.upload.SaveBigFilePartRequest(
                        file_id=file_id, file_part=part_index, file_total_parts=part_count, bytes=data)
                else:
                    request = functions.upload.SaveFilePartRequest(file_id=file_id, file_part=part_index, bytes=data)
                tries = 0
                while True:
                    try:
                        await self.client(request)
                        break
                    except Exception as exc:
                        # Sending the same part again is harmless, so wait and repeat instead of losing the upload
                        try:
                            await wait_or_raise(exc, tries)
                        except BaseException as final:
                            errors.append(final)
                            raise
                        tries += 1
                    except BaseException as exc:
                        errors.append(exc)
                        raise

        worker_count = min(UPLOAD_WORKERS, part_count)
        tasks = [asyncio.create_task(worker()) for _ in range(worker_count)]
        try:
            await asyncio.gather(*tasks)
        except BaseException:
            for task in tasks:
                if not task.done():
                    task.cancel()
            await asyncio.gather(*tasks, return_exceptions=True)
            raise

        if is_big:
            return types.InputFileBig(id=file_id, parts=part_count, name=file_name)
        return types.InputFile(
            id=file_id,
            parts=part_count,
            name=file_name,
            md5_checksum=md5_hash.hexdigest(),
        )

    async def upload(self, channel: dict, reader, size: int, name: str, mime: str,
                     caption: Optional[str] = None) -> int:
        """Sends `size` bytes as one document and returns its message id."""
        from telethon.tl.types import DocumentAttributeFilename
        with mapped():
            # A neutral name here keeps Telethon from treating pictures or videos in a special way
            if size >= 2 * BLOCK and callable(self.client):
                handle = await self._upload_parallel(reader, size, file_name="data.bin")
            else:
                handle = await self.client.upload_file(reader, file_size=size, file_name="data.bin", part_size_kb=512)
            for attempt in range(21):  # the last FloodWait raises
                sending = asyncio.ensure_future(self.client.send_file(
                    self._peer(channel), handle, caption=caption, force_document=True, mime_type=mime,
                    attributes=[DocumentAttributeFilename(name)], parse_mode=None, silent=True,
                ))
                try:
                    message = await asyncio.shield(sending)
                    break
                except asyncio.CancelledError:
                    # The message may still arrive, so take it back once it does
                    self._keep(self._unsend(channel, sending))
                    raise
                except Exception as exc:
                    # Only a FloodWait is repeated: after a dropped connection the message may already be there
                    error = map_error(exc)
                    if getattr(error, "retry_after", None) is None:
                        raise error from None
                    await wait_or_raise(error, attempt)
        if message is None:
            raise DriveError("Telegram did not confirm the upload.", 502, "telegram")
        if message.file is None or message.file.size != size:
            await self.delete(channel, [message.id])
            raise DriveError("Telegram stored a different size than was sent.", 502, "size_mismatch")
        return message.id

    async def _unsend(self, channel: dict, sending: asyncio.Future) -> None:
        try:
            await self.delete(channel, [(await sending).id])
        except Exception:
            pass

    def _keep(self, coro) -> None:
        task = asyncio.ensure_future(coro)
        self._tasks.add(task)
        task.add_done_callback(self._tasks.discard)

    async def read(self, channel: dict, msg_id: int, start: int, length: int) -> AsyncIterator[bytes]:
        """Yields exactly bytes [start, start + length) of a stored document."""
        with mapped():
            message = await self.client.get_messages(self._peer(channel), ids=msg_id)
        if message is None or message.file is None:
            raise DriveError("This file is no longer in Telegram.", 410, "gone")
        tries = 0
        while length > 0:
            # Starts again where it stopped after a FloodWait or a dropped connection
            skip = start % BLOCK
            chunks = self.client.iter_download(message, offset=start - skip, request_size=BLOCK)
            walk = chunks.__aiter__()
            try:
                while length > 0:
                    try:
                        chunk = await walk.__anext__()
                    except StopAsyncIteration:
                        raise DriveError("Part of this file is missing in Telegram.", 410, "gone") from None
                    except DriveError:
                        raise
                    except Exception as exc:
                        await wait_or_raise(exc, tries)
                        tries += 1
                        break
                    data = bytes(chunk[skip:skip + length])
                    skip = max(0, skip - len(chunk))
                    length -= len(data)
                    start += len(data)
                    if data:
                        tries = 0
                        yield data
            finally:
                try:
                    await chunks.close()
                except Exception:
                    pass

    async def delete(self, channel: dict, msg_ids: list[int]) -> None:
        if msg_ids:
            with mapped():
                await self.client.delete_messages(self._peer(channel), list(msg_ids))

    async def pin(self, channel: dict, msg_id: int) -> None:
        with mapped():
            notice = await self.client.pin_message(self._peer(channel), msg_id, notify=False)
            if notice is not None and getattr(notice, "action", None):
                await self.client.delete_messages(self._peer(channel), [notice.id])

    async def latest_backup(self, channel: dict) -> Optional[dict]:
        """Newest index backup as {id, tag, size}, or None."""
        from telethon.tl.types import InputMessagesFilterPinned
        peer = self._peer(channel)
        with mapped():
            pinned = await self.client.get_messages(peer, limit=10, filter=InputMessagesFilterPinned())
            recent = await self.client.get_messages(peer, limit=20)
            seen = list(pinned or ()) + list(recent or ())
            found = self._backups(seen)
            if not found:
                searched = await self.client.get_messages(peer, limit=10, search=BACKUP_MARK)
                found = self._backups(list(searched or ()))
        return max(found, key=lambda item: item["id"], default=None)

    @staticmethod
    def _backups(messages) -> list[dict]:
        found = []
        for message in messages:
            words = (message.message or "").split()
            if len(words) == 2 and words[0] == BACKUP_MARK and message.file is not None:
                found.append({"id": message.id, "tag": words[1], "size": message.file.size})
        return found

    # Import from other chats

    async def chats(self) -> list[dict]:
        found, peers = [], {}
        with mapped():
            me = await self.client.get_me()
            async for dialog in self.client.iter_dialogs(limit=1000):
                kind = "group" if dialog.is_group else "channel" if dialog.is_channel else "user"
                title = dialog.name or "Deleted account"
                if me is not None and dialog.is_user and dialog.entity.id == me.id:
                    kind, title = "saved", "Saved Messages"
                entity, last = dialog.entity, dialog.message
                found.append({
                    "id": str(dialog.id), "title": title, "kind": kind, "username": getattr(entity, "username", None) or "",
                    "unread": dialog.unread_count, "pinned": bool(dialog.pinned), "archived": bool(dialog.archived),
                    "members": getattr(entity, "participants_count", None), "at": dialog.date.isoformat() if dialog.date else "",
                    "preview": " ".join((last.message or "").split())[:120] if last else "",
                    "protected": bool(getattr(entity, "noforwards", False)), "picture": getattr(entity, "photo", None) is not None,
                })
                peers[str(dialog.id)] = dialog.input_entity
        self._chats = peers
        return found

    async def _chat(self, chat_id: str):
        if chat_id not in self._chats:
            await self.chats()
        if chat_id not in self._chats:
            raise DriveError("This chat was not found.", 404, "not_found")
        return self._chats[chat_id]

    async def media(self, chat_id: str, limit: int, search: str = "") -> list[dict]:
        """The newest files, photos and videos of a chat as {id, name, size, mime}, oldest first."""
        from telethon import utils
        from telethon.tl import types
        peer, found = await self._chat(chat_id), {}
        filters = (types.InputMessagesFilterDocument, types.InputMessagesFilterPhotoVideo,
                   types.InputMessagesFilterMusic)
        with mapped():
            for kind in filters:
                async for message in self.client.iter_messages(peer, limit=limit, filter=kind(), search=search or None):
                    file = message.file
                    if file is None or message.web_preview:
                        continue
                    size = utils._get_file_info(message).size  # what a download will really return
                    if not size:
                        continue
                    stamp = message.date.strftime("%Y-%m-%d_%H-%M-%S")
                    label = "photo" if message.photo else "video" if message.video else "file"
                    found[message.id] = {
                        "id": message.id, "size": size,
                        "name": file.name or f"{label}_{stamp}{file.ext or ''}",
                        "mime": file.mime_type or "application/octet-stream",
                    }
        newest = sorted(found, reverse=True)[:limit]
        return [found[key] for key in reversed(newest)]

    @staticmethod
    def _describe(message) -> Optional[dict]:
        """The file of a message, or None."""
        from telethon import utils
        file = message.file
        if file is None or message.web_preview:
            return None
        size = utils._get_file_info(message).size  # what a download will really return
        if not size:
            return None
        kind = ("photo" if message.photo else "gif" if message.gif else "video" if message.video or message.video_note
                else "voice" if message.voice else "music" if message.audio else "file")
        return {"name": file.name or f"{kind}_{message.date:%Y-%m-%d_%H-%M-%S}{file.ext or ''}", "size": size, "kind": kind,
                "mime": file.mime_type or "application/octet-stream", "seconds": round(file.duration or 0)}

    async def page(self, chat_id: str, kind: str, text: str, before: int, after: Optional[datetime], until: Optional[datetime],
                   min_size: int, limit: int) -> dict:
        """Messages older than `before`, newest first, as {items, next}; `next` is 0 at the end of the chat."""
        from telethon import utils
        from telethon.tl import types
        filters = {
            "media": types.InputMessagesFilterPhotoVideo, "photo": types.InputMessagesFilterPhotos, "video": types.InputMessagesFilterVideo,
            "file": types.InputMessagesFilterDocument, "music": types.InputMessagesFilterMusic, "voice": types.InputMessagesFilterVoice,
            "gif": types.InputMessagesFilterGif, "link": types.InputMessagesFilterUrl,
        }
        peer, items, last, seen = await self._chat(chat_id), [], 0, 0
        most = max(limit, 400 if min_size else limit)  # messages looked at for one page
        with mapped():
            async for message in self.client.iter_messages(
                    peer, limit=most, offset_id=before, offset_date=None if before else until, search=text or None,
                    filter=filters[kind]() if kind in filters else None):
                if after and message.date < after:
                    return {"items": items, "next": 0}
                last, seen = message.id, seen + 1
                file = self._describe(message)
                words = message.message or ""
                if (words or file) and not (min_size and (not file or file["size"] < min_size)):
                    items.append({
                        "id": message.id, "at": message.date.isoformat(), "text": words[:4000], "views": message.views,
                        "sender": message.post_author or (utils.get_display_name(message.sender) if message.sender else ""),
                        "out": bool(message.out), "album": str(message.grouped_id or ""), "file": file,
                        "protected": bool(message.noforwards or getattr(message.chat, "noforwards", False)),
                    })
                    if len(items) >= limit:
                        return {"items": items, "next": last}
        return {"items": items, "next": last if seen >= most else 0}

    async def chat_photo(self, chat_id: str) -> Optional[bytes]:
        peer = await self._chat(chat_id)
        with mapped():
            return await self.client.download_profile_photo(peer, bytes, download_big=False)

    async def chat_thumb(self, chat_id: str, msg_id: int) -> Optional[bytes]:
        peer = await self._chat(chat_id)
        with mapped():
            message = await self.client.get_messages(peer, ids=msg_id)
            return await self.client.download_media(message, bytes, thumb="m") if message and message.file else None

    async def _chat_message(self, chat_id: str, msg_id: int):
        """A message whose file may be saved."""
        peer = await self._chat(chat_id)
        with mapped():
            message = await self.client.get_messages(peer, ids=msg_id)
            if message is None or message.file is None:
                raise DriveError("This file is no longer in Telegram.", 410, "gone")
            chat = await message.get_chat()
        if message.noforwards or getattr(chat, "noforwards", False):
            raise DriveError("This chat does not allow saving its files.", 403, "protected")
        return message

    async def chat_file_info(self, chat_id: str, msg_id: int) -> dict:
        file = self._describe(await self._chat_message(chat_id, msg_id))
        if file is None:
            raise DriveError("This message has no file.", 404, "not_found")
        return file

    async def chat_file(self, chat_id: str, msg_id: int, start: int) -> AsyncIterator[bytes]:
        """Yields a file of a chat from byte `start`, which must be a multiple of BLOCK."""
        message = await self._chat_message(chat_id, msg_id)
        walk = self.client.iter_download(message, offset=start, request_size=BLOCK).__aiter__()
        while True:
            with mapped():
                try:
                    chunk = await walk.__anext__()
                except StopAsyncIteration:
                    return
            yield bytes(chunk)

    async def forward(self, channel: dict, chat_id: str, msg_ids: list[int]) -> list[Optional[int]]:
        """Copies messages into the channel without uploading; None marks one Telegram left out."""
        peer = await self._chat(chat_id)
        with mapped():
            sent = await self.client.forward_messages(
                self._peer(channel), list(msg_ids), peer,
                silent=True, drop_author=True, drop_media_captions=True,
            )
        return [message.id if message else None for message in sent]
