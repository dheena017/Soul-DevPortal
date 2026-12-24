"""
An in-memory Telegram for tests and for trying the Drive page without an account.
Usage: DriveService(folder, FakeTelegram()). Code "12345", two-step password "fake-pass-1".
"""

from __future__ import annotations

import asyncio
import secrets
from datetime import datetime, timedelta, timezone

from features.drive.gateway import BACKUP_MARK
from features.drive.index_store import DriveError

CODE = "12345"
PASSWORD = "fake-pass-1"


def offline() -> DriveError:
    return DriveError("Telegram cannot be reached. Check the internet connection.", 503, "offline")


class FakeTelegram:
    """The "server" side; calling it makes a gateway, so it can be used as the gateway factory."""

    def __init__(self, two_step: bool = True, scan_after: float | None = None, qr_lifetime: float = 30):
        self.two_step, self.scan_after, self.qr_lifetime = two_step, scan_after, qr_lifetime
        self.user = {"id": "777", "name": "Test Person", "username": "test_person", "phone": "15550001234"}
        self.sessions: set[str] = set()
        self.channels: dict[str, dict] = {}
        self.chats: dict[str, dict] = {"777": {"title": "Saved Messages", "kind": "saved", "files": []}}
        self.offline = False
        self.fail_delete = False
        self.fail_upload_at: int | None = None  # counts down; 0 makes the next upload fail
        self.scanned = asyncio.Event()
        self._next_id = 100

    def warm_up(self) -> None:
        pass

    def __call__(self, api_id, api_hash, session=None) -> "FakeGateway":
        return FakeGateway(self, session)

    def next_id(self) -> int:
        self._next_id += 1
        return self._next_id

    def add_channel(self, title: str) -> str:
        channel_id = str(5000 + self.next_id())
        self.channels[channel_id] = {"title": title, "messages": {}}
        return channel_id

    def add_chat_file(self, chat_id: str, name: str, data: bytes, mime="application/octet-stream", protected=False, **more):
        """`more` can hold text, kind, sender, seconds, thumb and at (a date)."""
        self.chats[chat_id]["files"].append(
            {"id": self.next_id(), "name": name, "data": data, "mime": mime, "protected": protected, **more})

    def files(self, channel_id: str) -> dict:
        """Messages of a channel without the index backups."""
        return {key: item for key, item in self.channels[channel_id]["messages"].items()
                if not (item["caption"] or "").startswith(BACKUP_MARK)}

    def backups(self, channel_id: str) -> dict:
        return {key: item for key, item in self.channels[channel_id]["messages"].items()
                if (item["caption"] or "").startswith(BACKUP_MARK)}


