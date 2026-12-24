"""GitHub Monitor: instructions, report, watching and downloads, without using the internet."""

import http.client
import io
import json
import os
import sqlite3
import subprocess
import time
import urllib.error
from concurrent.futures import ThreadPoolExecutor
from datetime import date
from email.message import Message

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from features.github_monitor import free, local_ai
from features.github_monitor.client import GitHubClient, GitHubError
from features.github_monitor.downloads import Downloads
from features.github_monitor.instructions import build_query, clean, clean_full_name, from_address, parse, project_addresses
from features.github_monitor.inside import look_inside
from features.github_monitor.readme import layout, tidy
from features.github_monitor.router import router
from features.github_monitor.service import GitHubMonitor
from features.github_monitor.store import Store, to_repo
from shared.extractors.markdown_parser import parse_markdown_to_blocks


def raw(name="ann/tool", **extra):
    stamp = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
    return {"full_name": name, "owner": {"login": name.split("/")[0]}, "description": "A tool", "language": "Python",
            "license": {"spdx_id": "MIT"}, "topics": ["x"], "stargazers_count": 900, "forks_count": 50, "pushed_at": stamp, **extra}


class FakeClient:
    signed_in = False
    limits = {}

    def __init__(self, answers):
        self.answers = answers

    def get(self, path, params=None, *, max_age=0, missing=None):
        answer = self.answers.get(path, missing)
        if isinstance(answer, Exception):
            raise answer
        return answer

    def page(self, path, *, max_age=0):
        return self.answers.get(path, "")

    def file(self, full_name, branch, path, *, max_age=0):
        return self.answers.get(f"{full_name}@{branch}:{path}", "")


class NoAI:
    model = staticmethod(lambda: None)
    filters_for = staticmethod(lambda text: None)


def make(tmp_path, answers):
    return GitHubMonitor(Store(tmp_path / "g.db"), FakeClient(answers), Downloads(tmp_path / "repos"), NoAI)


@pytest.mark.parametrize("text, query", [
    ("python ai agents with more than 1.5k stars", "ai agents language:Python stars:>=1500"),
    ("new rust projects this week", "language:Rust created:>=2026-01-03"),
    ("popular MIT licensed react dashboard updated in the last 30 days", "react dashboard license:mit pushed:>=2025-12-11"),
    ("beginner friendly typescript repos under 5,000 stars", "language:TypeScript stars:<=5000 good-first-issues:>0"),
    ("500+ stars telegram downloader in go", "telegram downloader language:Go stars:>=500"),
    ("find me the best projects", "stars:>=1000"),
])
def test_an_instruction_becomes_a_search(text, query):
    assert build_query(parse(text), date(2026, 1, 10)) == query


def test_names_and_addresses_are_recognised_and_bad_ones_refused():
    assert clean_full_name("https://github.com/fastapi/fastapi/issues?x=1") == "fastapi/fastapi"
    assert clean_full_name("a/b.git") == "a/b"
    for bad in ("a/..", "../../x", "-x/y", "a b/c", "a", "--upload-pack=x/y"):
        assert clean_full_name(bad) is None, bad


@pytest.mark.parametrize("address, query", [
    ("https://github.com/microsoft", "user:microsoft"),
    ("github.com/orgs/python/repositories?q=x", "user:python"),
    ("https://github.com/topics/mcp", "topic:mcp"),
    ("https://github.com/trending/python?since=monthly", "language:Python created:>=2025-12-11"),
    ("https://github.com/search?q=language%3Ago+stars%3A%3E500&type=repositories", "language:go stars:>500"),
])
def test_a_github_page_becomes_a_search(address, query):
    assert build_query(from_address(address), date(2026, 1, 10)) == query


def test_pages_without_projects_are_refused_and_words_are_not_addresses():
    assert from_address("python tools like github.com/a/b") is None and clean_full_name("https://github.com/topics/mcp") is None
    for page in ("https://github.com", "https://github.com/settings", "https://github.com/pricing"):
        with pytest.raises(ValueError):
            from_address(page)
    assert project_addresses("https://github.com/a/b\nsee github.com/A/B/issues, https://github.com/topics/x and https://github.com/c/d.") == ["a/b", "c/d"]


