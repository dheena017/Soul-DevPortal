"""
The portal page shows only what the API sends: project brands and tags (projects.json),
package icons and roles ("portal" in each package.json) and the docs guides (guide.json per docs folder).
"""

import json

from shared.extractors.docs_crawler import crawl_doc_guides
from shared.extractors.projects_crawler import _project_logo, _registry_display


def test_registry_display_turns_brand_into_page_fields():
    spec = {
        "tags": ["React 19"],
        "brand": {"name": "Demo", "short_name": "D", "icon": "x", "theme_color": "#fff", "primary_capability": "Does things"},
    }
    shown = _registry_display(spec)
    assert shown["tags"] == ["React 19"]
    assert shown["brand"] == {"name": "Demo", "shortName": "D", "icon": "x", "themeColor": "#fff", "primaryCapability": "Does things"}


def test_registry_display_without_brand_sends_none():
    assert _registry_display({}) == {"tags": [], "brand": None}


def test_logo_named_in_registry_wins():
    assert _project_logo("anything", {"logo": "/favicon.svg"}) == "/favicon.svg"
    assert _project_logo("no-such-project-logo", {}) == ""


def test_doc_guides_come_from_guide_json(tmp_path):
    folder = tmp_path / "01-demo"
    folder.mkdir()
    (folder / "guide.json").write_text(json.dumps({"id": "demo", "title": "Demo Guide", "topics": ["A"]}), encoding="utf-8")
    (folder / "main.md").write_text("# Demo\n\n## One\n\n## Two\n\n" + "word " * 450, encoding="utf-8")
    (tmp_path / "02-no-guide").mkdir()  # a folder without guide.json is not a guide

    guides = crawl_doc_guides(tmp_path)

    assert [g["id"] for g in guides] == ["demo"]
    guide = guides[0]
    assert guide["title"] == "Demo Guide"
    assert guide["mainFile"] == "01-demo/main.md"
    assert guide["rulesFile"] == "01-demo/golden-rules.md"
    assert guide["sectionsCount"] == 2
    assert guide["readTime"] == "3 min read"
    assert "01-demo" in guide["aliases"]


def test_workspace_sends_display_data():
    from fastapi.testclient import TestClient

    from app.server import app

    data = TestClient(app).get("/api/workspace").json()
    assert data["guides"], "docs guides missing from /api/workspace"
    assert {"id", "title", "folder", "mainFile"} <= set(data["guides"][0])
    assert any(p.get("brand") for p in data["projects"]), "no project brand from projects.json"
    assert all(p.get("portal") for p in data["packages"]), "a package has no \"portal\" entry in its package.json"


def test_script_ports_come_from_projects_json():
    from features.soul_dev_portal.service import _script_ports

    registry = {"demo": {"frontend_port": 5999, "backend_port": 8999}}
    assert _script_ports("soul-runner all --project demo --kill-port", {}, registry) == ":5999 / :8999"
    assert _script_ports("soul-runner all --project demo --client-only", {}, registry) == ":5999"
    assert _script_ports("soul-runner all --project demo --server-only", {}, registry) == ":8999"
    assert _script_ports("anything", {"app": "demo", "side": "server"}, registry) == ":8999"
    assert _script_ports("soul-runner all", {"ports": "All app ports"}, registry) == "All app ports"
    assert _script_ports("vite build", {}, registry) is None


def test_workspace_sends_scripts_and_portal_info():
    from fastapi.testclient import TestClient

    from app.server import app

    data = TestClient(app).get("/api/workspace").json()
    portal = data["portal"]
    assert portal["clientPort"] and portal["serverPort"]
    assert portal["repositoryUrl"].startswith("https://")
    described = [c for c in data["commands"] if c["isCanonical"]]
    assert described and all(c["description"] for c in described), "scriptsInfo descriptions missing"
