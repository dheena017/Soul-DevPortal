"""Drive bugs that were found and fixed; each test failed before its fix."""

import asyncio
import io
import logging
import os
import signal
import zipfile
from urllib.parse import quote

import httpx
import pytest

from drive_fakes import FakeTelegram
from features.drive import gateway as gw
from features.drive import mount as mounting
from features.drive import service as drive_service
from features.drive import sync_utils
from features.drive.index_store import DriveError, IndexStore
from features.drive.sync_utils import PreviewCache
from features.drive.webdav import create_webdav_app
from test_drive_api import CHANNEL, MB, VAULT_PASSWORD, Portal, StubClient, chunks_of, stub_gateway, sync

TOKEN = "token"


@pytest.fixture
def world():
    return FakeTelegram()


def dav(portal, **more):
    app = create_webdav_app(portal.service, token=TOKEN, **more)
    return httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://127.0.0.1",
                             headers={"Authorization": f"Bearer {TOKEN}"})


async def share(world, tmp_path, one):
    """A second computer that opened the same drive."""
    await one.call("POST", "/sync")
    two = Portal(tmp_path / "two", world)
    await two.login(drive=None)
    await two.call("POST", "/channels/select", {"id": one.channel})
    return two


async def conflict(one):
    assert (await one.call("POST", "/sync"))["sync"]["state"] == "conflict"


# WebDAV

@sync
async def test_dav_move_and_copy_touch_only_the_target(tmp_path, world):
    async with Portal(tmp_path, world) as portal, dav(portal) as client:
        await portal.login()

        async def send(method, path, to, **headers):
            answer = await client.request(method, path, headers={"Destination": f"http://127.0.0.1{to}", **headers})
            return answer.status_code

        async def text(path):
            answer = await client.get(path)
            return answer.text if answer.status_code == 200 else answer.status_code
        for folder in ("/a", "/b"):
            assert (await client.request("MKCOL", folder)).status_code == 201
        for path in ("/a/x.txt", "/b/x.txt", "/b/y.txt"):
            assert (await client.put(path, content=path.encode())).status_code == 201
        # /b/x.txt has the same name as the source, but it is not the target
        assert await send("MOVE", "/a/x.txt", "/b/y.txt") == 204
        assert (await text("/b/x.txt"), await text("/b/y.txt"), await text("/a/x.txt")) == ("/b/x.txt", "/a/x.txt", 404)
        # Saving through a temporary file, as many programs do
        await client.put("/b/new.tmp", content=b"new")
        assert await send("MOVE", "/b/new.tmp", "/b/y.txt", Overwrite="F") == 412
        assert await text("/b/y.txt") == "/a/x.txt"
        assert await send("MOVE", "/b/new.tmp", "/b/y.txt") == 204
        assert await text("/b/y.txt") == "new"
        assert await send("COPY", "/b/y.txt", "/b/z.txt") == 201
        assert await send("COPY", "/b/y.txt", "/a/z.txt") == 201
        assert await text("/b/z.txt") == await text("/a/z.txt") == "new"
        assert len(world.files(portal.channel)) == 2
        # Folders are never overwritten or put into themselves
        assert await send("MOVE", "/a/z.txt", "/b") == 409
        assert await send("MOVE", "/b", "/b/inside") == 409
        assert await send("MOVE", "/b/x.txt", "/b/x.txt") == 403
        assert await send("MOVE", "/b/x.txt", "/b/X.txt") == 201
        assert await send("COPY", "/b", "/c") == 201
        assert await text("/c/y.txt") == "new"


@sync
async def test_dav_odd_names_and_answers(tmp_path, world):
    async with Portal(tmp_path, world) as portal, dav(portal) as client:
        await portal.login()
        for name in ("50%20off.txt", "a#b.txt", "naïve – 数.txt", "q&a's.txt"):
            path = "/" + quote(name, safe="")
            assert (await client.put(path, content=b"one")).status_code == 201
            assert (await client.put(path, content=b"two")).status_code == 204
            assert name in await portal.names()
            answer = await client.get(path)
            assert answer.content == b"two" and answer.headers["etag"]
            listing = await client.request("PROPFIND", "/", headers={"Depth": "1"})
            assert f"<D:href>{path}</D:href>" in listing.text
        assert (await client.request("MKCOL", "/dir")).status_code == 201
        assert (await client.request("MKCOL", "/dir")).status_code == 405

        async def unknown_length():
            for _ in range(5):
                yield b"x" * MB
        assert (await client.put("/dir/big.bin", content=unknown_length())).status_code == 201
        assert (await client.get("/dir/big.bin")).content == b"x" * 5 * MB


