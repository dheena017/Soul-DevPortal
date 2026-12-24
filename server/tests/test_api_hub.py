"""Free API Hub: the catalog, the request runner and its safety rules, without using the internet."""

import gzip
import http.server
import json
import socket
import threading
import time

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from features.api_hub.router import router
from features.api_hub.service import ApiHub, ApiHubError, structure
from shared import safe_http
from shared.safe_http import Reply, RequestFailed, UnsafeRequest


class FakeSend:
    def __init__(self, body=b'{"a": 1}', status=200, kind="application/json"):
        self.body, self.status, self.kind, self.calls = body, status, kind, []

    def __call__(self, method, url, headers=None, body=None):
        self.calls.append((method, url, headers, body))
        if isinstance(self.body, Exception):
            raise self.body
        return Reply(self.status, {"Content-Type": self.kind}, self.body, False, 12, url)


@pytest.fixture
def hub(tmp_path):
    return ApiHub(tmp_path / "a.db", send=FakeSend())


def test_the_catalog_is_searched_and_filtered(hub):
    everything = hub.list()
    assert everything["total"] == everything["all"] > 4000 and len(everything["items"]) == 40
    assert hub.list("open-meteo")["items"][0]["slug"] == "open-meteo"
    weather = hub.list(category="weather", auth="none")
    assert 0 < weather["total"] < 76 and all(i["auth_type"] == "none" for i in weather["items"])
    assert hub.list("zzzznothing")["total"] == 0
    hub.favorite("open-meteo", True)
    assert [i["slug"] for i in hub.list(only="favorites")["items"]] == ["open-meteo"]


def test_details_have_full_addresses(hub):
    api = hub.detail("open-meteo")
    addresses = [e["url"] for e in api["endpoints"]]
    assert addresses[0] == "https://api.open-meteo.com/v1/forecast" and "https://marine-api.open-meteo.com/v1/marine" in addresses
    with pytest.raises(ApiHubError):
        hub.detail("nope")


def test_a_request_stays_on_the_listed_api(hub):
    result = hub.run("open-meteo", "GET", "https://api.open-meteo.com/v1/forecast?latitude=1&x=2", {"latitude": "9"}, {"K": "v"}, "ignored")
    assert hub._send.calls == [("GET", "https://api.open-meteo.com/v1/forecast?x=2&latitude=9", {"K": "v"}, None)]
    assert result["is_json"] and result["structure"] == [{"path": "a", "type": "number", "example": "1"}]
    for bad in ("http://127.0.0.1/", "https://evil.test/", "https://api.open-meteo.com@evil.test/", "nonsense", "http://[bad"):
        with pytest.raises(ApiHubError, match="must stay on"):
            hub.run("open-meteo", "GET", bad, {}, {}, None)


@pytest.mark.parametrize("body, status, state", [
    (b"{}", 200, "works"), (b"", 403, "online"), (b"", 404, "online"), (b"", 500, "down"), (RequestFailed("No answer"), 0, "down"),
])
def test_a_check_is_remembered(tmp_path, body, status, state):
    hub = ApiHub(tmp_path / "a.db", send=FakeSend(body, status))
    assert hub.check("open-meteo")["state"] == state
    assert hub.detail("open-meteo")["check"]["state"] == state


def test_structure_gathers_fields_from_several_items():
    rows = {r["path"]: r["type"] for r in structure({"list": [{"id": 1}, {"id": 2, "tag": None}], "ok": True, "names": ["x"]})}
    assert rows == {"list": "list", "list[].id": "number", "list[].tag": "null", "ok": "true/false", "names": "list", "names[]": "text"}


@pytest.mark.parametrize("address", ["127.0.0.1", "10.1.2.3", "192.168.1.1", "169.254.169.254", "100.64.0.1", "0.0.0.0", "224.0.0.1",
                                     "::1", "fe80::1", "fc00::1", "::ffff:127.0.0.1", "64:ff9b::7f00:1", "2002:7f00:1::"])
def test_private_addresses_are_refused(address):
    assert not safe_http.is_public(address)


def test_unsafe_addresses_are_refused(monkeypatch):
    assert safe_http.is_public("1.1.1.1")
    for url in ("http://localhost/", "http://127.0.0.1/", "file:///c:/x", "http://u:p@example.com/", "http://example.com:22/", "http://example.com:x/"):
        with pytest.raises(UnsafeRequest):
            safe_http.request("GET", url)
    # One private address among public ones is enough to refuse the name
    monkeypatch.setattr(socket, "getaddrinfo", lambda *a, **k: [(0, 0, 0, "", ("1.1.1.1", 80)), (0, 0, 0, "", ("10.0.0.1", 80))])
    with pytest.raises(UnsafeRequest):
        safe_http.request("GET", "http://example.com/")


