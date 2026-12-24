"""Keys and passwords printed by an app must not reach the portal's log window."""

import pytest

from features.projects import launcher
from shared.redact import MARK, env_file_secrets, redact


@pytest.mark.parametrize(
    "secret, text",
    [
        ("abc123secretvalue", "Authorization: Bearer abc123secretvalue"),
        ("sk-ant-abcdef1234567890", "using sk-ant-abcdef1234567890"),
        ("ghp_" + "a1B2" * 9, "push with ghp_" + "a1B2" * 9),
        ("hunter2pass", "postgres://me:hunter2pass@localhost:5432/db"),
        ("topsecretkey", "GET /v1?key=topsecretkey&x=1"),
    ],
)
def test_secrets_are_hidden(secret, text):
    assert secret not in redact(text)
    assert MARK in redact(text)


def test_ordinary_log_lines_stay_the_same():
    text = "INFO: Uvicorn running on http://127.0.0.1:8006 (Press CTRL+C)\nGET /api/tasks?page=2 200 OK"
    assert redact(text) == text


def test_env_files(tmp_path):
    env = tmp_path / ".env"
    env.write_text("# OLD_KEY=commented-out\nMY_TOKEN='quoted-value-1' # note\nexport DB_PASSWORD=plain-value-2 # note\nPORT=8006\nA_KEY=short\n")
    assert env_file_secrets(env, tmp_path / "missing") == ["quoted-value-1", "plain-value-2"]


def test_project_logs_are_redacted(tmp_path, monkeypatch):
    (tmp_path / "server").mkdir()
    (tmp_path / "server" / ".env").write_text("APP_SECRET=my-own-odd-value")
    (tmp_path / "demo-backend.log").write_text("x" * 50 + "my-own-odd-value\nready my-own-odd-value ok\n")
    monkeypatch.setattr(launcher, "LOG_DIR", tmp_path)
    monkeypatch.setattr(launcher, "resolve_project_dir", lambda *_: tmp_path)
    monkeypatch.setattr(launcher.project_launcher, "_spec", lambda _id: {})
    assert launcher.project_launcher.logs("demo")["backend"].count(MARK) == 2
    # Cut in the middle of the first key: the half line is dropped
    assert launcher.project_launcher.logs("demo", max_chars=36)["backend"].strip() == f"ready {MARK} ok"
