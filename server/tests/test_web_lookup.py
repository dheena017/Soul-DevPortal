"""Live answers: today's date, news and web results, desktop goals, and the local AI as backup. No real network."""

import pytest

from features.assistant import screen_planner, web_lookup
from features.assistant import service as svc

FEED = b"""<rss><channel><item><title>Big &amp; new</title><link>https://example.com/a</link><description>&lt;b&gt;Text&lt;/b&gt;</description>
<pubDate>Sun, 20 Dec 2026</pubDate></item><item><title>bad</title><link>javascript:alert(1)</link></item></channel></rss>"""


class FakeAI:
    def __init__(self, *replies):
        self.replies, self.asked = list(replies), []

    def __call__(self, **kw):
        self.asked.append(kw)
        return {"reply": self.replies.pop(0), "provider": "p", "model": "m", "ms": 5, "skill": "general", "note": ""}


def talk(ai, prompt, **kw):
    searches = []
    return web_lookup.converse(ai, prompt, searches.append, **kw), searches


def test_date_and_time_come_from_the_clock():
    for text in ("what is today date", "What's the time now?", "what day is it today"):
        assert web_lookup.now_text()[:6] in web_lookup.clock_answer(text)
    assert web_lookup.clock_answer("what is the release date of Python") is None
    assert web_lookup.clock_answer("hello") is None


def test_news_is_looked_up_before_the_ai_answers(monkeypatch):
    urls = []
    monkeypatch.setattr(web_lookup, "_fetch", lambda url: urls.append(url) or FEED)
    ai = FakeAI("The top story is Big & new.")
    res, searches = talk(ai, "what is today top news")
    assert "news.google.com/rss?" in urls[0] and searches
    assert "Big & new" in ai.asked[0]["prompt"] and web_lookup.now_text()[:10] in ai.asked[0]["system_prompt"]
    assert ai.asked[0]["log_prompt"] == "what is today top news"
    assert res["sources"] == [{"title": "Big & new", "url": "https://example.com/a"}]


def test_the_ai_can_ask_for_a_search(monkeypatch):
    monkeypatch.setattr(web_lookup, "_fetch", lambda url: FEED)
    res, searches = talk(FakeAI("SEARCH: president of x", "It is Y."), "who leads x")
    assert res["reply"] == "It is Y." and "president of x" in searches[0]


def test_internet_off_blocks_live_lookups_but_keeps_desktop(monkeypatch):
    called = []
    monkeypatch.setattr(web_lookup, "_fetch", lambda url: called.append(url) or FEED)
    res, searches = talk(FakeAI("SEARCH: president of x"), "what is today top news", allow_internet=False)
    assert called == [] and searches == [] and res["sources"] == []
    res, searches = talk(FakeAI("DESKTOP: Open Notepad"), "open notepad", allow_internet=False)
    assert res["goal"] == "Open Notepad" and searches == []


def test_the_ai_hands_laptop_work_to_the_desktop():
    res, searches = talk(FakeAI("DESKTOP: Open WhatsApp"), "hello WhatsApp")
    assert (res["goal"], res["reply"], searches) == ("Open WhatsApp", "", [])


def test_the_ai_uses_the_github_monitor(monkeypatch):
    done = []

    def run(action, words):
        done.append((action, words))
        return {"facts": "9 stars", "sources": []} if action == "about" else {"reply": "Watching a/b.", "sources": []}
    monkeypatch.setattr(web_lookup.github_tool, "run", run)
    res, searches = talk(FakeAI("GITHUB: watch | a/b"), "watch a/b on GitHub")
    assert res["reply"] == "Watching a/b." and searches == []
    ai = FakeAI("GITHUB: about | a/b", "It has 9 stars.")
    res, _ = talk(ai, "what is the latest on the a/b repo")  # "latest" alone would have searched the web
    assert res["reply"] == "It has 9 stars." and "9 stars" in ai.asked[1]["prompt"] and done == [("watch", "a/b"), ("about", "a/b")]


def test_a_local_ai_cannot_send_a_github_request_to_the_desktop(monkeypatch):
    monkeypatch.setattr(web_lookup.github_tool, "pick", lambda text: ("open", "a/b"))
    monkeypatch.setattr(web_lookup.github_tool, "run", lambda *a: {"reply": "Opening a/b.", "open": "github/a/b", "sources": []})
    res, _ = talk(FakeAI(), "open a/b on github", local=True)
    assert res["open"] == "github/a/b" and "goal" not in res


def test_repeated_instructions_never_become_a_desktop_goal():
    res, _ = talk(FakeAI("DESKTOP: open, close or switch apps and websites, click, type, scroll"), "hello WhatsApp")
    assert res["goal"] == "hello WhatsApp"


def test_the_small_local_ai_may_only_use_words_that_were_said(monkeypatch):
    from features.assistant import github_tool
    from features.github_monitor import local_ai

    def says(action, words):
        monkeypatch.setattr(local_ai, "_call", lambda *a, **k: {"response": '{"action": "%s", "words": "%s"}' % (action, words)})
    monkeypatch.setattr(local_ai, "model", lambda: "m")
    says("download", "markdown")
    assert github_tool.pick("download the markitdown repo") == ("download", "markitdown")
    says("watch", "numpy")
    assert github_tool.pick("watch the flask repo") is None
    says("none", "")
    assert github_tool.pick("close the github window") is None


