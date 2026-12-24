"""
Project Registry Resolver.
Single source of truth for mapping a projects.json entry to its folder on disk.

A registry entry may set "path" (relative to the workspace root) when the folder name
differs from the project id, or when it lives outside Soul-DevPortal-Projects (games).
"""

from __future__ import annotations

from pathlib import Path
from typing import Any, Dict, List, Tuple

from shared.paths import GAMES_ROOT, PROJECTS_ROOT, WORKSPACE_ROOT

PORTAL_ID = "devportal"


def resolve_project_dir(project_id: str, spec: Dict[str, Any], projects_root: Path = PROJECTS_ROOT) -> Path:
    """Returns the folder of a registered project. Paths outside the workspace are rejected."""
    rel_path = spec.get("path")
    if not rel_path:
        return projects_root / project_id
    resolved = (WORKSPACE_ROOT / rel_path).resolve()
    if not resolved.is_relative_to(WORKSPACE_ROOT.resolve()):
        raise ValueError(f"Project '{project_id}' points outside the workspace: {rel_path}")
    return resolved


def _child_dirs(root: Path) -> List[Path]:
    if not root.is_dir():
        return []
    return [d for d in sorted(root.iterdir()) if d.is_dir() and not d.name.startswith((".", "__"))]


def discover_projects(
    registry: Dict[str, Any], projects_root: Path = PROJECTS_ROOT
) -> List[Tuple[str, Path, Dict[str, Any]]]:
    """Lists (id, folder, spec) for registered projects plus any unregistered folders found on disk."""
    found: List[Tuple[str, Path, Dict[str, Any]]] = []
    claimed: set[Path] = set()

    for pid, spec in registry.items():
        if pid == PORTAL_ID:
            continue
        folder = resolve_project_dir(pid, spec, projects_root)
        if folder.is_dir():
            found.append((pid, folder, spec))
            claimed.add(folder.resolve())

    for root, kind in ((projects_root, "app"), (GAMES_ROOT, "game")):
        for folder in _child_dirs(root):
            if folder.resolve() not in claimed:
                found.append((folder.name.lower().replace(" ", "-"), folder, {"kind": kind}))

    return sorted(found, key=lambda item: (item[2].get("kind") == "game", item[0]))