class FakeGateway:
    def __init__(self, world: FakeTelegram, session):
        self.world, self._session, self.connected = world, session, False

    def _need(self) -> None:
        if self.world.offline:
            raise offline()
        if self._session not in self.world.sessions:
            raise DriveError("Telegram ended this sign-in. Please sign in again.", 401, "signed_out")

    async def connect(self):
        if self.world.offline:
            raise offline()
        self.connected = True

    async def disconnect(self):
        self.connected = False

    def session(self):
        return self._session

    async def me(self):
        return dict(self.world.user) if self._session in self.world.sessions else None

    def _enter(self) -> str:
        self._session = "fake-session-" + secrets.token_hex(8)
        self.world.sessions.add(self._session)
        return "done"

    async def send_code(self, phone):
        if phone.endswith("0000000"):
            raise DriveError("This phone number is not valid.", 400, "bad_phone")

    async def sign_in_code(self, code):
        if code != CODE:
            raise DriveError("This code is wrong.", 400, "wrong_code")
        return "password" if self.world.two_step else self._enter()

    async def sign_in_password(self, password):
        if password != PASSWORD:
            raise DriveError("This password is wrong.", 403, "wrong_password")
        self._enter()

    async def qr_login(self, on_code):
        if self.world.scan_after is not None:
            asyncio.get_running_loop().call_later(self.world.scan_after, self.world.scanned.set)
        while True:
            expires = datetime.now(timezone.utc) + timedelta(seconds=self.world.qr_lifetime)
            on_code(f"tg://login?token={secrets.token_urlsafe(32)}", expires)
            try:
                await asyncio.wait_for(self.world.scanned.wait(), self.world.qr_lifetime)
                self.world.scanned.clear()
                return "password" if self.world.two_step else self._enter()
            except asyncio.TimeoutError:
                pass

    async def log_out(self):
        self._need()
        self.world.sessions.discard(self._session)

    def _info(self, channel_id):
        return {"id": channel_id, "title": self.world.channels[channel_id]["title"], "access_hash": "99" + channel_id}

    async def channels(self):
        self._need()
        return [self._info(key) for key in self.world.channels]

    async def create_channel(self, title):
        self._need()
        return self._info(self.world.add_channel(title))

    async def open_channel(self, channel):
        self._need()
        if channel["id"] not in self.world.channels:
            raise DriveError("The Telegram channel of this drive can no longer be opened.", 410, "drive_gone")
        return self._info(channel["id"])

    def _messages(self, channel) -> dict:
        self._need()
        return self.world.channels[channel["id"]]["messages"]

    def _store(self, channel, data, name, mime, caption=None) -> int:
        messages = self._messages(channel)
        msg_id = self.world.next_id()
        messages[msg_id] = {"data": data, "name": name, "mime": mime, "caption": caption, "pinned": False}
        return msg_id

    async def upload(self, channel, reader, size, name, mime, caption=None):
        self._need()
        if caption is None and self.world.fail_upload_at is not None:
            self.world.fail_upload_at -= 1
            if self.world.fail_upload_at < 0:
                raise offline()
        data, step = bytearray(), 512 * 1024
        for at in range(0, size, step):
            chunk = await reader.read(step)
            assert len(chunk) == min(step, size - at)
            data += chunk
            await asyncio.sleep(0)
        return self._store(channel, bytes(data), name, mime, caption)

    async def read(self, channel, msg_id, start, length):
        message = self._messages(channel).get(msg_id)
        if message is None or start + length > len(message["data"]):
            raise DriveError("This file is no longer in Telegram.", 410, "gone")
        for at in range(start, start + length, 100_000):
            yield message["data"][at:min(at + 100_000, start + length)]

    async def delete(self, channel, msg_ids):
        messages = self._messages(channel)
        if self.world.fail_delete:
            raise offline()
        for msg_id in msg_ids:
            messages.pop(msg_id, None)

    async def pin(self, channel, msg_id):
        self._messages(channel)[msg_id]["pinned"] = True

    async def latest_backup(self, channel):
        self._need()
        found = self.world.backups(channel["id"])
        if not found:
            return None
        msg_id = max(found)
        return {"id": msg_id, "tag": found[msg_id]["caption"].split()[1], "size": len(found[msg_id]["data"])}

    async def chats(self):
        self._need()
        mine = [{"id": f"-100{key}", "title": item["title"], "kind": "channel"}
                for key, item in self.world.channels.items()]
        return [{"id": key, "title": item["title"], "kind": item["kind"], **item.get("info", {})}
                for key, item in self.world.chats.items()] + mine

    async def media(self, chat_id, limit):
        self._need()
        if chat_id not in self.world.chats:
            raise DriveError("This chat was not found.", 404, "not_found")
        return [{"id": item["id"], "name": item["name"], "size": len(item["data"]), "mime": item["mime"]}
                for item in self.world.chats[chat_id]["files"][-limit:] if item["data"]]

    async def forward(self, channel, chat_id, msg_ids):
        self._need()
        by_id = {item["id"]: item for item in self.world.chats[chat_id]["files"]}
        return [None if by_id[key]["protected"]
                else self._store(channel, by_id[key]["data"], by_id[key]["name"], by_id[key]["mime"])
                for key in msg_ids]

    # One chat, as the Media Vault reads it

    def _chat_items(self, chat_id) -> list[dict]:
        self._need()
        if chat_id not in self.world.chats:
            raise DriveError("This chat was not found.", 404, "not_found")
        return self.world.chats[chat_id]["files"]

    @staticmethod
    def _described(item) -> dict | None:
        if not item["data"]:
            return None
        return {"name": item["name"], "size": len(item["data"]), "mime": item["mime"], "seconds": item.get("seconds", 0),
                "kind": item.get("kind") or {"image": "photo", "video": "video", "audio": "music"}.get(item["mime"].split("/")[0], "file")}

    async def page(self, chat_id, kind, text, before, after, until, min_size, limit):
        kinds, found, last = {"media": ("photo", "video")}.get(kind, (kind,)), [], 0
        for item in reversed(self._chat_items(chat_id)):
            at, file = item.get("at") or datetime(2026, 12, 1, tzinfo=timezone.utc), self._described(item)
            words = item.get("text", "")
            if (before and item["id"] >= before) or (after and at < after) or (until and at >= until):
                continue
            if kind == "link" and "http" not in words or kind not in ("all", "link") and (not file or file["kind"] not in kinds):
                continue
            if text.lower() not in f"{words} {item['name']}".lower() or (min_size and (not file or file["size"] < min_size)):
                continue
            if len(found) == limit:
                return {"items": found, "next": last}
            last = item["id"]
            found.append({"id": item["id"], "at": at.isoformat(), "text": words, "views": item.get("views"), "sender": item.get("sender", ""),
                          "out": False, "album": "", "file": file, "protected": item["protected"]})
        return {"items": found, "next": 0}

    def _saveable(self, chat_id, msg_id) -> dict:
        item = next((i for i in self._chat_items(chat_id) if i["id"] == msg_id and i["data"]), None)
        if item is None:
            raise DriveError("This file is no longer in Telegram.", 410, "gone")
        if item["protected"]:
            raise DriveError("This chat does not allow saving its files.", 403, "protected")
        return item

    async def chat_photo(self, chat_id):
        self._need()
        return self.world.chats[chat_id].get("photo")

    async def chat_thumb(self, chat_id, msg_id):
        return next((i.get("thumb") for i in self._chat_items(chat_id) if i["id"] == msg_id), None)

    async def chat_file_info(self, chat_id, msg_id):
        return self._described(self._saveable(chat_id, msg_id))

    async def chat_file(self, chat_id, msg_id, start):
        data, step = self._saveable(chat_id, msg_id)["data"], 512 * 1024
        for at in range(start, len(data), step):
            await asyncio.sleep(getattr(self.world, "delay", 0))
            yield data[at:at + step]
