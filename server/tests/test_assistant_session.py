"""The desktop control switch, the history, and the link between the page and the robot."""

import pytest
from fastapi.testclient import TestClient

from features.assistant import router as assistant_router
from features.assistant import session
from features.assistant.desktop_controller import desktop_controller
from app.server import app

A = "/api/assistant"


@pytest.fixture
def client(tmp_path, monkeypatch):
    monkeypatch.setattr(session, "SETTINGS_FILE", tmp_path / "settings.json")
    monkeypatch.setattr(session, "TURNS_FILE", tmp_path / "turns.json")
    fresh = session.AssistantSession()
    monkeypatch.setattr(session, "assistant_session", fresh)
    monkeypatch.setattr(assistant_router, "assistant_session", fresh)
    monkeypatch.setattr(assistant_router, "LIVE_WAIT_SECONDS", 0)
    desktop_controller.reset_killswitch()
    yield TestClient(app)
    desktop_controller.reset_killswitch()


def commands(client, page="p1"):
    return [c["kind"] for c in client.get(f"{A}/live/commands", params={"page": page}).json()["commands"]]


def test_desktop_is_out_of_reach_until_the_switch_is_on(client, monkeypatch):
    done = []
    monkeypatch.setattr(desktop_controller, "act", lambda **k: done.append("act") or {"status": "done"})
    monkeypatch.setattr(desktop_controller, "plan_step", lambda **k: done.append("plan") or {})
    monkeypatch.setattr(desktop_controller, "confirm", lambda t: done.append("confirm") or {})
    monkeypatch.setattr(desktop_controller, "screenshot", lambda **k: done.append("screenshot") or {})
    calls = [("act", {"action": "click", "x": 1, "y": 1}), ("plan", {"goal": "x", "dry_run": True}),
             ("confirm", {"token": "t"}), ("screenshot", None)]
    assert client.get(f"{A}/control").json() == {"enabled": False}
    for path, body in calls:
        assert client.post(f"{A}/agent/{path}", json=body).status_code == 403
    assert done == []

    client.post(f"{A}/control", json={"enabled": True})
    for path, body in calls:
        assert client.post(f"{A}/agent/{path}", json=body).status_code == 200
    assert done == ["act", "plan", "confirm", "screenshot"]


def test_switching_off_stops_what_is_running(client):
    client.post(f"{A}/control", json={"enabled": True})
    kill = desktop_controller.kill
    assert not kill.stopped
    client.post(f"{A}/control", json={"enabled": False})
    assert kill.stopped


def test_history_is_saved_redacted_and_can_be_deleted(client):
    turn = {"request": "my key is sk-abcdefghijklmnopqrstuvwxyz123456", "reply": "ok", "result": "done", "steps": ["Open Notepad"]}
    first = client.post(f"{A}/turns", json=turn).json()
    client.post(f"{A}/turns", json={**turn, "request": "second"})
    assert "abcdefghijklmnop" not in first["request"]
    left = client.delete(f"{A}/turns/{first['id']}").json()["turns"]
    assert [t["request"] for t in left] == ["second"]
    assert client.delete(f"{A}/turns").json() == {"turns": []}


def test_robot_buttons_reach_the_open_page_once(client):
    assert client.post(f"{A}/live/command", json={"kind": "stop"}).json() == {"page": False}
    assert commands(client) == []
    assert client.post(f"{A}/live/command", json={"kind": "start"}).json() == {"page": True}
    assert commands(client) == ["start"]
    assert commands(client) == []


def test_start_without_a_page_waits_for_the_page_that_opens(client):
    assert client.post(f"{A}/live/command", json={"kind": "start"}).json() == {"page": False}
    assert commands(client) == ["start"]


def test_live_stage_belongs_to_the_working_page(client):
    commands(client, "p1")
    commands(client, "p2")
    client.post(f"{A}/live", json={"page": "p1", "stage": "waiting", "question": "Sure?", "ask_id": "q1", "kind": "confirm"})
    client.post(f"{A}/live", json={"page": "p2", "stage": "off"})
    assert client.get(f"{A}/live").json()["question"] == "Sure?"
    client.post(f"{A}/live/command", json={"kind": "answer", "ask_id": "q1", "value": "yes"})
    assert commands(client, "p2") == []
    assert commands(client, "p1") == ["answer"]
    client.delete(f"{A}/live/p1")
    assert client.get(f"{A}/live").json()["stage"] == "off"


def test_the_page_hears_when_a_step_is_being_done(client):
    commands(client, "p1")
    client.post(f"{A}/live", json={"page": "p1", "stage": "thinking"})
    session.assistant_session.acting("Open Notepad")
    got = client.get(f"{A}/live/commands", params={"page": "p1"}).json()["commands"]
    assert got == [{"kind": "acting", "ask_id": "", "value": "Open Notepad"}]
