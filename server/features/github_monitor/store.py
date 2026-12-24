"""SQLite storage of the GitHub monitor: projects seen, saved instructions, watched projects and their changes."""

from __future__ import annotations

import json
import math
import sqlite3
import threading
import time
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Iterator, Optional

from database.connection import get_db_connection

SCHEMA = """
CREATE TABLE IF NOT EXISTS repos (
    full_name TEXT PRIMARY KEY COLLATE NOCASE, data TEXT NOT NULL, language TEXT NOT NULL, stars INTEGER NOT NULL,
    score INTEGER NOT NULL, pushed_at TEXT NOT NULL, seen_at REAL NOT NULL);
CREATE TABLE IF NOT EXISTS watched (
    full_name TEXT PRIMARY KEY COLLATE NOCASE, added_at REAL NOT NULL, checked_at REAL, snapshot TEXT NOT NULL DEFAULT '{}');
CREATE TABLE IF NOT EXISTS changes (
    id INTEGER PRIMARY KEY, full_name TEXT NOT NULL COLLATE NOCASE, field TEXT NOT NULL, old TEXT NOT NULL, new TEXT NOT NULL, at REAL NOT NULL);
CREATE TABLE IF NOT EXISTS instructions (
    id INTEGER PRIMARY KEY, text TEXT NOT NULL UNIQUE, filters TEXT NOT NULL, created_at REAL NOT NULL, checked_at REAL,
    seen TEXT NOT NULL DEFAULT '[]', fresh TEXT NOT NULL DEFAULT '[]');
CREATE TABLE IF NOT EXISTS http_cache (url TEXT PRIMARY KEY, etag TEXT NOT NULL, body TEXT NOT NULL, saved_at REAL NOT NULL);
CREATE TABLE IF NOT EXISTS people (
    full_name TEXT NOT NULL COLLATE NOCASE, login TEXT NOT NULL COLLATE NOCASE, avatar TEXT NOT NULL, commits INTEGER NOT NULL, last_at TEXT NOT NULL,
    PRIMARY KEY (full_name, login));
CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
"""
CACHE_SECONDS = 7 * 86400
MAX_TOPICS = 8


def days_since(stamp: Optional[str], now: Optional[datetime] = None) -> Optional[int]:
    try:
        then = datetime.fromisoformat((stamp or "").replace("Z", "+00:00"))
    except ValueError:
        return None
    if then.tzinfo is None:
        then = then.replace(tzinfo=timezone.utc)
    return max(0, ((now or datetime.now(timezone.utc)) - then).days)


def score_repo(repo: dict[str, Any], now: Optional[datetime] = None) -> int:
    """0 to 100: popularity 40, recent work 35, forks 10, described and licensed 15. Archived halves it."""
    popularity = min(40.0, 8 * math.log10(1 + repo["stars"]))
    idle = days_since(repo["pushed_at"], now)
    recent = 0.0 if idle is None else 35 * math.exp(-idle / 180)
    shared = min(10.0, 2.5 * math.log10(1 + repo["forks"]))
    described = 5 * bool(repo["license"]) + 5 * bool(repo["description"]) + 5 * bool(repo["topics"])
    total = popularity + recent + shared + described
    return round(total / 2 if repo["archived"] else total)


def to_repo(raw: dict[str, Any], fetched_at: Optional[float] = None) -> dict[str, Any]:
    """The fields the portal keeps from a GitHub repository answer. `fetched_at` is 0 for data that did not come from GitHub."""
    fetched_at = time.time() if fetched_at is None else fetched_at
    licence = raw.get("license") or {}
    repo = {
        "full_name": raw["full_name"],
        "owner": (raw.get("owner") or {}).get("login") or raw["full_name"].split("/")[0],
        "avatar": (raw.get("owner") or {}).get("avatar_url") or "",
        "owner_type": (raw.get("owner") or {}).get("type") or "",
        "description": raw.get("description") or "",
        "language": raw.get("language") or "",
        "license": (licence.get("spdx_id") if licence.get("spdx_id") not in (None, "NOASSERTION") else licence.get("name")) or "",
        "topics": list(raw.get("topics") or [])[:12],
        "stars": int(raw.get("stargazers_count") or 0),
        "forks": int(raw.get("forks_count") or 0),
        "issues": int(raw.get("open_issues_count") or 0),
        "size_kb": int(raw.get("size") or 0),
        "homepage": raw.get("homepage") or "",
        "archived": bool(raw.get("archived")),
        "created_at": raw.get("created_at") or "",
        "pushed_at": raw.get("pushed_at") or raw.get("updated_at") or "",
        "fork": bool(raw.get("fork")),
        "branch": raw.get("default_branch") or "",
        "fetched_at": fetched_at,
    }
    repo["score"] = score_repo(repo)
    return repo


