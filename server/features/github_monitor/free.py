"""Facts about a project from GitHub's public pages, which do not count towards the hourly limit of its API."""

from __future__ import annotations

import html
import json
import os
import re
import subprocess
import tempfile
import time
from collections import Counter
from pathlib import Path
import xml.etree.ElementTree as ET
from typing import Any, Optional

from features.github_monitor.client import GitHubError
from features.github_monitor.downloads import _HIDDEN, remove_tree, stop_tree

_ATOM = {"a": "http://www.w3.org/2005/Atom", "m": "http://search.yahoo.com/mrss/"}
README_NAMES = ("README.md", "readme.md", "Readme.md", "README.rst", "README", "README.txt", "docs/README.md", ".github/README.md")


def _entries(text: str) -> list[ET.Element]:
    if not text or "<!DOCTYPE" in text[:500] or "<!ENTITY" in text:
        return []
    try:
        return ET.fromstring(text.encode()).findall("a:entry", _ATOM)
    except ET.ParseError:
        return []


def _text(entry: ET.Element, path: str) -> str:
    return " ".join((entry.findtext(path, "", _ATOM) or "").split())


def current_name(client: Any, full_name: str, max_age: float) -> str:
    """The name a project has now: GitHub sends an old address on to the new one. "" when it cannot be read."""
    try:
        text = client.page(f"/{full_name}/commits.atom", max_age=max_age)
    except GitHubError:
        return ""
    match = re.search(r'href="https://github\.com/([\w.-]+/[\w.-]+)/commits', text)
    return match[1] if match else ""


def _plain(markup: str) -> str:
    markup = re.sub(r"<li\b[^>]*>", "\n- ", markup, flags=re.I)
    markup = re.sub(r"</(?:p|h\d|ul|ol|pre|div)>|<br\s*/?>", "\n", markup, flags=re.I)
    return re.sub(r"\s*\n\s*", "\n", html.unescape(re.sub(r"<[^>]+>", "", markup))).strip()


def commits(client: Any, full_name: str, max_age: float) -> list[dict]:
    """The newest commits, in the shape of the API's answer. Empty when the page could not be read."""
    try:
        entries = _entries(client.page(f"/{full_name}/commits.atom", max_age=max_age))
    except GitHubError:
        return []
    found = []
    for entry in entries:
        picture = entry.find("m:thumbnail", _ATOM)
        # Only people with an account have an address
        login = _text(entry, "a:author/a:name") if _text(entry, "a:author/a:uri") else ""
        found.append({
            "sha": _text(entry, "a:id").rsplit("/", 1)[-1],
            "commit": {"message": _text(entry, "a:title"), "author": {"name": _text(entry, "a:author/a:name"), "date": _text(entry, "a:updated")}},
            "author": {"login": login, "avatar_url": picture.get("url") if picture is not None else ""} if login else None,
        })
    return found


def releases(client: Any, full_name: str, max_age: float) -> Optional[list[dict]]:
    try:
        text = client.page(f"/{full_name}/releases.atom", max_age=max_age)
    except GitHubError:
        return None
    if not text:
        return None
    return [{"name": _text(e, "a:title"), "tag_name": _text(e, "a:id").rsplit("/", 1)[-1], "published_at": _text(e, "a:updated"),
             "body": _plain(e.findtext("a:content", "", _ATOM) or "")} for e in _entries(text)[:6]]


def readme(client: Any, full_name: str, branch: str, max_age: float) -> str:
    """The README, tried under its usual names. "" when none of them exists; GitHubError when GitHub cannot be reached."""
    for name in README_NAMES:
        text = client.file(full_name, branch or "HEAD", name, max_age=max_age)
        # A README that is a link to another file arrives as that file's path, such as "packages/next/README.md"
        target = text.strip()
        if re.fullmatch(r"[\w./-]+\.(?:md|markdown|rst|txt)", target, re.I) and ".." not in target.split("/") and not target.startswith("/"):
            text = client.file(full_name, branch or "HEAD", target, max_age=max_age) or text
        if text.strip():
            return text
    return ""


NAMES_WAIT = 12  # seconds