def test_the_catalogue_is_read_from_github_again(tmp_path):
    monitor = make(tmp_path, {
        "/search/repositories": {"items": [raw("ann/tool", stargazers_count=5000)]}, "/repos/old/name": raw("new/name"),
    })
    monitor.store.save_repos([to_repo(raw(name), fetched_at=0) for name in ("ann/tool", "old/name", "lost/one")])
    monitor.store.watch("old/name", True)
    done = monitor.refresh(["ann/tool", "old/name", "lost/one"])
    assert {i["asked"]: i["full_name"] for i in done["items"]} == {"ann/tool": "ann/tool", "old/name": "new/name"} and done["gone"] == ["lost/one"]
    shown = {r["full_name"]: r for r in monitor.collection("", "", "score", 10, 0)["items"]}
    assert set(shown) == {"ann/tool", "new/name", "lost/one"} and shown["ann/tool"]["stars"] == 5000
    assert shown["lost/one"]["gone"] and all(r["fetched_at"] > 0 for r in shown.values())
    assert [w["full_name"] for w in monitor.store.watched()] == ["new/name"] and shown["new/name"]["watched"]
    monitor.client.answers["/search/repositories"] = GitHubError("limit", 429)
    assert monitor.refresh(["ann/tool"]) == {"items": [], "gone": [], "problem": "limit"}


def test_several_addresses_and_topics(tmp_path):
    monitor = make(tmp_path, {"/search/repositories": {"items": [raw("a/b", topics=["mcp"]), raw("c/d")]}})
    found = monitor.search("https://github.com/a/b https://github.com/c/d https://github.com/no/no")
    assert [r["full_name"] for r in found["items"]] == ["a/b", "c/d"] and "no/no" in found["note"]
    mcp = monitor.collection("", "", "score", 10, 0, "mcp")
    assert mcp["total"] == 1 and mcp["topics"] == [{"name": "mcp", "count": 1}]


def test_setup_files_say_what_is_inside(tmp_path):
    client = FakeClient({
        "a/b@main:package.json": '{"scripts": {"dev": "vite"}, "dependencies": {"react": "1"}, "devDependencies": {"vite": "1"}}',
        "a/b@main:pyproject.toml": "not [ toml", "a/b@main:requirements.txt": "# x\nfastapi>=1\n-r y.txt\nuvicorn[standard]\n",
        "a/b@main:go.mod": "module x\nrequire (\n\tgithub.com/x/y v1\n\tgithub.com/z/z v1 // indirect\n)",
    })
    inside = look_inside(client, {"full_name": "a/b", "branch": "main"}, ["package.json", "pyproject.toml", "requirements.txt", "compose.yml"], 0)
    assert [(p["file"], p["packages"]) for p in inside["parts"]] == [("package.json", ["react", "vite"]), ("requirements.txt", ["fastapi", "uvicorn"])]
    assert inside["commands"][1:] == ["cd b", "npm install", "npm run dev", "pip install -r requirements.txt", "docker compose up"]
    assert look_inside(client, {"full_name": "a/b", "branch": "main"}, ["go.mod"], 0)["parts"][0]["packages"] == ["github.com/x/y"]


def test_a_readme_gets_full_and_safe_addresses():
    text = tidy("""<h1 align="center">Tool</h1>
<p><a href="https://x.dev"><img src="docs/logo.png" alt="Logo"></a></p>
[guide](docs/a.md "t") [bad](javascript:alert(1)) [part](#use) [![ci][badge]][run]
`<b>` and [ref][]

```html
<p>[kept](a.md)</p>
```
[badge]: https://img.dev/b.svg
[run]: https://ci.dev
[ref]: ./x.md
""", "a/b", "main")
    assert text.startswith("# Tool") and "[![Logo](https://raw.githubusercontent.com/a/b/main/docs/logo.png)](https://x.dev)" in text
    assert "[guide](https://github.com/a/b/blob/main/docs/a.md)" in text and "javascript" not in text and "[part](#use)" in text
    assert "[![ci](https://img.dev/b.svg)](https://ci.dev)" in text and "[ref](https://github.com/a/b/blob/main/x.md)" in text
    assert "`<b>`" in text and "<p>[kept](a.md)</p>" in text


