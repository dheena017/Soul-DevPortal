"""The Drive file index: folders, files and the Telegram messages that hold their bytes."""

from __future__ import annotations

import json
import sqlite3
import threading
import unicodedata
import uuid
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path

ROOT_ID = "root"
MAX_NAME = 255
MAX_INT = 2**63 - 1
CONFLICT_MODES = ("error", "rename", "replace")

SCHEMA = """
CREATE TABLE IF NOT EXISTS nodes (
    id TEXT PRIMARY KEY,
    parent_id TEXT REFERENCES nodes(id),
    name TEXT NOT NULL,
    name_key TEXT NOT NULL,
    kind TEXT NOT NULL CHECK (kind IN ('folder', 'file')),
    size INTEGER NOT NULL DEFAULT 0,
    mime TEXT,
    created_at TEXT NOT NULL,
    modified_at TEXT NOT NULL,
    iv TEXT,
    source TEXT
);
CREATE UNIQUE INDEX IF NOT EXISTS nodes_by_name ON nodes(parent_id, name_key);
CREATE TABLE IF NOT EXISTS parts (
    node_id TEXT NOT NULL REFERENCES nodes(id) ON DELETE CASCADE,
    seq INTEGER NOT NULL,
    msg_id INTEGER NOT NULL,
    size INTEGER NOT NULL,
    PRIMARY KEY (node_id, seq)
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS parts_by_message ON parts(msg_id);
CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS state (id INTEGER PRIMARY KEY CHECK (id = 1), revision INTEGER NOT NULL);
INSERT OR IGNORE INTO state VALUES (1, 0);
"""

SUBTREE = """WITH RECURSIVE tree(id, depth) AS (
    SELECT id, 0 FROM nodes WHERE id = ?
    UNION SELECT n.id, t.depth + 1 FROM nodes n JOIN tree t ON n.parent_id = t.id
) """

SORTS = {
    "name": "name_key",
    "size": "size DESC, name_key",
    "modified": "modified_at DESC, name_key",
}


class DriveError(Exception):
    def __init__(self, message: str, status: int = 400, code: str = "error"):
        super().__init__(message)
        self.message = message
        self.status = status
        self.code = code


def clean_name(name: str) -> str:
    name = name.strip() if isinstance(name, str) else ""
    if not name or name in (".", ".."):
        raise DriveError("Please enter a name.", 422, "bad_name")
    if len(name) > MAX_NAME:
        raise DriveError(f"The name is too long (at most {MAX_NAME} characters).", 422, "bad_name")
    if any(c in '/\\:*?"<>|' or unicodedata.category(c) in ("Cc", "Cs") for c in name):
        raise DriveError('A name cannot contain / \\ : * ? " < > | or control characters.', 422, "bad_name")
    return name


def _key(name: str) -> str:
    return unicodedata.normalize("NFC", unicodedata.normalize("NFC", name).casefold())


def _now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="milliseconds")


def _is_count(value, low: int = 0) -> bool:
    return isinstance(value, int) and not isinstance(value, bool) and low <= value <= MAX_INT


def _check_content(size, mime, parts, iv) -> None:
    ok = (
        _is_count(size)
        and (mime is None or isinstance(mime, str))
        and (iv is None or isinstance(iv, str))
        and isinstance(parts, (list, tuple))
        and all(isinstance(p, dict) and _is_count(p.get("msg_id"), 1) and _is_count(p.get("size"), 1) for p in parts)
        and sum(p["size"] for p in parts) == size
    )
    if not ok:
        raise DriveError("The file details are not valid.", 422, "bad_file")


def _check_mode(mode: str) -> None:
    if mode not in CONFLICT_MODES:
        raise DriveError("Unknown choice for files with the same name.", 422, "bad_conflict_mode")


