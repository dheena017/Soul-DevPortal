"""Stdio MCP entrypoint: `python -m features.assistant.mcp`."""

from __future__ import annotations

import sys
from pathlib import Path

SERVER_DIR = Path(__file__).resolve().parents[3]
if str(SERVER_DIR) not in sys.path:
    sys.path.insert(0, str(SERVER_DIR))

from features.assistant.mcp.server import run_stdio

if __name__ == "__main__":
    run_stdio()