def test_a_wrapped_readme_becomes_whole_paragraphs_lists_and_tables():
    blocks = parse_markdown_to_blocks(layout('''Big title
=========
one
two
- a
  more
    - b
1. first

> [!NOTE]
> read
> this

Name | Use
--- | ---
x | y \\| z

~~~py
a = 1
~~~
'''.replace("\\\\", "\\")))
    assert [(b["type"], b.get("text")) for b in blocks] == [
        ("h1", "Big title"), ("p", "one two"), ("list", "a more"), ("list", "b"), ("ordered", "first"), ("callout", "read this"),
        ("table", None), ("code", "a = 1")]
    assert blocks[3]["depth"] == 1 and blocks[6]["rows"] == [["x", "y \u2502 z"]]
    assert layout(tidy('<p align="center">\n    <em>Fast</em>\n</p>', "a/b", "main")) == "Fast"
    assert tidy('<img src="a.png" width="120"> &amp; https://x.dev/a.', "a/b", "main").endswith("a.png#w=120) & [https://x.dev/a](https://x.dev/a).")


def test_a_report_still_works_when_the_request_limit_is_used_up(tmp_path, monkeypatch):
    monkeypatch.setattr(free, "file_names", lambda *a: ["README.md", "LICENSE", "src/a.py", "src/b.py", "web/c.ts", ".github/CONTRIBUTING.md"])
    refused = GitHubError("limit", 429)
    base = "/repos/ann/tool"
    entry = ('<entry><id>tag:github.com,2008:%s</id><title>Fix it</title><updated>2026-01-01T00:00:00Z</updated>%s<content type="html">&lt;p&gt;Hi&lt;/p&gt;</content></entry>')
    feed = '<feed xmlns="http://www.w3.org/2005/Atom" xmlns:media="http://search.yahoo.com/mrss/">%s</feed>'
    person = '<media:thumbnail url="https://a.dev/1?v=4"/><author><name>ann</name><uri>https://github.com/ann</uri></author>'
    monitor = make(tmp_path, {
        base: refused, **{base + p: refused for p in ("/languages", "/contributors", "/releases", "/contents/", "/community/profile", "/issues", "/commits", "/readme")},
        "/search/issues": {"items": [{"number": 7, "title": "Bug"}]}, "/search/repositories": {"items": [raw()]}, "ann/tool@HEAD:README.md": "# Tool\n" + "words " * 100,
        "/ann/tool/commits.atom": feed % (entry % ("Grit::Commit/abcdef123", person)), "/ann/tool/releases.atom": feed % (entry % ("Repository/1/v2", "")),
    })
    report = monitor.report("ann/tool")
    assert report["readme_blocks"][0]["type"] == "h2" and report["problem"] == "limit" and report["repo"]["stars"] == 900
    assert report["commits"][0] == {"sha": "abcdef1", "message": "Fix it", "author": "ann", "avatar": "https://a.dev/1?v=4", "account": True, "at": "2026-01-01T00:00:00Z"}
    assert report["contributors"][0]["login"] == "ann" and report["contributors_recent"]
    assert report["releases"][0]["tag"] == "v2" and report["releases"][0]["notes"] == "Hi"
    assert report["missing"] == [] and report["issues"][0]["number"] == 7
    assert report["languages"][0] == {"name": "Python", "percent": 66.7} and report["languages_estimated"]
    assert [f["name"] for f in report["files"]] == [".github", "src", "web", "LICENSE", "README.md"]
    assert {f["name"] for f in report["community"]["files"] if f["there"]} == {"README", "Licence", "How to contribute"}
    monkeypatch.setattr(free, "file_names", lambda *a: [])  # git is not there either
    assert set(monitor.report("ann/tool")["missing"]) == {"languages", "files", "community files"}


