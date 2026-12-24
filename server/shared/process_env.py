"""Environment for processes started by the portal (terminal sessions and project apps)."""

from __future__ import annotations

import os
import sys
import sysconfig
from pathlib import Path
from typing import Dict, Optional

from shared.paths import WORKSPACE_ROOT


def build_workspace_env(extra: Optional[Dict[str, str]] = None) -> Dict[str, str]:
    """Current environment plus workspace binaries on PATH and UTF-8, unbuffered Python output."""
    env = os.environ.copy()
    candidates = [
        str(WORKSPACE_ROOT / "node_modules" / ".bin"),
        str(Path(sys.executable).parent),
        str(Path(sys.executable).parent / "Scripts"),
        sysconfig.get_path("scripts") or "",
        sysconfig.get_path("scripts", f"{os.name}_user") or "",
    ]
    paths = [p for p in candidates if p and Path(p).is_dir()]
    env["PATH"] = os.pathsep.join([*paths, env.get("PATH", "")])
    # These describe this running portal; an app or second portal started from here picks its own
    for own_setting in ("SOUL_SERVER_PORT", "SOUL_CLIENT_PORT"):
        env.pop(own_setting, None)
    env["PYTHONUNBUFFERED"] = "1"
    env["PYTHONIOENCODING"] = "utf-8"
    env["PYTHONUTF8"] = "1"
    env.update(extra or {})
    return env