@sync
async def test_dav_problems_stay_plain(tmp_path, world):
    async with Portal(tmp_path, world) as portal, dav(portal) as client:
        await portal.login()

        async def broken(*_):
            raise RuntimeError("C:/private/path")
        portal.service.delete = broken
        await client.put("/a.txt", content=b"1")
        answer = await client.delete("/a.txt")
        assert answer.status_code == 500 and "private" not in answer.text
        assert (await client.get("/", headers={b"Authorization": b"Bearer \xe9"})).status_code == 401


@sync
async def test_dav_secret_path_for_programs_without_a_token(tmp_path, world):
    """The Windows WebClient cannot send a bearer token, so the token is part of the address."""
    async with Portal(tmp_path, world) as portal:
        await portal.login()
        await portal.put("a.txt", b"one")
        app = create_webdav_app(portal.service, prefix="/secret")
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://127.0.0.1") as client:
            assert (await client.get("/a.txt")).status_code == 404
            assert (await client.request("PROPFIND", "/secretx/")).status_code == 404
            assert (await client.get("/secret/a.txt")).content == b"one"
            listing = await client.request("PROPFIND", "/secret", headers={"Depth": "1"})
            assert "<D:href>/secret/</D:href>" in listing.text and "<D:href>/secret/a.txt</D:href>" in listing.text
            moved = await client.request("MOVE", "/secret/a.txt", headers={"Destination": "http://127.0.0.1/secret/b.txt"})
            assert moved.status_code == 201 and await portal.names() == ["b.txt"]


# Mounting

@sync
async def test_local_server_leaves_the_portal_alone(tmp_path, world):
    """The second web server must not take over Ctrl+C or the portal's own log."""
    async with Portal(tmp_path, world) as portal:
        await portal.login()
        access, handler = logging.getLogger("uvicorn.access"), logging.NullHandler()
        access.addHandler(handler)
        before = (signal.getsignal(signal.SIGINT), logging.getLogger("uvicorn.error").level)
        mounter = mounting.DriveMounter(portal.service, tmp_path / "cache")
        try:
            port = await mounter._start_webdav("Files", TOKEN)
            assert (signal.getsignal(signal.SIGINT), logging.getLogger("uvicorn.error").level) == before
            assert handler in access.handlers
            async with httpx.AsyncClient() as client:
                answer = await client.request("PROPFIND", f"http://127.0.0.1:{port}/",
                                              headers={"Authorization": f"Bearer {TOKEN}"})
                assert answer.status_code == 207
        finally:
            await mounter._stop_webdav()
            access.removeHandler(handler)


class FakeProcess:
    pid = 0

    def __init__(self, args, **more):
        self.args, self.more, self.code = args, more, None
        FakeProcess.last = self

    def poll(self):
        return self.code

    def terminate(self):
        self.code = 1

    def wait(self, timeout=None):
        return self.code


@pytest.mark.skipif(os.name != "nt", reason="drive letters exist only on Windows")
@sync
async def test_mount_process(tmp_path, world, monkeypatch):
    used = set()
    monkeypatch.setattr(mounting, "_drive_in_use", lambda letter: letter in used)
    monkeypatch.setattr(mounting, "find_rclone", lambda *_: "rclone")
    monkeypatch.setattr(mounting, "winfsp_installed", lambda: True)

    def start(args, **more):
        used.add("T")
        return FakeProcess(args, **more)
    monkeypatch.setattr(mounting.subprocess, "Popen", start)
    async with Portal(tmp_path, world) as portal:
        await portal.login()
        mounter = mounting.DriveMounter(portal.service, tmp_path / "cache")
        with pytest.raises(DriveError) as error:
            await mounter.mount(cache_dir="not a full path")
        assert error.value.code == "bad_cache_dir"
        assert (await mounter.mount(label="-x & calc"))["mounted"]
        process, server = FakeProcess.last, mounter._server
        # Other programs can read a command line, and a full pipe would freeze rclone
        assert not any("bearer" in part for part in process.args)
        assert mounting.subprocess.PIPE not in (process.more["stderr"], process.more["stdout"])
        assert not process.more.get("shell")
        # rclone stopped by itself: the old local server must go too
        process.code = 1
        used.clear()
        assert not mounter.status()["mounted"]
        assert (await mounter.mount())["mounted"] and server.should_exit
        # Closing the portal must not leave a dead drive letter behind
        process = FakeProcess.last
        await portal.service.shutdown()
        assert process.code is not None and mounter._server is None


