"""
Drive Router.
Serves /api/drive/*: the user's own Telegram account as cloud storage.
"""

from __future__ import annotations

import asyncio
import logging
import re
import zipfile
from datetime import datetime
from typing import Literal, Optional
from urllib.parse import quote

from fastapi import APIRouter, HTTPException, Query, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse, Response, StreamingResponse
from fastapi.routing import APIRoute
from starlette.requests import ClientDisconnect

from features.drive import models
from features.drive.index_store import DriveError
from features.drive.mount import DriveMounter
from features.drive.service import DriveService, base_mime, preview_kind
from shared.paths import DATA_DIR

log = logging.getLogger("drive")


def _error(message: str, status: int, code: str) -> JSONResponse:
    return JSONResponse({"detail": message, "code": code}, status_code=status)


def parse_range(header: Optional[str], size: int) -> Optional[tuple[int, int]]:
    """(start, length) for one valid byte range, None for "send everything"; raises 416 outside the file."""
    match = re.fullmatch(r"\s*bytes\s*=\s*(\d*)\s*-\s*(\d*)\s*", header or "", re.IGNORECASE | re.ASCII)
    if not match or not any(match.groups()) or max(map(len, match.groups())) > 18:
        return None
    first, last = match.groups()
    if first:
        if last and int(last) < int(first):
            return None
        start, end = int(first), min(int(last) if last else size - 1, size - 1)
    else:
        start, end = max(0, size - int(last)), size - 1
    if start > end:
        raise DriveError("This range is outside the file.", 416, "bad_range")
    return start, end - start + 1


def _attachment(name: str, inline: bool = False) -> str:
    plain = re.sub(r'[^ -~]|["\\%]', "_", name)
    return f"{'inline' if inline else 'attachment'}; filename=\"{plain}\"; filename*=UTF-8''{quote(name, safe='')}"


class _ZipSink:
    """Collects what zipfile writes, so it can be sent piece by piece. It cannot seek, so sizes follow each file."""

    def __init__(self):
        self._chunks: list[bytes] = []
        self._at = 0

    def write(self, data) -> int:
        self._chunks.append(bytes(data))
        self._at += len(data)
        return len(data)

    def tell(self) -> int:
        return self._at

    def flush(self) -> None:
        pass

    def take(self) -> bytes:
        data, self._chunks = b"".join(self._chunks), []
        return data


def _zip_time(stamp: Optional[str]) -> tuple:
    try:
        moment = datetime.fromisoformat(stamp or "")
    except ValueError:
        return (1980, 1, 1, 0, 0, 0)
    return max((moment.year, moment.month, moment.day, moment.hour, moment.minute, moment.second), (1980, 1, 1, 0, 0, 0))


