"""AI Assistant router tests: no real network calls or CLI launches happen here."""

import pytest
from fastapi.testclient import TestClient

from app.server import app
from features.assistant import accounts
from features.assistant import service as svc


@pytest.fixture
def assistant(tmp_path, monkeypatch):
    monkeypatch.setattr(svc, "CONFIG_FILE", tmp_path / "assistant_config.json")
    monkeypatch.setattr(svc, "HISTORY_FILE", tmp_path / "assistant_history.json")
    calls = []

    def fake_post(url, payload, headers, timeout=60):
        calls.append({"url": url, "payload": payload, "headers": headers})
        return {"choices": [{"message": {"content": "Hello from fake model"}}]}

    def fake_detect():
        return [
            {"id": "codex", "label": "Codex CLI", "binary": "codex", "status": accounts.SIGNED_IN},
            {"id": "claude", "label": "Claude Code", "binary": "claude", "status": accounts.MISSING},
            {"id": "agy", "label": "Antigravity CLI", "binary": "agy", "status": accounts.SIGNED_OUT},
            {"id": "ollama", "label": "Ollama (Local)", "binary": "ollama", "status": accounts.AVAILABLE},
        ]

    service = svc.AssistantService(post_json=fake_post, cli_detector=fake_detect)
    service.calls = calls
    monkeypatch.setattr(svc, "assistant_service", service)
    return service


def test_accounts_classifiers():
    assert accounts._classify_codex(0, "Logged in using ChatGPT") == accounts.SIGNED_IN
    assert accounts._classify_codex(0, "Using API key") == accounts.API_KEY_ONLY
    assert accounts._classify_codex(1, "Not logged in") == accounts.SIGNED_OUT
    assert accounts._classify_claude(0, '{"loggedIn": true}') == accounts.SIGNED_IN
    assert accounts._classify_claude(0, '{"loggedIn": false}') == accounts.SIGNED_OUT
    assert accounts._classify_claude(0, "not json") == accounts.UNKNOWN


def test_providers_and_config_switch(assistant):
    data = assistant.providers()
    assert data["selected"]["provider"] == "ollama"
    by_id = {p["id"]: p for p in data["providers"]}
    assert by_id["codex"]["status"] == accounts.SIGNED_IN
    assert by_id["ollama"]["status"] == accounts.AVAILABLE

    cfg = assistant.set_config("gemini", "gemini-3.5-flash-lite")
    assert cfg["provider"] == "gemini"
    assert assistant.get_config()["model"] == "gemini-3.5-flash-lite"

    with pytest.raises(svc.AssistantError) as err:
        assistant.set_config("unknown-provider")
    assert err.value.status == 400


def test_ask_ollama_and_redacted_history(assistant):
    res = assistant.ask("Write hello world with sk-1234567890abcdefghijklmnop", skill="coding")
    assert res["reply"] == "Hello from fake model"
    assert res["provider"] == "ollama"
    assert assistant.calls[0]["url"] == "http://localhost:11434/v1/chat/completions"

    history = assistant.history()
    assert len(history) == 1
    assert history[0]["skill"] == "coding"
    assert "sk-1234567890" not in history[0]["prompt"]
    assert "[redacted]" in history[0]["prompt"]


def test_ask_api_requires_key(assistant, monkeypatch):
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    assistant.set_config("gemini")
    monkeypatch.setattr(assistant, "_cli_detector", lambda: [])  # with a local AI, that one answers instead
    with pytest.raises(svc.AssistantError) as err:
        assistant.ask("hi")
    assert err.value.status == 400
    assert "GEMINI_API_KEY" in err.value.message


def test_api_endpoints(monkeypatch, tmp_path):
    monkeypatch.setattr(svc, "CONFIG_FILE", tmp_path / "cfg.json")
    monkeypatch.setattr(svc, "HISTORY_FILE", tmp_path / "hist.json")
    client = TestClient(app)
    resp = client.get("/api/assistant/providers")
    assert resp.status_code == 200
    body = resp.json()
    assert body["selected"]["provider"] == "ollama"
    assert any(p["id"] == "openrouter" for p in body["providers"])

    resp = client.post("/api/assistant/config", json={"provider": "openrouter", "model": "openai/gpt-4o-mini"})
    assert resp.status_code == 200
    assert resp.json()["selected"]["provider"] == "openrouter"


def test_soul_desktop_agent_status_and_dry_run():
    client = TestClient(app)
    st = client.get("/api/assistant/agent/status")
    assert st.status_code == 200
    body = st.json()
    assert body["engine"] == "soul-desktop"
    for cap in ("click", "type", "drag", "instant", "multi_display", "audio", "mcp"):
        assert cap in body["capabilities"]

    displays = client.get("/api/assistant/agent/displays")
    assert displays.status_code == 200
    assert "displays" in displays.json()

    # Reset killswitch in case another test triggered stop
    client.post("/api/assistant/agent/reset")

    dry = client.post("/api/assistant/agent/act", json={"action": "click", "x": 100, "y": 100, "dry_run": True})
    assert dry.status_code == 200
    assert dry.json()["status"] == "dry-run"

    instant = client.post("/api/assistant/agent/instant", json={"phrase": "scroll down 5", "dry_run": True})
    assert instant.status_code == 200
    assert instant.json()["matched"] is True
    assert instant.json()["action"] == "scroll"

    # Killswitch stops actions until reset
    client.post("/api/assistant/stop")
    blocked = client.post("/api/assistant/agent/act", json={"action": "type", "text": "hello", "dry_run": True})
    assert blocked.status_code == 409
    client.post("/api/assistant/agent/reset")


def test_base_url_validation_and_preservation(assistant):
    with pytest.raises(svc.AssistantError) as err:
        assistant.set_config("openai_compat", "local-model", "ftp://bad-url")
    assert err.value.status == 400

    cfg = assistant.set_config("openai_compat", "model-a", "http://127.0.0.1:8088/v1/")
    assert cfg["base_url"] == "http://127.0.0.1:8088/v1"

    # Changing only the model on the same provider preserves custom base_url
    cfg2 = assistant.set_config("openai_compat", "model-b")
    assert cfg2["base_url"] == "http://127.0.0.1:8088/v1"
    assert cfg2["model"] == "model-b"

    # Passing empty string resets base_url to default
    cfg3 = assistant.set_config("openai_compat", "model-b", "")
    assert cfg3["base_url"] == "http://localhost:8080/v1"


def test_connection_endpoint_does_not_log_or_fallback(assistant, monkeypatch):
    monkeypatch.setattr(svc, "assistant_service", assistant)
    client = TestClient(app)

    # Testing an available provider succeeds without writing to history
    res = client.post("/api/assistant/test", json={"provider": "ollama", "model": "qwen2.5-coder:7b"})
    assert res.status_code == 200
    body = res.json()
    assert body["ok"] is True
    assert body["provider"] == "ollama"
    assert assistant.history() == []

    # Testing an API provider without a key fails immediately instead of falling back to Ollama
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    missing = client.post("/api/assistant/test", json={"provider": "gemini", "model": "gemini-3.5-flash-lite"})
    assert missing.status_code == 400
    assert "GEMINI_API_KEY" in missing.json()["detail"]
    assert assistant.history() == []
