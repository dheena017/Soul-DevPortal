"""Media Vault: reading names, the library, playing, and Telegram downloads with a stand-in for Telegram."""

import asyncio
import shutil
import subprocess
import time

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from features.drive.index_store import DriveError
from features.media import router as media_router
from features.media.library import Library, MediaError, describe_name
from features.media.telegram import BLOCK, TelegramDownloads, safe_part


@pytest.fixture
def library(tmp_path):
    root = tmp_path / "vault"
    for name, size in {"Show/12_My Show S02 EP05 720p (Tamil).mkv": 30, "Show/My.Show.S02E04.mkv": 20, "Films/Big.Film.2019.1080p.WEB-DL.mp4": 9,
                       "song.mp3": 5, "pic.jpg": 4, "book.pdf": 3, "notes.txt": 2, "page.svg": 2, "run.exe": 9, "half.mp4.part": 9}.items():
        path = root / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(bytes(range(65, 65 + size)))
    return Library(tmp_path / "data", [], root)


def by_name(library, part, **query):
    return next(i for i in library.list(limit=200, **query)["items"] if part in i["name"])


@pytest.mark.parametrize("name, expected", [
    ("667_Naruto Shippuden S18 EP390 720p (Tamil).mkv", ("series", "Naruto Shippuden", 18, 390)),
    ("Dark.3x07.mkv", ("series", "Dark", 3, 7)),
    ("One Piece Episode 12.mp4", ("series", "One Piece", 1, 12)),
])
def test_episodes_are_read_from_the_name(name, expected):
    found = describe_name(name, "video")
    assert (found["kind"], found["series"], found["season"], found["episode"]) == expected


def test_films_and_home_videos_are_told_apart():
    film = describe_name("Big.Film.2019.1080p.WEB-DL.x264.mp4", "video")
    assert (film["kind"], film["title"], film["year"], film["quality"]) == ("movie", "Big Film", 2019, "1080p")
    assert describe_name("2012.2009.720p.mkv", "video")["title"] == "2012"
    assert describe_name("VID_2024-05-01.mp4", "video")["kind"] == "video"
    assert describe_name("lecture one.mp4", "video")["kind"] == "video"


def test_listing_counts_filters_and_sorts(library):
    everything = library.list(limit=200)
    assert everything["counts"] == {"series": 2, "movie": 1, "video": 0, "music": 1, "image": 1, "book": 1, "document": 2, "archive": 0}
    assert everything["total"] == 8
    assert [i["episode"] for i in library.list(kind="series", sort="episode")["items"]] == [4, 5]
    assert library.list(text="show 720p")["total"] == 1 and library.list(collection="Films")["total"] == 1


def test_favourites_and_the_place_to_continue_are_kept(library):
    film = by_name(library, "Big.Film")
    library.save_state(film["id"], 600, 5000, True)
    assert library.list(only="continue")["items"][0]["position"] == 600
    assert library.list(only="favorites")["total"] == 1
    library.save_state(film["id"], 4990, 5000, None)
    assert library.list(only="continue")["total"] == 0 and library.list(only="favorites")["total"] == 1


def test_folders_can_be_added_and_bad_ones_are_refused(library, tmp_path):
    more = tmp_path / "more"
    more.mkdir()
    (more / "x.mp3").write_bytes(b"1")
    library.add_folder(str(more))
    assert library.list(kind="music")["total"] == 2
    library.remove_folder(str(more.resolve()))
    assert library.list(kind="music")["total"] == 1 and (more / "x.mp3").exists()
    for bad in ("relative", str(tmp_path / "none"), tmp_path.anchor, "\\\\server\\share"):
        with pytest.raises(MediaError):
            library.add_folder(bad)


def test_files_are_served_in_parts_and_risky_types_are_not(library, monkeypatch):
    monkeypatch.setattr(media_router, "library", library)
    app = FastAPI()
    app.include_router(media_router.router)
    client = TestClient(app)
    song, page, show = by_name(library, "song"), by_name(library, "page.svg"), by_name(library, "EP05")
    part = client.get(f"/media/items/{song['id']}/file", headers={"Range": "bytes=1-2"})
    assert (part.status_code, part.content, part.headers["content-type"]) == (206, b"BC", "audio/mpeg")
    assert client.get(f"/media/items/{page['id']}/file").status_code == 415
    assert client.get(f"/media/items/{page['id']}/text").json() == {"text": "AB", "cut": False}
    assert client.get(f"/media/items/{show['id']}/file").status_code == 415
    assert client.get("/media/items/../../secret/file").status_code == 404
    assert client.get("/media/items/nope/file").status_code == 404
    assert client.get("/media/telegram/chats").json()["code"] == "not_signed_in"


