"""Drive engine and API, against an in-memory Telegram. No network, no real account."""

import asyncio
import collections
import functools
import logging
import os
from datetime import datetime, timedelta, timezone
from types import SimpleNamespace

import httpx
import pytest
from fastapi import FastAPI

from drive_fakes import PASSWORD, FakeTelegram
from features.drive import gateway as gw
from features.drive.index_store import DriveError
from features.drive.router import build_router, parse_range
from features.drive.service import DriveService, guess_mime, preview_kind, safe_name

MB = 1024 * 1024
API_HASH = "0123456789abcdef0123456789abcdef"
VAULT_PASSWORD = "a long vault password"


def sync(test):
    @functools.wraps(test)
    def run(*args, **kwargs):
        asyncio.run(asyncio.wait_for(test(*args, **kwargs), 60))
    return run


class Portal:
    """One running portal: a service with its own folder, and a client for its API."""

    def __init__(self, folder, world, save_delay=1000):
        self.world = world
        self.service = DriveService(folder, world, save_delay=save_delay)
        app = FastAPI()
        app.include_router(build_router(self.service), prefix="/api")
        self.http = httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://localhost/api/drive")

    async def __aenter__(self):
        return self

    async def __aexit__(self, *_):
        await self.service.shutdown()
        await self.http.aclose()

    async def call(self, method, path, body=None, status=200):
        answer = await self.http.request(method, path, json=body)
        assert answer.status_code == status, answer.text
        if status >= 400:
            assert set(answer.json()) == {"detail", "code"}
        return answer.json()

    async def login(self, drive="My files"):
        await self.call("PUT", "/credentials", {"api_id": 42, "api_hash": API_HASH})
        await self.call("POST", "/login/phone", {"phone": "+1 555 000 1234"})
        state = await self.call("POST", "/login/code", {"code": "12 345"})
        if state["phase"] == "password_needed":
            state = await self.call("POST", "/login/password", {"password": PASSWORD})
        assert state["phase"] == "needs_drive"
        if drive:
            state = await self.call("POST", "/channels", {"title": drive})
            assert state["phase"] == "ready"
        return state

    @property
    def channel(self):
        return self.service._meta["channel"]["id"]

    async def put(self, name, data, status=200, stated=None, **params):
        async def body():
            for at in range(0, len(data), 70_001):
                yield data[at:at + 70_001]
        answer = await self.http.put("/upload", content=body(),
                                     params={"name": name, "size": len(data) if stated is None else stated, **params})
        assert answer.status_code == status, answer.text
        return answer.json()

    async def get(self, item, headers=None, **params):
        return await self.http.get(f"/files/{item['id']}/content", headers=headers, params=params)

    async def names(self, parent="root"):
        return [item["name"] for item in (await self.call("GET", f"/nodes?parent_id={parent}"))["items"]]

    async def until(self, check, path="/status"):
        for _ in range(500):
            state = await self.call("GET", path)
            if check(state):
                return state
            await asyncio.sleep(0.01)
        raise AssertionError(state)


@pytest.fixture
def world():
    return FakeTelegram()


@sync
async def test_phone_sign_in_with_password(tmp_path, world):
    async with Portal(tmp_path, world) as portal:
        assert (await portal.call("GET", "/status"))["phase"] == "needs_key"
        await portal.call("POST", "/login/phone", {"phone": "+15550001234"}, 409)
        state = await portal.call("PUT", "/credentials", {"api_id": 42, "api_hash": API_HASH})
        assert state["phase"] == "signed_out" and state["api_key_saved"]
        await portal.call("POST", "/login/phone", {"phone": "12"}, 422)
        await portal.call("POST", "/login/code", {"code": "12345"}, 409)
        assert (await portal.call("POST", "/login/phone", {"phone": "+1 (555) 000-1234"}))["phase"] == "code_sent"
        assert (await portal.call("POST", "/login/code", {"code": "99999"}, 400))["code"] == "wrong_code"
        assert (await portal.call("POST", "/login/code", {"code": "12345"}))["phase"] == "password_needed"
        assert (await portal.call("POST", "/login/password", {"password": "nope"}, 403))["code"] == "wrong_password"
        state = await portal.call("POST", "/login/password", {"password": PASSWORD})
        assert state["phase"] == "needs_drive"
        assert state["account"] == {"name": "Test Person", "username": "test_person", "phone_masked": "•••• 34"}
        await portal.call("PUT", "/credentials", {"api_id": 1, "api_hash": API_HASH}, 409)


