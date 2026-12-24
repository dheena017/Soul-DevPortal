"""Soul's own jobs and the quick controls, with a fake laptop: nothing is opened, typed or changed."""

import time

import pytest

from features.assistant import soul_jobs as mod
from features.assistant.session import assistant_session
from features.laptop import controls


def item(id, kind, title, risky=False):
    return {"id": id, "kind": kind, "title": title, "category": "", "risky": risky}


ITEMS = [item("app:1", "app", "Notepad"), item("app:2", "app", "Google Chrome"), item("app:3", "app", "Visual Studio Code"),
         item("app:4", "app", "Visual Studio Installer"), item("folder:downloads", "folder", "Downloads"),
         item("power:shutdown", "power", "Shut down laptop", True), item("settings:wifi", "settings", "Wi-Fi settings")]


@pytest.mark.parametrize("text, wanted", [
    ("volume 30", {"level": "volume", "value": 30}), ("Set the brightness to 45 percent.", {"level": "brightness", "value": 45}),
    ("turn up the volume", {"run": "volume-up"}), ("increase the brightness", {"run": "brightness-up"}), ("volume down", {"run": "volume-down"}),
    ("mute", {"run": "mute"}), ("turn on the sound", {"run": "unmute"}), ("next song", {"run": "next"}), ("pause the music", {"run": "play"}),
    ("show desktop", {"run": "desktop"}), ("play some jazz on YouTube", None), ("stop", None), ("what is the volume of a ball", None)])
def test_plain_phrases_for_sound_and_screen(text, wanted):
    assert controls.understand(text) == wanted


def texts(request):
    steps = mod.plain_steps(request, ITEMS)
    return steps and [s["text"] for s in steps]


def test_plain_requests_need_no_ai():
    assert texts("Hey Soul, please open Notepad and type hello, you and me") == ["Open Notepad", "Type “hello, you and me”"]
    assert texts("open downloads, then mute") == ["Open Downloads", "Mute"]
    assert texts("search for cats and dogs on YouTube") == ["Search Youtube for “cats and dogs”"]
    assert texts("open github.com") == ["Open github.com"]
    assert texts("open visual studio") is None  # two apps fit
    assert texts("type hello") is None  # nobody said where
    assert texts("close Chrome") is None and texts("notepad") is None


@pytest.fixture
def soul(tmp_path, monkeypatch):
    from features.assistant import session
    monkeypatch.setattr(session, "TURNS_FILE", tmp_path / "turns.json")
    ran = []

    def run(item_id, token=None):
        if item_id == "power:shutdown" and not token:
            return {"status": "confirm", "question": "Shut down?", "token": "t"}
        ran.append(item_id)
        return {"status": "done", "message": "ok"}

    monkeypatch.setattr(mod.laptop_service, "items", lambda: {"items": ITEMS})
    monkeypatch.setattr(mod.laptop_service, "run", run)
    monkeypatch.setattr(mod.screen_reader, "active_window", lambda: {"hwnd": 1, "title": "", "app": ""})
    planned = []
    monkeypatch.setattr(mod.desktop_controller, "plan_step", lambda goal, dry_run, history=None: planned.append(goal) or {
        "status": "done", "reason": "Closed.", "provider": "p", "model": "m", "summary": "Click", "question": "", "token": ""})

    def build(answer=None):
        def think(*args):
            if answer is None:
                raise ValueError
            return answer, "small"
        jobs = mod.SoulJobs(think)
        jobs.ran, jobs.planned = ran, planned
        return jobs
    yield build
    mod.desktop_controller.reset_killswitch()


def wait(jobs, status):
    for _ in range(200):
        if jobs.state()["status"] == status:
            return jobs.state()
        time.sleep(0.02)
    raise AssertionError(jobs.state())


def test_a_plain_job_is_done_and_kept_in_the_history(soul):
    jobs = soul()
    jobs.start("open Downloads")
    state = wait(jobs, "done")
    assert jobs.ran == ["folder:downloads"] and state["steps"] == ["Open Downloads"]
    assert jobs.live()["stage"] == "done" and assistant_session.turns()[-1]["source"].startswith("Soul")


def test_a_risky_job_waits_for_yes(soul):
    jobs = soul()
    jobs.start("shut down laptop")
    ask = wait(jobs, "asking")["ask_id"]
    assert jobs.live()["kind"] == "confirm" and not jobs.answer("soul-old", "yes")
    jobs.answer(ask, "no")
    wait(jobs, "stopped")
    assert jobs.ran == []
    jobs._thread.join(2)
    jobs.start("shut down laptop")
    jobs.answer(wait(jobs, "asking")["ask_id"], "yes")
    wait(jobs, "done")
    assert jobs.ran == ["power:shutdown"]


def test_stop_ends_a_job_that_waits(soul):
    jobs = soul()
    jobs.start("shut down laptop")
    wait(jobs, "asking")
    jobs.stop()
    assert wait(jobs, "stopped")["reply"] == "Stopped by you." and jobs.ran == []


def test_the_small_ai_picks_from_the_list_and_only_types_what_was_asked(soul):
    jobs = soul({"steps": [{"action": "Open Google Chrome", "text": ""}]})
    jobs.start("I would like to have chrome on my laptop now")
    assert wait(jobs, "done")["source"] == "small on this laptop" and jobs.ran == ["app:2"]
    invents = soul({"steps": [{"action": "Open Notepad", "text": ""}, {"action": "Type text", "text": "rm everything"}]})
    invents.start("I need notepad with a greeting in it")
    wait(invents, "done")
    assert invents.planned == ["I need notepad with a greeting in it"]  # left to the AI that looks at the screen


def test_work_inside_a_window_is_done_by_looking_at_the_screen(soul):
    jobs = soul({"steps": [{"action": "Open Google Chrome", "text": ""}]})
    jobs.start("close Chrome")
    assert wait(jobs, "done")["reply"] == "Closed." and jobs.ran == []


def test_preview_does_nothing(soul):
    jobs = soul()
    jobs.start("open Notepad and type hello", preview=True)
    assert wait(jobs, "done")["steps"] == ["Would do: Open Notepad", "Would do: Type “hello”"] and jobs.ran == []