@pytest.mark.skipif(not shutil.which("ffmpeg"), reason="needs FFmpeg")
def test_an_mkv_gets_a_picture_and_a_copy_the_browser_plays(tmp_path):
    root = tmp_path / "vault"
    root.mkdir()
    subprocess.run(["ffmpeg", "-v", "error", "-f", "lavfi", "-i", "testsrc=d=1:s=64x48:r=5", "-c:v", "mpeg4", str(root / "clip.mkv")], check=True)
    library = Library(tmp_path / "data", [], root)
    item = library.list()["items"][0]
    assert library.thumbnail(item["id"]).read_bytes()[:2] == b"\xff\xd8"
    end = time.time() + 60
    while (reply := library.prepare(item["id"]))["state"] == "working" and time.time() < end:
        time.sleep(0.05)
    assert reply["state"] == "ready"
    path, kind = library.stream(item["id"])
    assert kind == "video/mp4" and b"ftyp" in path.read_bytes()[:16]


# Telegram

DATA = bytes(i % 251 for i in range(BLOCK * 2 + 100))


class FakeTelegram:
    def __init__(self, fail_after=None):
        self.fail_after, self.starts = fail_after, []

    async def chat_file(self, chat_id, msg_id, start):
        self.starts.append(start)
        for count, at in enumerate(range(start, len(DATA), BLOCK)):
            if self.fail_after is not None and count >= self.fail_after:
                raise DriveError("Telegram cannot be reached.", 503, "offline")
            yield DATA[at:at + BLOCK]


def run(library, telegram, files):
    async def go():
        async def connect():
            return telegram
        downloads = TelegramDownloads(library, connect)
        await downloads.add("-1001", "My: Chat/..", files)
        await downloads.finished()
        return downloads.jobs()
    return asyncio.run(go())


def test_a_stopped_download_continues_and_lands_in_the_library(library):
    files = [{"id": 7, "name": "a/b?.mp3", "size": len(DATA)}]
    broken = FakeTelegram(fail_after=1)
    assert run(library, broken, files)[0]["state"] == "failed"
    assert library.list(kind="music")["total"] == 1
    working = FakeTelegram()
    assert run(library, working, files)[0]["state"] == "done"
    assert working.starts == [BLOCK]
    saved = library.download_folder / "My Chat" / "7_a b.mp3"
    assert saved.read_bytes() == DATA and library.list(kind="music")["total"] == 2
    assert run(library, FakeTelegram(), files)[0]["message"] == "Already in the library."


def test_a_wrong_size_is_not_saved_as_finished(library):
    assert run(library, FakeTelegram(), [{"id": 8, "name": "x.mp3", "size": 5_000_000}])[0]["state"] == "failed"
    assert not (library.download_folder / "My Chat" / "8_x.mp3").exists()


def test_names_cannot_leave_the_folder():
    assert safe_part("../../evil.exe", "f") == "evil.exe"
    assert safe_part("..", "f") == "f" and safe_part("CON.txt", "f") == "f"
    assert len(safe_part("x" * 400 + ".mp4", "f")) == 124


# Chats, filters and the queue, against an in-memory Telegram

@pytest.fixture
def world():
    from drive_fakes import FakeTelegram
    world = FakeTelegram()
    world.sessions.add("s")
    world.chats["-5"] = {"title": "Lessons", "kind": "channel", "files": [], "photo": b"face"}
    world.add_chat_file("-5", "one.mp4", DATA, "video/mp4", text="Lesson one https://example.com", thumb=b"small")
    world.add_chat_file("-5", "note", b"", text="only words")
    world.add_chat_file("-5", "secret.mp4", DATA, "video/mp4", protected=True)
    world.add_chat_file("-5", "two.mp4", DATA[:900], "video/mp4")
    world.add_chat_file("-5", "page.html", b"<script>1</script>", "text/html")
    return world