# Losing data while computers disagree

@sync
async def test_change_during_automatic_reload_is_kept(tmp_path, world):
    async with Portal(tmp_path / "one", world) as one:
        await one.login()
        async with await share(world, tmp_path, one) as two:
            await two.call("POST", "/folders", {"name": "from two"})
            await two.call("POST", "/sync")
            real = one.service._read_backup

            async def slow(*args, **kwargs):
                found = await real(*args, **kwargs)
                await one.call("POST", "/folders", {"name": "from one"})
                return found
            one.service._read_backup = slow
            await one.service._opened()
            assert "from one" in await one.names()
            assert (await one.call("GET", "/status"))["sync"]["state"] == "conflict"


@sync
async def test_deleting_in_a_conflict_keeps_the_other_version_whole(tmp_path, world):
    async with Portal(tmp_path / "one", world) as one:
        await one.login()
        item = await one.put("shared.txt", b"shared")
        async with await share(world, tmp_path, one) as two:
            await two.call("POST", "/folders", {"name": "from two"})
            await two.call("POST", "/sync")
            await one.call("POST", "/folders", {"name": "from one"})
            await conflict(one)
            await one.call("POST", "/delete", {"ids": [item["id"]]})
            await one.service._opened()
            await one.call("POST", "/sync", {"resolve": "remote"})
            shared = next(i for i in (await one.call("GET", "/nodes"))["items"] if i["name"] == "shared.txt")
            assert (await one.get(shared)).content == b"shared"


@sync
async def test_merge_keeps_deletions_and_renames(tmp_path, world):
    async with Portal(tmp_path / "one", world) as one:
        await one.login()
        items = {name: await one.put(name, name.encode()) for name in ("gone1", "gone2", "old", "same")}
        async with await share(world, tmp_path, one) as two:
            await two.call("POST", "/delete", {"ids": [items["gone2"]["id"]]})
            await two.call("PATCH", f"/nodes/{items['old']['id']}", {"name": "new"})
            await two.call("POST", "/sync")
            await one.call("POST", "/delete", {"ids": [items["gone1"]["id"]]})
            await one.put("mine", b"mine")
            state = await one.call("POST", "/sync", {"resolve": "merge"})
            assert state["sync"]["state"] == "saved"
            assert sorted(await one.names()) == ["mine", "new", "same"]
            # The other computer has nothing new, so it simply takes the merged list
            await two.call("POST", "/sync", {"resolve": "merge"})
            assert sorted(await two.names()) == ["mine", "new", "same"]


@sync
async def test_merge_does_not_overwrite_a_third_computer(tmp_path, world):
    async with Portal(tmp_path / "one", world) as one:
        await one.login()
        async with await share(world, tmp_path, one) as two:
            await two.call("POST", "/folders", {"name": "from two"})
            await two.call("POST", "/sync")
            await one.call("POST", "/folders", {"name": "from one"})
            real = one.service._read_backup

            async def slow(*args, **kwargs):
                found = await real(*args, **kwargs)
                await two.call("POST", "/folders", {"name": "late"})
                await two.call("POST", "/sync")
                return found
            one.service._read_backup = slow
            assert (await one.call("POST", "/sync", {"resolve": "merge"}))["sync"]["state"] == "conflict"
            one.service._read_backup = real
            await one.call("POST", "/sync", {"resolve": "merge"})
            assert sorted(await one.names()) == ["from one", "from two", "late"]