def build_router(service: DriveService, mounter: Optional[DriveMounter] = None) -> APIRouter:
    drive_mounter = mounter or DriveMounter(service, DATA_DIR / "drive" / "rclone-cache")
    class DriveRoute(APIRoute):
        """Answers every problem as {"detail", "code"}; bad input is never echoed, it may hold a secret."""

        def get_route_handler(self):
            handler = super().get_route_handler()

            async def handle(request: Request) -> Response:
                try:
                    return await handler(request)
                except DriveError as error:
                    if error.code == "signed_out":
                        await service.session_lost(error)
                    return _error(error.message, error.status, error.code)
                except RequestValidationError as error:
                    fields = sorted({str(item["loc"][-1]) for item in error.errors() if item.get("loc")})
                    return _error(f"Please check: {', '.join(fields)}.", 422, "bad_request")
                except HTTPException:
                    raise  # an answer chosen on purpose, e.g. by the access guard
                except Exception as error:
                    # Details may hold paths or secrets: only the kind goes to the log
                    log.error("Drive request failed: %s", type(error).__name__)
                    return _error("Something went wrong on this computer. Try again; if it keeps happening, "
                                  "check the free disk space.", 500, "internal")
            return handle

    router = APIRouter(prefix="/drive", tags=["Drive"], route_class=DriveRoute)

    @router.get("/status")
    async def get_status():
        return await service.status()

    # Key and sign-in

    @router.put("/credentials")
    async def put_credentials(body: models.Credentials):
        return await service.set_credentials(body.api_id, body.api_hash)

    @router.delete("/credentials")
    async def delete_credentials(force: bool = False):
        return await service.remove_credentials(force)

    @router.post("/login/phone")
    async def login_phone(body: models.Phone):
        return await service.login_phone(body.phone)

    @router.post("/login/code")
    async def login_code(body: models.Code):
        return await service.login_code(body.code)

    @router.post("/login/password")
    async def login_password(body: models.Password):
        return await service.login_password(body.password)

    @router.post("/login/cancel")
    async def login_cancel():
        return await service.login_cancel()

    @router.post("/login/qr")
    async def login_qr():
        return await service.login_qr()

    @router.get("/login/qr")
    async def get_login_qr():
        return await service.qr_state()

    @router.post("/logout")
    async def logout(body: Optional[models.Force] = None):
        return await service.logout(bool(body and body.force))

    # Drive channel

    @router.get("/channels")
    async def get_channels():
        return {"items": await service.list_channels()}

    @router.post("/channels")
    async def create_channel(body: models.ChannelTitle):
        return await service.create_channel(body.title, body.force)

    @router.post("/channels/select")
    async def select_channel(body: models.ChannelChoice):
        return await service.select_channel(body.id, body.password, body.force)

    @router.post("/channels/leave")
    async def leave_channel(body: Optional[models.Force] = None):
        return await service.leave_channel(bool(body and body.force))

    # Files and folders

    @router.get("/nodes")
    async def get_nodes(parent_id: str = "root", sort: Literal["name", "size", "modified"] = "name"):
        return await service.list_nodes(parent_id, sort)

    @router.get("/search")
    async def search(q: str = ""):
        return {"items": await service.search(q)}

    @router.post("/folders")
    async def create_folder(body: models.NewFolder):
        return await service.create_folder(body.parent_id, body.name, body.exist_ok)

    @router.patch("/nodes/{node_id}")
    async def rename(node_id: str, body: models.NewName):
        return await service.rename(node_id, body.name)

    @router.post("/move")
    async def move(body: models.Placement):
        return {"items": await service.move(body.ids, body.parent_id, body.on_conflict)}

    @router.post("/copy")
    async def copy(body: models.Placement):
        return {"items": await service.copy(body.ids, body.parent_id, body.on_conflict)}

    @router.post("/delete")
    async def delete(body: models.Selection):
        return {"deleted": await service.delete(body.ids)}

    @router.put("/upload")
    async def upload(request: Request, name: str, size: int = Query(ge=0), parent_id: str = "root",
                     on_conflict: models.OnConflict = "error"):
        source = request.stream()
        try:
            stated = request.headers.get("content-length", "")
            if stated.isdigit() and int(stated) != size:
                raise DriveError("The file size does not match what is being sent.", 400, "size_mismatch")
            return await service.upload(source, parent_id, name, size, on_conflict)
        except ClientDisconnect:
            raise DriveError("The upload was cancelled.", 400, "cancelled") from None
        except DriveError:
            # Browsers only show the answer once they have sent everything, so read the rest and drop it
            try:
                async for _ in source:
                    pass
            except Exception:
                pass
            raise

    @router.api_route("/files/{node_id}/content", methods=["GET", "HEAD"])
    async def content(request: Request, node_id: str, download: bool = False):
        node = await service.open_file(node_id)
        size, kind = node["size"], preview_kind(node["mime"])
        inline = kind is not None and not download
        media_type = "application/octet-stream"
        if kind:
            media_type = "text/plain; charset=utf-8" if kind == "text" else base_mime(node["mime"])
        etag = f'"{node["id"]}"'  # a file's bytes never change; a new upload gets a new id
        headers = {
            "Accept-Ranges": "bytes",
            "Cache-Control": "private, no-store" if node["iv"] else "private, no-cache",
            "X-Content-Type-Options": "nosniff",
            "Content-Disposition": _attachment(node["name"], inline),
            "ETag": etag,
        }
        if kind != "pdf":  # browsers cannot show a sandboxed PDF
            headers["Content-Security-Policy"] = "default-src 'none'; media-src 'self'; img-src 'self'; sandbox"
        if etag in [tag.strip() for tag in request.headers.get("if-none-match", "").split(",")]:
            return Response(status_code=304, headers={"ETag": etag, "Cache-Control": headers["Cache-Control"]})
        ranged = request.headers.get("range")
        if request.headers.get("if-range", etag).strip() != etag:
            ranged = None  # the browser's partial copy is of another file: send everything
        try:
            wanted = parse_range(ranged, size)
        except DriveError as error:
            answer = _error(error.message, error.status, error.code)
            answer.headers["Content-Range"] = f"bytes */{size}"
            return answer
        start, length = wanted or (0, size)
        headers["Content-Length"] = str(length)
        if wanted:
            headers["Content-Range"] = f"bytes {start}-{start + length - 1}/{size}"
        status = 206 if wanted else 200
        if request.method == "HEAD" or not length:
            return Response(status_code=status, headers=headers, media_type=media_type)

        chunks = service.content(node, start, length)
        first = await chunks.__anext__()  # problems show up here, while an error status is still possible

        async def body():
            try:
                yield first
                async for chunk in chunks:
                    yield chunk
            finally:
                await chunks.aclose()
        return StreamingResponse(body(), status_code=status, headers=headers, media_type=media_type)

    @router.api_route("/zip", methods=["GET", "HEAD"])
    async def zip_download(request: Request, ids: list[str] = Query(default=[])):
        """Folders and files as one zip file, sent while it is being made."""
        if not 1 <= len(ids) <= 500:
            raise DriveError("Choose between 1 and 500 items.", 422, "bad_request")
        name, entries = await service.zip_entries(ids)
        headers = {"Content-Disposition": _attachment(name + ".zip"), "Cache-Control": "private, no-store",
                   "X-Content-Type-Options": "nosniff"}
        if request.method == "HEAD":
            return Response(headers=headers, media_type="application/zip")

        async def body():
            sink, missing = _ZipSink(), []
            packed = zipfile.ZipFile(sink, "w", zipfile.ZIP_STORED)
            for path, node in entries:
                info = zipfile.ZipInfo(path, _zip_time(node["modified_at"]))
                if node["kind"] == "folder" or not node["size"]:
                    packed.writestr(info, b"")
                    yield sink.take()
                    continue
                chunks = service.content(node, 0, node["size"])
                try:
                    try:
                        first = await chunks.__anext__()
                    except DriveError as error:
                        if error.code != "gone":
                            raise
                        missing.append(path)  # one lost file must not spoil the rest
                        continue
                    with packed.open(info, "w", force_zip64=True) as out:
                        out.write(first)
                        yield sink.take()
                        async for chunk in chunks:
                            out.write(chunk)
                            yield sink.take()
                finally:
                    await chunks.aclose()
            if missing:
                note = "These files are no longer in Telegram:\r\n" + "\r\n".join(missing) + "\r\n"
                packed.writestr("Missing files.txt", note.encode("utf-8"))
            packed.close()
            yield sink.take()
        return StreamingResponse(body(), headers=headers, media_type="application/zip")

    # Settings, encryption, backup

    @router.put("/settings")
    async def put_settings(body: models.Settings):
        return await service.update_settings(
            part_size_mb=body.part_size_mb,
            sync_schedule=body.sync_schedule,
            preview_cache_mb=body.preview_cache_mb,
            cache_dir=body.cache_dir,
        )

    @router.get("/logs")
    async def get_logs(lines: int = Query(default=80, ge=1, le=500)):
        return await service.read_log(lines)

    @router.post("/preview-cache/clear")
    async def clear_preview_cache():
        return await service.clear_preview_cache()

    @router.post("/folders/sync-channels")
    async def sync_folder_channels():
        return await service.sync_folder_channels()

    @router.post("/encryption/enable")
    async def encryption_enable(body: models.VaultPassword):
        return await service.encryption_enable(body.password, body.remember)

    @router.post("/encryption/unlock")
    async def encryption_unlock(body: models.VaultPassword):
        return await service.encryption_unlock(body.password, body.remember)

    @router.post("/encryption/lock")
    async def encryption_lock():
        return await service.encryption_lock()

    @router.post("/encryption/mode")
    async def encryption_mode(body: models.EncryptMode):
        return await service.encryption_mode(body.encrypt_new)

    @router.post("/encryption/password")
    async def encryption_password(body: models.NewPassword):
        return await service.encryption_password(body.current, body.new)

    @router.post("/sync")
    async def sync(body: Optional[models.SyncRequest] = None):
        return await service.sync(body.resolve if body else None, body.password if body else None)

    # Import

    @router.get("/chats")
    async def get_chats(q: str = ""):
        return {"items": await service.chats(q)}

    @router.post("/import")
    async def start_import(body: models.ImportRequest):
        return await service.start_import(body.chat_id, body.parent_id, body.limit, body.sort_categories)

    @router.post("/import/cancel")
    async def cancel_import():
        return await service.cancel_import()

    # Windows File Explorer mount (WebDAV + rclone/WinFsp or WebClient fallback)

    @router.get("/mount/status")
    async def mount_status():
        # Looking at drive letters can wait for a mounted drive, which this same server answers
        return await asyncio.to_thread(drive_mounter.status)

    @router.post("/mount")
    async def mount_drive(body: Optional[models.MountRequest] = None):
        req = body or models.MountRequest()
        return await drive_mounter.mount(
            letter=req.letter,
            label=req.label,
            cache_mode=req.cache_mode,
            cache_size_gb=req.cache_size_gb,
            cache_dir=req.cache_dir,
        )

    @router.post("/unmount")
    async def unmount_drive():
        return await drive_mounter.unmount()

    return router


drive_service = DriveService(DATA_DIR / "drive")
drive_mounter = DriveMounter(drive_service, DATA_DIR / "drive" / "rclone-cache")
router = build_router(drive_service, drive_mounter)