def telegram(library, world, store=None):
    async def connect():
        return world(1, "", "s")
    return TelegramDownloads(library, connect, store)


def test_a_chat_is_read_in_pages_and_everything_that_matches_is_saved(library, world):
    async def go():
        downloads = telegram(library, world)
        first = await downloads.messages("-5", {}, 0, 2)
        assert [i["file"]["name"] for i in first["items"]] == ["page.html", "two.mp4"] and first["next"]
        rest = await downloads.messages("-5", {}, first["next"], 9)
        assert len(rest["items"]) == 3 and rest["next"] == 0
        assert len((await downloads.messages("-5", {"kind": "link"}))["items"]) == 1
        reply = await downloads.add_all("-5", {"kind": "video"})
        assert reply == {"added": 2, "protected": 1, "more": False}
        await downloads.finished()
        assert {j["state"] for j in downloads.jobs()} == {"done"}
        again = await downloads.messages("-5", {"kind": "video"})
        assert [i["file"]["state"] for i in again["items"]] == ["saved", "", "saved"]
        assert (await downloads.add_all("-5", {"kind": "video"}))["added"] == 0
        entry = await downloads.saved("-5", again["items"][0]["id"])
        assert entry["name"].endswith("_two.mp4") and library.path(entry["id"]).read_bytes() == DATA[:900]
        with pytest.raises(MediaError):
            await downloads.saved("-5", first["items"][0]["id"])
        with pytest.raises(DriveError):
            await downloads.messages("-9", {})
    asyncio.run(go())


def test_the_queue_pauses_resumes_and_is_still_there_after_a_restart(library, world, tmp_path):
    store = tmp_path / "queue.json"

    async def go():
        world.delay = 0.02
        downloads = telegram(library, world, store)
        file = (await downloads.messages("-5", {"q": "one.mp4"}))["items"][0]
        await downloads.add("-5", "Lessons", [{"id": file["id"], **file["file"]}])
        assert await downloads.add("-5", "Lessons", [{"id": file["id"], **file["file"]}]) == 0
        await asyncio.sleep(0.03)
        downloads.change("pause")
        downloads.change("resume")  # at once, while the first try still has the file open
        downloads.change("pause")
        await downloads.finished()
        assert downloads.jobs()[0]["state"] == "paused"
        downloads.set_workers(4)
        later = telegram(library, world, store)
        assert later.queue()["workers"] == 4 and later.jobs()[0]["state"] == "paused"
        later.change("resume", later.jobs()[0]["id"])
        await later.finished()
        assert later.jobs()[0]["state"] == "done"
        assert next(library.download_folder.glob("Lessons/*_one.mp4")).read_bytes() == DATA
        later.change("remove")
        assert later.jobs() == [] and next(library.download_folder.glob("Lessons/*_one.mp4")).is_file()
    asyncio.run(go())


def test_telegram_asking_to_wait_does_not_lose_a_download(library, world, monkeypatch):
    from drive_fakes import FakeGateway
    real, asked = FakeGateway.chat_file, []

    async def busy(self, *args):
        if not asked:
            asked.append(1)
            error = DriveError("Telegram asks to wait 0 seconds.", 429, "flood")
            error.retry_after = 0
            raise error
        async for chunk in real(self, *args):
            yield chunk
    monkeypatch.setattr(FakeGateway, "chat_file", busy)

    async def go():
        downloads = telegram(library, world)
        await downloads.add_all("-5", {"q": "one.mp4"})
        await downloads.finished()
        assert downloads.jobs()[0]["state"] == "done"
    asyncio.run(go())


