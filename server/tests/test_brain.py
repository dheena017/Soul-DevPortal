"""The robot's own brain, with a fake model and a fake internet."""

import time

import pytest

from features.assistant import brain as mod

FOUND = [{"title": "Octopus facts", "url": "https://example.com/o", "text": "An octopus has three hearts and blue blood. It is very clever. "
          "Every octopus can change its colour within a second. Some kinds live in deep and cold...", "published": ""}]


class FakeModel:
    def __init__(self, *answers):
        self.answers, self.asked = list(answers), []

    def __call__(self, model, system, prompt, schema, timeout):
        self.asked.append((system, prompt, schema))
        return self.answers.pop(0)


def plan(do, about="octopus", say="Let me see."):
    return {"do": do, "about": about, "mood": "happy", "move": "dance", "say": say}


@pytest.fixture
def make(tmp_path, monkeypatch, request):
    monkeypatch.setattr(mod, "BRAIN_FILE", tmp_path / "brain.json")
    monkeypatch.setattr(mod, "PAUSE_SECONDS", 0.05)
    monkeypatch.setattr(mod, "MODEL_ROOM", 0)  # never fail on real host RAM pressure during full pytest runs

    skips = []
    created = []

    def build(*answers, found=FOUND):
        brain = mod.RobotBrain(FakeModel(*answers), lambda q, skip: skips.append((q, skip)) or found, lambda: ("small", 1))
        brain._until = time.monotonic() + 60
        brain.read = skips
        created.append(brain)
        return brain

    def cleanup():
        for b in created:
            b.stop()
            if b._thread and b._thread.is_alive():
                b._thread.join(2)

    request.addfinalizer(cleanup)
    return build


def test_it_keeps_the_exact_sentence_of_the_article(make):
    brain = make(plan("search"), {"numbers": [2, 9]})
    brain.hear_topic("octopus")
    assert brain._one_thought("") == ("search", 1)
    offered = brain._think.asked[1][1]
    assert "It is very clever" not in offered and "deep and cold" not in offered  # unclear alone, and cut off
    state = brain.state()
    assert [f["text"] for f in state["facts"]] == ["Every octopus can change its colour within a second."]
    assert state["facts"][0]["source"]["url"] == "https://example.com/o" and state["topics"] == ["octopus"]


def test_a_vague_wish_becomes_a_question_about_something_it_likes(make):
    brain = make(plan("search", about="find new ideas"), {"numbers": [1]}, plan("search", about="cricket"), {"numbers": [1]})
    brain.hear_topic("cricket")
    brain._one_thought("")
    brain._one_thought("")
    assert brain.read == [("cricket", 0), ("cricket", mod.READS)]  # the second time it reads on


def test_the_same_thing_is_not_learned_twice(make):
    brain = make()
    assert brain._remember("An octopus has three hearts.", "fact", "octopus")
    assert not brain._remember("The octopus has three hearts", "fact", "octopus")


def test_it_remembers_after_a_restart_and_forgets_on_request(make):
    brain = make()
    brain.hear_topic("Cricket")
    brain._remember("An octopus has three hearts.", "fact", "octopus")
    again = make()
    fact = again.state()["facts"][0]
    assert "cricket" in again.state()["topics"]
    again.forget(fact["id"])
    again.forget("cricket")
    assert again.state()["facts"] == [] and "cricket" not in again.state()["topics"]


def test_it_does_not_do_the_same_twice_in_a_row(make):
    brain = make(plan("rest"))
    with pytest.raises(ValueError):
        brain._one_thought("rest")
    assert brain._think.asked[0][2]["properties"]["do"]["enum"] == ["search"]  # after fun it learns; thinking needs facts first


def test_free_time_ends_and_counts_the_day(make, monkeypatch):
    brain = make()
    monkeypatch.setattr(brain, "_one_thought", lambda last: ("search", 1))
    assert brain.give_free_time(5.5)
    assert not brain.give_free_time()
    brain._thread.join(5)
    state = brain.state()
    assert not state["running"] and state["days"] == 1 and "Free time is over" in state["diary"][0]["text"]
    monkeypatch.setattr(mod, "idle_seconds", lambda: 999)
    brain._try_again = 0
    brain.daily_check()
    assert not brain.running  # once a day


def test_daily_free_time_waits_until_nobody_uses_the_laptop(make, monkeypatch):
    brain = make()
    given = []
    monkeypatch.setattr(brain, "give_free_time", lambda: given.append(1))
    for idle, busy, daily, expected in ((5, False, True, 0), (999, True, True, 0), (999, False, False, 0), (999, False, True, 1)):
        monkeypatch.setattr(mod, "idle_seconds", lambda: idle)
        brain.user_busy = lambda: busy
        brain.set_daily(daily)
        brain._try_again = 0
        brain.daily_check()
        assert len(given) == expected


def test_what_it_knows_is_not_offered_again(make):
    brain = make(plan("search"), {"numbers": [1, 2]}, plan("search"))
    brain.hear_topic("octopus")
    assert brain._one_thought("") == ("search", 2)
    assert brain._one_thought("") == ("search", 0)


def test_running_out_of_time_in_a_thought_is_no_problem(make):
    brain = make()

    def slow(*args):
        brain._until = time.monotonic()
        raise TimeoutError
    brain._think = slow
    brain.give_free_time()
    brain._thread.join(5)
    assert brain.state()["days"] == 1 and not brain.state()["problem"]


def test_brain_model_persists_and_survives_forget(make):
    brain = make()
    brain.set_model("qwen3:4b")
    assert brain.state()["brain_model"] == "qwen3:4b"
    brain.hear_topic("space")
    brain.forget("")
    assert brain.state()["topics"] == []
    assert brain.state()["brain_model"] == "qwen3:4b"


def test_pick_preferred_model_selects_or_falls_back(monkeypatch):
    monkeypatch.setattr(mod, "ensure_ollama", lambda: None)
    monkeypatch.setattr(mod.local_models, "installed", lambda: [
        {"name": "tiny:1b", "size": 100},
        {"name": "better:4b", "size": 400},
    ])
    assert mod.pick_preferred_model("better:4b") == ("better:4b", 400)
    assert mod.pick_preferred_model("missing:7b") == ("tiny:1b", 100)
    assert mod.pick_preferred_model("") == ("tiny:1b", 100)


def test_one_thought_respects_internet_off_and_ai_mood(make, monkeypatch):
    from features.assistant.session import assistant_session

    monkeypatch.setattr(assistant_session, "internet_enabled", lambda: False)
    brain = make({"do": "play", "about": "fun", "mood": "love", "move": "flip", "say": "Doing a flip!"})
    assert brain._one_thought("") == ("play", 0)
    assert "search" not in brain._think.asked[0][2]["properties"]["do"]["enum"]
    assert brain._show["act"] == "flip" and brain._show["mood"] == "love"


def test_autonomous_decision_uses_local_ai(make):
    brain = make({"action": "meditate", "mood": "calm", "say": "Floating peacefully."})
    res = brain.autonomous_decision(energy=65, gravity=False, mode="idle", music=False)
    assert res["ok"] is True and res["source"] == "local_ai"
    assert res["action"] == "meditate" and res["mood"] == "calm" and res["say"] == "Floating peacefully."
    offered_pool = brain._think.asked[0][2]["properties"]["action"]["enum"]
    assert "flip" in offered_pool and "walk" not in offered_pool  # Zero-G only picks airborne moves