@sync
async def test_qr_sign_in_renews_codes(tmp_path, world):
    world.qr_lifetime = 0.15
    async with Portal(tmp_path, world) as portal:
        await portal.call("PUT", "/credentials", {"api_id": 42, "api_hash": API_HASH})
        assert (await portal.call("POST", "/login/qr"))["phase"] == "qr"
        first = await portal.call("GET", "/login/qr")
        assert first["status"] == "waiting" and len(first["matrix"]) >= 21 and first["expires_at"]
        renewed = await portal.until(lambda state: state["expires_at"] != first["expires_at"], "/login/qr")
        assert renewed["matrix"] != first["matrix"]
        world.scanned.set()
        done = await portal.until(lambda state: state["status"] != "waiting", "/login/qr")
        assert done["status"] == "password_needed" and done["matrix"] is None
        assert (await portal.call("POST", "/login/password", {"password": PASSWORD}))["phase"] == "needs_drive"
        assert (await portal.call("GET", "/login/qr"))["status"] == "done"


@sync
async def test_qr_without_password_and_cancel(tmp_path, world):
    world.two_step = False
    async with Portal(tmp_path, world) as portal:
        await portal.call("PUT", "/credentials", {"api_id": 42, "api_hash": API_HASH})
        await portal.call("POST", "/login/qr")
        assert (await portal.call("POST", "/login/cancel"))["phase"] == "signed_out"
        await portal.call("POST", "/login/qr")
        world.scanned.set()
        assert (await portal.until(lambda state: state["phase"] != "qr"))["phase"] == "needs_drive"


@sync
async def test_switching_channels_keeps_remote_files_and_clears_local_ids(tmp_path, world):
    other = world.add_channel("Other")
    async with Portal(tmp_path, world) as portal:
        await portal.login()
        first = portal.channel
        items = (await portal.call("GET", "/channels"))["items"]
        assert {item["title"]: item["is_current"] for item in items} == {"Other": False, "My files": True}
        await portal.put("a.txt", b"one")
        world.fail_delete = True
        doomed = await portal.put("b.txt", b"two")
        await portal.call("POST", "/delete", {"ids": [doomed["id"]]})
        assert portal.service._meta["garbage"]
        await portal.call("POST", "/channels/select", {"id": other})
        # Nothing of the old channel may stay behind: its message ids mean other things here
        meta = portal.service._meta
        assert meta["garbage"] == [] and meta["known_backup"] is None and meta["save_tag"] is None
        assert portal.service._index.meta_get("garbage") == []
        assert portal.service._index.meta_get("known_backup") is None
        assert await portal.names() == []
        assert any(item["data"] == b"one" for item in world.files(first).values())
        assert len(world.backups(first)) == 1
        world.fail_delete = False
        await portal.call("POST", "/channels/select", {"id": first})
        assert await portal.names() == ["a.txt"]
        await portal.call("POST", "/channels/select", {"id": "1"}, 404)
        assert (await portal.call("POST", "/channels/leave", {"force": False}))["phase"] == "needs_drive"
        await portal.call("GET", "/nodes", status=409)


@sync
async def test_unsaved_changes_block_leaving(tmp_path, world):
    async with Portal(tmp_path, world) as portal:
        await portal.login()
        await portal.call("POST", "/folders", {"name": "x"})
        world.offline = True
        for path in ("/channels/leave", "/logout"):
            assert (await portal.call("POST", path, {"force": False}, 409))["code"] == "unsaved"
        assert await portal.names() == ["x"]
        state = await portal.call("POST", "/logout", {"force": True})
        assert state["phase"] == "signed_out" and "Devices" in state["message"]
        assert portal.service._index.meta_get("channel") is None
        world.offline = False
        state = await portal.call("DELETE", "/credentials")
        assert state["phase"] == "needs_key" and not state["api_key_saved"]


