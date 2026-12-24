"""Tests for the Drive core: encryption, saved secrets, file index and QR codes."""

import json
import os
import sqlite3
import threading
import unicodedata

import pytest

from features.drive import qr, secret_box, vault
from features.drive.index_store import DriveError, IndexStore, clean_name

PASSWORD = "correct horse é"


@pytest.fixture
def store(tmp_path):
    index = IndexStore(tmp_path / "index.db")
    yield index
    index.close()


def add(store, parent, name, *messages, mode="error"):
    parts = [{"msg_id": m, "size": 10} for m in messages]
    return store.add_file(parent, name, 10 * len(parts), "text/plain", parts, None, mode)


def names(store, parent="root"):
    return [n["name"] for n in store.children(parent)]


def fails(code, status, call, *args, **kwargs):
    with pytest.raises(DriveError) as caught:
        call(*args, **kwargs)
    assert (caught.value.code, caught.value.status) == (code, status)


# --- vault ---


def test_vault_password_and_rewrap():
    master, wrapped = vault.create_vault(PASSWORD)
    assert len(master) == 32 and wrapped["key_id"] == vault.key_id(master)
    json.dumps(wrapped)
    assert vault.open_vault(wrapped, unicodedata.normalize("NFD", PASSWORD)) == master
    fails("wrong_password", 403, vault.open_vault, wrapped, "something else")
    changed = vault.rewrap(master, "a new password")
    assert vault.open_vault(changed, "a new password") == master
    fails("wrong_password", 403, vault.open_vault, changed, PASSWORD)
    fails("weak_password", 422, vault.create_vault, "short")


def test_damaged_vault_is_refused():
    _, wrapped = vault.create_vault(PASSWORD)
    for bad in ({}, {**wrapped, "n": 2**30}, {**wrapped, "salt": "!"}, {**wrapped, "v": 2}, {**wrapped, "n": "x"}, None):
        fails("bad_vault", 422, vault.open_vault, bad, PASSWORD)


@pytest.mark.parametrize("iv", [vault.new_iv(), vault._b64(b"\xff" * 16)])  # the second one wraps the counter
def test_ctr_starts_at_any_byte(iv):
    master = os.urandom(32)
    plain = os.urandom(1000)
    whole = vault.ctr(master, iv, 0).update(plain)
    assert whole != plain
    for offset in (0, 1, 15, 16, 17, 31, 500, 999, 1000):
        assert vault.ctr(master, iv, offset).update(whole[offset:]) == plain[offset:]
    stream = vault.ctr(master, iv, 7)
    assert b"".join(stream.update(whole[7 + i : 7 + i + 13]) for i in range(0, 993, 13)) == plain[7:]


def test_ctr_matches_known_aes():
    """Same result as AES-ECB over the counters, worked out by hand."""
    from cryptography.hazmat.primitives.ciphers import Cipher, algorithms, modes

    master = os.urandom(32)
    ecb = Cipher(algorithms.AES(vault._derive(master, b"file")), modes.ECB()).encryptor()
    block = ecb.update((5).to_bytes(16, "big"))
    assert vault.ctr(master, vault._b64((2).to_bytes(16, "big")), 51).update(bytes(13)) == block[3:]


def test_seal():
    master = os.urandom(32)
    text = vault.seal(master, b"hello")
    assert vault.unseal(master, text) == b"hello" and vault.seal(master, b"hello") != text
    fails("bad_seal", 403, vault.unseal, os.urandom(32), text)
    fails("bad_seal", 403, vault.unseal, master, "not base64")
    fails("bad_seal", 403, vault.unseal, master, "")
    fails("bad_iv", 422, vault.ctr, master, "bad", 0)


# --- secret box ---


@pytest.mark.parametrize("dpapi", [True, False])
def test_secret_box(tmp_path, monkeypatch, dpapi):
    if dpapi and os.name != "nt":
        pytest.skip("DPAPI only exists on Windows")
    monkeypatch.setattr(secret_box, "USE_DPAPI", dpapi)
    path = tmp_path / "new" / "secrets.json"
    box = secret_box.SecretBox(path)
    assert box.get("a") is None
    box.set("a", "top-secret-é")
    box.set("empty", "")
    again = secret_box.SecretBox(path)
    assert again.get("a") == "top-secret-é" and again.get("empty") == ""
    assert "top-secret" not in path.read_text()
    saved = json.loads(path.read_text())
    path.write_text(json.dumps({**saved, "b": saved["a"], "broken": "AAAA"}))
    assert box.get("b") is None and box.get("broken") is None and box.get("a") == "top-secret-é"
    box.set("a", None)
    assert box.get("a") is None and box.get("empty") == ""
    path.write_text("{oops")
    # Backup copy keeps secrets safe when the main file is corrupted.
    assert box.get("empty") == ""
    path.with_name(path.name + ".bak").write_text("{oops")
    assert box.get("empty") is None
    box.set("a", "x")
    assert box.get("a") == "x"
    box.clear()
    assert box.get("a") is None and not list(path.parent.iterdir())


