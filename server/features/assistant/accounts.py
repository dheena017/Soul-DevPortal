"""
Detects which AI command-line tools are installed and signed in on this computer.

Adapted from Freefall (src/freefall/accounts.py), MIT License, Copyright (c) 2026 Freefall
contributors. See THIRD_PARTY_NOTICES.md.
Never reads, copies or opens another tool's credential files or tokens; each CLI's output is
reduced to a simple status word and dropped.
"""

from __future__ import annotations

import json
import os
import shutil
import subprocess
import threading
from dataclasses import dataclass
from pathlib import Path
from typing import Callable, Dict, List

TIMEOUT = 5.0
LIMIT = 64 * 1024
_NO_WINDOW = getattr(subprocess, "CREATE_NO_WINDOW", 0)

SIGNED_IN = "signed-in"
API_KEY_ONLY = "api-key-only"
SIGNED_OUT = "signed-out"
UNKNOWN = "unknown"
TIMED_OUT = "timed-out"
MISSING = "missing"
AVAILABLE = "available"


def _classify_codex(code: int, text: str) -> str:
    t = text.lower()
    if code != 0 or "not logged in" in t:
        return SIGNED_OUT
    if "chatgpt" in t:
        return SIGNED_IN
    if "api key" in t:
        return API_KEY_ONLY
    return UNKNOWN


def _classify_claude(code: int, text: str) -> str:
    if code != 0:
        return SIGNED_OUT
    start, end = text.find("{"), text.rfind("}")
    try:
        data = json.loads(text[start : end + 1]) if start >= 0 < end else None
    except ValueError:
        return UNKNOWN
    logged_in = data.get("loggedIn") if isinstance(data, dict) else None
    if not isinstance(logged_in, bool):
        return UNKNOWN
    return SIGNED_IN if logged_in else SIGNED_OUT


def _classify_exit(code: int, _text: str) -> str:
    return SIGNED_IN if code == 0 else SIGNED_OUT


def _classify_version(code: int, _text: str) -> str:
    return AVAILABLE if code == 0 else UNKNOWN


@dataclass(frozen=True)
class AgentCLI:
    id: str
    label: str
    binary: str
    status_args: tuple[str, ...]
    classify: Callable[[int, str], str]


CLIS: tuple[AgentCLI, ...] = (
    AgentCLI("codex", "Codex CLI", "codex", ("login", "status"), _classify_codex),
    AgentCLI("claude", "Claude Code", "claude", ("auth", "status"), _classify_claude),
    AgentCLI("agy", "Antigravity CLI", "agy", ("login", "--status"), _classify_exit),
    AgentCLI("ollama", "Ollama (Local)", "ollama", ("--version",), _classify_version),
)


def _trimmed_env() -> Dict[str, str]:
    """Minimal environment without API keys or secrets."""
    keep = ("PATH", "HOME", "USERPROFILE", "HOMEDRIVE", "HOMEPATH", "SYSTEMROOT", "TEMP", "TMP", "APPDATA", "LOCALAPPDATA")
    return {k: v for k in keep if (v := os.environ.get(k))}


def _find_binary(name: str) -> str | None:
    return shutil.which(name)


def _probe_one(cli: AgentCLI) -> Dict[str, str]:
    exe = _find_binary(cli.binary)
    if not exe:
        return {"id": cli.id, "label": cli.label, "binary": cli.binary, "status": MISSING}
    try:
        proc = subprocess.run(
            [exe, *cli.status_args],
            cwd=str(Path.home()),
            env=_trimmed_env(),
            stdin=subprocess.DEVNULL,
            stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT,
            text=True,
            encoding="utf-8",
            errors="replace",
            timeout=TIMEOUT,
            creationflags=_NO_WINDOW,
        )
        out = (proc.stdout or "")[:LIMIT]
        status = cli.classify(proc.returncode, out)
    except subprocess.TimeoutExpired:
        status = TIMED_OUT
    except OSError:
        status = UNKNOWN
    return {"id": cli.id, "label": cli.label, "binary": cli.binary, "status": status}


def detect_clis(probe: Callable[[AgentCLI], Dict[str, str]] = _probe_one) -> List[Dict[str, str]]:
    """Checks all supported CLIs in parallel, each with its own timeout."""
    results: Dict[int, Dict[str, str]] = {}
    threads: List[threading.Thread] = []

    def _run(idx: int, cli: AgentCLI) -> None:
        results[idx] = probe(cli)

    for idx, cli in enumerate(CLIS):
        t = threading.Thread(target=_run, args=(idx, cli), daemon=True)
        threads.append(t)
        t.start()
    for t in threads:
        t.join(timeout=TIMEOUT + 1.0)
    return [
        results.get(i, {"id": cli.id, "label": cli.label, "binary": cli.binary, "status": TIMED_OUT})
        for i, cli in enumerate(CLIS)
    ]
