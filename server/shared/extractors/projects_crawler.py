"""
Projects Crawler and Navigation Tree Builder.
Discovers all projects in Soul-DevPortal-Projects/ and probes live TCP sockets.
"""

from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor
import os
import socket
from pathlib import Path
from typing import Any, Dict, Iterable, List, Set

import psutil

from shared.extractors.manifest_reader import read_json_manifest
from shared.extractors.fastapi_inspector import inspect_fastapi_routers
from shared.extractors.packages_crawler import _get_path_meta
from shared.paths import WORKSPACE_ROOT
from shared.project_registry import PORTAL_ID, discover_projects


def is_port_live(port: int, host: str = "127.0.0.1", timeout: float = 0.15) -> bool:
    """Checks whether something listens on a port. Vite often binds only to IPv6 localhost, so try both."""
    if not port or port <= 0:
        return False
    for family, address in ((socket.AF_INET, host), (socket.AF_INET6, "::1")):
        try:
            with socket.socket(family, socket.SOCK_STREAM) as s:
                s.settimeout(timeout)
                if s.connect_ex((address, port)) == 0:
                    return True
        except OSError:
            continue
    return False


def live_ports(ports: Iterable[int]) -> Set[int]:
    """
    Returns which of the ports have a listener on this computer.
    Reads the system's socket table once; on Windows, connecting to a closed port takes far longer.
    """
    wanted = {int(p) for p in ports if p and p > 0}
    if not wanted:
        return set()
    try:
        local = ("127.", "0.0.0.0", "::")  # "::" also covers "::1"
        return {
            c.laddr.port
            for c in psutil.net_connections(kind="tcp")
            if c.status == psutil.CONN_LISTEN and c.laddr.port in wanted and c.laddr.ip.startswith(local)
        }
    except (psutil.Error, OSError):  # some systems need extra rights for the table
        ordered = sorted(wanted)
        with ThreadPoolExecutor(max_workers=12) as pool:
            return {port for port, live in zip(ordered, pool.map(is_port_live, ordered)) if live}


_BRAND_KEYS = {
    "name": "name",
    "short_name": "shortName",
    "icon": "icon",
    "theme_color": "themeColor",
    "accent_bg": "accentBg",
    "tag": "tag",
    "primary_capability": "primaryCapability",
}


def _project_logo(pid: str, spec: Dict[str, Any]) -> str:
    """The logo named in projects.json, else public/project-logos/<id>.png or .svg, else none."""
    if spec.get("logo"):
        return str(spec["logo"])
    for ext in ("png", "svg"):
        if (WORKSPACE_ROOT / "public" / "project-logos" / f"{pid}.{ext}").is_file():
            return f"/project-logos/{pid}.{ext}"
    return ""


def _registry_display(spec: Dict[str, Any]) -> Dict[str, Any]:
    """How the portal shows a project, from its projects.json entry: tags and brand (name, icon, colours)."""
    brand = spec.get("brand") or {}
    return {
        "tags": list(spec.get("tags") or []),
        "brand": {out: brand[key] for key, out in _BRAND_KEYS.items() if brand.get(key)} or None,
    }


def _crawl_single_project(pid: str, proj_dir: Path, spec: Dict[str, Any]) -> Dict[str, Any]:
    meta = read_json_manifest(proj_dir / "metadata.json")
    pkg = read_json_manifest(proj_dir / "package.json")

    # Unregistered folders get no port: a guessed one could belong to another app
    fe_port = spec.get("frontend_port")
    has_server_dir = (proj_dir / "server").is_dir()
    be_port = spec.get("backend_port")

    live = live_ports([fe_port or 0, be_port or 0])
    fe_live = fe_port in live
    be_live = be_port in live

    title = spec.get("title") or meta.get("name") or pid.replace("-", " ").title()
    description = meta.get("description") or spec.get("description", "")
    framework = spec.get("framework") or "React 19 + Vite 8 + Tailwind CSS v4"
    db_info = spec.get("db_info") or ("SQLite" if has_server_dir else "Browser storage")
    ai_engine = meta.get("aiEngine") or spec.get("ai_engine") or "N/A"
    version = pkg.get("version") or meta.get("version") or "0.0.0"

    logo = _project_logo(pid, spec)

    # Discover file tree for structure exploration with proper trailing slashes for directories
    file_tree = []
    ignored_dirs = {
        "node_modules", ".git", "__pycache__", ".venv", "venv",
        "dist", ".vscode", ".vite", ".next", "image_cache", "playwright-report", ".pytest_cache",
    }
    for root, dirs, files in os.walk(proj_dir):
        dirs[:] = sorted(d for d in dirs if d not in ignored_dirs and not (d.startswith(".") and d != ".env"))
        rel_root = Path(root).relative_to(proj_dir)
        rel_root_str = str(rel_root).replace("\\", "/")
        if rel_root_str != ".":
            file_tree.append(f"{rel_root_str}/")
        for f in files:
            if f.endswith(".pyc") or f == ".DS_Store":
                continue
            file_rel = f if rel_root_str == "." else f"{rel_root_str}/{f}"
            file_tree.append(file_rel)
    file_tree.sort()

    tabs = [
        {"id": "overview", "label": "Overview", "hasData": True},
        {"id": "files", "label": "Files & Structure", "hasData": len(file_tree) > 0},
        {"id": "api", "label": "API Endpoints", "hasData": True},
        {"id": "database", "label": "Database", "hasData": True},
        {"id": "scripts", "label": "Scripts", "hasData": True},
        {"id": "env", "label": "Environment", "hasData": True},
        {"id": "readme", "label": "Documentation", "hasData": True},
    ]

    server_dir = proj_dir / "server"
    ast_endpoints = inspect_fastapi_routers(server_dir) if server_dir.is_dir() else []
    api_endpoints = [f"{ep['method']} {ep['path']}" for ep in ast_endpoints]
    if not api_endpoints and meta.get("apiEndpoints"):
        api_endpoints = meta.get("apiEndpoints", [])

    git_meta = _get_path_meta(proj_dir)

    return {
        "id": pid,
        "slug": pid,
        "kind": spec.get("kind", "app"),
        "relativePath": proj_dir.relative_to(WORKSPACE_ROOT).as_posix(),
        "name": title,
        "title": title,
        "version": version,
        "logo": logo,
        "description": description,
        "frontendPort": fe_port,
        "backendPort": be_port,
        "framework": framework,
        "serverStack": spec.get("server_stack") or ("Python FastAPI + Uvicorn" if has_server_dir else "None (client only)"),
        "dbInfo": db_info,
        "aiEngine": ai_engine,
        "features": meta.get("features") or spec.get("features", []),
        **_registry_display(spec),
        "apiEndpoints": api_endpoints,
        "rawEndpoints": ast_endpoints,
        "configuration": meta.get("configuration", []),
        "commands": meta.get("commands", {}),
        "localServices": meta.get("localServices", {}),
        "scripts": pkg.get("scripts", {}),
        "dependencies": pkg.get("dependencies", {}),
        "devDependencies": pkg.get("devDependencies", {}),
        "frontend": {"port": fe_port, "isLive": fe_live},
        "backend": {"port": be_port, "isLive": be_live},
        "tabs": tabs,
        "fileTree": file_tree,
        "tree": file_tree,
        "totalFiles": len(file_tree),
        "updatedAt": git_meta["updatedAt"],
        "relativeTime": git_meta["relativeTime"],
        "commitHash": git_meta["commitHash"],
    }


