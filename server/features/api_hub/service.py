"""Free API Hub: searches the catalog, runs a request to a listed API and describes the shape of the answer."""

from __future__ import annotations

import gzip
import json
import re
import threading
import time
import unicodedata
import zlib
from collections import Counter
from contextlib import contextmanager
from pathlib import Path
from typing import Any, Iterator, Optional
from urllib.parse import quote, unquote_plus, urlencode, urljoin, urlsplit, urlunsplit

from database.connection import get_db_connection
from shared import safe_http

CATALOG = Path(__file__).with_name("catalog.json.gz")
METHODS = {"GET", "HEAD", "POST", "PUT", "PATCH", "DELETE"}
MAX_TEXT = 400_000
# Characters that already have a meaning in an address; everything else is escaped
AS_WRITTEN = "%/:@!$&'()*+,;=~?[]|"
SCHEMA = """
CREATE TABLE IF NOT EXISTS checks (slug TEXT PRIMARY KEY, state TEXT NOT NULL, status INTEGER, milliseconds INTEGER, message TEXT NOT NULL, at REAL NOT NULL);
CREATE TABLE IF NOT EXISTS favorites (slug TEXT PRIMARY KEY, at REAL NOT NULL);
"""


class ApiHubError(Exception):
    def __init__(self, message: str, status: int = 400):
        super().__init__(message)
        self.message, self.status = message, status


def plain_words(text: str) -> str:
    """Lower case, without accents or punctuation, so "Pokémon" and "open-meteo" are found however they are typed."""
    text = "".join(c for c in unicodedata.normalize("NFKD", text) if not unicodedata.combining(c))
    return " ".join(re.findall(r"[^\W_]+", text.casefold()))


def sendable(text: str) -> str:
    """Half characters such as \\ud83d are valid in JSON but cannot be sent as UTF-8, so they are written as escapes."""
    return text.encode("utf-8", "backslashreplace").decode("utf-8")


def unpack(body: bytes, encoding: str) -> tuple[bytes, bool]:
    """Some servers compress without being asked. Gives the content, and whether it was cut at the size limit."""
    if encoding not in ("gzip", "x-gzip", "deflate"):
        return body, False
    try:
        content = zlib.decompressobj(47).decompress(body, safe_http.MAX_BODY + 1)
    except zlib.error:
        return body, False
    return content[:safe_http.MAX_BODY], len(content) > safe_http.MAX_BODY


def as_text(body: bytes, kind: str, charset: str, cut: bool) -> Optional[str]:
    """The answer as text, or None when it is not text."""
    if kind.startswith(("image/", "audio/", "video/", "font/")) and "xml" not in kind:
        return None if body else ""
    text = None
    if charset:
        try:
            text = body.decode(charset, "replace")
        except (LookupError, UnicodeError):
            pass
    if text is None:
        try:
            # A cut answer may end in the middle of a character
            text = body.decode("utf-8", "strict" if not cut else "ignore")
        except UnicodeDecodeError:
            if not (kind.startswith("text/") or "xml" in kind or "json" in kind):
                return None
            text = body.decode("utf-8", "replace")
    return None if "\0" in text else text


def structure(value: Any, path: str = "", depth: int = 0, rows: Optional[list] = None) -> list[dict[str, str]]:
    """Lists every field of a JSON answer as {path, type, example}. Lists are described by their first items."""
    rows = [] if rows is None else rows
    if len(rows) >= 300:
        return rows
    if isinstance(value, dict):
        if path:
            rows.append({"path": sendable(path), "type": "object", "example": f"{len(value)} field{'' if len(value) == 1 else 's'}"})
        if depth < 8:
            for key, inner in list(value.items())[:100]:
                structure(inner, f"{path}.{key}" if path else str(key), depth + 1, rows)
    elif isinstance(value, list):
        rows.append({"path": sendable(path) or "(answer)", "type": "list", "example": f"{len(value)} item{'' if len(value) == 1 else 's'}"})
        if value and depth < 8:
            first = value[0]
            if isinstance(first, dict):
                # Items may differ, so fields are gathered from several of them
                first = {}
                for item in value[:20]:
                    for key, inner in item.items() if isinstance(item, dict) else ():
                        if first.get(key) is None:
                            first[key] = inner
                for key, inner in list(first.items())[:100]:
                    structure(inner, f"{path}[].{key}", depth + 1, rows)
            else:
                structure(first, f"{path}[]", depth + 1, rows)
    else:
        kind = "null" if value is None else "true/false" if isinstance(value, bool) else "number" if isinstance(value, (int, float)) else "text"
        rows.append({"path": sendable(path) or "(answer)", "type": kind, "example": sendable(str(value)[:80])})
    return rows


