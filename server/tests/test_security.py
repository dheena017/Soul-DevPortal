"""The terminal and app launcher must only answer requests made on this computer."""

import pytest
from fastapi.testclient import TestClient
from starlette.requests import HTTPConnection
from starlette.websockets import WebSocketDisconnect

from app.server import app
from shared.security import is_local_connection


def connection(peer="127.0.0.1", **headers):
    headers = {"host": "127.0.0.1:8008", **{k.replace("_", "-"): v for k, v in headers.items()}}
    raw = [(k.encode(), v.encode()) for k, v in headers.items()]
    return HTTPConnection({"type": "http", "headers": raw, "client": (peer, 1234)})


@pytest.mark.parametrize("conn", [
    connection(),
    connection(origin="http://localhost:5181"),
    connection(origin="http://127.0.0.1:5281", x_forwarded_for="::ffff:127.0.0.1"),
    connection(peer="::1", host="[::1]:8008"),
])
def test_this_computer_is_allowed(conn):
    assert is_local_connection(conn)


@pytest.mark.parametrize("conn", [
    connection(origin="https://evil.example"),
    connection(origin="null"),
    connection(origin="http://localhost.evil.example"),
    connection(peer="192.168.1.20"),
    connection(x_forwarded_for="192.168.1.20"),
    connection(x_forwarded_for="127.0.0.1, 192.168.1.20"),
    connection(host="evil.example"),
    connection(peer=None),
])
def test_everyone_else_is_refused(conn):
    assert not is_local_connection(conn)


def test_endpoints_use_the_guard():
    remote = TestClient(app, client=("192.168.1.20", 5000))
    for path in ("start", "stop"):
        assert remote.post(f"/api/projects/apexmind/{path}").status_code == 403
    assert remote.get("/api/projects/apexmind/logs").status_code == 403
    assert remote.post("/api/soul-dev-portal/desktop-launch").status_code == 403
    for path in ("workspace", "workspace-tools/state/notes", "projects/runtime", "system/live", "terminal/info", "drive/status"):
        assert remote.get(f"/api/{path}").status_code == 403, path
    assert remote.put("/api/workspace-tools/state/notes", json={"data": []}).status_code == 403
    with pytest.raises(WebSocketDisconnect):
        with remote.websocket_connect("/api/terminal/ws?profile=cmd"):
            pass


def test_server_keeps_the_real_caller_address(monkeypatch):
    """Uvicorn's proxy handling would replace it, which broke every request through the page server."""
    import main

    started = {}
    monkeypatch.setattr("uvicorn.run", lambda app, **options: started.update(options))
    monkeypatch.setattr("sys.argv", ["main.py"])
    main.main()
    assert started["proxy_headers"] is False
    assert started["host"] == "127.0.0.1"


def test_unknown_project_cannot_be_started():
    assert TestClient(app).post("/api/projects/not-a-project/start").status_code == 409
