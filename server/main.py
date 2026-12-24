#!/usr/bin/env python3
"""
Soul Workspace - Server Launcher & CLI Entrypoint.
Usage:
    python server/main.py [--port PORT] [--host 127.0.0.1] [--reload] [--extract-only]
"""

from __future__ import annotations

import argparse
import os
import sys
from pathlib import Path

SERVER_DIR = Path(__file__).resolve().parent
if str(SERVER_DIR) not in sys.path:
    sys.path.insert(0, str(SERVER_DIR))


def _load_dotenv() -> None:
    """Loads root .env into os.environ without overwriting existing variables."""
    env_file = SERVER_DIR.parent / ".env"
    if not env_file.is_file():
        return
    try:
        for raw in env_file.read_text(encoding="utf-8-sig", errors="replace").splitlines():
            line = raw.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            key, _, val = line.partition("=")
            key = key.strip().removeprefix("export ").strip()
            val = val.strip()
            if len(val) >= 2 and val[0] == val[-1] and val[0] in ("'", '"'):
                val = val[1:-1]
            if key and val:
                os.environ.setdefault(key, val)
    except OSError:
        pass


_load_dotenv()


def main():
    parser = argparse.ArgumentParser(description="Soul Workspace FastAPI Backend Server")
    parser.add_argument("--port", type=int, default=None, help="Backend port (default: SOUL_SERVER_PORT, then projects.json)")
    parser.add_argument("--host", type=str, default="127.0.0.1", help="Host interface (default: 127.0.0.1)")
    parser.add_argument("--reload", action="store_true", help="Enable auto-reload on code changes")
    parser.add_argument("--extract-only", action="store_true", help="Only run live extraction and update SQLite DB without starting Uvicorn")
    args = parser.parse_args()

    # Set before the app is imported, so it (and the reload process) reports the port really in use
    if args.port:
        os.environ["SOUL_SERVER_PORT"] = str(args.port)

    import uvicorn
    from shared.config import PORT

    if args.extract_only:
        from features.dashboard.service import DashboardService

        svc = DashboardService()
        print("🚀 Running pure-live AST & workspace extraction...")
        data = svc.get_dashboard_overview()
        stats = data.get("stats", {})
        print(f"✅ Extraction completed! Discovered {stats.get('projectsCount')} projects, {stats.get('packagesCount')} packages, {stats.get('docsCount')} docs, {stats.get('totalSymbols')} symbols.")
        return

    uvicorn_kwargs = dict(
        host=args.host,
        port=PORT,
        reload=args.reload,
        app_dir=str(SERVER_DIR),
        log_level="warning",
        # Keep the real caller: shared.security checks X-Forwarded-For itself, and Uvicorn's own
        # handling leaves no address at all when every hop is this computer.
        proxy_headers=False,
    )
    if args.reload:
        uvicorn_kwargs["reload_dirs"] = [str(SERVER_DIR)]
        uvicorn_kwargs["reload_excludes"] = ["data/*", "*.db*", "__pycache__/*", "tests/*"]

    uvicorn.run("app.server:app", **uvicorn_kwargs)


if __name__ == "__main__":
    main()
