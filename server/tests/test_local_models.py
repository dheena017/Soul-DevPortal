"""Local model manager tests: Ollama is never contacted and nothing is downloaded."""

import threading
import time

import pytest

from features.assistant import local_models as lm
from features.assistant import service as svc


@pytest.fixture
def models(tmp_path, monkeypatch):
    monkeypatch.setattr(svc, "CONFIG_FILE", tmp_path / "assistant_config.json")
    monkeypatch.setattr(lm, "ensure_ollama", lambda: None)
    monkeypatch.setattr(lm, "_free_disk", lambda: 50 * lm.GB)
    made = lm.LocalModels()
    monkeypatch.setattr(made, "installed", lambda: [{"name": "qwen3:4b", "size": 2_500_000_000},
                                                    {"name": "mine:latest", "size": 10, "details": {"parameter_size": "1B"}}])
    return made


def wait(check):
    end = time.monotonic() + 5
    while not check():
        assert time.monotonic() < end
        time.sleep(0.01)


def test_overview_marks_installed_and_adds_own_models(models):
    rows = {r["name"]: r for r in models.overview()["models"]}
    assert rows["qwen3:4b"]["installed"] and rows["mine:latest"]["installed"]
    assert not rows["gpt-oss:120b"]["installed"] and rows["gpt-oss:120b"]["level"] == "huge"


def test_overview_without_ollama_still_lists_the_catalog(models, monkeypatch):
    def missing():
        raise svc.AssistantError(502, "Ollama is not installed.")
    monkeypatch.setattr(lm, "ensure_ollama", missing)
    monkeypatch.setattr(lm.shutil, "which", lambda _: None)
    view = models.overview()
    assert view["state"] == "missing" and view["models"]


def test_download_progress_failure_and_cancel(models, monkeypatch):
    go = threading.Event()

    def pull(name):
        yield {"status": "pulling", "digest": "a", "total": 100, "completed": 40}
        go.wait(5)
        yield {"error": "no such model"}

    monkeypatch.setattr(lm, "_pull", pull)
    models.install("thing")
    wait(lambda: models.overview()["jobs"][0]["done"] == 40)
    models.install("qwen3:8b")  # waits for the first one
    assert [j["state"] for j in models.overview()["jobs"]] == ["downloading", "waiting"]
    models.cancel("qwen3:8b")
    go.set()
    wait(lambda: models.overview()["jobs"][0]["state"] == "failed")
    assert models.overview()["jobs"][0]["error"] == "no such model"
    models.cancel("thing")
    assert models.overview()["jobs"] == []


def test_finished_download_leaves_the_list(models, monkeypatch):
    monkeypatch.setattr(lm, "_pull", lambda name: iter([{"status": "success"}]))
    models.install("qwen3:8b")
    wait(lambda: not models.overview()["jobs"])


def test_bad_requests_are_refused(models, monkeypatch):
    for name in ("", "../x y", "gpt-oss:120b-cloud"):
        with pytest.raises(svc.AssistantError):
            models.install(name)
    with pytest.raises(svc.AssistantError, match="disk space"):
        models.install("gpt-oss:120b")
    svc.AssistantService().set_config("ollama", "qwen3:4b")
    with pytest.raises(svc.AssistantError, match="in use"):
        models.remove("qwen3:4b")


def test_local_choice_is_kept_while_an_online_ai_is_used(models):
    service = svc.AssistantService()
    service.set_config("ollama", "qwen3:4b")
    service.set_config("gemini")
    assert svc.saved_local_model() == "qwen3:4b" and service.get_config()["provider"] == "gemini"
