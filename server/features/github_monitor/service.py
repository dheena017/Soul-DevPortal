"""GitHub Monitor: finds projects from an instruction, reports on one, watches for changes and downloads."""

from __future__ import annotations

import threading
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from typing import Any, Optional

from features.github_monitor import free, local_ai
from features.github_monitor.client import GitHubClient, GitHubError
from features.github_monitor.downloads import Downloads
from features.github_monitor.inside import look_inside
from features.github_monitor.instructions import build_query, clean_full_name, describe, empty_filters, from_address, parse, project_addresses, read
from features.github_monitor.readme import layout, tidy
from features.github_monitor.store import Store, days_since, score_repo, to_repo
from shared.extractors.markdown_parser import parse_markdown_to_blocks
from shared.paths import DATA_DIR, PROJECTS_ROOT, WORKSPACE_ROOT

HOUR = 3600
REPORT_AGE = 6 * HOUR  # a report costs up to 7 of the 60 requests an hour, so it is kept; Refresh reads it again
README_SHOWN = 60_000
BATCH = 30  # projects GitHub can describe in one search request
LOOK_UPS = 5  # single look-ups for projects its search does not know
_GOOD, _WARN, _BAD = "good", "warn", "bad"


class GitHubMonitor:
    def __init__(self, store: Store, client: GitHubClient, downloads: Downloads, ai=local_ai, old_database=None):
        self.store, self.client, self.downloads, self.ai = store, client, downloads, ai
        self._old_database = old_database
        self._checking = threading.Lock()

    def status(self) -> dict[str, Any]:
        if self._old_database:
            self.store.import_repopulse(self._old_database)
        return {"limits": self.client.budget(), "signed_in": self.client.signed_in, "ai_model": self.ai.model(),
                "folder": str(self.downloads.folder), "total": self.store.list_repos("", "", "", 1, 0)["total"]}

    def limits(self) -> dict[str, Any]:
        """How many GitHub requests are left. Asking costs nothing."""
        return {"limits": self.client.read_limits(), "signed_in": self.client.signed_in}

    # Finding projects

    def _mark(self, repos: list[dict]) -> list[dict]:
        watched = {w["full_name"].lower() for w in self.store.watched()}
        return [{**r, "watched": r["full_name"].lower() in watched, "downloaded": self.downloads.is_here(r["full_name"])} for r in repos]

    def _search(self, filters: dict[str, Any], page: int = 1, max_age: float = 300) -> tuple[list[dict], int]:
        params: dict[str, Any] = {"q": build_query(filters), "per_page": 30, "page": page}
        if filters["sort"] != "best":
            params.update(sort=filters["sort"], order="desc")
        answer = self.client.get("/search/repositories", params, max_age=max_age, missing={}) or {}
        repos = [to_repo(raw) for raw in answer.get("items", [])]
        self.store.save_repos(repos)
        # GitHub never hands out more than the first 1,000 results
        return repos, min(int(answer.get("total_count") or 0), 1000)

    def search(self, instruction: str, use_ai: bool = False, page: int = 1) -> dict[str, Any]:
        names = project_addresses(instruction)
        name = clean_full_name(instruction)
        if name and len(names) < 2:
            try:
                repos = [self._facts(name, 300)[0]]
            except GitHubError as error:
                if error.status != 404:
                    raise
                repos = []
            note = "" if repos else f"GitHub has no public project called {name}. It may be private, renamed or removed."
            return {"items": self._mark(repos), "total": len(repos), "understood": [name], "query": instruction, "by_ai": False, "note": note}
        if len(names) > 1:
            found = self.refresh(names[:BATCH])
            unknown = [n for n in names[:BATCH] if n.lower() not in {i["asked"].lower() for i in found["items"]}]
            note = f"Not found on GitHub: {', '.join(unknown)}." if unknown else ""
            if len(names) > BATCH:
                note = f"{note} Only the first {BATCH} addresses were read.".strip()
            return {"items": found["items"], "total": len(found["items"]), "understood": [f"{len(names)} addresses"], "query": instruction,
                    "by_ai": False, "note": found["problem"] or note}
        try:
            address = from_address(instruction)
        except ValueError as error:
            raise GitHubError(str(error), 400) from None
        filters = self.ai.filters_for(instruction) if use_ai and not address else None
        by_ai = filters is not None
        if filters:
            # A small model often fills filters nobody asked for, so it only chooses the words; numbers, dates, licence and owner come from the rules
            filters = {**parse(instruction), **{k: filters[k] for k in ("keywords", "language", "topic")}}
        filters = filters or address or read(instruction)
        repos, total = self._search(filters, page)
        note = "" if by_ai or address or not use_ai else "The local AI model gave no usable answer, so the built-in rules were used."
        return {"items": self._mark(repos), "total": total, "understood": describe(filters), "query": build_query(filters),
                "by_ai": by_ai, "note": note}

    def refresh(self, names: list[str], look_up: bool = True) -> dict[str, Any]:
        """Reads saved or new projects from GitHub again: all in one request, then the ones that request did not know.

        Without `look_up` only the search is used, which does not touch the hourly limit.
        Each item has the name it was `asked` for, which is an older one when the project moved. `gone` are no longer public.
        """
        got: dict[str, dict] = {}
        gone: list[str] = []
        problem = ""
        try:
            query = " ".join([*(f"repo:{n}" for n in names), "fork:true"])
            try:
                answer = self.client.get("/search/repositories", {"q": query, "per_page": BATCH}, max_age=300, missing={}) or {}
            except GitHubError as error:
                if error.status != 400:  # 400 means that the search knows none of them
                    raise
                answer = {}
            known = {raw["full_name"].lower(): raw for raw in answer.get("items", [])}
            got = {n: to_repo(known[n.lower()]) for n in names if n.lower() in known}
            before = self.store.saved_repos([n for n in names if n not in got])
            # Projects already known to be lost are asked about last, so they cannot keep the others from being read
            for name in sorted((n for n in names if n not in got), key=lambda n: bool((before.get(n.lower()) or {}).get("gone")))[:LOOK_UPS if look_up else 0]:
                raw = self.client.get(f"/repos/{name}", max_age=300)
                if raw:
                    got[name] = to_repo(raw)
                    self.store.rename(name, raw["full_name"])
                else:
                    gone.append(name)
        except GitHubError as error:
            problem = error.message
        # Remembered as gone, so opening the catalogue does not ask for them again every time
        self.store.update_repos([{**r, "gone": True, "fetched_at": time.time()} for r in self.store.saved_repos(gone).values()])
        saved = self.store.saved_repos([r["full_name"] for r in got.values()])
        self.store.update_repos(list(got.values()))
        self.store.save_repos([r for r in got.values() if r["full_name"].lower() not in saved])
        asked = {repo["full_name"]: name for name, repo in got.items()}
        items = self._mark(list({r["full_name"]: r for r in got.values()}.values()))
        return {"items": [{**i, "asked": asked[i["full_name"]]} for i in items], "gone": gone, "problem": problem}

    def collection(self, text: str, language: str, sort: str, limit: int, offset: int, topic: str = "", **filters: Any) -> dict[str, Any]:
        found = self.store.list_repos(text, language, sort, limit, offset, topic, **filters)
        for repo in found["items"]:
            # Saved scores get old, because part of the score is how recent the work is
            repo["score"] = score_repo(repo)
        return {**found, "items": self._mark(found["items"])}

    def dashboard(self) -> dict[str, Any]:
        now = datetime.now(timezone.utc)
        found = self.collection("", "", "score", 6, 0, active=True)
        return {**self.store.totals(time.time() - 86400, (now - timedelta(days=7)).strftime("%Y-%m-%dT%H:%M:%SZ")),
                "top": sorted(found["items"], key=lambda r: -r["score"]), "languages": found["languages"][:8], "topics": self.store.topics(),
                "watched": len(self.store.watched()), "changes": self.store.changes(5)}

    # Short looks at a project. They use only GitHub's public pages, so they never use up the hourly limit.

    def peek(self, full_name: str) -> dict[str, Any]:
        """The newest commits and who made them."""
        commits = free.commits(self.client, full_name, HOUR)
        self._remember_people(full_name, commits)
        return {"commits": [self._commit(c) for c in commits[:8]], "people": [self._person(p) for p in free.people(commits)[:10]]}

    def readme(self, full_name: str) -> dict[str, Any]:
        repo = self.store.saved_repos([full_name]).get(full_name.lower()) or {"full_name": full_name, "branch": ""}
        text = free.readme(self.client, repo["full_name"], repo.get("branch") or "", REPORT_AGE)
        return {"blocks": self._readme_blocks(text, repo["full_name"], repo.get("branch") or ""), "cut": len(text) > README_SHOWN}

    def _remember_people(self, full_name: str, commits: list[dict]) -> None:
        if commits:
            last: dict[str, str] = {}
            for commit in commits:  # newest first
                last.setdefault((commit.get("author") or {}).get("login") or "", ((commit.get("commit") or {}).get("author") or {}).get("date") or "")
            self.store.save_people(full_name, [{"login": p["login"], "avatar": p["avatar_url"], "commits": p["contributions"], "last_at": last[p["login"]]}
                                               for p in free.people(commits) if p["type"] == "User"])

    def read_people(self) -> dict[str, Any]:
        """Looks at the watched projects and the best ones, so the list of people has something to count."""
        names = [w["full_name"] for w in self.store.watched()] + [r["full_name"] for r in self.collection("", "", "score", 24, 0, active=True)["items"]]
        with ThreadPoolExecutor(max_workers=6) as pool:
            list(pool.map(self.peek, list(dict.fromkeys(names))[:24]))
        return self.store.top_people("", "all", 60)

    @staticmethod
    def _readme_blocks(text: str, full_name: str, branch: str) -> list[dict]:
        blocks = parse_markdown_to_blocks(layout(tidy(text[:README_SHOWN], full_name, branch)))
        for block in blocks:  # the page has its own title, and the renderer knows four sizes of heading
            level = {"h1": 2, "h5": 4, "h6": 4}.get(block["type"])
            if level:
                block.update(type=f"h{level}", level=level)
        return blocks

    @staticmethod
    def _person(raw: dict) -> dict[str, Any]:
        return {"login": raw.get("login") or raw.get("name") or "anonymous", "commits": raw.get("contributions") or 0,
                "avatar": raw.get("avatar_url") or "", "account": bool(raw.get("login")) and raw.get("type") != "Anonymous"}

    # Report

    def report(self, full_name: str, refresh: bool = False) -> dict[str, Any]:
        age = 60 if refresh else REPORT_AGE  # Refresh pressed twice in a minute does not ask again
        # A project that is in the catalogue already has a known name and branch, so its other parts are read at the same time
        # as its facts instead of after them. Each answer from GitHub can take seconds.
        early = ThreadPoolExecutor(max_workers=1)
        facts = early.submit(self._facts, full_name, age)
        early.shutdown(wait=False)
        saved = self.store.saved_repos([full_name]).get(full_name.lower())
        if saved and saved.get("branch"):
            repo = saved
        else:
            repo, raw, limited = facts.result()
        base = f"/repos/{repo['full_name']}"
        missing: list[str] = []
        problems: list[str] = []

        def part(title: str, path: str, params: Optional[dict] = None, empty: Any = None) -> Any:
            """One section of the report. If GitHub refuses it, the rest is still shown."""
            try:
                return self.client.get(base + path, params, max_age=age, missing=empty)
            except GitHubError as error:
                missing.append(title)
                problems.append(error.message)
                return empty

        def newest() -> list[dict]:
            return free.commits(self.client, repo["full_name"], age) or part("commits", "/commits", {"per_page": 30}, []) or []

        def guide() -> str:
            try:
                return free.readme(self.client, repo["full_name"], repo["branch"], age) or part("readme", "/readme", None, "") or ""
            except GitHubError:
                return part("readme", "/readme", None, "") or ""

        def published() -> list[dict]:
            found = part("releases", "/releases", {"per_page": 6}, [])
            if "releases" in missing:
                other = free.releases(self.client, repo["full_name"], age)
                if other is not None:
                    missing.remove("releases")
                    return other
            return found or []

        with ThreadPoolExecutor(max_workers=9) as pool:
            waiting = [pool.submit(part, *args) for args in (
                ("languages", "/languages", None, {}), ("contributors", "/contributors", {"per_page": 30}, []), ("files", "/contents/", None, []),
                ("community files", "/community/profile", None, {}), ("open issues", "/issues", {"per_page": 12, "state": "open"}, []))]
            waiting += [pool.submit(newest), pool.submit(guide), pool.submit(published)]
            similar = pool.submit(self._similar, repo)
            repo, raw, limited = facts.result()
            languages, people, files, community, issues, commits, readme, releases = (w.result() for w in waiting)
            similar = similar.result()
        if limited:
            problems.insert(0, limited)
        languages, people, files, community, issues = languages or {}, people or [], files or [], community or {}, issues or []
        estimated = "languages" in missing
        no_people = "contributors" in missing
        if {"languages", "files", "community files"} & set(missing):
            names = free.file_names(self.store, repo["full_name"], age)
            if names:
                languages = free.languages(names) if "languages" in missing else languages
                files = free.first_folder(names) if "files" in missing else files
                community = free.community(names) if "community files" in missing else community
                missing[:] = [m for m in missing if m not in ("languages", "files", "community files")]
        if "open issues" in missing:
            other = free.issues(self.client, repo["full_name"], age)
            if other is not None:
                issues = other
                missing.remove("open issues")
        releases = [r for r in releases if not r.get("draft")]
        release = next((r for r in releases if not r.get("prerelease")), releases[0] if releases else None)

        size = sum(languages.values()) or 1
        rows = [{"name": f["name"], "folder": f.get("type") == "dir", "size": f.get("size") or 0}
                for f in files if isinstance(f, dict) and f.get("name")]
        inside = look_inside(self.client, repo, [r["name"] for r in rows], age)
        self._remember_people(repo["full_name"], commits[:20])
        shown_people = people or free.people(commits)
        checks = self._checks(repo, commits, people, release, readme, missing)
        if no_people and shown_people:
            missing.remove("contributors")
        return {
            "repo": self._mark([repo])[0],
            "verdict": self._verdict(checks),
            "checks": checks,
            "languages": [{"name": n, "percent": round(100 * b / size, 1)} for n, b in sorted(languages.items(), key=lambda i: -i[1])][:8],
            "languages_estimated": estimated and bool(languages),
            "commits": [self._commit(c) for c in commits[:12]],
            "contributors": [self._person(p) for p in shown_people[:12]],
            "contributors_recent": not people and bool(shown_people),
            "releases": [self._release(r) for r in releases],
            "watchers": raw.get("subscribers_count"),
            "parent": (raw.get("parent") or {}).get("full_name") or "",
            "community": self._community(community),
            "issues": [{"number": i.get("number"), "title": (i.get("title") or "")[:200], "change": "pull_request" in i,
                        "comments": i.get("comments") or 0, "labels": [str(tag.get("name")) for tag in i.get("labels") or [] if isinstance(tag, dict)][:3],
                        "at": i.get("created_at") or ""} for i in issues if i.get("number")],
            "inside": inside,
            "similar": similar,
            "files": sorted(rows, key=lambda f: (not f["folder"], f["name"].lower()))[:80],
            "readme_blocks": self._readme_blocks(readme, repo["full_name"], repo["branch"]),
            "readme_cut": len(readme) > README_SHOWN,
            "missing": missing,
            "problem": problems[0] if problems else "",
        }

    def _facts(self, full_name: str, age: float) -> tuple[dict, dict, str]:
        """The project, GitHub's full answer about it, and why that answer is missing. Falls back to the search and then to what was saved."""
        try:
            raw = self.client.get(f"/repos/{full_name}", max_age=age)
        except GitHubError as error:
            full_name = free.current_name(self.client, full_name, age) or full_name
            found = self.refresh([full_name])["items"]
            repo = found[0] if found else self.store.saved_repos([full_name]).get(full_name.lower())
            if not repo:
                raise
            return repo, {}, error.message
        if not raw:
            lost = self.store.saved_repos([full_name]).get(full_name.lower())
            if lost:
                self.store.update_repos([{**lost, "gone": True}])
            raise GitHubError("GitHub has no public project with this name. It may be private, renamed or removed.", 404)
        repo = to_repo(raw)
        self.store.rename(full_name, repo["full_name"])
        self.store.save_repos([repo])
        return repo, raw, ""

    def _similar(self, repo: dict) -> list[dict]:
        """Well-known projects with the same topics. The search has its own limit, so this costs the report nothing."""
        for topics in (repo["topics"][:2], repo["topics"][:1]):
            if not topics:
                return []
            try:
                found = self._search({**empty_filters(), "query": " ".join(f"topic:{t}" for t in topics), "sort": "stars"}, max_age=HOUR)[0]
            except GitHubError:
                return []
            others = [r for r in found if r["full_name"] != repo["full_name"]][:5]
            if len(others) >= 3 or len(topics) == 1:
                return [{k: r[k] for k in ("full_name", "description", "stars", "language")} for r in others]
        return []

    @staticmethod
    def _release(raw: dict) -> dict[str, Any]:
        return {"name": raw.get("name") or raw.get("tag_name") or "", "tag": raw.get("tag_name") or "", "at": raw.get("published_at") or "",
                "test": bool(raw.get("prerelease")), "downloads": sum(a.get("download_count") or 0 for a in raw.get("assets") or []),
                "notes": (raw.get("body") or "").strip()[:1500]}

    @staticmethod
    def _community(raw: dict) -> Optional[dict[str, Any]]:
        if not raw:
            return None
        files = raw.get("files") or {}
        return {"percent": raw.get("health_percentage") or 0, "files": [
            {"name": label, "there": bool(files.get(key))} for key, label in (
                ("readme", "README"), ("license", "Licence"), ("contributing", "How to contribute"),
                ("code_of_conduct", "Code of conduct"), ("issue_template", "Issue form"), ("pull_request_template", "Change form"))]}

    @staticmethod
    def _commit(raw: dict) -> dict[str, Any]:
        commit = raw.get("commit") or {}
        author = commit.get("author") or {}
        account = raw.get("author") or {}
        return {"sha": (raw.get("sha") or "")[:7], "message": ((commit.get("message") or "").splitlines() or [""])[0][:160],
                "author": account.get("login") or author.get("name") or "unknown", "avatar": account.get("avatar_url") or "",
                "account": bool(account.get("login")), "at": author.get("date") or ""}

    @staticmethod
    def _checks(repo, commits, people, release, readme, missing) -> list[dict[str, str]]:
        checks: list[dict[str, str]] = []

        def add(level: str, title: str, detail: str) -> None:
            checks.append({"level": level, "title": title, "detail": detail})

        if repo["archived"]:
            add(_BAD, "Archived", "The owner has stopped this project; it is read-only.")
        empty = not repo.get("size_kb") and not commits and "commits" not in missing and repo.get("fetched_at")
        if empty:
            add(_BAD, "Code", "The project has no code yet.")
        idle = days_since(repo["pushed_at"])
        if idle is not None:
            add(_GOOD if idle <= 90 else _WARN if idle <= 365 else _BAD, "Last work",
                "Updated today." if idle == 0 else f"Last updated {idle} day{'s' if idle != 1 else ''} ago.")
        if repo["license"] in ("Other", "other"):
            add(_WARN, "Licence", "A licence of its own; read it before you reuse the code.")
        elif repo["license"]:
            add(_GOOD, "Licence", f"{repo['license']}.")
        else:
            add(_BAD, "Licence", "None found, so by default you may not reuse this code.")
        if "contributors" not in missing and not empty:
            total = sum(p.get("contributions") or 0 for p in people)
            top = round(100 * (people[0].get("contributions") or 0) / total) if total else 0
            if len(people) <= 1:
                add(_WARN, "People", "One person does the work, so it stops if they stop.")
            else:
                count = "30 or more people" if len(people) >= 30 else f"{len(people)} people"
                add(_WARN if top >= 80 else _GOOD, "People", f"{count} contribute; the most active one made {top}% of these commits.")
        if "commits" not in missing and len(commits) >= 2:
            oldest, newest = (days_since(((c.get("commit") or {}).get("author") or {}).get("date")) for c in (commits[-1], commits[0]))
            if oldest is not None and newest is not None:
                days = max(1, oldest - newest)
                add(_GOOD if oldest <= 180 else _WARN, "Pace", f"The last {len(commits)} commits took {days} day{'s' if days != 1 else ''}.")
        if "releases" not in missing:
            if release:
                add(_GOOD, "Releases", f"Latest is {release.get('tag_name')}.")
            else:
                add(_WARN, "Releases", "No published release; you would use the newest code.")
        if "readme" not in missing:
            if len(readme) >= 500:
                add(_GOOD, "Guide", "Has a README.")
            else:
                add(_WARN, "Guide", "The README is missing or very short.")
        return checks

    @staticmethod
    def _verdict(checks: list[dict]) -> dict[str, str]:
        bad = [c["title"].lower() for c in checks if c["level"] == _BAD]
        warn = [c["title"].lower() for c in checks if c["level"] == _WARN]
        if bad:
            return {"level": _BAD, "text": f"Be careful: look at {' and '.join(bad)} first."}
        if len(warn) >= 2:
            return {"level": _WARN, "text": f"Usable, with limits: {', '.join(warn)}."}
        return {"level": _GOOD, "text": "Healthy project: active and licensed."}

    def summary(self, full_name: str) -> dict[str, Any]:
        model = self.ai.model()
        if not model:
            raise GitHubError("No local AI model is running. Start Ollama to use this.", 503)
        report = self.report(full_name)
        repo = report["repo"]
        facts = "\n".join([f"{repo['full_name']}: {repo['description']}", f"{repo['stars']} stars, {repo['issues']} open issues",
                           *(f"{c['title']}: {c['detail']}" for c in report["checks"])])
        # The README as the report shows it: plain sentences, without badges and HTML, which a small model reads better
        readme = "\n".join(b.get("text") or "" for b in report["readme_blocks"] if b.get("type") in ("p", "list", "ordered", "h2", "h3", "h4"))
        text = self.ai.summary_for(facts, readme)
        if not text:
            raise GitHubError("The local AI model did not answer. Try again.", 502)
        return {"text": text, "model": model}

    # Watching

    def add_instruction(self, text: str) -> None:
        try:
            self.store.add_instruction(text, read(text))
        except ValueError as error:
            raise GitHubError(str(error), 400) from None

    def monitor(self) -> dict[str, Any]:
        return {
            "instructions": [{**{k: i[k] for k in ("id", "text", "checked_at", "fresh")}, "understood": describe(i["filters"])}
                             for i in self.store.instructions()],
            "watched": [{"full_name": w["full_name"], "checked_at": w["checked_at"], "repo": self._mark([w["repo"]])[0] if w["repo"] else None}
                        for w in self.store.watched()],
            "changes": self.store.changes(),
            "topics": self.store.topics(),
        }

    def check(self) -> dict[str, Any]:
        """Looks at every saved instruction and watched project now.

        Watched projects are read with one search for every 30, and their releases from GitHub's public feed, so a check
        uses none of the 60 requests an hour unless a project moved. One failing part never stops the others.
        """
        if not self._checking.acquire(blocking=False):
            raise GitHubError("A check is already running.", 409)
        fresh = changed = 0
        problems: list[str] = []
        try:
            for item in self.store.instructions():
                try:
                    names = [r["full_name"] for r in self._search(item["filters"], max_age=60)[0]]
                except GitHubError as error:
                    problems.append(f"“{item['text']}”: {error.message}")
                    self.store.instruction_failed(item)
                    if error.status in (429, 503):  # the rest would be refused too
                        break
                    continue
                fresh += len(self.store.instruction_checked(item, names))
            watched = {w["full_name"]: w for w in self.store.watched()}
            names = list(watched)
            for start in range(0, len(names), BATCH):
                found = self.refresh(names[start:start + BATCH])
                if found["problem"]:
                    problems.append(found["problem"])
                with ThreadPoolExecutor(max_workers=6) as pool:
                    versions = list(pool.map(lambda r: free.releases(self.client, r["full_name"], 600), found["items"]))
                for repo, released in zip(found["items"], versions):
                    item = {**watched[repo["asked"]], "full_name": repo["full_name"]}
                    snapshot = {"stars": repo["stars"], "forks": repo["forks"], "issues": repo["issues"], "last update": repo["pushed_at"],
                                "licence": repo["license"], "archived": repo["archived"], "public": "yes"}
                    if released is not None:
                        snapshot["version"] = released[0]["tag_name"] if released else "none"
                    changed += self.store.watch_checked(item, snapshot)
                for name in found["gone"]:
                    changed += self.store.watch_checked(watched[name], {"public": "no"})
        finally:
            self._checking.release()
        return {"fresh": fresh, "changed": changed, "problem": " ".join(dict.fromkeys(problems)), **self.monitor()}


_store = Store(DATA_DIR / "github_monitor.db")
github_monitor = GitHubMonitor(
    _store, GitHubClient(_store), Downloads(WORKSPACE_ROOT / "Soul-DevPortal-Reference-Repos"),
    old_database=PROJECTS_ROOT / "github-monitoring" / "server" / "data" / "github_monitor.db",
)
