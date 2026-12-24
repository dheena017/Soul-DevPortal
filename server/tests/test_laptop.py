"""Laptop control: nothing here launches a real program. The launcher is replaced in every test."""

import json

import pytest
from fastapi.testclient import TestClient

from app.server import app
from features.laptop import service as svc

APPS = json.dumps([
    {"Name": "Visual Studio Code", "AppID": "Microsoft.VSCode"},
    {"Name": "Registry Editor", "AppID": "regedit"},
    {"Name": "Node.js documentation", "AppID": "docs"},
    {"Name": "Uninstall Node.js", "AppID": "un"},
    {"Name": "Antigravity", "AppID": "a1"},
    {"Name": "Antigravity", "AppID": "a2"},
])


@pytest.fixture
def laptop(tmp_path, monkeypatch):
    """A service with a fake app list, a temp history file and a launcher that only records."""
    monkeypatch.setattr(svc, "HISTORY_FILE", tmp_path / "history.json")
    monkeypatch.setattr(svc, "IS_WINDOWS", True)
    monkeypatch.setattr(svc, "_read_start_apps", lambda: svc.parse_start_apps(APPS))
    monkeypatch.setattr(svc, "find_editors", lambda: {})
    launched = []
    monkeypatch.setattr(svc, "_spawn", lambda args, wait=False: (launched.append(args) or (True, "")))
    service = svc.LaptopService()
    service.launched = launched
    return service


def item_id(service, title):
    return next(i["id"] for i in service.items()["items"] if i["title"] == title)


def test_parse_handles_one_object_a_list_and_junk():
    assert svc.parse_start_apps('{"Name": "Calc", "AppID": "c"}') == [{"name": "Calc", "id": "c"}]
    assert svc.parse_start_apps("") == [] and svc.parse_start_apps("not json") == []
    names = [a["name"] for a in svc.parse_start_apps(APPS)]
    assert names == ["Antigravity", "Registry Editor", "Visual Studio Code"]


def test_catalog_categories_and_risk(laptop):
    items = {i["title"]: i for i in laptop.items()["items"]}
    assert items["Visual Studio Code"]["category"] == "Coding" and not items["Visual Studio Code"]["risky"]
    assert items["Registry Editor"]["risky"]
    assert items["Restart laptop"]["risky"] and not items["Lock laptop"]["risky"]
    assert not items["Cancel shutdown"]["risky"]
    assert "args" not in items["Lock laptop"]


def test_unknown_id_is_refused(laptop):
    with pytest.raises(svc.LaptopError) as err:
        laptop.run("app:nothing")
    assert err.value.status == 404 and laptop.launched == []


def test_safe_item_runs_and_is_logged(laptop):
    assert laptop.run(item_id(laptop, "Visual Studio Code"))["status"] == "done"
    assert laptop.launched == [["explorer.exe", "shell:AppsFolder\\Microsoft.VSCode"]]
    assert laptop.history()[-1]["result"] == "done"


def test_risky_without_token_is_not_launched(laptop):
    reply = laptop.run(item_id(laptop, "Restart laptop"))
    assert reply["status"] == "confirm" and reply["token"] and reply["question"] and reply["expiresIn"] == 60
    assert laptop.launched == []
    assert laptop.history()[-1]["result"] == "asked"


def test_token_runs_once_only(laptop):
    rid = item_id(laptop, "Registry Editor")
    token = laptop.run(rid)["token"]
    assert laptop.run(rid, token)["status"] == "done"
    assert len(laptop.launched) == 1
    with pytest.raises(svc.LaptopError):
        laptop.run(rid, token)
    assert len(laptop.launched) == 1


def test_token_is_bound_to_its_item(laptop):
    token = laptop.run(item_id(laptop, "Registry Editor"))["token"]
    with pytest.raises(svc.LaptopError) as err:
        laptop.run(item_id(laptop, "Shut down laptop"), token)
    assert err.value.status == 403 and laptop.launched == []


def test_token_expires(laptop, monkeypatch):
    clock = [1000.0]
    monkeypatch.setattr(svc, "_now", lambda: clock[0])
    rid = item_id(laptop, "Restart laptop")
    token = laptop.run(rid)["token"]
    clock[0] += svc.TOKEN_SECONDS + 1
    with pytest.raises(svc.LaptopError):
        laptop.run(rid, token)
    assert laptop.launched == []


def test_failed_launch_gives_plain_message(laptop, monkeypatch):
    monkeypatch.setattr(svc, "_spawn", lambda args, wait=False: (False, "denied"))
    with pytest.raises(svc.LaptopError) as err:
        laptop.run(item_id(laptop, "Lock laptop"))
    assert "could not" in err.value.message and laptop.history()[-1]["result"] == "failed"