def test_the_catalogue_filters_and_the_dashboard(tmp_path):
    monitor = make(tmp_path, {})
    monitor.store.save_repos([to_repo(raw("a/one", stargazers_count=5000, topics=["ai", "web"])), to_repo(raw("b/two", language="Rust", topics=["ai"], license=None)),
                              to_repo(raw("c/old", language="Go", archived=True, forks_count=1, pushed_at="2020-01-01T00:00:00Z"))])

    def names(language="", topic="", sort="stars", **filters):
        return [r["full_name"] for r in monitor.collection("", language, sort, 10, 0, topic, **filters)["items"]]
    assert names("rust,Python") == ["a/one", "b/two"] and names(topic="ai,web") == ["a/one"]
    assert names(min_stars=1000) == ["a/one"] and names(min_forks=10, licensed=True) == ["a/one"]
    assert names(active=True) == ["a/one", "b/two"] and names(updated_after="2021-01-01") == ["a/one", "b/two"]
    board = monitor.dashboard()
    assert (board["projects"], board["stars"], board["found_today"], board["active_week"]) == (3, 6800, 3, 2)
    assert [r["full_name"] for r in board["top"]] == ["a/one", "b/two"]
    assert make(tmp_path / "empty", {}).dashboard()["projects"] == 0


def test_people_are_counted_across_projects_and_topics_pinned(tmp_path):
    entry = ('<entry><id>x:Grit::Commit/%s</id><title>t</title><updated>2026-01-01T00:00:00Z</updated>'
             '<author><name>%s</name><uri>https://github.com/x</uri></author></entry>')
    feed = '<feed xmlns="http://www.w3.org/2005/Atom">%s</feed>'
    monitor = make(tmp_path, {"/a/one/commits.atom": feed % (entry % (1, "ann") + entry % (2, "ann") + entry % (3, "dep[bot]")),
                              "/b/two/commits.atom": feed % (entry % (4, "ann")), "b/two@HEAD:README.md": "# Hi"})
    monitor.store.save_repos([to_repo(raw("a/one")), to_repo(raw("b/two"))])
    assert monitor.peek("a/one")["people"][0]["commits"] == 2 and monitor.readme("b/two")["blocks"][0]["text"] == "Hi"
    found = monitor.read_people()
    assert found["projects"] == 2 and [(p["login"], p["commits"], p["projects"], p["bot"]) for p in found["items"]] == [("ann", 3, 2, False), ("dep[bot]", 1, 1, True)]
    assert [p["login"] for p in monitor.store.top_people("", "bots", 9)["items"]] == ["dep[bot]"] and monitor.store.top_people("two", "all", 9)["items"][0]["projects"] == 1
    assert all(monitor.store.pin_topic(f"t{i}", True) for i in range(8)) and not monitor.store.pin_topic("x", True)
    monitor.store.pin_topic("t0", False)
    assert monitor.monitor()["topics"] == [f"t{i}" for i in range(1, 8)]


def test_ai_filters_cannot_add_search_qualifiers_or_odd_values():
    found = clean({"keywords": "cli user:evil", "min_stars": "9", "sort": "drop", "language": "golang", "extra": 1, "beginner": "yes"})
    assert found["keywords"] == "cli user evil" and found["min_stars"] is None and found["sort"] == "best"
    assert found["language"] == "Go" and found["beginner"] is False and "extra" not in found


def test_search_falls_back_to_rules_when_the_ai_gives_nothing(tmp_path):
    monitor = make(tmp_path, {"/search/repositories": {"total_count": 1, "items": [raw()]}})
    found = monitor.search("python tools", use_ai=True)
    assert found["items"][0]["full_name"] == "ann/tool" and not found["by_ai"] and "rules were used" in found["note"]
    assert monitor.collection("tool", "Python", "score", 10, 0)["total"] == 1
    assert monitor.collection("100%", "", "score", 10, 0)["total"] == 0


def test_local_ai_answer_is_used_and_cleaned(monkeypatch):
    def answers(text):
        return lambda path, *a, **k: {"models": [{"name": "m"}]} if path == "/api/tags" else {"response": text}
    monkeypatch.setattr(local_ai, "_call", answers('{"keywords": "chat bot", "min_stars": 50}'))
    assert local_ai.filters_for("chat bots")["min_stars"] == 50
    monkeypatch.setattr(local_ai, "_call", answers("no"))
    assert local_ai.filters_for("chat bots") is None


