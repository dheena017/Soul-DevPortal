"""
Project Launcher.
Starts and stops workspace apps from the commands in projects.json, and reports their real state.

Only processes started here are ever stopped. Their PIDs are saved with the process creation
time, so they can still be stopped after the portal server restarts.
"""

from __future__ import annotations

import json
import os
import shutil
import subprocess
import sys
import threading
from pathlib import Path
from typing import Any, Dict, List, Optional, Set

import psutil

from shared.extractors.manifest_reader import read_json_manifest
from shared.extractors.projects_crawler import is_port_live, live_ports
from shared.paths import DATA_DIR, ROOT_PROJECTS_JSON
from shared.process_env import build_workspace_env
from shared.project_registry import PORTAL_ID, resolve_project_dir
from shared.redact import env_file_secrets, redact

LOG_DIR = DATA_DIR / "logs"
STATE_FILE = DATA_DIR / "running-apps.json"
ROLES = ("frontend", "backend")


class LaunchError(Exception):
    """A start/stop request that cannot be carried out; the message is shown to the user."""


class ProjectLauncher:
    def __init__(self) -> None:
        self._lock = threading.Lock()
        # {project_id: {role: {"pid": int, "createTime": float}}}
        self._tracked: Dict[str, Dict[str, Dict[str, Any]]] = read_json_manifest(STATE_FILE)

    # -- helpers -----------------------------------------------------------------

    @staticmethod
    def _registry() -> Dict[str, Any]:
        return {k: v for k, v in read_json_manifest(ROOT_PROJECTS_JSON).items() if k != PORTAL_ID}

    def _spec(self, project_id: str) -> Dict[str, Any]:
        spec = self._registry().get(project_id)
        if spec is None:
            raise LaunchError(f"'{project_id}' is not registered in projects.json, so there is no command to run.")
        return spec

    @staticmethod
    def _log_path(project_id: str, role: str) -> Path:
        return LOG_DIR / f"{project_id}-{role}.log"

    def _save(self) -> None:
        STATE_FILE.parent.mkdir(parents=True, exist_ok=True)
        tmp = STATE_FILE.with_suffix(".tmp")
        tmp.write_text(json.dumps(self._tracked), encoding="utf-8")
        tmp.replace(STATE_FILE)

    def _process(self, project_id: str, role: str) -> Optional[psutil.Process]:
        """Returns the live process started for this role, guarding against a reused PID."""
        entry = self._tracked.get(project_id, {}).get(role)
        if not entry:
            return None
        try:
            proc = psutil.Process(entry["pid"])
            if abs(proc.create_time() - entry["createTime"]) < 1 and proc.status() != psutil.STATUS_ZOMBIE:
                return proc
        except psutil.Error:
            pass
        return None

    def _role_state(self, project_id: str, role: str, port: Optional[int], open_ports: Set[int]) -> Dict[str, Any]:
        live = port in open_ports
        process_alive = self._process(project_id, role) is not None
        if live:
            state = "running"
        elif process_alive:
            state = "starting"
        elif role in self._tracked.get(project_id, {}):
            state = "failed"
        else:
            state = "stopped"
        return {"port": port, "state": state, "managed": process_alive}

    # -- public API --------------------------------------------------------------

    def status_all(self) -> Dict[str, Dict[str, Any]]:
        """Returns the real state of every registered project."""
        jobs = [
            (pid, role, spec.get(f"{role}_port"))
            for pid, spec in self._registry().items()
            for role in ROLES
            if spec.get(f"{role}_cmd")
        ]
        open_ports = live_ports(port or 0 for _, _, port in jobs)
        result: Dict[str, Dict[str, Any]] = {}
        for pid, role, port in jobs:
            result.setdefault(pid, {})[role] = self._role_state(pid, role, port, open_ports)
        return result

    def status(self, project_id: str) -> Dict[str, Any]:
        self._spec(project_id)
        return self.status_all().get(project_id, {})

    def start(self, project_id: str) -> Dict[str, Any]:
        """Starts every part of a project that is not already running."""
        spec = self._spec(project_id)
        folder = resolve_project_dir(project_id, spec)
        if not folder.is_dir():
            raise LaunchError(f"Folder not found: {folder}")

        with self._lock:
            # Backend first so the client finds its API when it opens
            for role in reversed(ROLES):
                command: List[str] = spec.get(f"{role}_cmd") or []
                if not command:
                    continue
                if self._process(project_id, role) or is_port_live(spec.get(f"{role}_port") or 0):
                    continue
                self._spawn(project_id, role, command, folder, spec.get("env") or {})
            self._save()
        return self.status(project_id)

    def _spawn(self, project_id: str, role: str, command: List[str], folder: Path, extra_env: Dict[str, str]) -> None:
        env = build_workspace_env({k: str(v) for k, v in extra_env.items()})
        program = sys.executable if command[0] == "python" else shutil.which(command[0], path=env["PATH"])
        if not program:
            raise LaunchError(f"'{command[0]}' is not installed or not on PATH.")

        LOG_DIR.mkdir(parents=True, exist_ok=True)
        flags = 0
        if sys.platform == "win32":
            flags = subprocess.CREATE_NO_WINDOW | subprocess.CREATE_NEW_PROCESS_GROUP
        with open(self._log_path(project_id, role), "wb") as log:
            proc = subprocess.Popen(
                [program, *command[1:]],
                cwd=str(folder),
                env=env,
                stdin=subprocess.DEVNULL,
                stdout=log,
                stderr=subprocess.STDOUT,
                creationflags=flags,
            )
        try:
            created = psutil.Process(proc.pid).create_time()
        except psutil.Error:
            created = 0.0  # exited already; reported as failed
        self._tracked.setdefault(project_id, {})[role] = {"pid": proc.pid, "createTime": created}

    def stop(self, project_id: str) -> Dict[str, Any]:
        """Stops the processes this portal started for a project."""
        self._spec(project_id)
        with self._lock:
            tree: List[psutil.Process] = []
            for role in ROLES:
                proc = self._process(project_id, role)
                if proc:
                    try:
                        tree += [*proc.children(recursive=True), proc]
                    except psutil.Error:
                        tree.append(proc)
            for proc in tree:
                try:
                    proc.terminate()
                except psutil.Error:
                    pass
            _, alive = psutil.wait_procs(tree, timeout=4)
            for proc in alive:
                try:
                    proc.kill()
                except psutil.Error:
                    pass
            self._tracked.pop(project_id, None)
            self._save()
        return self.status(project_id)

    def logs(self, project_id: str, max_chars: int = 12000) -> Dict[str, str]:
        """Returns the end of each output log for a project, with secrets hidden."""
        folder = resolve_project_dir(project_id, self._spec(project_id))
        secrets = env_file_secrets(*(folder / sub / ".env" for sub in (".", "server", "client", "backend")))
        out: Dict[str, str] = {}
        for role in ROLES:
            path = self._log_path(project_id, role)
            if path.is_file():
                with open(path, "rb") as fh:
                    start = max(0, os.path.getsize(path) - max_chars)
                    fh.seek(start)
                    if start:
                        fh.readline()  # a half line could hold half a key, which nothing would recognise
                    out[role] = redact(fh.read().decode("utf-8", errors="replace"), secrets)
        return out


project_launcher = ProjectLauncher()