@sync
async def test_merge_and_encryption(tmp_path, world):
    async with Portal(tmp_path / "one", world) as one:
        await one.login()
        async with await share(world, tmp_path, one) as two:
            # Only the other computer turned encryption on
            await two.call("POST", "/encryption/enable", {"password": VAULT_PASSWORD})
            await two.put("secret", b"secret")
            await two.call("POST", "/sync")
            await one.put("open", b"open")
            await conflict(one)
            assert (await one.call("POST", "/sync", {"resolve": "merge"}, 423))["code"] == "locked"
            state = await one.call("POST", "/sync", {"resolve": "merge", "password": VAULT_PASSWORD})
            assert state["encryption"]["has_vault"] and state["encryption"]["unlocked"]
            # The other one changes the password: the new one must win
            await two.call("POST", "/sync", {"resolve": "merge"})
            await two.call("POST", "/encryption/password", {"current": VAULT_PASSWORD, "new": "another password"})
            await one.put("more", b"more")
            await one.call("POST", "/sync", {"resolve": "merge"})
            async with Portal(tmp_path / "three", world) as three:
                await three.login(drive=None)
                body = {"id": one.channel, "password": "another password"}
                assert (await three.call("POST", "/channels/select", body))["stats"]["files"] == 3
                for item in (await three.call("GET", "/nodes"))["items"]:
                    assert (await three.get(item)).content.decode() == item["name"]


@sync
async def test_merge_refuses_two_different_keys(tmp_path, world):
    async with Portal(tmp_path / "one", world) as one:
        await one.login()
        async with await share(world, tmp_path, one) as two:
            await two.call("POST", "/encryption/enable", {"password": VAULT_PASSWORD})
            await one.call("POST", "/encryption/enable", {"password": "a separate password"})
            before = world.backups(one.channel)
            for extra in ({}, {"password": VAULT_PASSWORD}):
                answer = await one.call("POST", "/sync", {"resolve": "merge", **extra}, 409)
                assert answer["code"] == "different_keys"
            assert world.backups(one.channel) == before


def test_merge_of_crossed_moves_and_long_names(tmp_path):
    def node(key, parent, name, kind="folder"):
        return {"id": key, "parent_id": parent, "name": name, "kind": kind, "size": 0, "mime": None, "parts": [],
                "iv": None, "created_at": "2026-01-01T00:00:00+00:00", "modified_at": "2026-01-01T00:00:00+00:00"}
    base = [node("a", "root", "a"), node("b", "root", "b")]
    local = [node("a", "b", "a"), node("b", "root", "b"), node("l", "root", "n" * 255, "file")]
    remote = [node("a", "root", "a"), node("b", "a", "b"), node("r", "root", "n" * 255, "file")]
    merged, _ = sync_utils.three_way_merge(local, remote, sync_utils.fingerprints(base))
    store = IndexStore(tmp_path / "index.db")
    store.import_nodes(merged, 1)  # refuses a loop or a name that is too long
    assert store.stats() == {"files": 2, "folders": 2, "bytes": 0}
    store.close()


@sync
async def test_switching_is_saved_in_one_step(tmp_path, world):
    """Stopping between "new list" and "new channel" would later save the wrong list into the old channel."""
    async with Portal(tmp_path / "one", world) as one:
        await one.login("First")
        await one.call("POST", "/folders", {"name": "x"})
        first = one.channel
        await one.call("POST", "/channels", {"title": "Second"})
        await one.call("POST", "/folders", {"name": "y"})
        store, seen = one.service._index, []
        real = store.import_nodes

        def spy(*args):
            real(*args)
            seen.append(([node["name"] for node in store.children("root")], (store.meta_get("channel") or {}).get("id")))
        store.import_nodes = spy
        await one.call("POST", "/channels/select", {"id": first})
        await one.call("POST", "/channels/leave", {})
        assert seen == [(["x"], first), ([], None)]


# Leftovers in Telegram