def test_a_file_can_be_looked_at_without_saving_it(library, world, monkeypatch):
    monkeypatch.setattr(media_router, "downloads", telegram(library, world))
    app = FastAPI()
    app.include_router(media_router.router)
    client, base = TestClient(app), "/media/telegram/chats/-5"
    ids = {i["name"]: i["id"] for i in world.chats["-5"]["files"]}
    part = client.get(f"{base}/files/{ids['one.mp4']}/content", headers={"Range": f"bytes={BLOCK - 3}-{BLOCK + 4}"})
    assert part.status_code == 206 and part.content == DATA[BLOCK - 3:BLOCK + 5]
    assert client.get(f"{base}/files/{ids['one.mp4']}/content").content == DATA
    assert client.get(f"{base}/files/{ids['one.mp4']}/content", headers={"Range": "bytes=99999999-"}).status_code == 416
    assert client.get(f"{base}/files/{ids['secret.mp4']}/content").json()["code"] == "protected"
    assert client.get(f"{base}/files/{ids['page.html']}/content").status_code == 415
    assert client.get(f"{base}/photo").content == b"face"
    assert client.get(f"{base}/files/{ids['one.mp4']}/thumb").content == b"small"
    assert client.get(f"{base}/files/{ids['two.mp4']}/thumb").status_code == 404
    assert client.get(f"{base}/messages", params={"kind": "nope"}).status_code == 422
    assert client.get(f"{base}/messages", params={"after": "2026-99-99"}).status_code == 422
    assert client.get("/media/telegram/chats/x/messages").status_code == 422


def test_the_real_gateway_reads_telegram_messages():
    from datetime import datetime, timezone
    from telethon.tl import types
    from features.drive.gateway import TelegramGateway

    def message(number, media=None, text="", day=1):
        return types.Message(number, types.PeerUser(1), datetime(2026, 12, day, tzinfo=timezone.utc), text, media=media, noforwards=number == 3)
    document = types.Document(1, 1, b"", datetime.now(timezone.utc), "video/mp4", 5_000_000, 1,
                              [types.DocumentAttributeVideo(61.4, 10, 10), types.DocumentAttributeFilename("a.mp4")])
    video = types.MessageMediaDocument(document=document)

    class Client:
        def iter_messages(self, peer, limit, **options):
            self.options = options

            async def walk():
                for item in [message(4, video, "hi", 9), message(3, video, "", 8), message(2, None, "words", 7), message(1, None, "old", 1)][:limit]:
                    yield item
            return walk()
    gateway = TelegramGateway.__new__(TelegramGateway)
    gateway.client, gateway._chats = Client(), {"5": "peer"}

    async def go():
        reply = await gateway.page("5", "video", "", 0, datetime(2026, 12, 5, tzinfo=timezone.utc), None, 0, 10)
        assert [i["id"] for i in reply["items"]] == [4, 3, 2] and reply["next"] == 0
        assert reply["items"][0]["file"] == {"name": "a.mp4", "size": 5_000_000, "kind": "video", "mime": "video/mp4", "seconds": 61}
        assert reply["items"][1]["protected"] and isinstance(gateway.client.options["filter"], types.InputMessagesFilterVideo)
        assert (await gateway.page("5", "all", "", 0, None, None, 0, 2))["next"] == 3
        assert [i["id"] for i in (await gateway.page("5", "all", "", 0, None, None, 1_000_000, 10))["items"]] == [4, 3]
    asyncio.run(go())


# Odd folders and files

@pytest.fixture
def client(library, monkeypatch):
    monkeypatch.setattr(media_router, "library", library)
    app = FastAPI()
    app.include_router(media_router.router)
    return TestClient(app, raise_server_exceptions=False)


def test_a_name_with_broken_unicode_does_not_break_the_list(library, client):
    try:
        (library.download_folder / "bad\ud800.mp3").write_bytes(b"123")
    except (OSError, UnicodeError):
        pytest.skip("this disk does not take such names")
    (library.download_folder / "தமிழ் 音楽 🎵.mp3").write_bytes(b"123")
    reply = client.get("/media/items", params={"kind": "music"})
    assert reply.status_code == 200 and reply.json()["total"] == 3
    assert all(client.get(f"/media/items/{i['id']}/file").status_code == 200 for i in reply.json()["items"])


def test_a_removed_folder_is_no_longer_served(library, client, tmp_path):
    more = tmp_path / "more"
    more.mkdir()
    (more / "private.mp3").write_bytes(b"1")
    library.add_folder(str(more))
    item = by_name(library, "private")
    library.remove_folder(str(more.resolve()))
    assert client.get(f"/media/items/{item['id']}/file").status_code == 404


def test_an_unplugged_folder_is_marked_and_comes_back(library, tmp_path):
    more, away = tmp_path / "usb", tmp_path / "away"
    more.mkdir()
    (more / "x.mp3").write_bytes(b"1")
    library.add_folder(str(more))
    more.rename(away)
    reply = library.list(refresh=True, kind="music")
    assert reply["total"] == 1 and [f["missing"] for f in reply["folders"]] == [False, True]
    away.rename(more)
    assert library.list(refresh=True, kind="music")["total"] == 2


