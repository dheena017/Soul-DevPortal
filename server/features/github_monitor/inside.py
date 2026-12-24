"""What a project is built with and how to start it, read from the setup files in its first folder."""

from __future__ import annotations

import json
import re
import tomllib
from concurrent.futures import ThreadPoolExecutor
from typing import Any

from features.github_monitor.client import GitHubError

MAX_FILES = 3
SHOWN = 24


def _package_json(text: str) -> tuple[list[str], list[str]]:
    data = json.loads(text)
    scripts = data.get("scripts") or {}
    run = next((f"npm run {name}" if name != "start" else "npm start" for name in ("dev", "start", "build") if name in scripts), "")
    return [*(data.get("dependencies") or {}), *(data.get("devDependencies") or {})], ["npm install", *([run] if run else [])]


def _name(requirement: str) -> str:
    match = re.match(r"\s*([A-Za-z0-9][\w.-]*)", requirement)
    return match.group(1) if match else ""


def _pyproject(text: str) -> tuple[list[str], list[str]]:
    data = tomllib.loads(text)
    project = data.get("project") or {}
    poetry = ((data.get("tool") or {}).get("poetry") or {}).get("dependencies") or {}
    names = [_name(d) for d in project.get("dependencies") or []] + [n for n in poetry if n != "python"]
    return names, ["pip install ."] if "project" in data or poetry else []


def _requirements(text: str) -> tuple[list[str], list[str]]:
    return [_name(line) for line in text.splitlines()], ["pip install -r requirements.txt"]


def _cargo(text: str) -> tuple[list[str], list[str]]:
    data = tomllib.loads(text)
    return list(data.get("dependencies") or (data.get("workspace") or {}).get("dependencies") or {}), ["cargo build --release"]


def _go_mod(text: str) -> tuple[list[str], list[str]]:
    direct = [line for line in text.splitlines() if "// indirect" not in line]
    return re.findall(r"^\s*(?:require\s+)?([\w.-]+\.[a-z]+/\S+)\s+v", "\n".join(direct), re.M), ["go build ./..."]


READERS = {"package.json": _package_json, "pyproject.toml": _pyproject, "requirements.txt": _requirements, "Cargo.toml": _cargo, "go.mod": _go_mod}
COMPOSE = ("docker-compose.yml", "docker-compose.yaml", "compose.yml", "compose.yaml")


def look_inside(client: Any, repo: dict[str, Any], files: list[str], max_age: float) -> dict[str, Any]:
    """Packages by setup file, and the commands those files suggest. Nothing is run."""
    parts, commands = [], []
    names = [n for n in READERS if n in files][:MAX_FILES]

    def read(name: str) -> Any:
        try:
            return client.file(repo["full_name"], repo["branch"] or "HEAD", name, max_age=max_age)
        except GitHubError as error:
            return error

    # Each file can take seconds to arrive, so they are read at the same time and used in their usual order
    with ThreadPoolExecutor(max_workers=max(1, len(names))) as pool:
        texts = list(pool.map(read, names))
    for name, text in zip(names, texts):
        try:
            if isinstance(text, GitHubError):
                continue
            packages, steps = READERS[name](text) if text else ([], [])
        except (GitHubError, ValueError, AttributeError, TypeError):  # a file with mistakes in it says nothing
            continue
        packages = list(dict.fromkeys(p for p in packages if p))
        if packages:
            parts.append({"file": name, "count": len(packages), "packages": packages[:SHOWN]})
        if name == "requirements.txt" and "pip install ." in commands:
            continue
        commands += steps
    if any(name in files for name in COMPOSE):
        commands.append("docker compose up")
    folder = repo["full_name"].split("/")[1]
    return {"parts": parts, "commands": [f"git clone https://github.com/{repo['full_name']}.git", f"cd {folder}", *commands] if commands else []}