def test_report_judges_the_project_and_survives_a_refused_part(tmp_path):
    base = "/repos/ann/tool"
    monitor = make(tmp_path, {
        base: raw(license=None), f"{base}/languages": {"Python": 75, "C": 25}, f"{base}/readme": "x" * 600,
        f"{base}/contributors": [{"login": "ann", "contributions": 9}], f"{base}/commits": GitHubError("limit", 429),
    })
    report = monitor.report("ann/tool")
    levels = {c["title"]: c["level"] for c in report["checks"]}
    assert levels["Licence"] == "bad" and levels["People"] == "warn" and levels["Last work"] == "good"
    assert report["verdict"]["level"] == "bad" and report["missing"] == ["commits"] and "Pace" not in levels
    assert report["languages"][0] == {"name": "Python", "percent": 75.0}
    with pytest.raises(GitHubError):
        monitor.report("no/thing")


def test_watching_records_changes_and_only_new_results(tmp_path):
    monitor = make(tmp_path, {"/repos/ann/tool": raw(), "/search/repositories": {"items": [raw()]}})
    monitor.store.watch("ann/tool", True)
    monitor.add_instruction("python tools")
    assert monitor.check()["fresh"] == 0
    monitor.client.answers["/repos/ann/tool"] = raw(stargazers_count=950)
    monitor.client.answers["/search/repositories"] = {"items": [raw("bob/new")]}
    after = monitor.check()
    assert after["fresh"] == 1 and after["instructions"][0]["fresh"] == ["bob/new"]
    stars = next(c for c in after["changes"] if c["field"] == "stars")
    assert (stars["old"], stars["new"]) == ("900", "950")
    monitor.store.watch("ANN/tool", False)
    assert monitor.monitor()["changes"] == [] and monitor.monitor()["watched"] == []


def test_client_uses_saved_answers_and_explains_the_limit(tmp_path):
    client = GitHubClient(Store(tmp_path / "g.db"), token="")
    calls = []

    def make_headers(**values):
        message = Message()
        for key, value in values.items():
            message[key.replace("_", "-")] = value
        return message

    class Reply(io.BytesIO):
        status = 200
        headers = make_headers(etag="abc", x_ratelimit_remaining="59", x_ratelimit_limit="60", x_ratelimit_reset="1")

    def answer(request):
        calls.append(request)
        return Reply(json.dumps({"n": 1}).encode())

    def refuse(code):
        def run(request):
            calls.append(request)
            raise urllib.error.HTTPError(request.full_url, code, "", make_headers(
                x_ratelimit_remaining="0", x_ratelimit_limit="60", x_ratelimit_reset=str(int(time.time()) + 600)), None)
        return run

    client._open = answer
    assert client.get("/x") == {"n": 1} == client.get("/x")
    assert len(calls) == 1 and client.limits["core"]["remaining"] == 59
    client._open = refuse(304)
    assert client.get("/x", max_age=0) == {"n": 1} and calls[-1].get_header("If-none-match") == "abc"
    client._open = refuse(403)
    assert client.get("/x", max_age=0) == {"n": 1}
    with pytest.raises(GitHubError, match="10 minutes.*GITHUB_TOKEN"):
        client.get("/y")
    client.limits.clear()  # a new hour
    client._open = refuse(404)
    assert client.get("/z", missing=[]) == []


def test_old_projects_are_imported_once_without_the_samples(tmp_path):
    old = tmp_path / "old.db"
    db = sqlite3.connect(old)
    db.execute("CREATE TABLE repositories (id, full_name, owner, description, language, stars, forks, open_issues, created_at, updated_at)")
    db.execute("CREATE TABLE repo_topics (repo_id, topic)")
    db.executemany("INSERT INTO repositories VALUES (?, ?, 'o', 'd', 'Unknown', 5, 1, 0, '', '2026-01-01')", [(1, "o/real"), (900101, "o/sample")])
    db.commit()
    db.close()
    store = Store(tmp_path / "g.db")
    assert store.import_repopulse(old) == 1 and store.import_repopulse(old) == 0
    assert [r["full_name"] for r in store.list_repos("", "", "", 10, 0)["items"]] == ["o/real"]


def wait(downloads, name):
    end = time.time() + 30
    while time.time() < end:
        job = next(j for j in downloads.jobs() if j["full_name"] == name)
        if job["state"] != "running":
            return job
        time.sleep(0.05)
    raise AssertionError("download did not finish")


