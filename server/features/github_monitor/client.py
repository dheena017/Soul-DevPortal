"""GitHub API over HTTPS: cached answers, ETags, and clear messages about the hourly limit."""

from __future__ import annotations

import http.client
import json
import os
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime
from typing import Any, Optional

API = "https://api.github.com"
FILES = "https://raw.githubusercontent.com"
PAGES = "https://github.com"
MAX_BODY = 8 * 1024 * 1024
MISSING_AGE = 3600  # a project or file that is not there is asked for again after an hour at the latest
LIMITS_AGE = 60
_ABSENT = "null"  # what is saved for "not there"


class GitHubError(Exception):
    def __init__(self, message: str, status: int = 502):
        super().__init__(message)
        self.message, self.status = message, status


def _clock(stamp: float) -> str:
    return datetime.fromtimestamp(stamp).strftime("%H:%M")


class GitHubClient:
    """`cache` is anything with cache_get(url) -> (etag, body, saved_at) | None and cache_put(url, etag, body)."""

    def __init__(self, cache, token: Optional[str] = None):
        self._cache = cache
        self._token = (token if token is not None else os.environ.get("GITHUB_TOKEN", "")).strip()
        self.limits: dict[str, dict[str, int]] = {}
        self._paused: dict[str, float] = {}  # GitHub asked for a pause ("Retry-After") until this time
        self._lock = threading.Lock()
        self._asking: dict[str, threading.Lock] = {}
        self._limits_read = 0.0

    @property
    def signed_in(self) -> bool:
        return bool(self._token)

    def _open(self, request: urllib.request.Request):
        return urllib.request.urlopen(request, timeout=20)

    def _note_limits(self, headers) -> None:
        try:
            name = headers.get("x-ratelimit-resource") or "core"
            found = {"remaining": int(headers["x-ratelimit-remaining"]), "limit": int(headers["x-ratelimit-limit"]),
                     "reset": int(headers["x-ratelimit-reset"])}
        except (KeyError, TypeError, ValueError, AttributeError):
            return
        with self._lock:
            known = self.limits.get(name)
            # Answers can arrive out of order; within one hour the number only goes down
            if known and known["reset"] == found["reset"]:
                found["remaining"] = min(found["remaining"], known["remaining"])
            self.limits[name] = found

    def budget(self) -> dict[str, dict[str, int]]:
        """The known limits, as they are now: a limit whose hour is over is full again."""
        now = time.time()
        with self._lock:
            return {name: ({**value, "remaining": value["limit"]} if value["reset"] <= now else dict(value)) for name, value in self.limits.items()}

    def read_limits(self) -> dict[str, dict[str, int]]:
        """Asks GitHub how many requests are left. This question itself is free; it is asked at most once a minute."""
        if time.time() - self._limits_read >= LIMITS_AGE:
            self._limits_read = time.time()
            headers = {"User-Agent": "repo-monitor", "Accept": "application/vnd.github+json"}
            if self._token:
                headers["Authorization"] = f"Bearer {self._token}"
            try:
                with self._open(urllib.request.Request(f"{API}/rate_limit", headers=headers)) as response:
                    resources = json.loads(response.read(MAX_BODY)).get("resources") or {}
                with self._lock:
                    for name in ("core", "search"):
                        value = resources.get(name)
                        if isinstance(value, dict) and {"remaining", "limit", "reset"} <= set(value):
                            self.limits[name] = {k: int(value[k]) for k in ("remaining", "limit", "reset")}
            except (OSError, ValueError, AttributeError, TypeError, http.client.HTTPException):
                pass
        return self.budget()

    def get(self, path: str, params: Optional[dict[str, Any]] = None, *, max_age: float = 900, missing: Any = None) -> Any:
        """JSON (or README text) for a path; `missing` is returned for 404 and for an empty repository."""
        return self._get(f"{API}{path}" + (f"?{urllib.parse.urlencode(params)}" if params else ""), path.endswith("/readme"), max_age, missing)

    def file(self, full_name: str, branch: str, path: str, *, max_age: float = 3600) -> str:
        """The text of one file, or "". Files do not count towards GitHub's hourly limit."""
        return self._get(f"{FILES}/{full_name}/{urllib.parse.quote(branch)}/{urllib.parse.quote(path)}", True, max_age, "")

    def page(self, path: str, *, max_age: float = 900) -> str:
        """The text of a public GitHub page, such as a feed, or "". Pages do not count towards the hourly limit either."""
        return self._get(f"{PAGES}{path}", True, max_age, "")

    def used_up(self, name: str = "core") -> bool:
        if self._paused.get(name, 0) > time.time():
            return True
        limit = self.limits.get(name)
        return bool(limit) and limit["remaining"] <= 0 and limit["reset"] > time.time()

    @staticmethod
    def _saved(saved, missing: Any) -> Any:
        return missing if saved[1] == _ABSENT else json.loads(saved[1])

    def _get(self, url: str, raw: bool, max_age: float, missing: Any) -> Any:
        # The same question asked twice at once (two views, a double click) is sent once; the second gets the saved answer
        with self._lock:
            asking = self._asking.setdefault(url, threading.Lock())
        with asking:
            return self._ask(url, raw, max_age, missing)

    def _ask(self, url: str, raw: bool, max_age: float, missing: Any) -> Any:
        saved = self._cache.cache_get(url)
        if saved:
            age = min(max_age, MISSING_AGE) if saved[1] == _ABSENT else max_age
            if time.time() - saved[2] < age:
                return self._saved(saved, missing)
        name = "search" if url.startswith(f"{API}/search/") else "core" if url.startswith(API) else "pages"
        if url.startswith(API) and self.used_up(name):  # asking again would only be refused
            if saved:
                return self._saved(saved, missing)
            raise GitHubError(self._limit_message(name), 429)
        headers = {"User-Agent": "repo-monitor"}
        if url.startswith(API):
            headers.update({"Accept": "application/vnd.github.raw+json" if raw else "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28"})
        if self._token and url.startswith(API):
            headers["Authorization"] = f"Bearer {self._token}"
        if saved and saved[0]:
            headers["If-None-Match"] = saved[0]
        try:
            with self._open(urllib.request.Request(url, headers=headers)) as response:
                self._note_limits(response.headers)
                if response.status == 202:  # GitHub is still counting; it has the numbers in a moment
                    if saved:
                        return self._saved(saved, missing)
                    raise GitHubError("GitHub is still counting this. Try again in a minute.", 503)
                if response.status == 204:
                    self._cache.cache_put(url, "", _ABSENT)
                    return missing
                body = response.read(MAX_BODY)
                data = body.decode("utf-8", "replace") if raw else json.loads(body)
                etag = response.headers.get("etag") or ""
        except urllib.error.HTTPError as error:
            self._note_limits(error.headers)
            if error.code == 304 and saved:
                self._cache.cache_put(url, *saved[:2])
                return self._saved(saved, missing)
            if error.code in (404, 409, 410, 451):
                # Remembered, so a lost project or a missing file is not asked for on every look
                self._cache.cache_put(url, "", _ABSENT)
                return missing
            if error.code in (403, 429) and self._is_limit(error, name):
                if saved:
                    return self._saved(saved, missing)
                raise GitHubError(self._limit_message(name), 429) from None
            if saved:  # anything else GitHub says is a passing problem when an older answer exists
                return self._saved(saved, missing)
            if error.code == 403:
                raise GitHubError("GitHub refuses to show this part.", 403) from None
            if error.code == 401:
                raise GitHubError("GitHub does not accept the saved GITHUB_TOKEN.", 401) from None
            if error.code == 422:
                raise GitHubError("GitHub could not understand this search. Try fewer words.", 400) from None
            raise GitHubError(f"GitHub had a problem (error {error.code}). Try again later.") from None
        except (OSError, ValueError, http.client.HTTPException):
            if saved:
                return self._saved(saved, missing)
            raise GitHubError("GitHub cannot be reached. Check the internet connection.", 503) from None
        self._cache.cache_put(url, etag, json.dumps(data))
        return data

    def _is_limit(self, error: urllib.error.HTTPError, name: str) -> bool:
        """403 is also how GitHub says "not allowed" or "too large"; only some of them are about the limit."""
        headers = error.headers
        wait = (headers.get("retry-after") or "").strip() if headers else ""
        if wait.isdigit():
            self._paused[name] = time.time() + int(wait)
            return True
        if error.code == 429 or (headers and headers.get("x-ratelimit-remaining") == "0"):
            return True
        try:
            text = error.read(4096).decode("utf-8", "replace").lower()
        except (OSError, AttributeError, http.client.HTTPException):
            text = ""
        if "rate limit" in text:
            self._paused[name] = max(self._paused.get(name, 0), time.time() + 60)
            return True
        return False

    def _limit_message(self, name: str = "core") -> str:
        known = self.limits.get(name)
        until = max(self._paused.get(name, 0), known["reset"] if known and known["remaining"] <= 0 else 0)
        if until > time.time():
            minutes = max(1, round((until - time.time()) / 60))
            wait = f"It resets at {_clock(until)}, in about {minutes} minute{'s' if minutes > 1 else ''}."
        else:
            wait = "Try again in a few minutes."
        if name == "pages":
            return "GitHub's pages are busy. Try again in a few minutes."
        if name == "search":
            return f"GitHub allows only a few searches a minute. {wait} Saved projects still work."
        extra = "" if self._token else " Setting GITHUB_TOKEN raises the limit from 60 to 5,000 requests an hour."
        return f"GitHub's request limit is used up. {wait} Saved projects still work.{extra}"