@sync
async def test_upload_parts_and_ranges(tmp_path, world):
    data = os.urandom(2 * MB + 12345)
    async with Portal(tmp_path, world) as portal:
        await portal.login()
        await portal.call("PUT", "/settings", {"part_size_mb": 0}, 422)
        assert (await portal.call("PUT", "/settings", {"part_size_mb": 1}))["settings"]["part_size_mb"] == 1
        plain = await portal.put("clip.mp4", data)
        assert plain["part_count"] == 3 and plain["preview"] == "video" and not plain["encrypted"]
        assert [len(item["data"]) for item in world.files(portal.channel).values()] == [MB, MB, 12345]
        await portal.call("POST", "/encryption/enable", {"password": VAULT_PASSWORD})
        sealed = await portal.put("secret plan.mp4", data)
        assert sealed["encrypted"] and sealed["part_count"] == 3
        stored = list(world.files(portal.channel).values())[3:]
        assert b"".join(item["data"] for item in stored) != data
        assert all("plan" not in item["name"] and item["mime"] == "application/octet-stream" for item in stored)
        for item in (plain, sealed):
            answer = await portal.get(item)
            assert answer.status_code == 200 and answer.content == data
            assert answer.headers["accept-ranges"] == "bytes" and answer.headers["content-length"] == str(len(data))
            for first, last in ((0, 0), (MB - 3, MB + 5), (MB, MB), (MB - 7, 2 * MB + 9), (2 * MB + 1, len(data) - 1)):
                answer = await portal.get(item, {"Range": f"bytes={first}-{last}"})
                assert answer.status_code == 206 and answer.content == data[first:last + 1]
                assert answer.headers["content-range"] == f"bytes {first}-{last}/{len(data)}"
            assert (await portal.get(item, {"Range": "bytes=-17"})).content == data[-17:]
            answer = await portal.get(item, {"Range": f"bytes={len(data)}-"})
            assert answer.status_code == 416 and answer.headers["content-range"] == f"bytes */{len(data)}"
            answer = await portal.http.head(f"/files/{item['id']}/content")
            assert answer.headers["content-length"] == str(len(data)) and not answer.content


@sync
async def test_empty_file(tmp_path, world):
    async with Portal(tmp_path, world) as portal:
        await portal.login()
        item = await portal.put("empty.txt", b"")
        assert item["size"] == 0 and item["part_count"] == 0 and not world.files(portal.channel)
        answer = await portal.get(item)
        assert answer.status_code == 200 and answer.content == b"" and answer.headers["content-length"] == "0"
        assert (await portal.get(item, {"Range": "bytes=0-"})).status_code == 416


@sync
async def test_failed_uploads_leave_nothing(tmp_path, world):
    data = os.urandom(2 * MB + 5)
    async with Portal(tmp_path, world) as portal:
        await portal.login()
        await portal.call("PUT", "/settings", {"part_size_mb": 1})
        for stated in (len(data) + 1, len(data) - 1, 2 * MB):
            assert (await portal.put("x.bin", data, 400, stated=stated))["code"] == "size_mismatch"
        answer = await portal.http.put("/upload", content=b"abc", params={"name": "x", "size": 9})
        assert answer.status_code == 400
        world.fail_upload_at = 2
        assert (await portal.put("x.bin", data, 503))["code"] == "offline"
        world.fail_upload_at = None
        assert (await portal.put("bad/name", data, 422))["code"] == "bad_name"
        assert (await portal.put("x.bin", data, 404, parent_id="nope"))["code"] == "not_found"
        assert not world.files(portal.channel) and await portal.names() == []
        assert portal.service._uploads == 0


@sync
async def test_cancelled_upload_removes_parts(tmp_path, world):
    async with Portal(tmp_path, world) as portal:
        await portal.login()
        await portal.call("PUT", "/settings", {"part_size_mb": 1})

        async def stuck():
            yield bytes(MB + 10)
            await asyncio.sleep(100)
        task = asyncio.create_task(portal.service.upload(stuck(), "root", "x", 3 * MB, "error"))
        while not world.files(portal.channel):
            await asyncio.sleep(0.01)
        # A long upload must not block other changes
        await asyncio.wait_for(portal.call("POST", "/folders", {"name": "meanwhile"}), 5)
        assert (await portal.call("POST", "/channels/leave", {}, 409))["code"] == "busy"
        task.cancel()
        with pytest.raises(asyncio.CancelledError):
            await task
        assert not world.files(portal.channel) and await portal.names() == ["meanwhile"]


@sync
async def test_name_clashes_on_upload(tmp_path, world):
    async with Portal(tmp_path, world) as portal:
        await portal.login()
        await portal.put("a.txt", b"one")
        assert (await portal.put("A.TXT", b"two", 409))["code"] == "exists"
        assert (await portal.put("a.txt", b"two", on_conflict="rename"))["name"] == "a (1).txt"
        await portal.put("a.txt", b"three", on_conflict="replace")
        assert sorted(item["data"] for item in world.files(portal.channel).values()) == [b"three", b"two"]
        await portal.call("POST", "/folders", {"name": "dir"})
        assert (await portal.put("dir", b"x", 409, on_conflict="replace"))["code"] == "exists"