def test_download_copies_the_code_and_cleans_up_after_a_failure(tmp_path):
    source = tmp_path / "source"
    source.mkdir()
    (source / "a.txt").write_text("hi")
    for args in (["init", "-q"], ["add", "."], ["-c", "user.name=t", "-c", "user.email=t@t", "commit", "-qm", "x"]):
        subprocess.run(["git", *args], cwd=source, check=True, capture_output=True)
    downloads = Downloads(tmp_path / "repos", lambda name: source.as_uri() if name == "ann/tool" else (tmp_path / "none").as_uri())
    downloads.start("ann/tool")
    assert wait(downloads, "ann/tool")["state"] == "done"
    assert (tmp_path / "repos" / "ann__tool" / "a.txt").read_text() == "hi"
    with pytest.raises(GitHubError, match="already"):
        downloads.start("ann/tool")
    downloads.start("ann/none")
    assert wait(downloads, "ann/none")["state"] == "failed"
    assert [p.name for p in (tmp_path / "repos").iterdir()] == ["ann__tool"]


def test_the_endpoints_refuse_bad_names_and_empty_text():
    app = FastAPI()
    app.include_router(router)
    client = TestClient(app)
    assert client.post("/github/search", json={"instruction": "  "}).status_code == 400
    assert client.post("/github/downloads", json={"full_name": "../../x"}).status_code == 400
    assert client.get("/github/monitor").json()["watched"] == []
    assert client.delete("/github/monitor/instructions/9").status_code == 404


# Replies GitHub really sends

def web(tmp_path, replies):
    """A real client whose network is `replies`: address part -> (status, headers, body), or an exception."""
    client = GitHubClient(Store(tmp_path / "g.db"), token="")
    client.calls = []

    def answer(request):
        client.calls.append(request.full_url)
        found = next((v for k, v in replies.items() if request.full_url.endswith(k)), (404, {}, "{}"))
        if isinstance(found, Exception):
            raise found
        status, values, body = found
        headers = Message()
        for key, value in values.items():
            headers[key] = str(value)
        if status >= 300:
            raise urllib.error.HTTPError(request.full_url, status, "", headers, io.BytesIO(body.encode()))
        reply = io.BytesIO(body.encode())
        reply.status, reply.headers = status, headers
        return reply
    client._open = answer
    return client


def test_a_refusal_that_is_not_about_the_limit_does_not_claim_the_limit_is_used_up(tmp_path):
    client = web(tmp_path, {"/big": (403, {"x-ratelimit-remaining": 50, "x-ratelimit-limit": 60, "x-ratelimit-reset": int(time.time()) + 60},
                                     '{"message": "The contributor list is too large"}'),
                            "/slow": (403, {"retry-after": 120}, '{"message": "You have exceeded a secondary rate limit"}')})
    with pytest.raises(GitHubError) as caught:
        client.get("/big")
    assert "limit" not in caught.value.message and caught.value.status == 403
    with pytest.raises(GitHubError, match="2 minutes"):
        client.get("/slow")
    asked = len(client.calls)
    with pytest.raises(GitHubError):  # GitHub asked for a pause, so nothing is sent
        client.get("/other")
    assert len(client.calls) == asked


def test_missing_things_are_remembered_and_not_asked_for_again(tmp_path):
    client = web(tmp_path, {})
    assert client.get("/repos/a/gone") is None and client.get("/repos/a/gone", missing=[]) == []
    assert len(client.calls) == 1
    client.get("/repos/a/gone", max_age=0)
    assert len(client.calls) == 2


def test_numbers_github_is_still_counting_are_not_an_empty_answer(tmp_path):
    client = web(tmp_path, {"/contributors": (202, {}, "")})
    with pytest.raises(GitHubError, match="still"):
        client.get("/contributors")


def test_saved_answers_survive_every_kind_of_failure(tmp_path):
    replies = {"/x": (200, {}, '{"n": 1}')}
    client = web(tmp_path, replies)
    client.get("/x")
    for failure in ((500, {}, ""), (502, {}, ""), http.client.IncompleteRead(b""), TimeoutError(), (403, {}, "{}")):
        replies["/x"] = failure
        assert client.get("/x", max_age=0) == {"n": 1}, failure
    replies["/y"] = http.client.IncompleteRead(b"")
    with pytest.raises(GitHubError, match="reached"):
        client.get("/y")
    replies["/z"] = (410, {}, "{}")  # issues are switched off
    assert client.get("/z", missing=[]) == []