@sync
async def test_parts_of_an_upload_cut_off_by_a_crash_are_removed(tmp_path, world):
    async with Portal(tmp_path, world) as portal:
        await portal.login()
        await portal.call("PUT", "/settings", {"part_size_mb": 1})

        async def stuck():
            yield bytes(MB + 10)
            await asyncio.sleep(100)
        task = asyncio.create_task(portal.service.upload(stuck(), "root", "x", 3 * MB, "error"))
        for _ in range(300):
            if portal.service._meta.get("unfinished"):
                break
            await asyncio.sleep(0.01)
        channel = portal.channel
        assert portal.service._meta["unfinished"] == list(world.files(channel))
        task.cancel()
        await asyncio.gather(task, return_exceptions=True)
        assert portal.service._meta["unfinished"] == []
        # The same state again, as if the computer had lost power
        lost = world.next_id()
        world.channels[channel]["messages"][lost] = {"data": b"x", "name": "x", "mime": "x", "caption": None, "pinned": False}
        await portal.service._put(unfinished=[lost])
    async with Portal(tmp_path, world) as portal:
        await portal.until(lambda state: state["phase"] == "ready" and not world.files(channel))


@sync
async def test_import_that_cannot_make_its_folder_leaves_nothing(tmp_path, world):
    world.chats["-5"] = {"title": "Family", "kind": "group", "files": []}
    for number in range(3):
        world.add_chat_file("-5", f"{number}.jpg", b"one", "image/jpeg")
    async with Portal(tmp_path, world) as portal:
        await portal.login()
        await portal.put("Photos", b"a file, not a folder")
        await portal.call("POST", "/import", {"chat_id": "-5", "limit": 50, "sort_categories": True})
        state = await portal.until(lambda state: state["import"]["state"] != "running")
        assert state["import"]["state"] == "error"
        assert len(world.files(portal.channel)) == 1


@sync
async def test_importing_twice_adds_nothing(tmp_path, world):
    world.chats["-5"] = {"title": "Family", "kind": "group", "files": []}
    for number in range(3):
        world.add_chat_file("-5", f"{number}.jpg", b"one", "image/jpeg")

    async def run(portal):
        await portal.call("POST", "/import", {"chat_id": "-5", "limit": 50})
        return (await portal.until(lambda state: state["import"]["state"] != "running"))["import"]
    async with Portal(tmp_path / "one", world) as one:
        await one.login()
        assert (await run(one))["done"] == 3
        item = (await one.call("GET", "/nodes"))["items"][0]
        await one.call("PATCH", f"/nodes/{item['id']}", {"name": "renamed.jpg"})
        state = await run(one)
        assert (state["done"], state["duplicates"]) == (0, 3) and "already" in state["message"]
        assert len(world.files(one.channel)) == 3
        # The note travels with the saved list, and a deleted file can be imported again
        async with await share(world, tmp_path, one) as two:
            await two.call("POST", "/delete", {"ids": [item["id"]]})
            state = await run(two)
            assert (state["done"], state["duplicates"]) == (1, 2)


def test_old_index_gets_the_new_column(tmp_path):
    import sqlite3
    path = tmp_path / "index.db"
    store = IndexStore(path)
    store.create_folder("root", "kept")
    store.close()
    with sqlite3.connect(path) as db:
        db.execute("ALTER TABLE nodes DROP COLUMN source")
    db.close()
    store = IndexStore(path)
    node, _ = store.add_file("root", "a", 1, None, [{"msg_id": 1, "size": 1}], source="1:2")
    assert node["source"] == "1:2" and [item["name"] for item in store.children("root")] == ["kept", "a"]
    store.close()


# Settings and cache

def test_cache_never_deletes_foreign_files(tmp_path):
    mine = tmp_path / "firmware.bin"
    mine.write_bytes(b"x" * 100)
    cache = PreviewCache(tmp_path, limit_mb=1)
    cache.put("a", b"hello")
    assert cache.stats()["files"] == 1
    cache.clear()
    assert mine.exists()
    cache.configure(limit_mb=0)
    assert mine.exists()


@sync
async def test_bad_cache_folder_is_refused(tmp_path, world):
    (tmp_path / "file").write_bytes(b"x")
    async with Portal(tmp_path / "one", world) as portal:
        await portal.login()
        for bad in ("a\u0000b", "relative/path", str(tmp_path / "file")):
            assert (await portal.call("PUT", "/settings", {"cache_dir": bad}, 422))["code"] == "bad_cache_dir"
        assert (await portal.call("GET", "/status"))["settings"]["cache_dir"] == ""
        await portal.call("PUT", "/settings", {"cache_dir": str(tmp_path / "new")})