@sync
async def test_rename_move_copy_delete(tmp_path, world):
    async with Portal(tmp_path, world) as portal:
        await portal.login()
        folder = await portal.call("POST", "/folders", {"parent_id": "root", "name": "docs"})
        assert (await portal.call("POST", "/folders", {"name": "docs", "exist_ok": True}))["id"] == folder["id"]
        await portal.call("POST", "/folders", {"name": "docs"}, 409)
        item = await portal.put("a.txt", b"hello")
        item = await portal.call("PATCH", f"/nodes/{item['id']}", {"name": "b.txt"})
        assert item["name"] == "b.txt"
        copies = await portal.call("POST", "/copy", {"ids": [item["id"]], "parent_id": folder["id"]})
        assert len(world.files(portal.channel)) == 1
        found = (await portal.call("GET", "/search?q=B.T"))["items"]
        assert sorted(hit["path"] for hit in found) == ["/", "/docs"]
        # The copy still needs the message
        assert (await portal.call("POST", "/delete", {"ids": [item["id"]]})) == {"deleted": 1}
        assert len(world.files(portal.channel)) == 1
        assert (await portal.get(copies["items"][0])).content == b"hello"
        other = await portal.call("POST", "/folders", {"name": "other"})
        await portal.call("POST", "/move", {"ids": [folder["id"]], "parent_id": folder["id"]}, 409)
        await portal.call("POST", "/move", {"ids": [folder["id"]], "parent_id": other["id"]})
        listing = await portal.call("GET", f"/nodes?parent_id={folder['id']}&sort=size")
        assert [crumb["name"] for crumb in listing["breadcrumbs"]][1:] == ["other", "docs"]
        assert (await portal.call("POST", "/delete", {"ids": [other["id"]]})) == {"deleted": 3}
        assert not world.files(portal.channel)


@sync
async def test_failed_message_removal_is_tried_again(tmp_path, world):
    async with Portal(tmp_path, world) as portal:
        await portal.login()
        item = await portal.put("a.txt", b"one")
        world.fail_delete = True
        await portal.call("POST", "/delete", {"ids": [item["id"]]})
        assert world.files(portal.channel)
        world.fail_delete = False
        await portal.call("POST", "/sync")
        assert not world.files(portal.channel) and portal.service._meta["garbage"] == []


@sync
async def test_inline_and_attachment(tmp_path, world):
    binary = "application/octet-stream"
    text = "text/plain; charset=utf-8"
    expected = {"a.png": ("inline", "image/png"), "a.pdf": ("inline", "application/pdf"), "a.txt": ("inline", text),
                "a.js": ("inline", text), "a.svg": ("attachment", binary), "a.html": ("attachment", binary),
                "a.xml": ("attachment", binary), "a.xhtml": ("attachment", binary), "a.exe": ("attachment", binary)}
    async with Portal(tmp_path, world) as portal:
        await portal.login()
        for name, (mode, mime) in expected.items():
            item = await portal.put(name, b"<script>1</script>")
            answer = await portal.get(item)
            assert answer.headers["content-disposition"].startswith(mode + ";"), name
            assert answer.headers["content-type"] == mime, name
            assert answer.headers["x-content-type-options"] == "nosniff"
            assert answer.headers["cache-control"].startswith("private")
            assert (item["preview"] is None) == (mode == "attachment")
            assert (await portal.get(item, download=1)).headers["content-disposition"].startswith("attachment;")
        item = await portal.put("naïve – 数.txt", b"x")
        shown = (await portal.get(item)).headers["content-disposition"]
        assert "filename*=UTF-8''na%C3%AFve%20%E2%80%93%20%E6%95%B0.txt" in shown


@sync
async def test_missing_message_is_410(tmp_path, world):
    async with Portal(tmp_path, world) as portal:
        await portal.login()
        item = await portal.put("a.txt", b"one")
        world.channels[portal.channel]["messages"].clear()
        answer = await portal.get(item)
        assert answer.status_code == 410 and answer.json()["code"] == "gone"


@sync
async def test_backup_runs_by_itself_and_restores(tmp_path, world):
    async with Portal(tmp_path / "one", world, save_delay=0.02) as one:
        await one.login()
        await one.put("a.txt", b"hello")
        await one.until(lambda state: state["sync"]["state"] == "saved")
        await one.call("POST", "/folders", {"name": "dir"})
        state = await one.until(lambda state: state["sync"]["state"] == "saved")
        assert state["sync"]["last_saved_at"]
        backups = world.backups(one.channel)
        assert len(backups) == 1 and list(backups.values())[0]["pinned"]
        async with Portal(tmp_path / "two", world) as two:
            await two.login(drive=None)
            state = await two.call("POST", "/channels/select", {"id": one.channel})
            assert state["phase"] == "ready" and state["stats"] == {"files": 1, "folders": 1, "bytes": 5}
            items = {item["name"]: item for item in (await two.call("GET", "/nodes"))["items"]}
            assert set(items) == {"dir", "a.txt"}
            assert (await two.get(items["a.txt"])).content == b"hello"