def file_names(store: Any, full_name: str, max_age: float) -> list[str]:
    """Every file of the newest version. git reads only the names, not the files, and does not use the hourly limit."""
    key = f"files:{full_name.lower()}"
    saved = store.cache_get(key)
    if saved and time.time() - saved[2] < max_age:
        return json.loads(saved[1])
    folder = Path(tempfile.mkdtemp(prefix="soul-names-"))
    env = {**os.environ, "GIT_TERMINAL_PROMPT": "0", "GCM_INTERACTIVE": "never", "GIT_NO_LAZY_FETCH": "1"}
    quiet = {"stdin": subprocess.DEVNULL, "stderr": subprocess.DEVNULL, "env": env, **_HIDDEN}
    try:
        process = subprocess.Popen(["git", "clone", "--quiet", "--depth", "1", "--filter=blob:none", "--no-checkout", "--no-recurse-submodules", "--",
                                    f"https://github.com/{full_name}.git", str(folder / "r")], stdout=subprocess.DEVNULL, **quiet)
        try:
            process.wait(timeout=NAMES_WAIT)
        except subprocess.TimeoutExpired:
            # A very big project; the report shows what it has instead of keeping the page waiting, and does not try again soon
            stop_tree(process)
            process.wait()
            if not saved:
                store.cache_put(key, "", "[]")
            return json.loads(saved[1]) if saved else []
        if process.returncode:
            return json.loads(saved[1]) if saved else []
        listed = subprocess.run(["git", "-C", str(folder / "r"), "ls-tree", "-r", "-z", "--name-only", "HEAD"], stdout=subprocess.PIPE, timeout=30, **quiet)
        names = [n for n in listed.stdout.decode("utf-8", "replace").split("\0") if n]
    except (OSError, subprocess.SubprocessError):
        return []
    finally:
        remove_tree(folder)
    if names:
        store.cache_put(key, "", json.dumps(names))
    return names


def first_folder(names: list[str]) -> list[dict]:
    folders = {n.split("/", 1)[0] for n in names if "/" in n}
    return [{"name": n, "type": "dir"} for n in folders] + [{"name": n, "type": "file"} for n in names if "/" not in n]


_LANGUAGES = {
    "py": "Python", "js": "JavaScript", "jsx": "JavaScript", "mjs": "JavaScript", "cjs": "JavaScript", "ts": "TypeScript", "tsx": "TypeScript", "go": "Go",
    "rs": "Rust", "java": "Java", "kt": "Kotlin", "swift": "Swift", "c": "C", "h": "C", "cpp": "C++", "cc": "C++", "hpp": "C++", "cs": "C#", "rb": "Ruby",
    "php": "PHP", "dart": "Dart", "scala": "Scala", "lua": "Lua", "sh": "Shell", "ps1": "PowerShell", "html": "HTML", "css": "CSS", "scss": "SCSS",
    "vue": "Vue", "svelte": "Svelte", "ipynb": "Jupyter Notebook", "ex": "Elixir", "exs": "Elixir", "hs": "Haskell", "zig": "Zig", "r": "R", "sql": "SQL"}


def languages(names: list[str]) -> dict[str, int]:
    """How many files each language has. GitHub itself counts letters, so these shares are only an estimate."""
    return dict(Counter(_LANGUAGES[end] for n in names if (end := n.rsplit(".", 1)[-1].lower()) in _LANGUAGES))


def community(names: list[str]) -> dict[str, Any]:
    """The files GitHub looks for, in the first folder, .github and docs, in the shape of the API's answer."""
    near = [n.lower().removeprefix(".github/").removeprefix("docs/") for n in names]

    def there(start: str) -> bool:
        return any(n.startswith(start) for n in near)
    files = {"readme": there("readme"), "license": there("licen") or there("copying"), "contributing": there("contributing"),
             "code_of_conduct": there("code_of_conduct"), "issue_template": there("issue_template"), "pull_request_template": there("pull_request_template")}
    return {"health_percentage": round(100 * sum(files.values()) / len(files)), "files": files}


def issues(client: Any, full_name: str, max_age: float) -> Optional[list[dict]]:
    """The newest open issues. The search has a limit of its own: 10 requests a minute."""
    try:
        found = client.get("/search/issues", {"q": f"repo:{full_name} is:open is:issue", "sort": "created", "order": "desc", "per_page": 12}, max_age=max_age)
    except GitHubError:
        return None
    return found.get("items") if found else None


def people(newest: list[dict]) -> list[dict]:
    """Who made the newest commits, for when the full list of contributors is not available."""
    found: dict[str, dict] = {}
    for commit in newest:
        author = commit.get("author") or {}
        name = author.get("login") or ((commit.get("commit") or {}).get("author") or {}).get("name")
        if name:
            person = found.setdefault(name, {"login": name, "contributions": 0, "avatar_url": author.get("avatar_url") or "",
                                             "type": "User" if author.get("login") else "Anonymous"})
            person["contributions"] += 1
    return sorted(found.values(), key=lambda p: -p["contributions"])
