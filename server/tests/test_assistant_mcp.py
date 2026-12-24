"""Tests for the Soul Assistant MCP 2025-03-26 JSON-RPC server and FastAPI router."""

from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

from app.server import app
from features.assistant import router as assistant_router
from features.assistant import session
from features.assistant.mcp import PROTOCOL_VERSION, TOOLS, handle_jsonrpc


@pytest.fixture
def client(tmp_path, monkeypatch):
    monkeypatch.setattr(session, "SETTINGS_FILE", tmp_path / "settings.json")
    fresh = session.AssistantSession()
    monkeypatch.setattr(session, "assistant_session", fresh)
    monkeypatch.setattr(assistant_router, "assistant_session", fresh)
    return TestClient(app)


def test_mcp_jsonrpc_lifecycle_and_catalog():
    init = handle_jsonrpc({"jsonrpc": "2.0", "id": 1, "method": "initialize", "params": {}})
    assert init["result"]["protocolVersion"] == PROTOCOL_VERSION
    assert init["result"]["serverInfo"]["name"] == "soul-assistant"

    assert handle_jsonrpc({"jsonrpc": "2.0", "method": "notifications/initialized"}) is None
    assert handle_jsonrpc({"jsonrpc": "2.0", "id": 2, "method": "ping"})["result"] == {}

    listed = handle_jsonrpc({"jsonrpc": "2.0", "id": 3, "method": "tools/list"})["result"]["tools"]
    assert len(listed) >= 20
    names = {t["name"] for t in listed}
    for expected in ("desktop_status", "desktop_observe", "desktop_act", "desktop_instant", "audio_status", "github_monitor", "workspace_projects"):
        assert expected in names

    resources = handle_jsonrpc({"jsonrpc": "2.0", "id": 4, "method": "resources/list"})["result"]["resources"]
    assert any(r["uri"] == "soul://status" for r in resources)
    read = handle_jsonrpc({"jsonrpc": "2.0", "id": 5, "method": "resources/read", "params": {"uri": "soul://status"}})
    assert read["result"]["contents"][0]["mimeType"] == "application/json"


def test_mcp_enforces_desktop_control_switch(client):
    assert len(TOOLS) >= 20
    st = client.get("/api/assistant/mcp/status")
    assert st.status_code == 200
    assert st.json()["tool_count"] >= 20

    catalog = client.get("/api/assistant/mcp/tools")
    assert catalog.status_code == 200
    assert len(catalog.json()["tools"]) >= 20

    # Safe read-only tools work with Desktop Control off
    ok = client.post("/api/assistant/mcp/call", json={"name": "desktop_status", "arguments": {}})
    assert ok.status_code == 200
    assert ok.json()["isError"] is False

    # Control-gated tools fail when Desktop Control is off
    blocked = client.post(
        "/api/assistant/mcp/call",
        json={"name": "desktop_act", "arguments": {"action": "click", "x": 10, "y": 10}},
    )
    assert blocked.status_code == 200
    assert blocked.json()["isError"] is True
    assert "Desktop control is off" in blocked.json()["content"][0]["text"]

    # Dry-run works even while Desktop Control is off
    dry = client.post(
        "/api/assistant/mcp/call",
        json={"name": "desktop_act", "arguments": {"action": "click", "x": 10, "y": 10, "dry_run": True}},
    )
    assert dry.status_code == 200
    assert dry.json()["isError"] is False

    # JSON-RPC HTTP endpoint works identically
    rpc = client.post("/api/assistant/mcp", json={"jsonrpc": "2.0", "id": 9, "method": "tools/call", "params": {"name": "audio_status", "arguments": {}}})
    assert rpc.status_code == 200
    assert rpc.json()["result"]["isError"] is False

    # Notification returns 202
    notif = client.post("/api/assistant/mcp", json={"jsonrpc": "2.0", "method": "notifications/initialized"})
    assert notif.status_code == 202