@sync
async def test_sealed_restore(tmp_path, world):
    async with Portal(tmp_path / "one", world) as one:
        await one.login()
        await one.call("POST", "/encryption/enable", {"password": "short"}, 422)
        await one.call("POST", "/encryption/enable", {"password": VAULT_PASSWORD})
        await one.put("diary.txt", b"dear diary")
        await one.call("POST", "/sync")
        assert all(b"diary" not in item["data"] for item in world.channels[one.channel]["messages"].values())
        await one.call("POST", "/encryption/password", {"current": "wrong", "new": "another password"}, 403)
        await one.call("POST", "/encryption/password", {"current": VAULT_PASSWORD, "new": "another password"})
        async with Portal(tmp_path / "two", world) as two:
            await two.login(drive=None)
            body = {"id": one.channel}
            assert (await two.call("POST", "/channels/select", body, 423))["code"] == "locked"
            await two.call("POST", "/channels/select", {**body, "password": VAULT_PASSWORD}, 403)
            assert (await two.call("GET", "/status"))["phase"] == "needs_drive"
            state = await two.call("POST", "/channels/select", {**body, "password": "another password"})
            assert state["encryption"] == {"has_vault": True, "unlocked": True, "encrypt_new": True}
            item = (await two.call("GET", "/nodes"))["items"][0]
            assert (await two.get(item)).content == b"dear diary"


@pytest.mark.parametrize("choice,names", [("remote", ["from two"]), ("local", ["from one"])])
@sync
async def test_conflict(tmp_path, world, choice, names):
    async with Portal(tmp_path / "one", world) as one, Portal(tmp_path / "two", world) as two:
        await one.login()
        await two.login(drive=None)
        await two.call("POST", "/channels/select", {"id": one.channel})
        await two.call("POST", "/folders", {"name": "from two"})
        await two.call("POST", "/sync")
        await one.call("POST", "/folders", {"name": "from one"})
        before = dict(world.backups(one.channel))
        assert (await one.call("POST", "/sync"))["sync"]["state"] == "conflict"
        assert world.backups(one.channel) == before
        assert (await one.call("POST", "/channels/leave", {}, 409))["code"] == "unsaved"
        state = await one.call("POST", "/sync", {"resolve": choice})
        assert state["sync"]["state"] == "saved" and await one.names() == names
        assert len(world.backups(one.channel)) == 1
        await two.call("POST", "/folders", {"name": "more"})
        assert (await two.call("POST", "/sync"))["sync"]["state"] == ("saved" if choice == "remote" else "conflict")


@sync
async def test_restart_reconnects_and_takes_newer_index(tmp_path, world):
    async with Portal(tmp_path / "one", world) as one:
        await one.login()
        await one.call("POST", "/folders", {"name": "a"})
        channel = one.channel
    assert len(world.backups(channel)) == 1  # saved on shutdown
    async with Portal(tmp_path / "two", world) as two:
        await two.login(drive=None)
        await two.call("POST", "/channels/select", {"id": channel})
        await two.call("POST", "/folders", {"name": "b"})
    async with Portal(tmp_path / "one", world) as one:
        state = await one.until(lambda state: state["stats"]["folders"] == 2 and state["sync"]["state"] == "saved")
        assert state["phase"] == "ready"


@sync
async def test_offline_start_revoked_session_other_account(tmp_path, world, monkeypatch):
    monkeypatch.setattr("features.drive.service.RECONNECT_DELAYS", (0.02,))
    async with Portal(tmp_path, world) as portal:
        await portal.login()
        await portal.put("a.txt", b"one")
    world.offline = True
    async with Portal(tmp_path, world) as portal:
        await portal.until(lambda state: state["phase"] == "offline")
        assert await portal.names() == ["a.txt"]
        assert (await portal.put("b.txt", b"two", 503))["code"] == "offline"
        world.offline = False
        await portal.until(lambda state: state["phase"] == "ready")
        world.sessions.clear()
        assert (await portal.put("b.txt", b"two", 401))["code"] == "signed_out"
        assert (await portal.call("GET", "/status"))["phase"] == "signed_out"
        await portal.call("POST", "/login/phone", {"phone": "+15550001234"})
        await portal.call("POST", "/login/code", {"code": "12345"})
        assert (await portal.call("POST", "/login/password", {"password": PASSWORD}))["phase"] == "ready"
        assert await portal.names() == ["a.txt"]
        # Another account must not see this drive
        world.sessions.clear()
        await portal.put("b.txt", b"two", 401)
        world.user = {**world.user, "id": "888"}
        assert (await portal.login(drive=None))["stats"]["files"] == 0
        assert portal.service._meta["known_backup"] is None