def test_the_same_folder_cannot_be_added_twice(library, tmp_path):
    more = tmp_path / "more"
    more.mkdir()
    library.add_folder(str(more))
    for again in (more, library.download_folder):
        with pytest.raises(MediaError) as error:
            library.add_folder(str(again))
        assert error.value.status == 409


def test_a_folder_link_that_points_back_is_not_followed(library):
    import os
    if os.name != "nt":
        pytest.skip("junctions are a Windows thing")
    link = library.download_folder / "Films" / "loop"
    subprocess.run(["cmd", "/c", "mklink", "/J", str(link), str(library.download_folder)], check=True, capture_output=True)
    try:
        assert library.list(refresh=True)["total"] == 8
    finally:
        os.rmdir(link)


def test_a_huge_folder_stops_the_search(library, monkeypatch):
    monkeypatch.setattr("features.media.library.MAX_FILES", 3)
    seen = []
    real = Library._id
    monkeypatch.setattr(Library, "_id", staticmethod(lambda path: seen.append(path) or real(path)))
    reply = library.list(refresh=True)
    assert reply["total"] == 3 and reply["truncated"] and len(seen) <= 4


def test_a_file_that_arrives_during_a_search_is_found(library, monkeypatch):
    real = Library._scan

    def scan(self):
        real(self)
        self.forget_scan()  # as a finished download does
        (self.download_folder / "late.mp3").write_bytes(b"1")
    monkeypatch.setattr(Library, "_scan", scan)
    library.list()
    monkeypatch.setattr(Library, "_scan", real)
    assert library.list(kind="music")["total"] == 2
    real_folders = Library.folders

    def folders(self):
        found = real_folders(self)
        monkeypatch.setattr(Library, "folders", real_folders)
        (self.download_folder / "later.mp3").write_bytes(b"1")
        self.forget_scan()  # in the middle of the search
        return found
    monkeypatch.setattr(Library, "folders", folders)
    library.list(refresh=True)
    assert library._scanned == 0


def test_files_that_cannot_be_read_give_a_clear_answer(library, client, monkeypatch):
    from pathlib import Path
    real = Path.open

    def closed(self, *args, **more):
        if self.name in ("notes.txt", "song.mp3"):
            raise PermissionError(13, "Permission denied")
        return real(self, *args, **more)
    notes, song = by_name(library, "notes"), by_name(library, "song")
    monkeypatch.setattr(Path, "open", closed)
    for url in (f"/media/items/{notes['id']}/text", f"/media/items/{song['id']}/file"):
        reply = client.get(url)
        assert reply.status_code == 403 and "detail" in reply.json()


def test_a_file_without_a_program_gives_a_clear_answer(library, client, monkeypatch):
    import os
    if os.name != "nt":
        pytest.skip("Windows only")

    def nothing(_path):
        raise OSError(1155, "No application is associated")
    monkeypatch.setattr(os, "startfile", nothing)
    reply = client.post(f"/media/items/{by_name(library, 'book')['id']}/open", json={"where": "player"})
    assert reply.status_code == 409 and "Show in folder" in reply.json()["detail"]


def test_ranges_at_the_edges(library, client):
    url = f"/media/items/{by_name(library, 'song')['id']}/file"
    last = client.get(url, headers={"Range": "bytes=-2"})
    assert (last.status_code, last.content, last.headers["content-range"]) == (206, b"DE", "bytes 3-4/5")
    assert client.get(url, headers={"Range": "bytes=2-"}).content == b"CDE"
    assert client.get(url, headers={"Range": "bytes=9-"}).status_code == 416
    assert client.get(url).headers["accept-ranges"] == "bytes"


def test_text_is_read_in_its_own_encoding(library):
    folder = library.download_folder
    (folder / "wide.txt").write_bytes("தமிழ்".encode("utf-16"))
    (folder / "old.txt").write_bytes("café".encode("cp1252"))
    (folder / "long.txt").write_bytes(("a" + "é" * 150_000).encode())
    assert library.text(by_name(library, "wide", refresh=True)["id"])["text"] == "தமிழ்"
    assert library.text(by_name(library, "old")["id"])["text"] == "café"
    long = library.text(by_name(library, "long")["id"])
    assert long["cut"] and long["text"].endswith("é")