class ApiHub:
    def __init__(self, db_path: Path, catalog: Path = CATALOG, send=safe_http.request):
        self._db_path, self._catalog, self._send = db_path, catalog, send
        self._lock = threading.Lock()
        self._apis: dict[str, dict[str, Any]] = {}
        self._texts: dict[str, str] = {}
        self._names: dict[str, str] = {}

    @contextmanager
    def _db(self) -> Iterator[Any]:
        conn = get_db_connection(self._db_path)
        try:
            conn.executescript(SCHEMA)
            with conn:
                yield conn
        finally:
            conn.close()

    def _all(self) -> dict[str, dict[str, Any]]:
        with self._lock:
            if not self._apis:
                try:
                    items = json.loads(gzip.decompress(self._catalog.read_bytes()))
                except (OSError, EOFError, ValueError, zlib.error):
                    raise ApiHubError("The list of APIs is missing or damaged.", 500) from None
                self._names = {i["slug"]: plain_words(i["name"]) for i in items}
                # The name is added once more in one piece, so "openmeteo" is found too
                self._texts = {i["slug"]: plain_words(" ".join([i["name"], i.get("description", ""), i["category"], *i.get("tags", [])]))
                               + " " + self._names[i["slug"]].replace(" ", "") for i in items}
                self._apis = {i["slug"]: i for i in items}
        return self._apis

    def _api(self, slug: str) -> dict[str, Any]:
        api = self._all().get(slug)
        if not api:
            raise ApiHubError("This API is not in the catalog.", 404)
        return api

    def _saved(self) -> tuple[dict[str, dict], set[str]]:
        with self._db() as db:
            return {r["slug"]: dict(r) for r in db.execute("SELECT * FROM checks")}, {r[0] for r in db.execute("SELECT slug FROM favorites")}

    def list(self, text: str = "", category: str = "", auth: str = "", only: str = "", limit: int = 40, offset: int = 0) -> dict[str, Any]:
        apis = self._all()
        checks, favorites = self._saved()
        query = plain_words(text)
        words = query.split()
        found, categories = [], Counter()
        for slug, api in apis.items():
            if not all(w in self._texts[slug] for w in words) or (auth and api["auth_type"] != auth):
                continue
            if only == "documented" and not api["documented"]:
                continue
            if only == "favorites" and slug not in favorites:
                continue
            if only == "working" and checks.get(slug, {}).get("state") != "works":
                continue
            categories[api["category"]] += 1
            if not category or api["category"] == category:
                found.append(api)

        def rank(api: dict) -> tuple:
            name, everything = self._names[api["slug"]], f" {self._texts[api['slug']]}"
            return (bool(query) and name != query, not name.startswith(query), not all(f" {w}" in f" {name}" for w in words),
                    not all(f" {w}" in everything for w in words), not api["documented"], api["auth_type"] != "none")

        found.sort(key=rank if words else lambda api: (not api["documented"], api["auth_type"] != "none"))
        keys = ("slug", "name", "description", "category", "auth_type", "pricing_tier", "documented", "https", "cors_supported")
        return {"items": [{**{k: api.get(k) for k in keys}, "endpoints": len(api["endpoints"]), "host": urlsplit(api["base_url"]).hostname or "", "favorite": api["slug"] in favorites,
                           "check": checks.get(api["slug"])} for api in found[offset:offset + limit]],
                "total": len(found), "all": len(apis), "categories": [{"name": n, "count": c} for n, c in sorted(categories.items())]}

    def detail(self, slug: str) -> dict[str, Any]:
        api = self._api(slug)
        checks, favorites = self._saved()
        sample = api.get("sample_response")
        endpoints = [{**e, "url": self._address(api, e)} for e in api["endpoints"]]
        similar = [{"slug": a["slug"], "name": a["name"]} for a in self._all().values()
                   if a["category"] == api["category"] and a["documented"] and a["slug"] != slug][:6]
        return {**api, "endpoints": endpoints, "favorite": slug in favorites, "check": checks.get(slug), "similar": similar,
                "sample_structure": structure(sample) if sample else []}

    def favorite(self, slug: str, on: bool) -> None:
        self._api(slug)
        with self._db() as db:
            if on:
                db.execute("INSERT OR IGNORE INTO favorites VALUES (?, ?)", (slug, time.time()))
            else:
                db.execute("DELETE FROM favorites WHERE slug = ?", (slug,))

    # Requests

    @staticmethod
    def _address(api: dict, endpoint: dict) -> str:
        path = endpoint["path"]
        return path if path.startswith(("http://", "https://")) else urljoin(api["base_url"].rstrip("/") + "/", path.lstrip("/"))

    def _hosts(self, api: dict) -> set[str]:
        return {urlsplit(u).hostname or "" for u in [api["base_url"], *(self._address(api, e) for e in api["endpoints"])]} - {""}

    def run(self, slug: str, method: str, url: str, params: dict[str, str], headers: dict[str, str], body: Optional[str]) -> dict[str, Any]:
        """Sends one request to a listed API. Keys typed by the user are used once and never saved."""
        api = self._api(slug)
        if method not in METHODS:
            raise ApiHubError("This method is not supported.")
        try:
            parts = urlsplit(url.strip())
            host = parts.hostname
            path, written = quote(parts.path, safe=AS_WRITTEN), quote(parts.query, safe=AS_WRITTEN)
            added = urlencode(params, quote_via=quote)
            data = body.encode("utf-8") if body and method not in ("GET", "HEAD") else None
        except UnicodeError:
            raise ApiHubError("The request contains a broken character.") from None
        except ValueError:
            host = None
        if host not in self._hosts(api):
            raise ApiHubError(f"The address must stay on {' or '.join(sorted(self._hosts(api)))}.")
        # The address is kept as written: some APIs treat "a,b" and "a%2Cb", or "x" and "x=", differently
        kept = [p for p in written.split("&") if p and unquote_plus(p.split("=")[0]) not in params]
        address = urlunsplit((parts.scheme, parts.netloc, path, "&".join([*kept, *([added] if added else [])]), ""))
        try:
            reply = self._send(method, address, headers, data)
        except safe_http.UnsafeRequest as error:
            raise ApiHubError(str(error)) from None
        except safe_http.RequestFailed as error:
            raise ApiHubError(str(error), 502) from None
        known = {k.lower(): v for k, v in reply.headers.items()}
        kind = known.get("content-type", "").split(";")[0].strip().lower()
        charset = re.search(r"charset\s*=\s*[\"']?([\w.:-]+)", known.get("content-type", ""), re.I)
        content, cut = unpack(reply.body, known.get("content-encoding", "").strip().lower())
        cut = cut or reply.cut
        result: dict[str, Any] = {"status": reply.status, "milliseconds": reply.milliseconds, "size": len(reply.body), "cut": cut,
                                  "type": kind, "headers": reply.headers, "structure": [], "is_json": False,
                                  "moved_to": reply.url if reply.url != address else ""}
        text = as_text(content, kind, charset[1] if charset else "", cut)
        try:
            try:
                data = json.loads(content)
            except UnicodeDecodeError:
                data = json.loads(text or "")
            text = json.dumps(data, indent=2, ensure_ascii=False)
            result.update(is_json=True, structure=structure(data))
        except (ValueError, RecursionError):
            if text is None:
                text = f"The answer is {kind or 'not text'}, {len(content):,} bytes, so it is not shown."
        result.update(text=sendable(text[:MAX_TEXT]), shortened=len(text) > MAX_TEXT)
        return result

    def check(self, slug: str) -> dict[str, Any]:
        """Asks the API once and remembers whether it answered."""
        api = self._api(slug)
        endpoint = next((e for e in api["endpoints"] if e["method"] == "GET"), None)
        url = self._address(api, endpoint) if endpoint else api["base_url"]
        # A site's home page answering says nothing about its API
        real = bool(endpoint and (endpoint["path"].strip("/") or endpoint["params"]))
        params = {k: self._plain(v) for k, v in (endpoint["params"] if endpoint else {}).items()}
        status = milliseconds = None
        try:
            reply = self.run(slug, "GET", url, params, dict(endpoint["headers"]) if endpoint else {}, None)
            status, milliseconds = reply["status"], reply["milliseconds"]
            if status < 300:
                state = "works" if real else "online"
                message = "The API answered." if real else "The site is online; no endpoint is listed to test."
            elif status < 400:
                state, message = "online", "It is online, but sends this request to another address."
            elif status in (401, 403):
                state, message = "online", "It is online and asks for a key or blocks automatic requests."
            elif status == 429:
                state, message = "online", "It is online, but limits how often it may be asked."
            elif status < 500:
                state, message = "online", f"It is online, but refused this request ({status})."
            else:
                state, message = "down", f"The server has a problem ({status})."
        except ApiHubError as error:
            state, message = "down", error.message
        with self._db() as db:
            db.execute("REPLACE INTO checks VALUES (?, ?, ?, ?, ?, ?)", (slug, state, status, milliseconds, message, time.time()))
        return {"slug": slug, "state": state, "status": status, "milliseconds": milliseconds, "message": message, "at": time.time()}

    @staticmethod
    def _plain(value: Any) -> str:
        return str(value).lower() if isinstance(value, bool) else str(value)