@sync
async def test_locked_drive(tmp_path, world):
    async with Portal(tmp_path, world) as portal:
        await portal.login()
        await portal.call("POST", "/encryption/unlock", {"password": "x"}, 409)
        plain = await portal.put("plain.txt", b"open")
        await portal.call("POST", "/encryption/enable", {"password": VAULT_PASSWORD, "remember": True})
        secret = await portal.put("secret.txt", b"closed")
        state = await portal.call("POST", "/encryption/lock")
        assert not state["encryption"]["unlocked"] and state["sync"]["state"] == "saved"
        pick = {"ids": [plain["id"]], "parent_id": "root"}
        for method, path, body in (
            ("POST", "/folders", {"name": "x"}), ("PATCH", f"/nodes/{plain['id']}", {"name": "x"}),
            ("POST", "/move", pick), ("POST", "/copy", pick), ("POST", "/delete", {"ids": [plain["id"]]}),
            ("PUT", "/settings", {"part_size_mb": 5}), ("POST", "/encryption/mode", {"encrypt_new": False}),
            ("POST", "/import", {"chat_id": "777", "limit": 5}),
        ):
            assert (await portal.call(method, path, body, 423))["code"] == "locked", path
        await portal.put("x.txt", b"x", 423)
        assert (await portal.get(secret)).status_code == 423
        assert (await portal.get(plain)).content == b"open"
        await portal.call("POST", "/encryption/unlock", {"password": "wrong password"}, 403)
        await portal.call("POST", "/encryption/unlock", {"password": VAULT_PASSWORD})
        assert (await portal.get(secret)).content == b"closed"
        await portal.call("POST", "/encryption/mode", {"encrypt_new": False})
        assert not (await portal.put("y.txt", b"y"))["encrypted"]


@sync
async def test_remembered_key(tmp_path, world):
    async with Portal(tmp_path, world) as portal:
        await portal.login()
        await portal.call("POST", "/encryption/enable", {"password": VAULT_PASSWORD, "remember": True})
    async with Portal(tmp_path, world) as portal:
        assert (await portal.call("GET", "/status"))["encryption"]["unlocked"]
        await portal.call("POST", "/encryption/unlock", {"password": VAULT_PASSWORD, "remember": False})
    async with Portal(tmp_path, world) as portal:
        assert not (await portal.call("GET", "/status"))["encryption"]["unlocked"]


@sync
async def test_import(tmp_path, world):
    world.chats["-5"] = {"title": "Family", "kind": "group", "files": []}
    for name, data, protected in (("a.jpg", b"one", False), ("a.jpg", b"two", False), ("x:y?.txt", b"three", False),
                                  ("no.txt", b"four", True), ("empty", b"", False)):
        world.add_chat_file("-5", name, data, guess_mime(name), protected)
    async with Portal(tmp_path, world) as portal:
        await portal.login()
        chats = (await portal.call("GET", "/chats?q="))["items"]
        assert {chat["title"] for chat in chats} == {"Saved Messages", "Family"}
        assert [chat["kind"] for chat in (await portal.call("GET", "/chats?q=fam"))["items"]] == ["group"]
        await portal.call("POST", "/import", {"chat_id": "-100" + portal.channel, "limit": 5}, 400)
        await portal.call("POST", "/import", {"chat_id": "-5", "limit": 50, "parent_id": "zz"}, 404)
        await portal.call("POST", "/import", {"chat_id": "-5", "limit": 50})
        state = (await portal.until(lambda state: state["import"]["state"] != "running"))["import"]
        assert state == {"state": "done", "done": 3, "total": 4, "skipped": 1, "duplicates": 0, "message": None}
        items = {item["name"]: item for item in (await portal.call("GET", "/nodes"))["items"]}
        assert set(items) == {"a (1).jpg", "a.jpg", "x_y_.txt"}
        assert (await portal.get(items["a.jpg"])).content == b"one" and items["a.jpg"]["preview"] == "image"
        await portal.call("POST", "/import/cancel")