class IndexStore:
    def __init__(self, db_path):
        self._lock = threading.RLock()
        Path(db_path).parent.mkdir(parents=True, exist_ok=True)
        self._db = sqlite3.connect(str(db_path), timeout=5, check_same_thread=False, isolation_level=None)
        self._db.row_factory = sqlite3.Row
        for pragma in ("busy_timeout = 5000", "journal_mode = WAL", "synchronous = NORMAL", "foreign_keys = ON"):
            self._db.execute(f"PRAGMA {pragma}")
        self._db.executescript(SCHEMA)
        columns = {row[1] for row in self._db.execute("PRAGMA table_info(nodes)")}
        if "source" not in columns:  # index made by an older version
            self._db.execute("ALTER TABLE nodes ADD COLUMN source TEXT")
        now = _now()
        self._db.execute(
            "INSERT OR IGNORE INTO nodes(id, parent_id, name, name_key, kind, created_at, modified_at)"
            " VALUES (?, NULL, '', '', 'folder', ?, ?)",
            (ROOT_ID, now, now),
        )

    def close(self) -> None:
        with self._lock:
            self._db.close()

    # --- transactions and small helpers ---

    @contextmanager
    def _change(self, count: bool = True):
        """One atomic change. The revision goes up by one if any row really changed."""
        with self._lock:
            self._db.execute("BEGIN IMMEDIATE")
            try:
                before = self._db.total_changes
                yield
                if count and self._db.total_changes != before:
                    self._db.execute("UPDATE state SET revision = revision + 1")
                self._db.execute("COMMIT")
            except BaseException:
                if self._db.in_transaction:
                    self._db.execute("ROLLBACK")
                raise

    def _row(self, node_id: str) -> sqlite3.Row:
        row = self._db.execute("SELECT * FROM nodes WHERE id = ?", (node_id,)).fetchone()
        if row is None:
            raise DriveError("This file or folder no longer exists.", 404, "not_found")
        return row

    def _folder(self, node_id: str) -> sqlite3.Row:
        row = self._row(node_id)
        if row["kind"] != "folder":
            raise DriveError("The chosen place is not a folder.", 400, "not_folder")
        return row

    def _own_row(self, node_id: str) -> sqlite3.Row:
        if node_id == ROOT_ID:
            raise DriveError("The main folder cannot be changed.", 400, "root")
        return self._row(node_id)

    def _child(self, parent_id: str, name: str):
        return self._db.execute(
            "SELECT * FROM nodes WHERE parent_id = ? AND name_key = ?", (parent_id, _key(name))
        ).fetchone()

    def _nodes(self, rows) -> list[dict]:
        parts: dict[str, list] = {}
        files = [r["id"] for r in rows if r["kind"] == "file"]
        for start in range(0, len(files), 500):
            chunk = files[start : start + 500]
            marks = ",".join("?" * len(chunk))
            for p in self._db.execute(
                f"SELECT node_id, msg_id, size FROM parts WHERE node_id IN ({marks}) ORDER BY node_id, seq", chunk
            ):
                parts.setdefault(p["node_id"], []).append({"msg_id": p["msg_id"], "size": p["size"]})
        return [
            {
                "id": r["id"],
                "parent_id": r["parent_id"],
                "name": r["name"],
                "kind": r["kind"],
                "size": r["size"],
                "mime": r["mime"],
                "created_at": r["created_at"],
                "modified_at": r["modified_at"],
                "parts": parts.get(r["id"], []),
                "iv": r["iv"],
                "source": r["source"],
            }
            for r in rows
        ]

    def _insert(self, node: dict) -> None:
        self._db.execute(
            "INSERT INTO nodes(id, parent_id, name, name_key, kind, size, mime, created_at, modified_at, iv, source)"
            " VALUES (?,?,?,?,?,?,?,?,?,?,?)",
            (
                node["id"], node["parent_id"], node["name"], _key(node["name"]), node["kind"],
                node["size"], node["mime"], node["created_at"], node["modified_at"], node["iv"], node.get("source"),
            ),
        )
        self._db.executemany(
            "INSERT INTO parts VALUES (?,?,?,?)",
            [(node["id"], seq, p["msg_id"], p["size"]) for seq, p in enumerate(node["parts"])],
        )

    def _free_name(self, parent_id: str, name: str, is_file: bool) -> str:
        dot = name.rfind(".") if is_file else -1
        stem, ext = (name[:dot], name[dot:]) if dot > 0 else (name, "")
        if len(ext) > 100:  # not a real extension, and it must leave room for the number
            stem, ext = name, ""
        number = 1
        while True:
            tail = f" ({number}){ext}"
            candidate = stem[: MAX_NAME - len(tail)] + tail
            if self._child(parent_id, candidate) is None:
                return candidate
            number += 1

    def _remove(self, node_id: str) -> set[int]:
        """Delete a whole subtree and return the messages it used."""
        messages = {
            r[0]
            for r in self._db.execute(
                SUBTREE + "SELECT DISTINCT msg_id FROM parts WHERE node_id IN (SELECT id FROM tree)", (node_id,)
            )
        }
        self._db.execute(SUBTREE + "DELETE FROM nodes WHERE id IN (SELECT id FROM tree)", (node_id,))
        return messages

    def _orphans(self, messages: set[int]) -> list[int]:
        used = "SELECT 1 FROM parts WHERE msg_id = ? LIMIT 1"
        return [m for m in sorted(messages) if self._db.execute(used, (m,)).fetchone() is None]

    def _settle(self, parent_id, name, is_file, mode, keep=frozenset(), self_id=None):
        """Solve a name clash. Returns (name to use, messages of a replaced file)."""
        clash = self._child(parent_id, name)
        if clash is None or clash["id"] == self_id:
            return name, set()
        # Items that belong to the same selection are never overwritten by each other.
        if mode == "rename" or (mode == "replace" and clash["id"] in keep):
            return self._free_name(parent_id, name, is_file), set()
        if mode == "replace" and is_file and clash["kind"] == "file":
            return name, self._remove(clash["id"])
        raise DriveError(f'"{clash["name"]}" already exists in this folder.', 409, "exists")

    def _ancestors(self, node_id: str) -> list[sqlite3.Row]:
        """The node itself and everything above it, nearest first."""
        return self._db.execute(
            """WITH RECURSIVE up(id, depth) AS (
                SELECT ?, 0 UNION SELECT n.parent_id, up.depth + 1 FROM nodes n JOIN up ON n.id = up.id
                WHERE n.parent_id IS NOT NULL
            ) SELECT n.* FROM up JOIN nodes n ON n.id = up.id ORDER BY up.depth""",
            (node_id,),
        ).fetchall()

    def _selection(self, ids) -> list[sqlite3.Row]:
        """The chosen nodes without repeats and without items inside another chosen folder."""
        rows = {i: self._own_row(i) for i in ids}
        above = {p: {a["id"] for a in self._ancestors(p)} for p in {r["parent_id"] for r in rows.values()}}
        return [r for r in rows.values() if above[r["parent_id"]].isdisjoint(rows)]

    def _check_loops(self, rows, parent_id: str) -> None:
        above = {a["id"] for a in self._ancestors(parent_id)}
        if any(r["id"] in above for r in rows):
            raise DriveError("A folder cannot be put inside itself.", 409, "loop")

    # --- reading ---

    def get(self, node_id: str) -> dict:
        with self._lock:
            return self._nodes([self._row(node_id)])[0]

    def children(self, node_id: str, sort: str = "name") -> list[dict]:
        """Folders first; names A-Z, biggest first or newest first."""
        if sort not in SORTS:
            raise DriveError("Unknown sort order.", 422, "bad_sort")
        with self._lock:
            self._folder(node_id)
            return self._nodes(
                self._db.execute(
                    f"SELECT * FROM nodes WHERE parent_id = ? ORDER BY kind = 'file', {SORTS[sort]}", (node_id,)
                ).fetchall()
            )

    def breadcrumbs(self, node_id: str) -> list[dict]:
        with self._lock:
            self._row(node_id)
            return [{"id": r["id"], "name": r["name"]} for r in reversed(self._ancestors(node_id))]

    def find_child(self, parent_id: str, name: str) -> dict | None:
        with self._lock:
            row = self._child(parent_id, name.strip())
            return self._nodes([row])[0] if row else None

    def search(self, q: str, limit: int = 200) -> list[dict]:
        q = _key(q.strip())
        if not q:
            return []
        with self._lock:
            return self._nodes(
                self._db.execute(
                    "SELECT * FROM nodes WHERE parent_id IS NOT NULL AND instr(name_key, ?) > 0"
                    " ORDER BY kind = 'file', name_key, id LIMIT ?",
                    (q, limit),
                ).fetchall()
            )

    def stats(self) -> dict:
        with self._lock:
            row = self._db.execute(
                "SELECT COALESCE(SUM(kind = 'file'), 0) AS files, COALESCE(SUM(kind = 'folder'), 0) AS folders,"
                " COALESCE(SUM(size), 0) AS bytes FROM nodes WHERE parent_id IS NOT NULL"
            ).fetchone()
            return dict(row)

    def all_msg_ids(self) -> set[int]:
        with self._lock:
            return {r[0] for r in self._db.execute("SELECT DISTINCT msg_id FROM parts")}

    def sources(self) -> set[str]:
        """Where imported files came from, as "chat:message"."""
        with self._lock:
            return {r[0] for r in self._db.execute("SELECT DISTINCT source FROM nodes WHERE source IS NOT NULL")}

    def subtree(self, node_id: str) -> list[dict]:
        """A node and everything inside it, parents before children."""
        with self._lock:
            self._row(node_id)
            return self._nodes(self._db.execute(
                SUBTREE + "SELECT n.* FROM tree t JOIN nodes n ON n.id = t.id ORDER BY t.depth, n.name_key", (node_id,)
            ).fetchall())

    # --- changing ---

    def create_folder(self, parent_id: str, name: str, exist_ok: bool = False) -> dict:
        name = clean_name(name)
        with self._change():
            self._folder(parent_id)
            clash = self._child(parent_id, name)
            if clash is not None:
                if exist_ok and clash["kind"] == "folder":
                    return self._nodes([clash])[0]
                raise DriveError(f'"{clash["name"]}" already exists in this folder.', 409, "exists")
            now = _now()
            node = {
                "id": uuid.uuid4().hex, "parent_id": parent_id, "name": name, "kind": "folder", "size": 0,
                "mime": None, "created_at": now, "modified_at": now, "parts": [], "iv": None, "source": None,
            }
            self._insert(node)
            return node

    def add_file(self, parent_id, name, size, mime, parts, iv=None, on_conflict="error",
                 source=None) -> tuple[dict, list[int]]:
        name = clean_name(name)
        _check_mode(on_conflict)
        _check_content(size, mime, parts, iv)
        with self._change():
            self._folder(parent_id)
            name, dropped = self._settle(parent_id, name, True, on_conflict)
            now = _now()
            node = {
                "id": uuid.uuid4().hex, "parent_id": parent_id, "name": name, "kind": "file", "size": size,
                "mime": mime, "created_at": now, "modified_at": now,
                "parts": [{"msg_id": p["msg_id"], "size": p["size"]} for p in parts], "iv": iv, "source": source,
            }
            self._insert(node)
            return node, self._orphans(dropped)

    def rename(self, node_id: str, name: str, mime: str | None = None) -> dict:
        """`mime` replaces the type of a file, for a new extension."""
        name = clean_name(name)
        with self._change():
            row = self._own_row(node_id)
            self._settle(row["parent_id"], name, row["kind"] == "file", "error", self_id=node_id)
            if name != row["name"]:
                self._db.execute("UPDATE nodes SET name = ?, name_key = ? WHERE id = ?", (name, _key(name), node_id))
            if mime and row["kind"] == "file" and mime != row["mime"]:
                self._db.execute("UPDATE nodes SET mime = ? WHERE id = ?", (mime, node_id))
            return self.get(node_id)

    def place(self, node_id: str, parent_id: str, name: str, overwrite: bool, copy: bool) -> tuple[dict, list[int], bool]:
        """Moves or copies one node to exactly parent/name, as WebDAV asks.
        Only a file is ever overwritten, and only by a file. Returns (node, orphan messages, replaced)."""
        name = clean_name(name)
        with self._change():
            row = self._own_row(node_id)
            self._folder(parent_id)
            self._check_loops([row], parent_id)
            clash = self._child(parent_id, name)
            dropped: set[int] = set()
            if clash is not None and clash["id"] != node_id:
                if not overwrite:
                    raise DriveError(f'"{clash["name"]}" already exists in this folder.', 412, "exists")
                if clash["kind"] != "file" or row["kind"] != "file":
                    raise DriveError("A folder cannot be overwritten.", 409, "exists")
                dropped = self._remove(clash["id"])
            if copy:
                new_id = self._copy_tree(row["id"], parent_id, name)
            else:
                new_id = node_id
                self._db.execute("UPDATE nodes SET parent_id = ?, name = ?, name_key = ? WHERE id = ?",
                                 (parent_id, name, _key(name), node_id))
            return self._nodes([self._row(new_id)])[0], self._orphans(dropped), clash is not None and clash["id"] != node_id

    def _copy_tree(self, node_id: str, parent_id: str, name: str) -> str:
        tree = self._nodes(
            self._db.execute(
                SUBTREE + "SELECT n.* FROM tree t JOIN nodes n ON n.id = t.id ORDER BY t.depth", (node_id,)
            ).fetchall()
        )
        new_ids = {node["id"]: uuid.uuid4().hex for node in tree}
        now = _now()
        for node in tree:
            top = node["id"] == node_id
            self._insert({
                **node,
                "id": new_ids[node["id"]],
                "parent_id": parent_id if top else new_ids[node["parent_id"]],
                "name": name if top else node["name"],
                "created_at": now,
            })
        return new_ids[node_id]

    def move(self, ids, parent_id: str, on_conflict: str = "error") -> tuple[list[dict], list[int]]:
        _check_mode(on_conflict)
        with self._change():
            self._folder(parent_id)
            rows = self._selection(ids)
            self._check_loops(rows, parent_id)
            keep = {r["id"] for r in rows}
            dropped: set[int] = set()
            for row in rows:
                if row["parent_id"] == parent_id:
                    continue
                name, gone = self._settle(parent_id, row["name"], row["kind"] == "file", on_conflict, keep)
                dropped |= gone
                self._db.execute(
                    "UPDATE nodes SET parent_id = ?, name = ?, name_key = ? WHERE id = ?",
                    (parent_id, name, _key(name), row["id"]),
                )
            return self._nodes([self._row(r["id"]) for r in rows]), self._orphans(dropped)

    def copy(self, ids, parent_id: str, on_conflict: str = "error") -> tuple[list[dict], list[int]]:
        _check_mode(on_conflict)
        with self._change():
            self._folder(parent_id)
            rows = self._selection(ids)
            self._check_loops(rows, parent_id)
            keep = {r["id"] for r in rows}
            made: list[str] = []
            dropped: set[int] = set()
            for row in rows:
                mode = "rename" if row["parent_id"] == parent_id else on_conflict
                name, gone = self._settle(parent_id, row["name"], row["kind"] == "file", mode, keep)
                dropped |= gone
                made.append(self._copy_tree(row["id"], parent_id, name))
                keep.add(made[-1])
            return self._nodes([self._row(i) for i in made]), self._orphans(dropped)

    def delete(self, ids) -> list[int]:
        with self._change():
            dropped: set[int] = set()
            for row in self._selection(ids):
                dropped |= self._remove(row["id"])
            return self._orphans(dropped)

    # --- revision, meta and backup ---

    def revision(self) -> int:
        with self._lock:
            return self._db.execute("SELECT revision FROM state").fetchone()[0]

    def meta_get(self, key: str, default=None):
        with self._lock:
            row = self._db.execute("SELECT value FROM meta WHERE key = ?", (key,)).fetchone()
            return json.loads(row[0]) if row else default

    def meta_set(self, key: str, value) -> None:
        """Save a JSON value; None removes the key."""
        with self._change(count=False):
            if value is None:
                self._db.execute("DELETE FROM meta WHERE key = ?", (key,))
            else:
                self._db.execute("INSERT OR REPLACE INTO meta VALUES (?, ?)", (key, json.dumps(value)))

    def export_nodes(self) -> list[dict]:
        """Every node except the root."""
        with self._lock:
            return self._nodes(
                self._db.execute("SELECT * FROM nodes WHERE parent_id IS NOT NULL ORDER BY created_at, id").fetchall()
            )

    def import_nodes(self, nodes: list, revision: int, meta: dict | None = None) -> None:
        """Replaces the whole list; `meta` values are saved in the same step, so a crash never mixes two drives."""
        ordered = _validated(nodes)
        if not _is_count(revision):
            raise _bad_index()
        with self._change(count=False):
            self._db.execute("DELETE FROM nodes WHERE parent_id IS NOT NULL")
            for node in ordered:
                self._insert(node)
            self._db.execute("UPDATE state SET revision = ?", (revision,))
            for key, value in (meta or {}).items():
                if value is None:
                    self._db.execute("DELETE FROM meta WHERE key = ?", (key,))
                else:
                    self._db.execute("INSERT OR REPLACE INTO meta VALUES (?, ?)", (key, json.dumps(value)))

    def reset(self, meta: dict | None = None) -> None:
        """Empty the index and set the revision to 0. Other meta values stay: they belong to the caller."""
        self.import_nodes([], 0, meta)