@sync
async def test_small_plain_files_come_from_the_cache(tmp_path, world):
    async with Portal(tmp_path, world) as portal:
        await portal.login()
        data = os.urandom(300_000)
        item = await portal.put("a.png", data)
        assert (await portal.get(item)).content == data
        stats = (await portal.call("GET", "/status"))["preview_cache"]
        assert stats["files"] == 1 and stats["bytes"] == len(data)
        kept = dict(world.channels[portal.channel]["messages"])
        world.channels[portal.channel]["messages"].clear()
        assert (await portal.get(item)).content == data
        assert (await portal.get(item, {"Range": "bytes=5-9"})).content == data[5:10]
        world.channels[portal.channel]["messages"].update(kept)
        await portal.call("POST", "/encryption/enable", {"password": VAULT_PASSWORD})
        assert (await portal.get(await portal.put("b.png", data))).content == data
        await portal.call("POST", "/delete", {"ids": [item["id"]]})
        # Secret and deleted files do not stay readable on disk
        assert (await portal.call("GET", "/status"))["preview_cache"]["files"] == 0


@sync
async def test_new_schedule_starts_at_once(tmp_path, world, monkeypatch):
    monkeypatch.setitem(drive_service.SYNC_INTERVALS, "5m", 0.02)
    async with Portal(tmp_path, world) as portal:
        await portal.login()
        await portal.call("PUT", "/settings", {"sync_schedule": "24h"})
        await asyncio.sleep(0.05)
        await portal.call("PUT", "/settings", {"sync_schedule": "5m"})
        await portal.call("POST", "/folders", {"name": "x"})
        await portal.until(lambda state: state["sync"]["state"] == "saved")


# Requests

@sync
async def test_unexpected_problem_has_a_plain_answer(tmp_path, world):
    async with Portal(tmp_path, world) as portal:
        await portal.login()

        async def broken(*_):
            raise OSError(28, "No space left", "C:/private/path")
        portal.service.create_folder = broken
        answer = await portal.call("POST", "/folders", {"name": "x"}, 500)
        assert answer["code"] == "internal" and "private" not in answer["detail"]


@sync
async def test_etag(tmp_path, world):
    async with Portal(tmp_path, world) as portal:
        await portal.login()
        item = await portal.put("a.txt", b"hello")
        tag = (await portal.get(item)).headers["etag"]
        assert (await portal.get(item, {"If-None-Match": tag})).status_code == 304
        assert (await portal.get(item, {"Range": "bytes=1-2", "If-Range": tag})).content == b"el"
        assert (await portal.get(item, {"Range": "bytes=1-2", "If-Range": '"other"'})).content == b"hello"


@sync
async def test_renaming_updates_the_kind(tmp_path, world):
    async with Portal(tmp_path, world) as portal:
        await portal.login()
        item = await portal.put("download.tmp", b"x")
        assert item["preview"] is None
        item = await portal.call("PATCH", f"/nodes/{item['id']}", {"name": "a.pdf"})
        assert item["preview"] == "pdf"
        assert (await portal.call("PATCH", f"/nodes/{item['id']}", {"name": "a"}))["preview"] == "pdf"