def test_a_redirect_to_another_site_does_not_get_the_key(monkeypatch):
    seen = []

    class Handler(http.server.BaseHTTPRequestHandler):
        def do_GET(self):
            seen.append((self.headers["Host"].split(":")[0], self.headers.get("X-Api-Key")))
            if self.path == "/start":
                self.send_response(302)
                self.send_header("Location", f"http://other.test:{port}/end")
                self.end_headers()
            else:
                self.send_response(200)
                self.send_header("Set-Cookie", "a=b")
                self.end_headers()
                self.wfile.write(b"x" * 50)

        def log_message(self, *args):
            pass

    server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), Handler)
    port = server.server_address[1]
    threading.Thread(target=server.serve_forever, daemon=True).start()
    try:
        monkeypatch.setattr(safe_http, "_look_up", lambda host, port: "127.0.0.1")
        monkeypatch.setattr(safe_http, "PORTS", {port})
        monkeypatch.setattr(safe_http, "MAX_BODY", 20)
        reply = safe_http.request("GET", f"http://first.test:{port}/start", {"X-Api-Key": "secret"})
    finally:
        server.shutdown()
        server.server_close()
    assert seen == [("first.test", "secret"), ("other.test", None)]
    assert (reply.status, len(reply.body), reply.cut) == (200, 20, True) and "Set-Cookie" not in reply.headers


def test_the_endpoints_answer():
    app = FastAPI()
    app.include_router(router)
    client = TestClient(app)
    assert client.get("/api-hub/apis?q=weather&limit=5").json()["total"] > 5
    assert client.get("/api-hub/apis/nope").status_code == 404
    bad = client.post("/api-hub/apis/open-meteo/run", json={"url": "http://localhost:8008/api/health"})
    assert bad.status_code == 400 and "must stay on" in bad.json()["detail"]


@pytest.mark.parametrize("address", ["::127.0.0.1", "::ffff:0:127.0.0.1", "64:ff9b:1::7f00:1", "fec0::1", "::ffff:8.8.8.8", "2002:808:808::1",
                                     "64:ff9b::808:808", "2001:0:4136:e378::1", "3fff::1", "ff0e::1", "::1%1"])
def test_ipv6_ranges_that_can_hide_another_address_are_refused(address):
    assert not safe_http.is_public(address)
    assert safe_http.is_public("2606:4700:4700::1111") and safe_http.is_public("2001:4860:4860::8888")


@pytest.mark.parametrize("dripping", ["headers", "body"])
def test_a_dripping_answer_cannot_escape_the_time_limit(monkeypatch, dripping):
    listener = socket.create_server(("127.0.0.1", 0))
    port, stop = listener.getsockname()[1], threading.Event()

    def drip():
        client, _ = listener.accept()
        with client:
            client.recv(4096)
            client.sendall(b"HTTP/1.1 200 OK\r\n" + (b"Content-Length: 100000\r\n\r\n" if dripping == "body" else b"X-Slow: "))
            try:
                while not stop.wait(0.05):
                    client.sendall(b"x")
            except OSError:
                pass

    threading.Thread(target=drip, daemon=True).start()
    threading.Timer(4, stop.set).start()
    monkeypatch.setattr(safe_http, "_look_up", lambda host, port: "127.0.0.1")
    monkeypatch.setattr(safe_http, "PORTS", {port})
    began = time.monotonic()
    try:
        with pytest.raises(RequestFailed, match="too long"):
            safe_http.request("GET", f"http://slow.test:{port}/", timeout=0.3)
        assert time.monotonic() - began < 2
    finally:
        stop.set()
        listener.close()


def answer_of(tmp_path, body, kind="application/json", status=200, headers=None):
    def send(method, url, sent=None, data=None):
        return Reply(status, {"Content-Type": kind, **(headers or {})}, body, False, 5, url)
    return ApiHub(tmp_path / "a.db", send=send).run("open-meteo", "GET", "https://api.open-meteo.com/", {}, {}, None)


def test_the_address_is_sent_as_it_was_written(hub):
    def sent(url, params):
        hub.run("open-meteo", "GET", url, params, {}, None)
        return hub._send.calls[-1][1]
    host = "https://api.open-meteo.com"
    assert sent(f"{host}/a?to=EUR,GBP&safe-mode&x=%E9", {}) == f"{host}/a?to=EUR,GBP&safe-mode&x=%E9"
    assert sent(f"{host}/a?tag=1&tag=2&b=1", {"b": "x y&é"}) == f"{host}/a?tag=1&tag=2&b=x%20y%26%C3%A9"
    assert sent(f"{host}/São Paulo/100%25", {}) == f"{host}/S%C3%A3o%20Paulo/100%25"