def _synthesize_from_registry(registry: Dict[str, Any]) -> List[Dict[str, Any]]:
    """Synthesizes project entries from projects.json when source repos aren't checked out locally."""
    entries: List[Dict[str, Any]] = []
    specs = [(pid, spec) for pid, spec in registry.items() if pid != PORTAL_ID]
    live = live_ports(spec.get(key) or 0 for _pid, spec in specs for key in ("frontend_port", "backend_port"))

    for pid, spec in specs:
        # An app without a port really has none; a guessed one could belong to another app
        fe_port = spec.get("frontend_port")
        be_port = spec.get("backend_port")
        fe_live = fe_port in live
        be_live = be_port in live
        title = spec.get("title") or pid.replace("-", " ").title()
        logo = _project_logo(pid, spec)

        fe_cmd = " ".join(spec.get("frontend_cmd", [])) if isinstance(spec.get("frontend_cmd"), list) else str(spec.get("frontend_cmd") or "")
        be_cmd = " ".join(spec.get("backend_cmd", [])) if isinstance(spec.get("backend_cmd"), list) else str(spec.get("backend_cmd") or "")
        entries.append({
            "id": pid,
            "slug": pid,
            "kind": spec.get("kind", "app"),
            "name": title,
            "title": title,
            "version": "1.0.0",
            "logo": logo,
            "description": spec.get("description") or f"{title} workspace micro-application.",
            "frontendPort": fe_port,
            "backendPort": be_port,
            "framework": spec.get("framework") or "React 19 + Vite 8 + Tailwind CSS v4",
            "serverStack": spec.get("server_stack") or ("Python FastAPI + Uvicorn" if be_port else "None (client only)"),
            "dbInfo": spec.get("db_info") or ("SQLite" if be_port else "Browser storage"),
            "aiEngine": spec.get("ai_engine") or "N/A",
            "features": spec.get("features", []),
            **_registry_display(spec),
            "apiEndpoints": [],
            "rawEndpoints": [],
            "configuration": [],
            "commands": {"frontend": fe_cmd, "backend": be_cmd},
            "localServices": {},
            "scripts": {"dev:client": fe_cmd, "dev:server": be_cmd},
            "dependencies": {},
            "devDependencies": {},
            "frontend": {"port": fe_port, "isLive": fe_live},
            "backend": {"port": be_port, "isLive": be_live},
            "tabs": [
                {"id": "overview", "label": "Overview", "hasData": True},
                {"id": "scripts", "label": "Scripts", "hasData": True},
            ],
            "fileTree": [],
            "tree": [],
            "totalFiles": 0,
            "updatedAt": None,
            "relativeTime": "registry",
            "commitHash": None,
        })
    return entries


def crawl_projects(projects_root: Path, registry: Dict[str, Any]) -> List[Dict[str, Any]]:
    """Discovers all projects concurrently, reads metadata, and probes live socket states."""
    if not projects_root.is_dir():
        return _synthesize_from_registry(registry) if registry else []

    projects = discover_projects(registry, projects_root)
    if not projects:
        return _synthesize_from_registry(registry) if registry else []

    with ThreadPoolExecutor(max_workers=min(8, len(projects))) as pool:
        futures = [
            pool.submit(_crawl_single_project, pid, proj_dir, spec)
            for pid, proj_dir, spec in projects
        ]
        return [fut.result() for fut in futures]