@sync
async def test_zip(tmp_path, world):
    async with Portal(tmp_path, world) as portal:
        await portal.login()
        folder = await portal.call("POST", "/folders", {"name": "Holiday ✈"})
        await portal.call("POST", "/folders", {"name": "empty", "parent_id": folder["id"]})
        sub = await portal.call("POST", "/folders", {"name": "sub", "parent_id": folder["id"]})
        big = os.urandom(MB + 7)
        await portal.put("a.bin", big, parent_id=sub["id"])
        await portal.put("none.txt", b"", parent_id=sub["id"])
        await portal.call("POST", "/encryption/enable", {"password": VAULT_PASSWORD})
        await portal.put("数.txt", b"sealed", parent_id=folder["id"])
        single = await portal.put("a.txt", b"single")
        answer = await portal.http.get("/zip", params={"ids": [folder["id"], single["id"]]})
        assert answer.status_code == 200 and answer.headers["content-type"] == "application/zip"
        with zipfile.ZipFile(io.BytesIO(answer.content)) as packed:
            assert packed.testzip() is None
            assert {name: packed.read(name) for name in packed.namelist()} == {
                "Holiday ✈/": b"", "Holiday ✈/empty/": b"", "Holiday ✈/sub/": b"", "Holiday ✈/sub/a.bin": big,
                "Holiday ✈/sub/none.txt": b"", "Holiday ✈/数.txt": b"sealed", "a.txt": b"single"}
        # One file that is gone from Telegram must not spoil the rest
        messages = world.channels[portal.channel]["messages"]
        messages.pop(next(key for key, item in messages.items() if item["name"] == "a.bin"))
        portal.service._preview_cache.clear()
        answer = await portal.http.get("/zip", params={"ids": folder["id"]})
        with zipfile.ZipFile(io.BytesIO(answer.content)) as packed:
            assert "Holiday ✈/sub/a.bin" in packed.read("Missing files.txt").decode()
        assert "Holiday" in answer.headers["content-disposition"]
        await portal.call("POST", "/encryption/lock")
        for ids, status in ((folder["id"], 423), ("nope", 404)):
            assert (await portal.http.get("/zip", params={"ids": ids})).status_code == status


# Telegram asking to wait, or the connection dropping

class FlakyClient(StubClient):
    """Fails some requests the way Telegram does; None in `failures` lets one through."""

    def __init__(self, data=b"", failures=()):
        super().__init__(data)
        self.failures, self.parts = list(failures), {}

    def _fail(self):
        problem = self.failures.pop(0) if self.failures else None
        if problem:
            raise problem

    async def __call__(self, request):
        self._fail()
        self.parts[request.file_part] = request.bytes
        return True

    async def send_file(self, peer, handle, **kwargs):
        self._fail()
        self.received = b"".join(self.parts[key] for key in sorted(self.parts))
        return await super().send_file(peer, handle, **kwargs)

    def iter_download(self, message, *, offset, request_size):
        chunks, client = super().iter_download(message, offset=offset, request_size=request_size), self

        class Walk:
            def __aiter__(self):
                return self

            async def __anext__(self):
                client._fail()
                return await chunks.__anext__()

            async def close(self):
                await chunks.close()
        return Walk()


@sync
async def test_transfers_wait_when_telegram_asks(monkeypatch):
    from telethon import errors
    waits = []

    async def quick(seconds):
        waits.append(seconds)
    monkeypatch.setattr(gw, "_pause", quick, raising=False)
    data = os.urandom(gw.BLOCK * 3 + 9)
    client = FlakyClient(failures=[None, errors.FloodWaitError(None, 33), ConnectionError(), None, None, None,
                                   errors.FloodWaitError(None, 12)])
    reader = gw.StreamReader(chunks_of(data)).start_part(len(data))
    assert await stub_gateway(client).upload(CHANNEL, reader, len(data), "a", "b/c") == 9
    assert client.received == data and 34 in waits and 13 in waits
    client = FlakyClient(data, [None, ConnectionError(), None, errors.FloodWaitError(None, 5)])
    got = b"".join([chunk async for chunk in stub_gateway(client).read(CHANNEL, 7, 3, len(data) - 3)])
    assert got == data[3:]
    # Not for ever, and never for a very long wait
    for failures, code in (([errors.FloodWaitError(None, 90_000)], "flood"), ([ConnectionError()] * 50, "offline")):
        with pytest.raises(DriveError) as error:
            [chunk async for chunk in stub_gateway(FlakyClient(data, failures)).read(CHANNEL, 7, 0, 9)]
        assert error.value.code == code


@sync
async def test_reconnecting_respects_the_wait(tmp_path, world, monkeypatch):
    monkeypatch.setattr("features.drive.service.RECONNECT_DELAYS", (0.01,))
    async with Portal(tmp_path, world) as portal:
        await portal.login()
    tries = []

    class Busy(FakeTelegram):
        def __call__(self, *args):
            tries.append(1)
            error = DriveError("Telegram asks to wait 60 seconds before trying again.", 429, "flood")
            error.retry_after = 60
            raise error
    async with Portal(tmp_path, Busy()) as portal:
        await portal.until(lambda state: state["phase"] == "offline")
        await asyncio.sleep(0.15)
        assert len(tries) == 1