def test_history_keeps_the_last_200(laptop):
    lock = item_id(laptop, "Lock laptop")
    for _ in range(svc.HISTORY_LIMIT + 5):
        laptop.run(lock)
    assert len(laptop.history()) == svc.HISTORY_LIMIT


def test_not_windows_gives_an_empty_catalog(laptop, monkeypatch):
    monkeypatch.setattr(svc, "IS_WINDOWS", False)
    reply = laptop.items()
    assert reply["items"] == [] and "Windows" in reply["message"]


def test_non_local_requests_are_refused():
    remote = TestClient(app, client=("192.168.1.20", 5000))
    assert remote.get("/api/laptop/items").status_code == 403
    assert remote.post("/api/laptop/run", json={"id": "power:lock"}).status_code == 403


def test_run_endpoint_rejects_unknown_id(monkeypatch):
    monkeypatch.setattr(svc, "_spawn", lambda *a, **k: pytest.fail("must not launch"))
    assert TestClient(app).post("/api/laptop/run", json={"id": "../../evil"}).status_code == 404


def test_robot_running_is_found_by_its_script(monkeypatch):
    class Process:
        def __init__(self, name, args):
            self.info, self._args = {"name": name}, args

        def cmdline(self):
            return self._args

    other = [Process("electron.exe", ["electron.exe", "main.cjs"]), Process("node.exe", ["node", "avatar-standalone.cjs"])]
    monkeypatch.setattr(svc.psutil, "process_iter", lambda _fields: other)
    assert svc.robot_running() is False
    other.append(Process("electron.exe", ["electron.exe", "C:/x/electron/avatar-standalone.cjs"]))
    assert svc.robot_running() is True


def test_launch_robot_passes_spawn_coords_and_skips_when_running(tmp_path, monkeypatch):
    monkeypatch.setattr(svc, "IS_WINDOWS", True)
    monkeypatch.setattr(svc, "WORKSPACE_ROOT", tmp_path)
    exe = tmp_path / "node_modules" / "electron" / "dist" / "electron.exe"
    script = tmp_path / "electron" / "avatar-standalone.cjs"
    exe.parent.mkdir(parents=True)
    script.parent.mkdir(parents=True)
    exe.write_text("", encoding="utf-8")
    script.write_text("", encoding="utf-8")

    spawned = []
    monkeypatch.setattr(svc, "_spawn", lambda args, wait=False: (spawned.append(args) or (True, "")))
    monkeypatch.setattr(svc, "_robot_processes", lambda: [])

    res = svc.launch_robot(spawn_x=400, spawn_y=300)
    assert res == {"running": True, "launched": True}
    assert spawned == [[str(exe), str(script), "--spawn-x=400", "--spawn-y=300"]]

    monkeypatch.setattr(svc, "_robot_processes", lambda: [object()])
    res_again = svc.launch_robot(spawn_x=400, spawn_y=300)
    assert res_again == {"running": True, "launched": False}
    assert len(spawned) == 1


def test_stop_robot_terminates_only_matching_processes(monkeypatch):
    class Process:
        def __init__(self, name, args):
            self.info, self._args, self.terminated = {"name": name}, args, False

        def cmdline(self):
            return self._args

        def terminate(self):
            self.terminated = True

    other = Process("electron.exe", ["electron.exe", "main.cjs"])
    node = Process("node.exe", ["node", "avatar-standalone.cjs"])
    robot = Process("electron.exe", ["electron.exe", "C:/x/electron/avatar-standalone.cjs"])
    monkeypatch.setattr(svc.psutil, "process_iter", lambda _fields: [other, node, robot])

    res = svc.stop_robot()
    assert res == {"running": False, "stopped": True}
    assert robot.terminated is True
    assert other.terminated is False
    assert node.terminated is False


def test_robot_launch_and_stop_endpoints(monkeypatch):
    from features.laptop import router as laptop_router

    seen = []
    monkeypatch.setattr(laptop_router, "launch_robot", lambda x=None, y=None: (seen.append((x, y)) or {"running": True, "launched": True}))
    monkeypatch.setattr(laptop_router, "stop_robot", lambda: {"running": False, "stopped": True})

    client = TestClient(app)
    r_launch = client.post("/api/laptop/robot/launch", json={"x": 512, "y": 288})
    assert r_launch.status_code == 200 and r_launch.json() == {"running": True, "launched": True}
    assert seen == [(512, 288)]

    r_stop = client.post("/api/laptop/robot/stop", json={})
    assert r_stop.status_code == 200 and r_stop.json() == {"running": False, "stopped": True}
