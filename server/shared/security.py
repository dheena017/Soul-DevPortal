"""
Local-only access guard.

The portal can open a shell and start programs, so those endpoints must only answer the person
sitting at this computer: never another device on the network, and never a web page from
another site that happens to be open in the same browser.
"""

from __future__ import annotations

import ipaddress
from urllib.parse import urlsplit

from fastapi import HTTPException
from starlette.requests import HTTPConnection

LOCAL_ORIGIN_REGEX = r"^https?://(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$"

# Starlette's in-process TestClient; a real socket peer is always an IP address.
_TEST_CLIENT = "testclient"


def _is_loopback(address: str | None) -> bool:
    if not address:
        return False
    try:
        ip = ipaddress.ip_address(address.strip())
    except ValueError:
        return False
    mapped = getattr(ip, "ipv4_mapped", None)
    return (mapped or ip).is_loopback


def _is_local_hostname(hostname: str | None) -> bool:
    return bool(hostname) and (hostname == "localhost" or _is_loopback(hostname))


def is_local_connection(conn: HTTPConnection) -> bool:
    """True only when the caller, any proxy hop, the Host and the Origin are all this machine."""
    peer = conn.client.host if conn.client else ""
    if peer == _TEST_CLIENT:
        return True
    if not _is_loopback(peer):
        return False

    # The Vite proxy appends the real caller last; earlier entries can be forged by the caller.
    forwarded = conn.headers.get("x-forwarded-for")
    if forwarded and not _is_loopback(forwarded.split(",")[-1]):
        return False

    if not _is_local_hostname(urlsplit(f"//{conn.headers.get('host', '')}").hostname):
        return False

    origin = conn.headers.get("origin")
    return origin is None or _is_local_hostname(urlsplit(origin).hostname)


def require_local(conn: HTTPConnection) -> None:
    """FastAPI dependency for endpoints that run programs on this computer."""
    if not is_local_connection(conn):
        raise HTTPException(status_code=403, detail="This action is only allowed from this computer.")