@sync
async def test_no_secrets_anywhere(tmp_path, world, caplog):
    caplog.set_level("DEBUG")
    seen = []

    async def note(response):
        await response.aread()
        seen.append(response.text)
    bad = "secret-looking-value"
    async with Portal(tmp_path, world) as portal:
        portal.http.event_hooks["response"].append(note)
        await portal.call("PUT", "/credentials", {"api_id": 1, "api_hash": bad}, 422)
        await portal.call("POST", "/login/password", {"password": [bad]}, 422)
        await portal.login()
        await portal.call("POST", "/encryption/enable", {"password": VAULT_PASSWORD, "remember": True})
        await portal.put("a.txt", b"x")
        await portal.call("POST", "/sync")
        await portal.call("GET", "/channels")
        session, master = next(iter(world.sessions)), portal.service._master
        disk = b"".join(path.read_bytes() for path in tmp_path.rglob("*") if path.is_file())
    for secret in (API_HASH, session, PASSWORD, VAULT_PASSWORD, bad, "15550001234", master.hex()):
        assert all(secret not in text for text in seen), secret
        assert secret not in caplog.text
        assert secret.encode() not in disk
    assert master not in disk


def test_small_helpers():
    assert parse_range(None, 10) is None and parse_range("bytes=5-2", 10) is None
    assert parse_range("items=1-2", 10) is None
    assert parse_range("bytes=2-", 10) == (2, 8) and parse_range("bytes=-99", 10) == (0, 10)
    for header in ("bytes=-0", "bytes=10-"):
        with pytest.raises(DriveError):
            parse_range(header, 10)
    assert guess_mime("a.txt.gz") == "application/octet-stream" and guess_mime("a.ts") == "text/plain"
    assert preview_kind("text/html; charset=x") is None and preview_kind("IMAGE/SVG+XML") is None
    assert safe_name("..") == "file" and safe_name(" a/b ") == "a_b"


# gateway.py with a stand-in for Telethon's client

async def chunks_of(*chunks):
    for chunk in chunks:
        yield chunk


@sync
async def test_stream_reader():
    reader = gw.StreamReader(chunks_of(b"ab", b"", b"cdefg", b"h"))
    reader.start_part(5)
    assert [await reader.read(3), await reader.read(3), await reader.read(3)] == [b"abc", b"de", b""]
    assert await reader.start_part(2).read() == b"fg" and not await reader.at_end()
    assert await reader.start_part(1).read(512) == b"h" and await reader.at_end()
    with pytest.raises(DriveError, match="stated size"):
        await gw.StreamReader(chunks_of(b"abc")).start_part(4).read(4)


class StubClient:
    """Uses Telethon's real upload loop and records what would go to Telegram."""

    def __init__(self, data=b""):
        self.data, self.offsets, self.closed, self.sent, self.deleted = data, [], 0, None, []
        self.hold = None

    async def get_messages(self, peer, ids):
        return SimpleNamespace(id=ids, file=SimpleNamespace(size=len(self.data))) if ids == 7 else None

    def iter_download(self, message, *, offset, request_size):
        self.offsets.append(offset)
        stub = self

        class Chunks:
            at = offset

            def __aiter__(self):
                return self

            async def __anext__(self):
                chunk = memoryview(stub.data)[self.at:self.at + request_size]
                self.at += request_size
                if not len(chunk):
                    raise StopAsyncIteration
                return chunk

            async def close(self):
                stub.closed += 1
        return Chunks()

    async def upload_file(self, reader, **kwargs):
        from telethon.client.uploads import UploadMethods

        class Loop(UploadMethods):
            _log = collections.defaultdict(lambda: logging.getLogger("stub"))
            received = bytearray()

            async def __call__(self, request):
                self.received += request.bytes
                return True
        loop = Loop()
        handle = await loop.upload_file(reader, **kwargs)
        self.received = bytes(loop.received)
        return handle

    async def send_file(self, peer, handle, **kwargs):
        if self.hold:
            await self.hold.wait()
        self.sent = {"handle": handle, **kwargs}
        return SimpleNamespace(id=9, file=SimpleNamespace(size=len(self.received)))

    async def delete_messages(self, peer, ids):
        self.deleted += ids


def stub_gateway(client):
    gateway = gw.TelegramGateway.__new__(gw.TelegramGateway)
    gateway.client, gateway._tasks, gateway._chats = client, set(), {}
    return gateway


CHANNEL = {"id": "5", "title": "t", "access_hash": "6"}


