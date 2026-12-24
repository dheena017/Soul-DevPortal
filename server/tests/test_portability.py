"""The portal must work from any folder, on any computer, and on any port."""

import json
import os
import subprocess
import sys
from pathlib import Path

from shared.extractors.projects_crawler import _synthesize_from_registry
from shared.extractors.system_decoders import COMMON_PORT_SERVICES, SOUL_PORTAL_PORTS
from shared.paths import ROOT_PROJECTS_JSON, WORKSPACE_ROOT
from shared.process_env import build_workspace_env

SERVER_DIR = Path(__file__).resolve().parent.parent
REGISTRY = json.loads(ROOT_PROJECTS_JSON.read_text(encoding="utf-8"))


def read_config(workspace: Path, **env) -> list:
    clean = {k: v for k, v in os.environ.items() if not k.startswith("SOUL_")}
    code = "from shared import config as c; import json; print(json.dumps([c.CLIENT_PORT, c.PORT, c.get_repository_url()]))"
    out = subprocess.run(
        [sys.executable, "-c", code],
        cwd=SERVER_DIR,
        env={**clean, "SOUL_WORKSPACE_ROOT": str(workspace), **env},
        capture_output=True,
        text=True,
        check=True,
    )
    return json.loads(out.stdout)


def test_ports_and_repository_come_from_the_workspace(tmp_path):
    assert read_config(tmp_path) == [5181, 8008, ""]
    (tmp_path / "projects.json").write_text('{"devportal": {"frontend_port": 6001, "backend_port": 6002}}')
    (tmp_path / "package.json").write_text('{"repository": {"url": "git+https://github.com/someone/portal.git"}}')
    assert read_config(tmp_path) == [6001, 6002, "https://github.com/someone/portal"]
    assert read_config(tmp_path, SOUL_SERVER_PORT="7002")[:2] == [6001, 7002]


def test_port_labels_match_the_registry():
    for pid, spec in REGISTRY.items():
        if pid == "devportal":
            assert spec["backend_port"] in SOUL_PORTAL_PORTS
        else:
            assert COMMON_PORT_SERVICES[spec["frontend_port"]] == f"{spec['title'].title()} Client"


def test_registry_only_projects_get_no_invented_ports():
    entries = {p["id"]: p for p in _synthesize_from_registry(REGISTRY)}
    assert "devportal" not in entries
    for pid, entry in entries.items():
        assert entry["backendPort"] == REGISTRY[pid].get("backend_port")


def test_started_apps_do_not_inherit_the_portal_port(monkeypatch):
    monkeypatch.setenv("SOUL_SERVER_PORT", "18008")
    assert "SOUL_SERVER_PORT" not in build_workspace_env()


def test_overview_reports_the_real_workspace_folder():
    from features.soul_dev_portal.service import SoulDevPortalService

    assert SoulDevPortalService.get_overview()["workspaceRoot"] == str(WORKSPACE_ROOT)
