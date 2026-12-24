"""API tests for the portal backend. Run from the workspace root: npm run test:server"""

import socket
import sqlite3

import pytest
from fastapi.testclient import TestClient

from app.server import app
from shared.paths import DB_PATH

client = TestClient(app)

ENDPOINTS = [
    "/",
    "/api/health",
    "/api/soul-dev-portal/health",
    "/api/soul-dev-portal/commands",
    "/api/soul-dev-portal/overview",
    "/api/soul-dev-portal/desktop-info",
    "/api/soul-dev-portal/code-updates",
    "/api/dashboard/overview",
    "/api/workspace",
    "/api/system/specs",
    "/api/system/live",
    "/api/system/live?window_sec=300",
    "/api/system/overview?window_sec=900",
    "/api/projects/navigation",
    "/api/projects/list-all",
    "/api/projects/runtime",
    "/api/projects/apexmind/health",
    *[f"/api/projects/details/{p}/{t}"
      for p in ("apexmind", "globalpulse-ai", "goblin-vault")
      for t in ("overview", "api", "database", "env", "scripts", "files", "readme")],
    "/api/packages/navigation",
    "/api/packages/list-all",
    *[f"/api/packages/details/runner/{t}" for t in ("docs", "api", "manifest", "playground", "preview")],
    "/api/docs/navigation",
    "/api/docs/list-all",
    *[f"/api/docs/details/{c}/{d}"
      for c in ("01-project-architecture", "02-packages-architecture", "03-networking-and-ports", "04-cheatsheets")
      for d in ("main", "golden-rules")],
    "/api/workspace-tools/summary",
    *[f"/api/workspace-tools/state/{n}" for n in ("tasks", "notes", "expenses", "goals", "schedule", "checklists")],
    "/api/terminal/info",
]


@pytest.mark.parametrize("url", ENDPOINTS)
def test_endpoint_responds(url):
    res = client.get(url)
    assert res.status_code == 200, res.text[:300]


def test_guides_are_not_empty():
    data = client.get("/api/workspace").json()
    for key in ("projectRulesBlocks", "guideBlocks", "portGuideBlocks", "techStackBlocks", "cheatsheetBlocks"):
        assert data[key], f"{key} is empty"


def test_polled_answers_stay_small():
    workspace = client.get("/api/workspace").json()
    assert not {"fileTree", "tree", "rawEndpoints"} & set(workspace["projects"][0])
    assert not {"symbols", "preview", "readmeBlocks"} & set(workspace["packages"][0])

    live = client.get("/api/projects/live").json()
    assert {p["id"] for p in live} == {p["id"] for p in workspace["projects"]}
    assert set(live[0]) == {"id", "frontend", "backend"}

    summary = client.get("/api/system/live?summary=true").json()
    assert "processes" not in summary and "processes" in client.get("/api/system/live").json()
    for key in ("cpu", "memory", "network", "uptimeSeconds"):
        assert key in summary


def test_open_ports_are_found_on_ipv4_and_ipv6():
    from shared.extractors.projects_crawler import live_ports

    for family, host in ((socket.AF_INET, "127.0.0.1"), (socket.AF_INET6, "::1")):
        with socket.socket(family, socket.SOCK_STREAM) as server:
            server.bind((host, 0))
            port = server.getsockname()[1]
            assert live_ports([port]) == set()
            server.listen()
            assert live_ports([port, 0]) == {port}


def test_no_two_projects_share_a_port():
    ports = [
        port
        for project in client.get("/api/projects").json()
        for port in (project["frontendPort"], project["backendPort"])
        if port
    ]
    assert len(ports) == len(set(ports))


def test_renamed_folders_and_games_are_registered():
    projects = {p["id"]: p for p in client.get("/api/projects").json()}
    assert projects["globalpulse-ai"]["frontendPort"] == 5179
    assert projects["postcraft-ai"]["frontendPort"] == 5180
    assert projects["goblin-vault"]["kind"] == "game"


def test_system_stream_sends_a_frame():
    with client.stream("GET", "/api/system/stream?interval_ms=1000&window_sec=60&max_events=1") as res:
        assert res.status_code == 200
        first = next(line for line in res.iter_lines() if line.startswith("data: "))
    assert '"windowSec":60' in first


def test_workspace_state_is_saved():
    payload = {"text": "smoke-test", "count": 1}
    assert client.put("/api/workspace-tools/state/scratchpad", json={"data": payload}).json()["saved"] is True
    assert client.get("/api/workspace-tools/state/scratchpad").json()["data"] == payload


def test_terminal_runs_a_command():
    with client.websocket_connect("/api/terminal/ws?profile=cmd&cols=80&rows=24") as ws:
        assert ws.receive_json()["type"] == "ready"
        ws.send_json({"type": "input", "data": "echo SOUL_PTY_OK\r\n"})
        output = ""
        for _ in range(30):
            msg = ws.receive_json()
            output += msg.get("data", "") if msg.get("type") == "output" else ""
            if "SOUL_PTY_OK" in output:
                break
        assert "SOUL_PTY_OK" in output
        ws.send_json({"type": "kill"})


def test_deleted_projects_leave_the_database():
    client.get("/api/workspace")
    with sqlite3.connect(DB_PATH) as conn:
        conn.execute("INSERT INTO projects (id, name, title, last_scanned_at) VALUES ('gone', 'x', 'x', 'x')")
    client.get("/api/workspace")
    with sqlite3.connect(DB_PATH) as conn:
        assert conn.execute("SELECT COUNT(*) FROM projects WHERE id = 'gone'").fetchone()[0] == 0
        assert conn.execute("PRAGMA journal_mode").fetchone()[0] == "wal"
