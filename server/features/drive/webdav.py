"""
Local WebDAV server for Telegram Drive.
Exposes DriveService on 127.0.0.1 so rclone + WinFsp (or Windows WebClient) can mount it as a drive letter.
Reports a 1 PB virtual quota on "/" so Windows File Explorer treats the drive as unlimited.
Access needs the bearer token, or for programs that cannot send one, a secret first part of the address (`prefix`).
"""

from __future__ import annotations

import asyncio
import hmac
import logging
import posixpath
import re
import secrets
import tempfile
from datetime import datetime, timezone
from email.utils import format_datetime
from typing import Optional
from urllib.parse import quote, unquote, urlsplit
from xml.sax.saxutils import escape

from starlette.requests import Request
from starlette.responses import Response, StreamingResponse

from features.drive.index_store import DriveError
from features.drive.service import DriveService

log = logging.getLogger("drive")

FAKE_TOTAL_BYTES = 1024 ** 5  # 1 PB virtual drive size for Windows Explorer
MEMORY_LIMIT = 8 * 1024 * 1024  # an upload of unknown size is kept in memory up to this, then on disk
_PROP_NAME_RE = re.compile(r"<(?:[\w-]+:)?([A-Za-z_][\w-]*)\s*(?:xmlns[^>]*)?/?>")
_SKIP_PROPS = {"propertyupdate", "set", "prop", "remove"}
_NOT_XML = re.compile("[\ufffe\uffff]")  # allowed in names, not in XML


def _norm_path(path: str) -> str:
    """`path` is already decoded (the server did it once); decoding again would change names with %."""
    path = (path or "/").replace("\\", "/")
    path = posixpath.normpath("/" + path.lstrip("/"))
    if path.startswith("//"):
        path = "/" + path.lstrip("/")
    return "/" if not path.startswith("/") else path


def _href(path: str, is_dir: bool) -> str:
    encoded = "/".join(quote(part, safe="") for part in path.split("/"))
    if not encoded.startswith("/"):
        encoded = "/" + encoded
    if is_dir and not encoded.endswith("/"):
        encoded += "/"
    return encoded


def _xml(text: str) -> str:
    return escape(_NOT_XML.sub("", text))


def _http_date(iso: Optional[str]) -> str:
    if not iso:
        return format_datetime(datetime.now(timezone.utc), usegmt=True)
    try:
        dt = datetime.fromisoformat(iso.replace("Z", "+00:00"))
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return format_datetime(dt.astimezone(timezone.utc), usegmt=True)
    except ValueError:
        return format_datetime(datetime.now(timezone.utc), usegmt=True)


def _etag(node: dict) -> str:
    return f'"{node["id"]}-{int(node.get("size") or 0)}-{node.get("modified_at") or ""}"'


def _split_parent_name(path: str) -> tuple[str, str]:
    parent, name = posixpath.split(path.rstrip("/"))
    return (parent or "/"), name


def _parse_range(header: Optional[str], size: int) -> Optional[tuple[int, int]]:
    match = re.fullmatch(r"\s*bytes\s*=\s*(\d*)\s*-\s*(\d*)\s*", header or "", re.IGNORECASE | re.ASCII)
    if not match or not any(match.groups()) or max(map(len, match.groups())) > 18:
        return None
    first, last = match.groups()
    if first:
        if last and int(last) < int(first):
            return None
        start = int(first)
        end = min(int(last) if last else size - 1, size - 1)
    else:
        start = max(0, size - int(last))
        end = size - 1
    if start > end:
        raise DriveError("Range outside file.", 416, "bad_range")
    return start, end - start + 1


def _resolve_node(service: DriveService, path: str) -> Optional[dict]:
    """Resolves a WebDAV path like '/Docs/a.txt' to an IndexStore node dict, or None. Runs in a thread."""
    norm = _norm_path(path)
    index = service._index
    if index is None:
        return None
    if norm == "/":
        return index.get("root")
    current = "root"
    for part in norm.strip("/").split("/"):
        if not part:
            continue
        found = index.find_child(current, part)
        if found is None:
            return None
        current = found["id"]
    return index.get(current)