def test_names_are_sorted_as_people_count(library):
    for n in (10, 2, 1):
        (library.download_folder / f"Track {n}.mp3").write_bytes(b"1")
    names = [i["name"] for i in library.list(kind="music", sort="name", refresh=True)["items"]]
    assert names == ["song.mp3", "Track 1.mp3", "Track 2.mp3", "Track 10.mp3"]
    assert describe_name("Show.S01E01E02.mkv", "video")["episode"] == 1


def test_a_picture_that_cannot_be_made_is_not_tried_again(library, monkeypatch):
    runs = []
    monkeypatch.setattr("features.media.library.shutil.which", lambda _name: "ffmpeg")
    monkeypatch.setattr(Library, "_run", staticmethod(lambda command, timeout: runs.append(1) or (1, "")))
    film = by_name(library, "Big.Film")
    for _ in range(2):
        with pytest.raises(MediaError):
            library.thumbnail(film["id"])
    assert len(runs) == 3


def test_subtitles_beside_a_film_are_offered(library, client):
    folder = library.download_folder / "Films"
    (folder / "Big.Film.2019.1080p.WEB-DL.en.srt").write_text("1\n00:00:01,500 --> 00:00:02,000\nHello\n", encoding="utf-8")
    (folder / "Other.srt").write_text("x", encoding="utf-8")
    film = by_name(library, "Big.Film", kind="movie")
    assert client.get(f"/media/items/{film['id']}/subtitles").json() == {"items": ["en"]}
    reply = client.get(f"/media/items/{film['id']}/subtitles/0")
    assert reply.headers["content-type"].startswith("text/vtt") and reply.text.startswith("WEBVTT\n\n1\n00:00:01.500 --> 00:00:02.000")
    assert client.get(f"/media/items/{film['id']}/subtitles/7").status_code == 404


@pytest.mark.skipif(not shutil.which("ffmpeg"), reason="needs FFmpeg")
def test_preparing_a_video_can_be_stopped(tmp_path):
    root = tmp_path / "vault"
    root.mkdir()
    subprocess.run(["ffmpeg", "-v", "error", "-f", "lavfi", "-i", "testsrc=d=120:s=1280x720:r=30", "-c:v", "mpeg4", str(root / "clip.avi")], check=True)
    library = Library(tmp_path / "data", [], root)
    key = library.list()["items"][0]["id"]
    assert library.prepare(key)["state"] == "working"
    time.sleep(0.5)
    library.stop_preparing(key)
    end = time.time() + 20
    while library._jobs and time.time() < end:
        time.sleep(0.05)
    assert not library._jobs and not list((tmp_path / "data" / "media_cache" / "converted").glob("*"))


# The queue when things go wrong

def test_a_file_asked_again_while_its_first_try_is_stopping_is_whole(library, world):
    async def go():
        world.delay = 0.2
        downloads = telegram(library, world)
        file = (await downloads.messages("-5", {"q": "one.mp4"}))["items"][0]
        entry = [{"id": file["id"], **file["file"]}]
        await downloads.add("-5", "Lessons", entry)
        while not downloads.jobs()[0]["done"]:  # the first part is written; the file is open
            await asyncio.sleep(0.01)
        downloads.change("cancel")
        assert await downloads.add("-5", "Lessons", entry) == 1
        assert len(downloads._workers) and sum(j["state"] in ("waiting", "running") for j in downloads.jobs()) == 1
        await asyncio.sleep(0)
        assert downloads.jobs()[0]["state"] == "waiting"  # not two writers on one file
        await downloads.finished()
        assert downloads.jobs()[0]["state"] == "done"
        assert next(library.download_folder.glob("Lessons/*_one.mp4")).read_bytes() == DATA
    asyncio.run(go())


def test_a_full_disk_is_explained_and_nothing_is_started(library, monkeypatch):
    monkeypatch.setattr("features.media.telegram.shutil.disk_usage", lambda _path: shutil._ntuple_diskusage(10, 9, 1))
    fake = FakeTelegram()
    job = run(library, fake, [{"id": 7, "name": "a.mp3", "size": len(DATA)}])[0]
    assert job["state"] == "failed" and "space" in job["message"] and not fake.starts