# --- index ---


def test_clean_name():
    assert clean_name("  a b.txt ") == "a b.txt"
    for bad in ("", "  ", ".", "..", "a/b", "a\\b", "a:b", "a*", "a?", 'a"', "<", ">", "|", "a\nb", "a\x00", "\ud800", "x" * 256, None):
        fails("bad_name", 422, clean_name, bad)


def test_folders_listing_and_breadcrumbs(store):
    a = store.create_folder("root", "Photos")
    b = store.create_folder(a["id"], "2024")
    add(store, "root", "Zoo.txt", 1, 2)
    add(store, "root", "abc.txt", 3)
    assert names(store) == ["Photos", "abc.txt", "Zoo.txt"]
    assert [n["name"] for n in store.children("root", "size")] == ["Photos", "Zoo.txt", "abc.txt"]
    assert store.breadcrumbs(b["id"]) == [
        {"id": "root", "name": ""}, {"id": a["id"], "name": "Photos"}, {"id": b["id"], "name": "2024"},
    ]
    assert store.get(a["id"]) == a
    assert store.get("root")["parent_id"] is None
    assert store.find_child("root", "PHOTOS")["id"] == a["id"] and store.find_child("root", "no") is None
    fails("exists", 409, store.create_folder, "root", "photos")
    assert store.create_folder("root", "photos", exist_ok=True)["id"] == a["id"]
    fails("exists", 409, store.create_folder, "root", "ZOO.TXT", exist_ok=True)
    fails("not_found", 404, store.get, "missing")
    fails("not_found", 404, store.children, "missing")
    fails("not_folder", 400, store.create_folder, store.find_child("root", "abc.txt")["id"], "x")
    fails("bad_sort", 422, store.children, "root", "name; DROP TABLE nodes")
    assert store.stats() == {"files": 2, "folders": 2, "bytes": 30}
    assert store.all_msg_ids() == {1, 2, 3}


def test_search_is_literal(store):
    add(store, "root", "100% Über_me.txt", 1)
    add(store, "root", "other.txt", 2)
    assert [n["name"] for n in store.search("%")] == ["100% Über_me.txt"]
    assert [n["name"] for n in store.search("ÜBER_")] == ["100% Über_me.txt"]
    assert store.search(" ") == [] and len(store.search("txt", limit=1)) == 1


def test_add_file_conflicts(store):
    first, orphans = add(store, "root", "a.txt", 1, 2)
    assert orphans == [] and [p["msg_id"] for p in first["parts"]] == [1, 2] and store.get(first["id"]) == first
    fails("exists", 409, add, store, "root", "A.TXT", 3)
    assert add(store, "root", "a.txt", 3, mode="rename")[0]["name"] == "a (1).txt"
    assert add(store, "root", "a.txt", 4, mode="rename")[0]["name"] == "a (2).txt"
    assert add(store, "root", ".env", 5)[0]["name"] == ".env"
    assert add(store, "root", ".env", 6, mode="rename")[0]["name"] == ".env (1)"
    # Message 2 is used again by the new content, so only message 1 can go.
    node, orphans = add(store, "root", "A.txt", 2, 7, mode="replace")
    assert orphans == [1] and store.find_child("root", "a.txt")["id"] == node["id"]
    store.create_folder("root", "dir")
    fails("exists", 409, add, store, "root", "dir", 8, mode="replace")
    fails("bad_conflict_mode", 422, add, store, "root", "x", 8, mode="other")
    fails("bad_file", 422, store.add_file, "root", "x", 5, None, [{"msg_id": 1, "size": 4}], None, "error")
    assert store.add_file("root", "empty", 0, None, [], None, "error")[0]["parts"] == []


def test_renamed_long_names_still_fit(store):
    for name in ("x" * 251 + ".txt", "y." + "z" * 253):
        add(store, "root", name, 1)
        for _ in range(2):
            new = add(store, "root", name, 1, mode="rename")[0]["name"]
            assert clean_name(new) == new and new.endswith((".txt", ")"))