def _prop_xml(service: DriveService, node: dict, href_path: str, is_root: bool, label: str) -> str:
    is_dir = node["kind"] == "folder"
    display_name = label if is_root else node["name"]
    mtime = _http_date(node.get("modified_at"))
    ctime = node.get("created_at") or datetime.now(timezone.utc).isoformat()
    parts = [
        f"<D:displayname>{_xml(display_name)}</D:displayname>",
        f"<D:getlastmodified>{mtime}</D:getlastmodified>",
        f"<D:creationdate>{_xml(ctime)}</D:creationdate>",
    ]
    if is_dir:
        parts.append("<D:resourcetype><D:collection/></D:resourcetype>")
        if is_root:
            used = service._index.stats()["bytes"] if service._index is not None else 0
            avail = max(0, FAKE_TOTAL_BYTES - used)
            parts.append(f"<D:quota-used-bytes>{used}</D:quota-used-bytes>")
            parts.append(f"<D:quota-available-bytes>{avail}</D:quota-available-bytes>")
    else:
        size = int(node.get("size") or 0)
        mime = node.get("mime") or "application/octet-stream"
        parts.append("<D:resourcetype/>")
        parts.append(f"<D:getcontentlength>{size}</D:getcontentlength>")
        parts.append(f"<D:getcontenttype>{_xml(mime)}</D:getcontenttype>")
        parts.append(f"<D:getetag>{_xml(_etag(node))}</D:getetag>")
    parts.append(
        "<D:supportedlock><D:lockentry>"
        "<D:lockscope><D:exclusive/></D:lockscope>"
        "<D:locktype><D:write/></D:locktype>"
        "</D:lockentry></D:supportedlock>"
    )
    href = escape(_href(href_path, is_dir))
    return (
        f"<D:response><D:href>{href}</D:href>"
        f"<D:propstat><D:prop>{''.join(parts)}</D:prop>"
        f"<D:status>HTTP/1.1 200 OK</D:status></D:propstat></D:response>"
    )


def _dav_headers(extra: Optional[dict[str, str]] = None) -> dict[str, str]:
    headers = {"DAV": "1,2", "MS-Author-Via": "DAV"}
    if extra:
        headers.update(extra)
    return headers


def _status(code: int) -> Response:
    return Response(status_code=code, headers=_dav_headers())


def create_webdav_app(service: DriveService, token: Optional[str] = None, label: str = "Telegram Drive",
                      prefix: str = ""):
    """Creates a Starlette-compatible ASGI app implementing WebDAV over DriveService."""
    prefix = "/" + prefix.strip("/") if prefix.strip("/") else ""

    async def app(scope, receive, send) -> None:
        if scope["type"] != "http":
            return
        request = Request(scope, receive)
        if token:
            auth = (request.headers.get("authorization") or "").encode("utf-8", "replace")
            if not hmac.compare_digest(auth, f"Bearer {token}".encode()):
                resp = Response(status_code=401, headers={"WWW-Authenticate": "Bearer"})
                await resp(scope, receive, send)
                return

        try:
            path = _inside(scope.get("path") or "/", prefix)
            if path is None:
                resp = _status(404)
            else:
                await service._start()
                resp = await _dispatch(service, request, path, prefix, label)
        except DriveError as err:
            if err.code == "signed_out":
                await service.session_lost(err)
            resp = Response(content=err.message, status_code=err.status, headers=_dav_headers(), media_type="text/plain")
        except Exception as err:
            log.error("Drive WebDAV request failed: %s", type(err).__name__)
            resp = Response(content="Something went wrong on this computer.", status_code=500, headers=_dav_headers(),
                            media_type="text/plain")
        await resp(scope, receive, send)

    return app