def _bad_index() -> DriveError:
    return DriveError("The saved file list is damaged and cannot be loaded.", 422, "bad_index")


def _validated(nodes) -> list[dict]:
    """Check an untrusted node list and return it with parents before their children."""
    if not isinstance(nodes, list):
        raise _bad_index()
    fields = ("id", "parent_id", "name", "kind", "size", "mime", "created_at", "modified_at", "iv", "source")
    by_parent: dict[str, list[dict]] = {}
    ids, names = {ROOT_ID}, set()
    try:
        for raw in nodes:
            node = {k: raw.get(k) for k in fields}
            node["parts"] = raw.get("parts") or []
            if not (isinstance(node["source"], str) and len(node["source"]) <= 200):
                node["source"] = None  # only a note; older versions do not have it
            if not all(isinstance(node[k], str) and node[k] for k in ("id", "parent_id")) or node["id"] in ids:
                raise _bad_index()
            if clean_name(node["name"]) != node["name"] or node["kind"] not in ("folder", "file"):
                raise _bad_index()
            spot = (node["parent_id"], _key(node["name"]))
            if spot in names or (node["kind"] == "folder" and (node["parts"] or node["size"])):
                raise _bad_index()
            _check_content(node["size"], node["mime"], node["parts"], node["iv"])
            for field in ("created_at", "modified_at"):
                datetime.fromisoformat(node[field])
            ids.add(node["id"])
            names.add(spot)
            by_parent.setdefault(node["parent_id"], []).append(node)
    except (DriveError, AttributeError, TypeError, ValueError):
        raise _bad_index() from None
    ordered, folders = [], [ROOT_ID]
    while folders:
        for node in by_parent.pop(folders.pop(), []):
            ordered.append(node)
            if node["kind"] == "folder":
                folders.append(node["id"])
    # Whatever is left has a missing parent, a file as parent, or forms a loop.
    if by_parent:
        raise _bad_index()
    return ordered
