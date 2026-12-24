"""Downloads GitHub projects into the reference folder with git. Nothing from a project is ever run."""

from __future__ import annotations

import os
import shutil
import stat
import re
import subprocess
import threading
import time
import uuid
from pathlib import Path
from typing import Any, Callable

from features.github_monitor.client import GitHubError

_HIDDEN = {"creationflags": subprocess.CREATE_NO_WINDOW} if os.name == "nt" else {}
TIMEOUT = 30 * 60
LEFTOVER_AGE = 4 * TIMEOUT  # a half-written copy this old belongs to no running download, in this window or another
_PARTIAL = re.compile(r"^\.partial-[0-9a-f]{32}$")
# What git says when a project is private, removed or never existed: it asks for a password, which is switched off
_PRIVATE = ("not found", "does not appear to be a git repository", "could not read username", "authentication failed", "terminal prompts disabled")


def _reason(errors: bytes) -> str:
    text = errors.decode("utf-8", "replace").strip()
    if any(sign in text.lower() for sign in _PRIVATE):
        return "GitHub has no public project with this name. It may be private, renamed or removed."
    if "no space left" in text.lower():
        return "The disk is full."
    lines = text.splitlines()
    return lines[-1][:200] if lines else "The download failed."


def remove_tree(path: Path) -> None:
    """git marks its files read-only, which stops a plain delete on Windows."""
    def make_writable(action, name, _info):
        try:
            os.chmod(name, stat.S_IWRITE)
            action(name)
        except OSError:
            pass
    shutil.rmtree(path, onerror=make_writable)


def stop_tree(process: subprocess.Popen) -> None:
    """git starts a helper that does the transfer, so the whole process tree has to stop."""
    if os.name == "nt":
        subprocess.run(["taskkill", "/PID", str(process.pid), "/T", "/F"], capture_output=True, **_HIDDEN)
    else:
        process.kill()


class Downloads:
    def __init__(self, folder: Path, address: Callable[[str], str] = lambda name: f"https://github.com/{name}.git"):
        self.folder = folder
        self._address = address
        self._jobs: dict[str, dict[str, Any]] = {}
        self._running: dict[str, subprocess.Popen] = {}
        self._lock = threading.Lock()

    def target(self, full_name: str) -> Path:
        return self.folder / full_name.replace("/", "__")

    def is_here(self, full_name: str) -> bool:
        return self.target(full_name).exists()

    def jobs(self) -> list[dict]:
        with self._lock:
            # A finished download whose folder was deleted since is not shown as downloaded
            for key in [k for k, job in self._jobs.items() if job["state"] == "done" and not Path(job["folder"]).exists()]:
                del self._jobs[key]
            return [dict(job) for job in reversed(list(self._jobs.values()))]

    def _remove_leftovers(self) -> None:
        """Half-written copies left by a portal that was closed while it downloaded."""
        try:
            old = [p for p in self.folder.iterdir() if _PARTIAL.match(p.name) and time.time() - p.stat().st_mtime > LEFTOVER_AGE]
        except OSError:
            return
        for path in old:
            remove_tree(path)

    def start(self, full_name: str) -> dict:
        if not shutil.which("git"):
            raise GitHubError("Git is not installed on this computer.", 503)
        key = full_name.lower()
        with self._lock:
            if key in self._running or self._jobs.get(key, {}).get("state") == "running":
                raise GitHubError("This project is already downloading.", 409)
            if self.is_here(full_name):
                raise GitHubError(f"This project is already in {self.target(full_name)}.", 409)
            if sum(j["state"] == "running" for j in self._jobs.values()) >= 3:
                raise GitHubError("Three downloads are already running. Wait for one to finish.", 409)
            job = {"full_name": full_name, "state": "running", "message": "Downloading…", "folder": str(self.target(full_name))}
            self._jobs.pop(key, None)
            self._jobs[key] = job
            reply = dict(job)
        threading.Thread(target=self._run, args=(job,), daemon=True).start()
        return reply

    def cancel(self, full_name: str) -> None:
        with self._lock:
            job, process = self._jobs.get(full_name.lower()), self._running.get(full_name.lower())
            if not job or job["state"] != "running":
                return
            job["state"], job["message"] = "cancelled", "Stopped."
        if process:
            stop_tree(process)

    def _run(self, job: dict) -> None:
        key = job["full_name"].lower()
        partial = self.folder / f".partial-{uuid.uuid4().hex}"
        state, message = "failed", "The download failed."
        try:
            self.folder.mkdir(parents=True, exist_ok=True)
            self._remove_leftovers()
            env = {**os.environ, "GIT_TERMINAL_PROMPT": "0", "GCM_INTERACTIVE": "never", "GIT_LFS_SKIP_SMUDGE": "1"}
            with self._lock:
                if job["state"] != "running":
                    return
                process = subprocess.Popen(
                    ["git", "-c", "core.symlinks=false", "-c", "core.longpaths=true", "clone", "--quiet", "--depth", "1",
                     "--no-recurse-submodules", "--", self._address(job["full_name"]), str(partial)],
                    stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE, env=env, **_HIDDEN)
                self._running[key] = process
            try:
                _, errors = process.communicate(timeout=TIMEOUT)
            except subprocess.TimeoutExpired:
                stop_tree(process)
                process.communicate()
                errors = b"The download took longer than 30 minutes."
            if process.returncode == 0:
                for attempt in range(5):
                    try:
                        with self._lock:  # Stop and the move cannot cross: the job ends either stopped or downloaded
                            if job["state"] == "running":
                                partial.rename(self.target(job["full_name"]))
                                state, message = "done", "Downloaded. Nothing in it was run."
                        break
                    except FileExistsError:
                        message = "A folder with this name appeared meanwhile."
                        break
                    except PermissionError:  # a virus scanner can hold the new files for a moment
                        if attempt == 4:
                            raise
                        time.sleep(0.5)
            elif errors.strip():
                message = _reason(errors)
        except OSError as error:
            message = f"The folder could not be written ({error.strerror})."
        finally:
            if partial.exists():
                remove_tree(partial)
            with self._lock:
                self._running.pop(key, None)
                if job["state"] == "running":
                    job["state"], job["message"] = state, message
