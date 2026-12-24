"""
HTTP requests to addresses the portal did not choose itself.

The name is looked up once, every address it has must be on the public internet, and the connection
goes to exactly that address. So neither a name nor a redirect can reach this computer or its network.
"""

from __future__ import annotations

import http.client
import ipaddress
import socket
import ssl
import threading
import time
from dataclasses import dataclass
from typing import Optional
from urllib.parse import urljoin, urlsplit

PORTS = {80, 443, 8080, 8443}
MAX_BODY = 2 * 1024 * 1024
# The only IPv6 range in public use. Others are local, old, or hide an IPv4 address (mapped, NAT64)
_PUBLIC_IPV6 = ipaddress.ip_network("2000::/3")
_DOCUMENTATION = ipaddress.ip_network("3fff::/20")
_NOT_FORWARDED = {"host", "content-length", "connection", "transfer-encoding", "te", "trailer", "upgrade", "keep-alive",
                  "expect", "accept-encoding", "proxy-authorization", "proxy-connection"}


class UnsafeRequest(Exception):
    """The address or request is not allowed."""


class RequestFailed(Exception):
    """The address is fine, but there was no usable answer."""


@dataclass
class Reply:
    status: int
    headers: dict[str, str]
    body: bytes
    cut: bool
    milliseconds: int
    url: str


def is_public(address: str) -> bool:
    ip = ipaddress.ip_address(address.split("%")[0])
    if isinstance(ip, ipaddress.IPv6Address):
        if ip not in _PUBLIC_IPV6 or ip in _DOCUMENTATION or ip.sixtofour or ip.teredo:
            return False
    return ip.is_global and not ip.is_multicast


def _look_up(host: str, port: int) -> str:
    try:
        found = {info[4][0] for info in socket.getaddrinfo(host, port, proto=socket.IPPROTO_TCP)}
    except (OSError, UnicodeError):
        raise RequestFailed("This address does not exist, or the internet connection is down.") from None
    if not found or not all(map(is_public, found)):
        raise UnsafeRequest("This address is on this computer or a private network, so it is blocked.")
    # IPv4 first: many home connections have no working IPv6
    return min(found, key=lambda a: (":" in a, a))


def _connect(scheme: str, host: str, port: int, timeout: float) -> http.client.HTTPConnection:
    sock = socket.create_connection((_look_up(host, port), port), timeout)
    try:
        if scheme == "https":
            sock = ssl.create_default_context().wrap_socket(sock, server_hostname=host)
    except BaseException:
        sock.close()
        raise
    connection = http.client.HTTPConnection(host, port, timeout=timeout)
    if scheme == "https":
        connection.default_port = 443
    connection.sock = sock
    return connection


def _hang_up(sock: socket.socket, late: threading.Event) -> None:
    late.set()
    try:
        socket.socket.shutdown(sock, socket.SHUT_RDWR)
    except OSError:
        pass


def request(method: str, url: str, headers: Optional[dict[str, str]] = None, body: Optional[bytes] = None,
            timeout: float = 12.0, redirects: int = 3) -> Reply:
    send = {k: v for k, v in (headers or {}).items() if k.lower() not in _NOT_FORWARDED}
    lower = {k.lower() for k in send}
    if "user-agent" not in lower:
        send["User-Agent"] = "api-tester/1.0"
    if "accept" not in lower:
        send["Accept"] = "application/json, */*;q=0.5"
    began = time.monotonic()
    while True:
        try:
            parts = urlsplit(url)
            port = parts.port or (443 if parts.scheme == "https" else 80)
        except ValueError:
            raise UnsafeRequest("This address is not valid.") from None
        if parts.scheme not in ("http", "https") or not parts.hostname or parts.username or parts.password:
            raise UnsafeRequest("Only plain http and https addresses are allowed.")
        if port not in PORTS:
            raise UnsafeRequest(f"Port {port} is not allowed.")
        target = (parts.path or "/") + (f"?{parts.query}" if parts.query else "")
        connection = alarm = None
        late = threading.Event()
        try:
            left = began + timeout * 2 - time.monotonic()
            if left <= 0:
                raise RequestFailed("The answer took too long.")
            connection = _connect(parts.scheme, parts.hostname, port, min(timeout, left))
            # Each read has its own time limit, so an answer that drips in needs one limit for the whole of it
            alarm = threading.Timer(max(0.0, began + timeout * 2 - time.monotonic()), _hang_up, (connection.sock, late))
            alarm.daemon = True
            alarm.start()
            connection.request(method, target, body=body, headers=send)
            answer = connection.getresponse()
            place = answer.getheader("location")
            if answer.status in (301, 302, 303, 307, 308) and place and redirects > 0:
                redirects -= 1
                following = urljoin(url, place)
                after = urlsplit(following)
                if (after.scheme, after.netloc) != (parts.scheme, parts.netloc):
                    # Another site must not receive the user's key
                    send = {k: v for k, v in send.items() if k.lower() in ("user-agent", "accept")}
                    body = None
                    method = method if method == "HEAD" else "GET"
                elif answer.status == 303 or (answer.status in (301, 302) and method == "POST"):
                    method, body = "GET", None
                url = following
                continue
            data = bytearray()
            while len(data) <= MAX_BODY and (chunk := answer.read(65536)):
                data += chunk
            if late.is_set():
                raise RequestFailed("The answer took too long.")
            shown = {k: v for k, v in answer.getheaders() if not k.lower().startswith("set-cookie")}
            return Reply(answer.status, shown, bytes(data[:MAX_BODY]), len(data) > MAX_BODY,
                         round((time.monotonic() - began) * 1000), url)
        except TimeoutError:
            if late.is_set():
                raise RequestFailed("The answer took too long.") from None
            raise RequestFailed(f"No answer within {timeout:.0f} seconds.") from None
        except ssl.SSLError:
            if late.is_set():
                raise RequestFailed("The answer took too long.") from None
            raise RequestFailed("The secure connection failed; the site's certificate may be wrong.") from None
        except (OSError, http.client.HTTPException):
            if late.is_set():
                raise RequestFailed("The answer took too long.") from None
            raise RequestFailed("The connection failed.") from None
        except (ValueError, UnicodeError):
            raise UnsafeRequest("The address or a header contains characters that are not allowed.") from None
        finally:
            if alarm:
                alarm.cancel()
            if connection:
                connection.close()