def test_losing_the_connection_keeps_the_rest_of_the_queue(library):
    files = [{"id": n, "name": f"{n}.mp3", "size": len(DATA)} for n in range(1, 9)]
    jobs = run(library, FakeTelegram(fail_after=0), files)
    states = [j["state"] for j in jobs]
    assert states.count("failed") <= 2 and states.count("paused") >= 6


def test_a_different_file_with_the_same_name_is_never_replaced(library):
    folder = library.download_folder / "My Chat"
    folder.mkdir()
    (folder / "7_a.mp3").write_bytes(b"mine")
    job = run(library, FakeTelegram(), [{"id": 7, "name": "a.mp3", "size": len(DATA)}])[0]
    assert job["state"] == "failed" and (folder / "7_a.mp3").read_bytes() == b"mine"


def test_a_stopped_job_that_fails_stays_stopped_and_leaves_nothing_when_removed(library):
    class Slow(FakeTelegram):
        async def chat_file(self, chat_id, msg_id, start):
            yield DATA[:BLOCK]
            await asyncio.sleep(0.3)
            raise OSError(5, "gone")

    async def go():
        async def connect():
            return Slow()
        downloads = TelegramDownloads(library, connect)
        await downloads.add("-1", "C", [{"id": 1, "name": "a.mp3", "size": len(DATA)}])
        while not downloads.jobs()[0]["done"]:
            await asyncio.sleep(0.01)
        downloads.change("cancel")
        await downloads.finished()
        assert downloads.jobs()[0]["state"] == "cancelled"
        assert list((library.download_folder / "C").glob("*.part"))
        downloads.change("remove", 1)
        assert not list((library.download_folder / "C").glob("*.part"))
    asyncio.run(go())


def test_fewer_workers_never_leave_the_queue_standing_still(library, world):
    async def go():
        world.delay = 0.005
        downloads = telegram(library, world)
        downloads.set_workers(4)
        await downloads.add("-1", "C", [{"id": n, "name": "x.bin", "size": 9} for n in range(1, 13)])
        await asyncio.sleep(0)
        downloads.set_workers(1)
        await downloads.finished()
        assert not [j for j in downloads.jobs() if j["state"] == "waiting"]
    asyncio.run(go())


def test_a_saved_file_that_was_deleted_can_be_downloaded_again(library, world):
    async def go():
        downloads = telegram(library, world)
        await downloads.add_all("-5", {"q": "one.mp4"})
        await downloads.finished()
        next(library.download_folder.glob("Lessons/*_one.mp4")).unlink()
        assert (await downloads.messages("-5", {"q": "one.mp4"}))["items"][0]["file"]["state"] == "failed"
        assert downloads.jobs()[0]["state"] == "failed"
        downloads.change("resume")
        await downloads.finished()
        assert downloads.jobs()[0]["state"] == "done"
    asyncio.run(go())


def test_a_type_the_library_does_not_show_says_where_it_is(library, world):
    world.add_chat_file("-5", "tool.apk", DATA[:50])

    async def go():
        downloads = telegram(library, world)
        await downloads.add_all("-5", {"q": "tool.apk"})
        await downloads.finished()
        with pytest.raises(MediaError) as error:
            await downloads.saved("-5", downloads.jobs()[0]["msg_id"])
        assert error.value.status == 415 and "Lessons" in error.value.message
    asyncio.run(go())


def test_long_names_fit_in_a_windows_path(library, world):
    target = telegram(library, world)._target("c" * 90, 123456, "n" * 200 + ".mp4")
    assert len(str(target) + ".part") < 260 and target.suffix == ".mp4"


def test_an_empty_answer_from_telegram_is_not_a_crash(library, world, monkeypatch):
    from drive_fakes import FakeGateway

    async def nothing(self, *args):
        return
        yield b""
    monkeypatch.setattr(FakeGateway, "chat_file", nothing)
    monkeypatch.setattr(media_router, "downloads", telegram(library, world))
    app = FastAPI()
    app.include_router(media_router.router)
    number = world.chats["-5"]["files"][0]["id"]
    reply = TestClient(app, raise_server_exceptions=False).get(f"/media/telegram/chats/-5/files/{number}/content")
    assert reply.status_code == 502 and "detail" in reply.json()
