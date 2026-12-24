"""Inspect TCP port usage across Soul-DevPortal reserved ports (from projects.json)."""

from __future__ import annotations

import argparse
import json
import socket
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
RESERVED_PORTS = sorted(
    spec[key]
    for spec in json.loads((ROOT / "projects.json").read_text(encoding="utf-8")).values()
    for key in ("frontend_port", "backend_port")
    if spec.get(key)
)


def is_port_in_use(port: int, host: str = "127.0.0.1") -> bool:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
        sock.settimeout(0.25)
        return sock.connect_ex((host, port)) == 0


def main() -> int:
    parser = argparse.ArgumentParser(description="Check reserved Soul-DevPortal ports.")
    parser.parse_args()

    for port in RESERVED_PORTS:
        status = "IN_USE" if is_port_in_use(port) else "FREE"
        print(f"Port {port}: {status}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