def test_two_questions_at_once_cost_one_request(tmp_path):
    client = web(tmp_path, {"/x": (200, {}, '{"n": 1}')})
    fast = client._open
    client._open = lambda request: (time.sleep(0.1), fast(request))[1]
    with ThreadPoolExecutor(8) as pool:
        assert list(pool.map(lambda _: client.get("/x"), range(8))) == [{"n": 1}] * 8
    assert len(client.calls) == 1


def test_the_budget_is_full_again_after_the_reset(tmp_path):
    client = web(tmp_path, {"/rate_limit": (200, {}, json.dumps({"resources": {"core": {"remaining": 7, "limit": 60, "reset": int(time.time()) + 99}}}))})
    assert client.read_limits()["core"]["remaining"] == 7 and client.read_limits() and len(client.calls) == 1
    client.limits["core"] = {"remaining": 0, "limit": 60, "reset": int(time.time()) - 5}
    assert client.budget()["core"]["remaining"] == 60


@pytest.mark.parametrize("text, name", [
    ("fastapi/fastapi/", "fastapi/fastapi"), ("https://github.com/a/b.git/", "a/b"), ("git@github.com:a/b.git", "a/b"), ("ssh://git@github.com/a/b", "a/b"),
    (" https://www.github.com/a/b/tree/main ", "a/b"), ("https://gist.github.com/ann/abc", None), ("https://notgithub.com/a/b", None),
])
def test_every_way_to_write_a_project(text, name):
    assert clean_full_name(text) == name


@pytest.mark.parametrize("text, query", [
    ("python projects sorted by stars", "language:Python"), ("build gpt from scratch", "build gpt scratch"),
    ("tools updated in the last 9999 years", "tools pushed:>=2006-01-15"),
])
def test_odd_instructions(text, query):
    assert build_query(parse(text), date(2026, 1, 10)) == query


def test_the_catalogue_searches_facts_and_not_the_names_of_the_fields(tmp_path):
    monitor = make(tmp_path, {})
    monitor.store.save_repos([to_repo(raw("a/one", owner={"login": "a", "avatar_url": "https://avatars.githubusercontent.com/1"}))])
    assert [monitor.collection(q, "", "score", 5, 0)["total"] for q in ("stars", "avatars", "fetched_at", "one tool python x")] == [0, 0, 0, 1]


def test_looking_again_does_not_make_a_project_newly_found(tmp_path):
    monitor = make(tmp_path, {"/repos/ann/tool": raw(stargazers_count=1)})
    monitor.store.save_repos([to_repo(raw())])
    with monitor.store.db() as db:
        db.execute("UPDATE repos SET seen_at = 5")
    monitor.report("ann/tool")
    assert monitor.dashboard()["found_today"] == 0 and monitor.collection("", "", "score", 5, 0)["items"][0]["stars"] == 1


def test_a_renamed_project_is_kept_once_and_a_lost_one_is_marked(tmp_path):
    monitor = make(tmp_path, {"/repos/old/name": raw("new/name")})
    monitor.store.save_repos([to_repo(raw("old/name")), to_repo(raw("lost/one"))])
    monitor.store.watch("old/name", True)
    assert monitor.report("old/name")["repo"]["watched"]
    with pytest.raises(GitHubError, match="no public project"):
        monitor.report("lost/one")
    assert {r["full_name"]: bool(r.get("gone")) for r in monitor.collection("", "", "score", 5, 0)["items"]} == {"new/name": False, "lost/one": True}


def test_an_empty_project_is_not_called_the_work_of_one_person(tmp_path):
    monitor = make(tmp_path, {"/repos/ann/tool": raw(size=0)})
    checks = {c["title"]: c for c in monitor.report("ann/tool")["checks"]}
    assert "People" not in checks and checks["Code"]["level"] == "bad"


def test_one_bad_instruction_or_lost_project_does_not_stop_the_check(tmp_path):
    monitor = make(tmp_path, {"/repos/ann/tool": raw()})
    real = monitor.client.get

    def get(path, params=None, **more):
        if "language:Rust" in (params or {}).get("q", ""):
            raise GitHubError("GitHub could not understand this search. Try fewer words.", 400)
        return real(path, params, **more)
    monitor.client.get = get
    monitor.add_instruction("rust things")
    for name in ("ann/tool", "lost/one"):
        monitor.store.watch(name, True)
    done = monitor.check()
    assert "rust things" in done["problem"]
    assert all(w["checked_at"] for w in done["watched"]) and all(i["checked_at"] for i in done["instructions"])