def test_the_github_tool_finds_watches_and_asks_before_a_download(monkeypatch):
    from features.assistant import github_tool
    from features.github_monitor import service

    class Store:
        names = []

        def watched(self):
            return [{"full_name": n} for n in self.names]

        def watch(self, name, on):
            self.names = [name] if on else []

    class Monitor:
        store = Store()

        def search(self, text):
            return {"items": [{"full_name": n, "stars": s, "description": "d", "downloaded": False, "size_kb": 2048} for n, s in (("a/tool", 5), ("b/tool", 9))
                              if text in (n, "tool")]}
    monkeypatch.setattr(service, "github_monitor", Monitor())
    assert "a/tool, 5 stars" in github_tool.run("find", "tool")["reply"]
    assert github_tool.run("watch", "tool")["reply"].startswith("Watching b/tool") and Store.names == [] and Monitor.store.names == ["b/tool"]
    asked = github_tool.run("download", "a/tool")["download"]
    assert asked["name"] == "a/tool" and "2 MB" in asked["question"]
    assert github_tool.run("open", "tool")["open"] == "github/b/tool"
    assert github_tool.run("unwatch", "tool")["reply"] == "Stopped watching b/tool." and github_tool.run("unwatch", "tool")["failed"]
    assert github_tool.run("watch", "no/no")["reply"].startswith("GitHub has no")


def test_without_internet_the_ai_is_told_to_say_so(monkeypatch):
    def away(url):
        raise OSError("offline")
    monkeypatch.setattr(web_lookup, "_fetch", away)
    ai = FakeAI("No results.")
    res, _ = talk(ai, "latest cricket score")
    assert "gave no results" in ai.asked[0]["system_prompt"] and res["sources"] == []


@pytest.fixture
def service(tmp_path, monkeypatch):
    monkeypatch.setattr(svc, "CONFIG_FILE", tmp_path / "c.json")
    monkeypatch.setattr(svc, "HISTORY_FILE", tmp_path / "h.json")
    monkeypatch.setenv("GEMINI_API_KEY", "x")

    def post(url, payload, headers, timeout=60):
        if "googleapis" in url:
            raise svc.AssistantError(502, "Provider returned HTTP 429: quota")
        return {"choices": [{"message": {"content": "local answer"}}]}

    made = svc.AssistantService(post_json=post, cli_detector=lambda: made.clis)
    made.clis = [{"id": "ollama", "status": "available"}]
    return made


def test_local_ai_answers_when_the_online_one_fails(service):
    res = service.ask("hi", provider="gemini", image_data_url="data:image/jpeg;base64,xx")
    assert (res["reply"], res["provider"]) == ("local answer", "ollama")
    assert "429" in res["note"]


def test_without_a_local_ai_the_real_error_is_shown(service):
    service.clis = []
    with pytest.raises(svc.AssistantError, match="429"):
        service.ask("hi", provider="gemini")


def test_pages_about_something_else_are_dropped(monkeypatch):
    feed = b"""<rss><item><title>Shop online</title><link>https://spam.example/</link><description>Buy now</description></item>
<item><title>Prime Minister of Japan</title><link>https://good.example/</link><description>Head of government</description></item></rss>"""
    monkeypatch.setattr(web_lookup, "_fetch", lambda url: b"{}" if ("wikipedia" in url or "duckduckgo" in url) else feed)
    assert [r["url"] for r in web_lookup.web("who is the prime minister of Japan")] == ["https://good.example/"]


def test_define_exchange_and_tech_news(monkeypatch):
    def fake_fetch(url):
        if "dictionaryapi.dev" in url:
            return b'[{"word":"ephemeral","phonetic":"/i/","meanings":[{"partOfSpeech":"adj","definitions":[{"definition":"lasting a very short time"}]}]}]'
        if "frankfurter.app" in url:
            return b'{"amount":10,"base":"USD","date":"2026-12-22","rates":{"INR":840.5}}'
        if "hn.algolia.com" in url:
            return b'{"hits":[{"title":"AI News","url":"https://hn.example/ai","points":120,"num_comments":40,"created_at":"2026-12-22T00:00:00Z"}]}'
        return b"{}"

    monkeypatch.setattr(web_lookup, "_fetch", fake_fetch)
    defs = web_lookup.look_up("define ephemeral")
    assert defs and "lasting a very short time" in defs[0]["text"] and defs[0]["kind"] == "define"
    conv = web_lookup.look_up("10 USD to INR")
    assert conv and "840.5" in conv[0]["title"] and conv[0]["kind"] == "exchange"
    hn = web_lookup.look_up("hacker news today")
    assert hn and hn[0]["title"] == "AI News" and hn[0]["kind"] == "tech"


def test_read_page_blocks_private_urls():
    for bad in ("http://127.0.0.1:8008/api", "http://localhost/secret", "file:///etc/passwd", "javascript:alert(1)"):
        with pytest.raises(ValueError):
            web_lookup.read_page(bad)


def test_force_search_runs_lookup_even_without_live_keywords(monkeypatch):
    cat_feed = b"""<rss><channel><item><title>Quantum cats guide</title><link>https://example.com/q</link><description>About quantum cats</description></item></channel></rss>"""
    monkeypatch.setattr(web_lookup, "_fetch", lambda url: b"{}" if ("wikipedia" in url or "duckduckgo" in url) else cat_feed)
    res, searches = talk(FakeAI("Answer from live results."), "quantum cats", force_search=True)
    assert searches == ["quantum cats"] and res["reply"] == "Answer from live results." and res["sources"] == [{"title": "Quantum cats guide", "url": "https://example.com/q"}]