def test_rename(store):
    a = add(store, "root", "a.txt", 1)[0]
    add(store, "root", "b.txt", 2)
    assert store.rename(a["id"], "A.txt")["name"] == "A.txt"
    fails("exists", 409, store.rename, a["id"], "B.txt")
    fails("bad_name", 422, store.rename, a["id"], "a/b")
    fails("root", 400, store.rename, "root", "x")


def test_shared_messages_are_orphaned_only_once_unused(store):
    folder = store.create_folder("root", "f")
    sub = store.create_folder(folder["id"], "sub")
    add(store, sub["id"], "a.txt", 1, 2)
    other = store.create_folder("root", "other")
    copies, orphans = store.copy([folder["id"]], other["id"], "error")
    assert orphans == [] and copies[0]["name"] == "f" and copies[0]["id"] != folder["id"]
    copied_sub = store.find_child(copies[0]["id"], "sub")
    assert store.find_child(copied_sub["id"], "a.txt")["parts"] == [{"msg_id": 1, "size": 10}, {"msg_id": 2, "size": 10}]
    assert store.delete([folder["id"]]) == []
    assert store.all_msg_ids() == {1, 2}
    # A folder together with something inside it counts once.
    assert store.delete([copied_sub["id"], other["id"], other["id"]]) == [1, 2]
    assert store.stats() == {"files": 0, "folders": 0, "bytes": 0}
    fails("root", 400, store.delete, ["root"])


def test_move_modes(store):
    d = store.create_folder("root", "d")["id"]
    a = add(store, "root", "a.txt", 1)[0]["id"]
    old = add(store, d, "A.txt", 2)[0]["id"]
    fails("exists", 409, store.move, [a], d, "error")
    assert store.copy([old], "root", "rename")[0][0]["name"] == "A (1).txt"
    moved, orphans = store.move([a], d, "replace")
    assert [n["id"] for n in moved] == [a] and orphans == []  # message 2 lives on in the copy
    fails("not_found", 404, store.get, old)
    b = add(store, "root", "a.txt", 3)[0]["id"]
    assert store.move([b], d, "rename")[0][0]["name"] == "a (1).txt"
    c = add(store, "root", "a.txt", 4)[0]["id"]
    assert store.move([c], d, "replace")[1] == [1]
    revision = store.revision()
    assert store.move([c], d, "error")[0][0]["id"] == c and store.revision() == revision


def test_folder_clash_is_never_replaced(store):
    d = store.create_folder("root", "d")["id"]
    store.create_folder(d, "x")
    x = store.create_folder("root", "x")["id"]
    for call in (store.move, store.copy):
        fails("exists", 409, call, [x], d, "replace")
    assert store.move([x], d, "rename")[0][0]["name"] == "x (1)"


def test_replace_never_destroys_chosen_items(store):
    one, two, dest = (store.create_folder("root", n)["id"] for n in ("one", "two", "dest"))
    ids = [add(store, folder, "a.txt", m)[0]["id"] for m, folder in enumerate((one, two, dest), 1)]
    moved, orphans = store.move(ids, dest, "replace")
    assert orphans == [] and sorted(n["name"] for n in moved) == ["a (1).txt", "a (2).txt", "a.txt"]
    copies, orphans = store.copy(ids[:1], dest, "replace")
    assert orphans == [] and len(copies) == 1 and len(names(store, dest)) == 4


def test_copy_into_same_folder(store):
    f = store.create_folder("root", "v1.0")["id"]
    a = add(store, "root", "a.txt", 1)[0]["id"]
    made, _ = store.copy([f, a], "root", "error")
    assert [n["name"] for n in made] == ["v1.0 (1)", "a (1).txt"]


def test_loops_and_root(store):
    a = store.create_folder("root", "a")["id"]
    b = store.create_folder(a, "b")["id"]
    for call in (store.move, store.copy):
        fails("loop", 409, call, [a], a, "error")
        fails("loop", 409, call, [a], b, "rename")
        fails("root", 400, call, ["root"], a, "error")
    nodes, _ = store.move([b, a], "root", "error")
    assert [n["id"] for n in nodes] == [a] and store.get(b)["parent_id"] == a


def test_changes_are_all_or_nothing(store):
    d = store.create_folder("root", "d")["id"]
    a = add(store, "root", "a.txt", 1)[0]["id"]
    b = add(store, "root", "b.txt", 2)[0]["id"]
    add(store, d, "b.txt", 3)
    before, revision = store.export_nodes(), store.revision()
    fails("exists", 409, store.move, [a, b], d, "error")
    fails("exists", 409, store.copy, [a, b], d, "error")
    fails("not_found", 404, store.delete, [a, "missing"])
    assert store.export_nodes() == before and store.revision() == revision
    store.delete([a, b])
    assert store.revision() == revision + 1