def test_checking_known_projects_uses_one_search_and_no_hourly_requests(tmp_path):
    asked = []
    monitor = make(tmp_path, {"/search/repositories": {"items": [raw(f"a/p{i}") for i in range(20)]}})
    real = monitor.client.get
    monitor.client.get = lambda path, *a, **k: (asked.append(path), real(path, *a, **k))[1]
    for i in range(20):
        monitor.store.watch(f"a/p{i}", True)
    monitor.check()
    assert asked == ["/search/repositories"]


def test_a_check_does_not_bring_back_a_project_that_was_removed(tmp_path):
    store = Store(tmp_path / "g.db")
    store.watch("a/b", True)
    item = {**store.watched()[0], "snapshot": {"stars": 1}}
    store.watch("a/b", False)
    assert store.watch_checked(item, {"stars": 2}) == 0 and store.changes() == []


def test_a_new_database_can_be_opened_by_many_at_once(tmp_path):
    for turn in range(5):
        store = Store(tmp_path / f"{turn}.db")
        with ThreadPoolExecutor(12) as pool:
            assert all(pool.map(lambda i: store.pin_topic(f"t{i}", True) or True, range(12)))
        assert len(store.topics()) == 8


def test_downloads_explain_private_projects_and_remove_old_leftovers(tmp_path):
    folder = tmp_path / "repos"
    old, new = folder / f".partial-{'a' * 32}", folder / f".partial-{'b' * 32}"
    for path in (old, new):
        path.mkdir(parents=True)
    os.utime(old, (1, 1))
    downloads = Downloads(folder, lambda name: (tmp_path / "none").as_uri())
    downloads.start("ann/none")
    assert "no public project" in wait(downloads, "ann/none")["message"].lower()
    assert not old.exists() and new.exists()  # the new one may belong to another portal window


def test_a_busy_database_gives_a_sentence_and_not_a_crash(monkeypatch):
    from features.github_monitor import router as routes
    app = FastAPI()
    app.include_router(router)

    def busy():
        raise sqlite3.OperationalError("database is locked")
    monkeypatch.setattr(routes.monitor, "monitor", busy)
    reply = TestClient(app, raise_server_exceptions=False).get("/github/monitor")
    assert reply.status_code == 503 and "busy" in reply.json()["detail"]


def test_the_ai_only_chooses_words_and_the_rules_keep_the_numbers(tmp_path):
    monitor = make(tmp_path, {"/search/repositories": {"items": []}})

    class AI(NoAI):
        filters_for = staticmethod(lambda text: clean({"keywords": "chat bot", "language": "Python", "license": "mit", "min_stars": 5, "owner": "me"}))
    monitor.ai = AI
    assert monitor.search("python chat bots with more than 100 stars", use_ai=True)["query"] == "chat bot language:Python stars:>=100"


def test_readme_logos_inside_links_and_headings_stay_pictures():
    linked = layout(tidy('<div align="center">\n  <a href="https://x.dev">\n    <picture>\n      <source srcset="l.svg">\n'
                         '      <img alt="Logo" src="l.svg" width="50%">\n    </picture>\n  </a>\n</div>\n\nText', "a/b", "main"))
    assert linked.startswith("[![Logo](https://raw.githubusercontent.com/a/b/main/l.svg)](https://x.dev)")
    heading = layout(tidy('<h1 align="center">\n  <a href="https://x.dev">\n    <img alt="Logo" src="l.svg" width="200" />\n  </a>\n</h1>\n\n<h2>Name</h2>', "a/b", "main"))
    assert heading.splitlines()[0] == "[![Logo](https://raw.githubusercontent.com/a/b/main/l.svg#w=200)](https://x.dev)" and "## Name" in heading


def test_a_readme_that_links_to_another_file_is_followed():
    files = {"README.md": "packages/core/README.md\n", "packages/core/README.md": "# Core\n"}
    client = type("C", (), {"file": lambda self, name, branch, path, max_age=0: files.get(path, "")})()
    assert free.readme(client, "a/b", "main", 0) == "# Core\n"