@sync
async def test_gateway_reads_aligned():
    data = os.urandom(gw.BLOCK * 2 + 100)
    client = StubClient(data)
    gateway = stub_gateway(client)
    for start, length in ((0, 1), (gw.BLOCK - 1, 2), (gw.BLOCK, 5), (gw.BLOCK + 3, gw.BLOCK + 90), (0, len(data))):
        got = b"".join([chunk async for chunk in gateway.read(CHANNEL, 7, start, length)])
        assert got == data[start:start + length]
        assert client.offsets[-1] == start - start % gw.BLOCK
    assert client.closed == 5
    for msg_id, length in ((8, 1), (7, len(data) + 1)):
        with pytest.raises(DriveError) as error:
            [chunk async for chunk in gateway.read(CHANNEL, msg_id, 0, length)]
        assert error.value.status == 410


@pytest.mark.parametrize("size", [1, gw.BLOCK, 3 * gw.BLOCK + 17, 10 * MB + 1])
@sync
async def test_gateway_uploads_through_telethon(size):
    from telethon.tl import types
    data, client = os.urandom(size), StubClient()
    reader = gw.StreamReader(chunks_of(*(data[at:at + 65_536] for at in range(0, size, 65_536)))).start_part(size)
    assert await stub_gateway(client).upload(CHANNEL, reader, size, "photo.jpg", "image/jpeg") == 9
    assert client.received == data
    assert client.sent["force_document"] and client.sent["mime_type"] == "image/jpeg"
    assert client.sent["attributes"][0].file_name == "photo.jpg"
    assert isinstance(client.sent["handle"], types.InputFileBig if size > 10 * MB else types.InputFile)


@sync
async def test_gateway_cancel_takes_message_back():
    client = StubClient()
    client.hold = asyncio.Event()
    gateway = stub_gateway(client)
    reader = gw.StreamReader(chunks_of(b"abc")).start_part(3)
    task = asyncio.create_task(gateway.upload(CHANNEL, reader, 3, "a", "b/c"))
    await asyncio.sleep(0.05)
    task.cancel()
    with pytest.raises(asyncio.CancelledError):
        await task
    client.hold.set()
    await asyncio.sleep(0.05)
    assert client.deleted == [9]


class QrClient:
    """Answers the login requests with a prepared list."""

    def __init__(self, *answers):
        self.answers, self.handler = list(answers), None

    def add_event_handler(self, handler, event):
        self.handler = handler

    def remove_event_handler(self, handler, event):
        self.handler = None

    async def __call__(self, request):
        answer = self.answers.pop(0)
        if isinstance(answer, Exception):
            raise answer
        return answer

    async def _on_login(self, user):
        self.user = user


@sync
async def test_gateway_qr():
    from telethon import errors
    from telethon.tl import types
    now = datetime.now(timezone.utc)
    success = types.auth.LoginTokenSuccess(SimpleNamespace(user="me"))
    for last, expected in ((success, "done"), (errors.SessionPasswordNeededError(None), "password")):
        shown = []
        client = QrClient(types.auth.LoginToken(now - timedelta(seconds=9), b"one"),
                          types.auth.LoginToken(now + timedelta(seconds=60), b"two"), last)
        gateway = stub_gateway(client)
        gateway._api = (1, "x")
        task = asyncio.create_task(gateway.qr_login(lambda url, expires: shown.append(url)))
        while len(shown) < 2:
            await asyncio.sleep(0.01)
        await client.handler(None)
        assert await task == expected and client.handler is None
        assert shown[0] == "tg://login?token=b25l" and len(shown) == 2


def test_error_mapping():
    from telethon import errors
    cases = [
        (errors.FloodWaitError(None, 33), 429, "flood"), (ConnectionError("x"), 503, "offline"),
        (asyncio.TimeoutError(), 503, "offline"), (errors.AuthKeyUnregisteredError(None), 401, "signed_out"),
        (errors.SessionRevokedError(None), 401, "signed_out"), (errors.AuthKeyDuplicatedError(None), 401, "signed_out"),
        (errors.PhoneCodeInvalidError(None), 400, "wrong_code"),
        (errors.PasswordHashInvalidError(None), 403, "wrong_password"),
        (errors.ChatForwardsRestrictedError(None), 403, "protected"), (ValueError("top secret"), 502, "telegram"),
    ]
    for exc, status, code in cases:
        error = gw.map_error(exc)
        assert (error.status, error.code) == (status, code), exc
        assert "secret" not in error.message
    flood = gw.map_error(errors.FloodWaitError(None, 33))
    assert "33" in flood.message and flood.retry_after == 33


@sync
async def test_real_client_can_be_built():
    gateway = gw.TelegramGateway(1, API_HASH)
    assert not gateway.connected and gateway.session() == ""