def _score_now(data: str) -> int:
    try:
        return score_repo(json.loads(data))
    except (ValueError, KeyError, TypeError):
        return 0


class Store:
    def __init__(self, path: Path):
        self._path = path
        self._ready = False
        self._opening = threading.Lock()

    def _connect(self) -> sqlite3.Connection:
        # Switching a new file to WAL is refused, not waited for, while another connection opens it, so the first opening is done once
        if self._ready:
            return get_db_connection(self._path)
        with self._opening:
            conn = get_db_connection(self._path)
            if not self._ready:
                try:
                    conn.executescript(SCHEMA)
                    conn.execute("DELETE FROM http_cache WHERE saved_at < ?", (time.time() - CACHE_SECONDS,))
                    conn.commit()
                except BaseException:
                    conn.close()
                    raise
                self._ready = True
            return conn

    @contextmanager
    def db(self, write: bool = False) -> Iterator[sqlite3.Connection]:
        """`write` takes the write lock at the start, for changes that first read what is there."""
        conn = self._connect()
        try:
            if write:
                conn.execute("BEGIN IMMEDIATE")
            with conn:
                yield conn
        finally:
            conn.close()

    # Saved answers

    def cache_get(self, url: str):
        with self.db() as db:
            row = db.execute("SELECT etag, body, saved_at FROM http_cache WHERE url = ?", (url,)).fetchone()
        return tuple(row) if row else None

    def cache_put(self, url: str, etag: str, body: str) -> None:
        with self.db() as db:
            db.execute("REPLACE INTO http_cache VALUES (?, ?, ?, ?)", (url, etag, body, time.time()))

    # Projects

    def save_repos(self, repos: list[dict]) -> None:
        """New or newer facts. When a project was first found stays as it was."""
        with self.db() as db:
            db.executemany("INSERT INTO repos VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT(full_name) DO UPDATE SET full_name = excluded.full_name, "
                           "data = excluded.data, language = excluded.language, stars = excluded.stars, score = excluded.score, "
                           "pushed_at = excluded.pushed_at", [
                (r["full_name"], json.dumps(r, ensure_ascii=False), r["language"], r["stars"], r["score"], r["pushed_at"], time.time())
                for r in repos])

    def update_repos(self, repos: list[dict]) -> None:
        """New facts about saved projects. When each was found stays as it was."""
        with self.db() as db:
            db.executemany("UPDATE repos SET data = ?, language = ?, stars = ?, score = ?, pushed_at = ? WHERE full_name = ?", [
                (json.dumps(r, ensure_ascii=False), r["language"], r["stars"], r["score"], r["pushed_at"], r["full_name"]) for r in repos])

    def saved_repos(self, names: list[str]) -> dict[str, dict]:
        with self.db() as db:
            rows = db.execute(f"SELECT data FROM repos WHERE full_name IN ({','.join('?' * len(names))})", names).fetchall()
        return {r["full_name"].lower(): r for r in (json.loads(row[0]) for row in rows)}

    def rename(self, old: str, new: str) -> None:
        """Follows a project that got a new name or owner on GitHub."""
        if old.lower() == new.lower():
            return
        with self.db() as db:
            db.execute("UPDATE OR REPLACE watched SET full_name = ? WHERE full_name = ?", (new, old))
            db.execute("UPDATE changes SET full_name = ? WHERE full_name = ?", (new, old))
            db.execute("UPDATE OR REPLACE people SET full_name = ? WHERE full_name = ?", (new, old))
            if db.execute("SELECT 1 FROM repos WHERE full_name = ?", (new,)).fetchone():
                db.execute("DELETE FROM repos WHERE full_name = ?", (old,))
            else:
                db.execute("UPDATE repos SET full_name = ? WHERE full_name = ?", (new, old))

    def list_repos(self, text: str, language: str, sort: str, limit: int, offset: int, topic: str = "", min_stars: int = 0, min_forks: int = 0,
                   created_after: str = "", updated_after: str = "", licensed: bool = False, active: bool = False) -> dict[str, Any]:
        """`language` and `topic` may be several, separated by commas: any of the languages, and all of the topics."""
        # The saved score gets old, because part of it is how recent the work is, so the best are ordered by today's score
        order = {"stars": "stars DESC", "forks": "json_extract(data, '$.forks') DESC", "updated": "pushed_at DESC", "seen": "seen_at DESC"}.get(sort, "score_now(data) DESC")
        where, args = ["1"], []
        # The facts a person reads, not the whole saved answer with its field names and picture addresses
        facts = "(full_name || ' ' || COALESCE(json_extract(data, '$.description'), '') || ' ' || language || ' ' || COALESCE(json_extract(data, '$.topics'), ''))"
        for word in text.split()[:8]:
            where.append(f"{facts} LIKE ? ESCAPE '\\'")
            args.append("%" + word.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%")
        wanted = [name.strip() for name in language.split(",") if name.strip()][:20]
        if wanted:
            where.append(f"language COLLATE NOCASE IN ({','.join('?' * len(wanted))})")
            args += wanted
        for name in [t.strip().lower() for t in topic.split(",") if t.strip()][:8]:
            where.append("EXISTS (SELECT 1 FROM json_each(repos.data, '$.topics') WHERE value = ?)")
            args.append(name)
        for condition, value in (("stars >= ?", min_stars), ("json_extract(data, '$.forks') >= ?", min_forks),
                                 ("json_extract(data, '$.created_at') >= ?", created_after), ("pushed_at >= ?", updated_after)):
            if value:
                where.append(condition)
                args.append(value)
        if licensed:
            where.append("json_extract(data, '$.license') != ''")
        if active:
            where.append("NOT json_extract(data, '$.archived') AND COALESCE(json_extract(data, '$.gone'), 0) = 0")
        condition = " AND ".join(where)
        with self.db() as db:
            db.create_function("score_now", 1, _score_now, deterministic=False)
            total = db.execute(f"SELECT COUNT(*) FROM repos WHERE {condition}", args).fetchone()[0]
            rows = db.execute(f"SELECT data FROM repos WHERE {condition} ORDER BY {order}, full_name LIMIT ? OFFSET ?",
                              (*args, limit, offset)).fetchall()
            languages = db.execute("SELECT language, COUNT(*) FROM repos WHERE language != '' GROUP BY 1 ORDER BY 2 DESC LIMIT 40").fetchall()
            topics = db.execute(f"SELECT value, COUNT(*) FROM repos, json_each(repos.data, '$.topics') WHERE {condition} "
                                "GROUP BY 1 ORDER BY 2 DESC, 1 LIMIT 16", args).fetchall()
        return {"items": [json.loads(r[0]) for r in rows], "total": total,
                "languages": [{"name": r[0], "count": r[1]} for r in languages],
                "topics": [{"name": r[0], "count": r[1]} for r in topics]}

    def totals(self, day_ago: float, week_ago: str) -> dict[str, Any]:
        with self.db() as db:
            row = db.execute("SELECT COUNT(*), COALESCE(SUM(stars), 0), COALESCE(SUM(json_extract(data, '$.forks')), 0), COALESCE(AVG(score), 0), "
                             "COALESCE(SUM(seen_at >= ?), 0), COALESCE(SUM(pushed_at >= ?), 0) FROM repos", (day_ago, week_ago)).fetchone()
        return dict(zip(("projects", "stars", "forks", "score", "found_today", "active_week"), (*row[:3], round(row[3], 1), *row[4:])))

    # People who made the newest commits

    def save_people(self, full_name: str, people: list[dict]) -> None:
        with self.db() as db:
            db.execute("DELETE FROM people WHERE full_name = ?", (full_name,))
            db.executemany("REPLACE INTO people VALUES (?, ?, ?, ?, ?)", [(full_name, p["login"], p["avatar"], p["commits"], p["last_at"]) for p in people])

    def top_people(self, text: str, kind: str, limit: int) -> dict[str, Any]:
        bot = "(login LIKE '%[bot]' OR login LIKE '%-bot')"
        where = {"humans": f"NOT {bot}", "bots": bot}.get(kind, "1")
        like = "%" + text.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%"
        with self.db() as db:
            rows = db.execute(f"SELECT login, MAX(avatar) avatar, SUM(commits) commits, MAX(last_at) last_at, COUNT(*) projects, {bot} bot, "
                              f"json_group_array(full_name) names FROM people WHERE {where} AND (login LIKE ? ESCAPE '\\' OR full_name LIKE ? ESCAPE '\\') "
                              "GROUP BY login ORDER BY commits DESC, projects DESC, login LIMIT ?", (like, like, limit)).fetchall()
            projects = db.execute("SELECT COUNT(DISTINCT full_name) FROM people").fetchone()[0]
        return {"items": [{**dict(r), "bot": bool(r["bot"]), "names": json.loads(r["names"])[:6]} for r in rows], "projects": projects}

    # Topics the user pinned

    def topics(self) -> list[str]:
        with self.db() as db:
            row = db.execute("SELECT value FROM meta WHERE key = 'topics'").fetchone()
        return json.loads(row[0]) if row else []

    def pin_topic(self, topic: str, on: bool) -> bool:
        """False when there is no room for one more."""
        with self.db(write=True) as db:
            row = db.execute("SELECT value FROM meta WHERE key = 'topics'").fetchone()
            topics = [t for t in (json.loads(row[0]) if row else []) if t != topic]
            if on and len(topics) >= MAX_TOPICS:
                return False
            db.execute("REPLACE INTO meta VALUES ('topics', ?)", (json.dumps([*topics, topic] if on else topics),))
        return True

    def import_repopulse(self, path: Path) -> int:
        """Copies the projects collected by the github-monitoring app, once. Its database is only read."""
        with self.db() as db:
            if db.execute("SELECT 1 FROM meta WHERE key = 'imported'").fetchone() or not path.is_file():
                return 0
        repos = []
        try:
            source = sqlite3.connect(f"{path.resolve().as_uri()}?mode=ro", uri=True, timeout=5)
            try:
                source.row_factory = sqlite3.Row
                topics: dict[int, list[str]] = {}
                for row in source.execute("SELECT repo_id, topic FROM repo_topics"):
                    topics.setdefault(row[0], []).append(row[1])
                # Ids 900101 to 900103 are that app's made-up offline samples
                for row in source.execute("SELECT * FROM repositories WHERE id NOT BETWEEN 900101 AND 900103"):
                    repos.append(to_repo({
                        "full_name": row["full_name"], "owner": {"login": row["owner"]}, "description": row["description"],
                        "language": "" if row["language"] == "Unknown" else row["language"], "topics": topics.get(row["id"]),
                        "stargazers_count": row["stars"], "forks_count": row["forks"], "open_issues_count": row["open_issues"],
                        "created_at": row["created_at"], "updated_at": row["updated_at"],
                    }, fetched_at=0))
            finally:
                source.close()
        except sqlite3.Error:
            return 0
        with self.db() as db:
            known = {r[0].lower() for r in db.execute("SELECT full_name FROM repos")}
        repos = [r for r in repos if r["full_name"].lower() not in known]
        self.save_repos(repos)
        with self.db() as db:
            db.execute("REPLACE INTO meta VALUES ('imported', ?)", (str(len(repos)),))
        return len(repos)

    # Saved instructions

    def instructions(self) -> list[dict]:
        with self.db() as db:
            rows = db.execute("SELECT * FROM instructions ORDER BY id DESC").fetchall()
        return [{"id": r["id"], "text": r["text"], "filters": json.loads(r["filters"]), "checked_at": r["checked_at"],
                 "seen": json.loads(r["seen"]), "fresh": json.loads(r["fresh"])} for r in rows]

    def add_instruction(self, text: str, filters: dict) -> None:
        with self.db() as db:
            db.execute("INSERT OR IGNORE INTO instructions (text, filters, created_at) VALUES (?, ?, ?)",
                       (text, json.dumps(filters), time.time()))

    def remove_instruction(self, item_id: int) -> bool:
        with self.db() as db:
            return db.execute("DELETE FROM instructions WHERE id = ?", (item_id,)).rowcount > 0

    def instruction_checked(self, item: dict, names: list[str]) -> list[str]:
        """Remembers the result; the first check only learns what exists, later ones report what is new."""
        known = {n.lower() for n in item["seen"]}
        # Until a check has learned what exists, nothing counts as new
        fresh = [n for n in names if n.lower() not in known] if item["checked_at"] and item["seen"] else []
        keep = (names + [n for n in item["seen"] if n not in names])[:500]
        shown = (fresh + [n for n in item["fresh"] if n not in fresh])[:20]
        with self.db() as db:
            db.execute("UPDATE instructions SET checked_at = ?, seen = ?, fresh = ? WHERE id = ?",
                       (time.time(), json.dumps(keep), json.dumps(shown), item["id"]))
        return fresh

    def instruction_failed(self, item: dict) -> None:
        """Remembers that a check was tried, so opening the page does not try again at once."""
        with self.db() as db:
            db.execute("UPDATE instructions SET checked_at = ? WHERE id = ?", (time.time(), item["id"]))

    # Watched projects

    def watched(self) -> list[dict]:
        with self.db() as db:
            rows = db.execute("SELECT w.full_name, w.checked_at, w.snapshot, r.data FROM watched w "
                              "LEFT JOIN repos r ON r.full_name = w.full_name ORDER BY w.added_at DESC").fetchall()
        return [{"full_name": r["full_name"], "checked_at": r["checked_at"], "snapshot": json.loads(r["snapshot"]),
                 "repo": json.loads(r["data"]) if r["data"] else None} for r in rows]

    def watch(self, full_name: str, on: bool) -> None:
        with self.db() as db:
            if on:
                db.execute("INSERT OR IGNORE INTO watched (full_name, added_at) VALUES (?, ?)", (full_name, time.time()))
            else:
                db.execute("DELETE FROM watched WHERE full_name = ?", (full_name,))
                db.execute("DELETE FROM changes WHERE full_name = ?", (full_name,))

    def watch_checked(self, item: dict, snapshot: dict[str, Any]) -> int:
        """Saves what a watched project looks like now and records every field that changed."""
        before = item["snapshot"]
        changed = [(item["full_name"], key, str(before[key]), str(value), time.time())
                   for key, value in snapshot.items() if key in before and before[key] != value]
        with self.db() as db:
            # A fact that could not be read this time keeps its old value; a project removed meanwhile gets no changes
            if not db.execute("UPDATE watched SET checked_at = ?, snapshot = ? WHERE full_name = ?",
                              (time.time(), json.dumps({**before, **snapshot}), item["full_name"])).rowcount:
                return 0
            db.executemany("INSERT INTO changes (full_name, field, old, new, at) VALUES (?, ?, ?, ?, ?)", changed)
            db.execute("DELETE FROM changes WHERE id <= (SELECT MAX(id) FROM changes) - 500")
        return len(changed)

    def changes(self, limit: int = 60) -> list[dict]:
        with self.db() as db:
            return [dict(r) for r in db.execute("SELECT full_name, field, old, new, at FROM changes ORDER BY id DESC LIMIT ?", (limit,))]