def test_broken_unicode_is_not_a_server_error(tmp_path):
    answer = answer_of(tmp_path, b'{"a\\ud800": "\\ud83d"}')
    json.dumps(answer, ensure_ascii=False).encode("utf-8")
    assert answer["is_json"]
    hub = ApiHub(tmp_path / "b.db", send=FakeSend())
    with pytest.raises(ApiHubError):
        hub.run("open-meteo", "POST", "https://api.open-meteo.com/", {}, {}, "\ud800")
    with pytest.raises(ApiHubError):
        hub.run("open-meteo", "GET", "https://api.open-meteo.com/\ud800", {}, {}, None)


def test_answers_are_read_in_their_own_encoding(tmp_path):
    assert answer_of(tmp_path, "café".encode("latin-1"), "text/plain; charset=ISO-8859-1")["text"] == "café"
    assert answer_of(tmp_path, '{"a": "é"}'.encode("latin-1"), 'application/json; charset="latin-1"')["is_json"]
    assert answer_of(tmp_path, "café".encode(), "text/plain; charset=nonsense")["text"] == "café"
    packed = answer_of(tmp_path, gzip.compress(b'{"a": 1}'), headers={"content-encoding": "gzip"})
    assert packed["is_json"]
    bomb = answer_of(tmp_path, gzip.compress(b" " * 50_000_000), "text/plain", headers={"Content-Encoding": "gzip"})
    assert bomb["cut"] and len(bomb["text"]) <= 400_000


def test_binary_is_named_and_text_without_a_known_type_is_shown(tmp_path):
    assert "not shown" in answer_of(tmp_path, b"\x89PNG\r\n\x00\x00", "")["text"]
    assert "not shown" in answer_of(tmp_path, b"\x89PNG\r\n\x00\x00", "image/png")["text"]
    assert answer_of(tmp_path, b"a: 1", "application/yaml")["text"] == "a: 1"
    assert answer_of(tmp_path, b"", "image/png")["text"] == ""


def test_long_answers_say_that_they_were_shortened(tmp_path):
    answer = answer_of(tmp_path, json.dumps(["x" * 100] * 6000).encode())
    assert answer["is_json"] and answer["shortened"] and not answer["cut"]
    assert not answer_of(tmp_path, b"[1]")["shortened"]


def test_structure_shows_a_real_example_when_the_first_item_is_empty():
    rows = {r["path"]: r["type"] for r in structure([{"id": None}, {"id": 5}])}
    assert rows["[].id"] == "number"


def test_search_ignores_accents_and_punctuation(hub):
    assert "open-meteo" in [i["slug"] for i in hub.list("open meteo")["items"]]
    assert "open-meteo" in [i["slug"] for i in hub.list("openmeteo")["items"]]
    assert hub.list("météo")["total"] == hub.list("meteo")["total"] > 0
    assert hub.list("pokemon")["total"] == hub.list("Pokémon")["total"] > 0


def test_pages_do_not_repeat_or_skip(hub):
    first = hub.list("data", limit=100)
    seen = [i["slug"] for at in range(0, first["total"], 100) for i in hub.list("data", limit=100, offset=at)["items"]]
    assert len(seen) == len(set(seen)) == first["total"]


def test_a_home_page_alone_never_counts_as_working(hub):
    # Only sending requests are listed, and a check must not send any
    assert hub.check("imgbb")["state"] == "online"
    assert all(call[0] == "GET" for call in hub._send.calls)


def test_the_check_follows_a_moved_answer(tmp_path):
    assert ApiHub(tmp_path / "a.db", send=FakeSend(b"", 302)).check("open-meteo")["state"] == "online"


def test_a_typed_key_is_never_saved(hub, tmp_path):
    hub.run("open-meteo", "GET", "https://api.open-meteo.com/", {"key": "SECRET-1"}, {"X-Key": "SECRET-1"}, None)
    hub.check("open-meteo")
    assert all(b"SECRET-1" not in f.read_bytes() for f in tmp_path.iterdir())


def test_a_damaged_database_or_odd_input_gives_a_readable_answer(monkeypatch, tmp_path):
    from features.api_hub import router as module
    (tmp_path / "bad.db").write_bytes(b"not a database" * 100)
    app = FastAPI()
    app.include_router(router)
    client = TestClient(app, raise_server_exceptions=False)
    odd = client.post("/api-hub/apis/open-meteo/run", content=b'{"url": "https://api.open-meteo.com/", "method": "POST", "body": "\\ud800"}',
                      headers={"Content-Type": "application/json"})
    assert odd.status_code in (400, 422) and odd.json()["detail"]
    monkeypatch.setattr(module, "hub", ApiHub(tmp_path / "bad.db", send=FakeSend()))
    for reply in (client.get("/api-hub/apis"), client.put("/api-hub/apis/open-meteo/favorite", json={"on": True})):
        assert reply.status_code == 503 and "favourites" in reply.json()["detail"]


def test_a_deleted_database_is_made_again(hub, tmp_path):
    hub.favorite("open-meteo", True)
    for file in tmp_path.iterdir():
        file.unlink()
    assert hub.detail("open-meteo")["favorite"] is False