def test_export_and_import(store, tmp_path):
    folder = store.create_folder("root", "f")["id"]
    for depth in range(1200):  # deeper than SQLite's limit for cascades
        folder = store.create_folder(folder, "f")["id"]
    iv = vault.new_iv()
    store.add_file(folder, "deep.bin", 10, None, [{"msg_id": 5, "size": 10}], iv, "error")
    saved = json.loads(json.dumps(store.export_nodes()))
    other = IndexStore(tmp_path / "other.db")
    add(other, "root", "old.txt", 9)
    other.import_nodes(list(reversed(saved)), 42)
    by_id = lambda nodes: sorted(nodes, key=lambda n: n["id"])
    assert by_id(other.export_nodes()) == by_id(saved) and other.revision() == 42
    assert len(other.breadcrumbs(folder)) == 1202
    assert other.delete([other.children("root")[0]["id"]]) == [5] and other.revision() == 43
    other.close()


def test_bad_import_changes_nothing(store):
    f = store.create_folder("root", "f")
    file = add(store, "root", "a", 1)[0]
    before = store.export_nodes()
    g = {**f, "id": "g", "parent_id": "h", "name": "g"}
    for bad in (
        None,
        ["x"],
        [f, f],
        [f, {**f, "id": "other", "name": "F"}],
        [g],
        [g, {**g, "id": "h", "parent_id": "g"}],
        [file, {**f, "parent_id": file["id"]}],
        [{**f, "name": "a/b"}],
        [{**f, "name": None}],
        [{**f, "id": "root"}],
        [{**f, "parent_id": None}],
        [{**f, "created_at": "yesterday"}],
        [{**file, "parts": [{"msg_id": "1", "size": 10}]}],
        [{**file, "size": 11}],
    ):
        fails("bad_index", 422, store.import_nodes, bad, 1)
    fails("bad_index", 422, store.import_nodes, [f], -1)
    assert store.export_nodes() == before and store.revision() == 2


def test_meta_and_reset(store):
    revision = store.revision()
    assert store.meta_get("k", 1) == 1
    store.meta_set("k", {"a": [1, None]})
    assert store.meta_get("k") == {"a": [1, None]} and store.revision() == revision
    add(store, "root", "a", 1)
    store.reset()
    assert store.export_nodes() == [] and store.revision() == 0 and store.get("root")["kind"] == "folder"
    assert store.meta_get("k") == {"a": [1, None]}
    store.meta_set("k", None)
    assert store.meta_get("k", "none") == "none"


def test_threads_and_reopen(tmp_path):
    store = IndexStore(tmp_path / "t.db")
    threads = [
        threading.Thread(target=lambda: [add(store, "root", "a.txt", 1, mode="rename") for _ in range(20)])
        for _ in range(5)
    ]
    [t.start() for t in threads]
    [t.join() for t in threads]
    assert store.stats()["files"] == 100 and store.revision() == 100
    store.close()
    again = IndexStore(tmp_path / "t.db")
    assert again.stats()["files"] == 100
    again.close()
    with sqlite3.connect(tmp_path / "t.db") as db:
        assert db.execute("PRAGMA journal_mode").fetchone()[0] == "wal"
    db.close()


# --- QR ---

CAPACITY = [14, 26, 42, 62, 84, 106, 122, 152, 180, 213]


@pytest.mark.parametrize("version,length", [(v, n) for v, n in enumerate(CAPACITY, 1)] + [(1, 1), (7, 120)])
def test_qr_can_be_read(version, length):
    cv2 = pytest.importorskip("cv2")
    np = pytest.importorskip("numpy")
    text = ("tg://login?token=" + "aZ09_-xYq7" * 30)[-length:]
    grid = qr.matrix(text)
    assert len(grid) == 17 + 4 * version and all(len(row) == len(grid) for row in grid)
    image = np.pad(np.where(np.array(grid), 0, 255).astype("uint8"), 4, constant_values=255)
    image = cv2.resize(image, None, fx=8, fy=8, interpolation=cv2.INTER_NEAREST)
    assert cv2.QRCodeDetector().detectAndDecode(image)[0] == text


def test_qr_limit():
    with pytest.raises(ValueError):
        qr.matrix("x" * 214)