def _inside(path: str, prefix: str) -> Optional[str]:
    """The drive path of a request, or None when it is not under the secret prefix."""
    if not prefix:
        return _norm_path(path)
    if path != prefix and not path.startswith(prefix + "/"):
        return None
    return _norm_path(path[len(prefix):])


async def _spooled(request: Request):
    """Reads a body of unknown length into memory, or into a temporary file once it is large: (file, size)."""
    spool = tempfile.SpooledTemporaryFile(max_size=MEMORY_LIMIT)
    size = 0
    try:
        async for chunk in request.stream():
            if chunk:
                size += len(chunk)
                await asyncio.to_thread(spool.write, chunk)
        await asyncio.to_thread(spool.seek, 0)
    except BaseException:
        spool.close()
        raise
    return spool, size


async def _read_spool(spool):
    try:
        while chunk := await asyncio.to_thread(spool.read, 1024 * 1024):
            yield chunk
    finally:
        spool.close()


async def _dispatch(service: DriveService, request: Request, path: str, prefix: str, label: str) -> Response:
    method = request.method.upper()

    async def resolve(where: str) -> Optional[dict]:
        return await asyncio.to_thread(_resolve_node, service, where)

    if method == "OPTIONS":
        return Response(
            status_code=200,
            headers=_dav_headers(
                {"Allow": "OPTIONS, GET, HEAD, PUT, DELETE, PROPFIND, PROPPATCH, MKCOL, MOVE, COPY, LOCK, UNLOCK"}
            ),
        )

    if method == "PROPFIND":
        await request.body()
        node = await resolve(path)
        if node is None:
            return _status(404)
        depth = request.headers.get("depth", "1")

        def listing() -> str:
            chunks = ['<?xml version="1.0" encoding="utf-8"?><D:multistatus xmlns:D="DAV:">']
            chunks.append(_prop_xml(service, node, prefix + path, path == "/", label))
            if depth != "0" and node["kind"] == "folder" and service._index is not None:
                for child in service._index.children(node["id"], "name"):
                    chunks.append(_prop_xml(service, child, prefix + posixpath.join(path, child["name"]), False, label))
            chunks.append("</D:multistatus>")
            return "".join(chunks)
        return Response(
            content=await asyncio.to_thread(listing),
            status_code=207,
            headers=_dav_headers(),
            media_type="application/xml; charset=utf-8",
        )

    if method == "PROPPATCH":
        body = (await request.body()).decode("utf-8", errors="ignore")
        node = await resolve(path)
        if node is None:
            return _status(404)
        names = [m.group(1) for m in _PROP_NAME_RE.finditer(body) if m.group(1) not in _SKIP_PROPS]
        props = "".join(f'<Z:{n} xmlns:Z="urn:schemas-microsoft-com:"/>' for n in dict.fromkeys(names))
        xml = (
            '<?xml version="1.0" encoding="utf-8"?><D:multistatus xmlns:D="DAV:">'
            f"<D:response><D:href>{escape(_href(prefix + path, node['kind'] == 'folder'))}</D:href>"
            f"<D:propstat><D:prop>{props}</D:prop>"
            "<D:status>HTTP/1.1 200 OK</D:status></D:propstat></D:response></D:multistatus>"
        )
        return Response(content=xml, status_code=207, headers=_dav_headers(), media_type="application/xml; charset=utf-8")

    if method in ("GET", "HEAD"):
        node = await resolve(path)
        if node is None:
            return _status(404)
        if node["kind"] == "folder":
            return Response(status_code=200, headers=_dav_headers(), media_type="text/plain")
        opened = await service.open_file(node["id"])
        size = int(opened["size"])
        headers = _dav_headers({
            "Accept-Ranges": "bytes",
            "Cache-Control": "private, no-store",
            "ETag": _etag(opened),
            "Last-Modified": _http_date(opened.get("modified_at")),
        })
        media_type = opened.get("mime") or "application/octet-stream"
        try:
            wanted = _parse_range(request.headers.get("range"), size)
        except DriveError:
            headers["Content-Range"] = f"bytes */{size}"
            return Response(status_code=416, headers=headers)
        start, length = wanted or (0, size)
        headers["Content-Length"] = str(length)
        if wanted:
            headers["Content-Range"] = f"bytes {start}-{start + length - 1}/{size}"
        status = 206 if wanted else 200
        if method == "HEAD" or length == 0:
            return Response(status_code=status, headers=headers, media_type=media_type)
        stream = service.content(opened, start, length)
        first = await stream.__anext__()

        async def body():
            try:
                yield first
                async for chunk in stream:
                    yield chunk
            finally:
                await stream.aclose()

        return StreamingResponse(body(), status_code=status, headers=headers, media_type=media_type)

    if method == "PUT":
        if path == "/":
            return _status(405)
        parent_path, name = _split_parent_name(path)
        parent = await resolve(parent_path)
        if parent is None or parent["kind"] != "folder":
            return _status(409)
        existed = await resolve(path) is not None
        length_header = request.headers.get("content-length")
        if length_header and length_header.isdigit():
            await service.upload(request.stream(), parent["id"], name, int(length_header), "replace")
        else:
            # Unknown length (chunked, as rclone sends): Telegram needs the size first, so keep it on disk meanwhile
            spool, size = await _spooled(request)
            await service.upload(_read_spool(spool), parent["id"], name, size, "replace")
        return _status(204 if existed else 201)

    if method == "MKCOL":
        if path == "/":
            return _status(405)
        parent_path, name = _split_parent_name(path)
        parent = await resolve(parent_path)
        if parent is None or parent["kind"] != "folder":
            return _status(409)
        if await resolve(path) is not None:
            return _status(405)  # already there
        await service.create_folder(parent["id"], name, exist_ok=False)
        return _status(201)

    if method == "DELETE":
        if path == "/":
            return _status(403)
        node = await resolve(path)
        if node is None:
            return _status(404)
        await service.delete([node["id"]])
        return _status(204)

    if method in ("MOVE", "COPY"):
        if path == "/":
            return _status(403)
        src = await resolve(path)
        if src is None:
            return _status(404)
        dest_header = request.headers.get("destination") or ""
        if not dest_header:
            return _status(400)
        dest_path = _inside(unquote(urlsplit(dest_header).path), prefix)
        if dest_path is None or dest_path == "/":
            return _status(403)
        if dest_path == path:
            return _status(403)  # source and target are the same
        dest_parent_path, dest_name = _split_parent_name(dest_path)
        dest_parent = await resolve(dest_parent_path)
        if dest_parent is None or dest_parent["kind"] != "folder":
            return _status(409)
        overwrite = request.headers.get("overwrite", "T").strip().upper() != "F"
        # Exactly the named target: never a file that only has the source's name
        _, replaced = await service.place(src["id"], dest_parent["id"], dest_name, overwrite, method == "COPY")
        return _status(204 if replaced else 201)

    if method == "LOCK":
        await request.body()
        lock_token = f"opaquelocktoken:{secrets.token_hex(16)}"
        xml = (
            '<?xml version="1.0" encoding="utf-8"?><D:prop xmlns:D="DAV:"><D:lockdiscovery><D:activelock>'
            "<D:locktype><D:write/></D:locktype><D:lockscope><D:exclusive/></D:lockscope>"
            "<D:depth>0</D:depth><D:timeout>Second-3600</D:timeout>"
            f"<D:locktoken><D:href>{lock_token}</D:href></D:locktoken>"
            "</D:activelock></D:lockdiscovery></D:prop>"
        )
        return Response(
            content=xml,
            status_code=200,
            headers=_dav_headers({"Lock-Token": f"<{lock_token}>"}),
            media_type="application/xml; charset=utf-8",
        )

    if method == "UNLOCK":
        return _status(204)

    return _status(405)
