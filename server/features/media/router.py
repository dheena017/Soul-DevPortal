"""Serves /api/media/*: the media library, its player, and downloads from Telegram chats."""

from __future__ import annotations

import sqlite3
from typing import Annotated, Literal, Optional

from fastapi import APIRouter, Path as PathParam, Query, Request
from fastapi.responses import FileResponse, JSONResponse, Response, StreamingResponse
from fastapi.routing import APIRoute
from pydantic import BaseModel, Field

from features.drive.index_store import DriveError
from features.drive.router import drive_service, parse_range
from features.drive.service import base_mime, preview_kind
from features.media.library import Library, MediaError
from features.media.telegram import MAX_WORKERS, TelegramDownloads
from shared.paths import DATA_DIR, PROJECTS_ROOT

_TELEVAULT = PROJECTS_ROOT / "televault"
library = Library(DATA_DIR, [_TELEVAULT / "telegram temple pics"], _TELEVAULT / "downloads" if _TELEVAULT.is_dir() else DATA_DIR / "media")
downloads = TelegramDownloads(library, drive_service.telegram, DATA_DIR / "telegram_downloads.json")


class _Route(APIRoute):
    def get_route_handler(self):
        handler = super().get_route_handler()

        async def handle(request: Request) -> Response:
            try:
                return await handler(request)
            except MediaError as error:
                return JSONResponse({"detail": error.message}, status_code=error.status)
            except DriveError as error:
                return JSONResponse({"detail": error.message, "code": error.code}, status_code=error.status)
            except PermissionError:
                return JSONResponse({"detail": "This file is locked by another program, or Windows does not let the portal read it."}, status_code=403)
            except FileNotFoundError:
                return JSONResponse({"detail": "This file is no longer there."}, status_code=404)
            except OSError as error:
                return JSONResponse({"detail": f"The disk had a problem ({error.strerror or type(error).__name__})."}, status_code=503)
            except sqlite3.Error:
                return JSONResponse({"detail": "The library's own notes could not be read or saved. Try again."}, status_code=503)
        return handle


router = APIRouter(prefix="/media", tags=["Media Vault"], route_class=_Route)


class FolderBody(BaseModel):
    path: str = Field(min_length=1, max_length=1000)


class StateBody(BaseModel):
    position: Optional[float] = Field(default=None, ge=0, le=10_000_000)
    duration: Optional[float] = Field(default=None, ge=0, le=10_000_000)
    favorite: Optional[bool] = None


class OpenBody(BaseModel):
    where: Literal["player", "folder"] = "player"


class TelegramFile(BaseModel):
    id: int = Field(gt=0)
    name: str = Field(max_length=500)
    size: int = Field(gt=0)


class TelegramBody(BaseModel):
    chat_id: str = Field(max_length=40)
    chat_title: str = Field(max_length=300)
    files: list[TelegramFile] = Field(min_length=1, max_length=500)


ChatId = Annotated[str, PathParam(pattern=r"^-?\d{1,20}$")]
MessageId = Annotated[int, PathParam(gt=0, lt=2**31)]


class ChatFilters(BaseModel):
    kind: Literal["all", "media", "photo", "video", "file", "music", "voice", "gif", "link"] = "all"
    q: str = Field(default="", max_length=200)
    after: str = Field(default="", pattern=r"^(\d{4}-\d\d-\d\d)?$")
    until: str = Field(default="", pattern=r"^(\d{4}-\d\d-\d\d)?$")
    min_mb: int = Field(default=0, ge=0, le=4096)


class QueueBody(BaseModel):
    action: Literal["pause", "resume", "cancel", "remove"]
    job_id: Optional[int] = None


class WorkersBody(BaseModel):
    count: int = Field(ge=1, le=MAX_WORKERS)


@router.get("/items")
def get_items(q: str = Query("", max_length=200), kind: str = "", collection: str = "", only: str = "", sort: str = "new",
              limit: int = Query(60, ge=1, le=200), offset: int = Query(0, ge=0), refresh: bool = False):
    return library.list(q, kind, collection, only, sort, limit, offset, refresh)


@router.post("/folders")
def post_folder(body: FolderBody):
    library.add_folder(body.path)
    return {"folders": library.folders()}


@router.post("/folders/remove")
def remove_folder(body: FolderBody):
    """Stops showing a folder. Its files are not deleted."""
    library.remove_folder(body.path)
    return {"folders": library.folders()}


@router.get("/items/{item_id}/file")
def get_file(item_id: str):
    path, kind = library.stream(item_id)
    return FileResponse(path, media_type=kind, headers={"X-Content-Type-Options": "nosniff"})


@router.get("/items/{item_id}/thumb")
def get_thumb(item_id: str):
    return FileResponse(library.thumbnail(item_id), media_type="image/jpeg", headers={"Cache-Control": "private, max-age=86400"})


@router.get("/items/{item_id}/text")
def get_text(item_id: str):
    return library.text(item_id)


@router.post("/items/{item_id}/prepare")
def post_prepare(item_id: str, again: bool = False):
    return library.prepare(item_id, again)


@router.post("/items/{item_id}/prepare/stop")
def post_stop_preparing(item_id: str):
    library.stop_preparing(item_id)
    return {"stopped": True}


@router.get("/items/{item_id}/subtitles")
def get_subtitles(item_id: str):
    return {"items": library.subtitles(item_id)}


@router.get("/items/{item_id}/subtitles/{number}")
def get_subtitle(item_id: str, number: int):
    return Response(library.subtitle(item_id, number), media_type="text/vtt", headers={"X-Content-Type-Options": "nosniff"})


@router.put("/items/{item_id}/state")
def put_state(item_id: str, body: StateBody):
    library.save_state(item_id, body.position, body.duration, body.favorite)
    return {"saved": True}


@router.post("/items/{item_id}/open")
def post_open(item_id: str, body: OpenBody):
    return {"message": library.open_outside(item_id, body.where)}


# Telegram, through the account signed in on the Drive page

@router.get("/telegram/chats")
async def get_chats(q: str = Query("", max_length=200)):
    return {"items": await downloads.chats(q)}


@router.get("/telegram/chats/{chat_id}/messages")
async def get_messages(chat_id: ChatId, filters: Annotated[ChatFilters, Query()], before: int = Query(0, ge=0, lt=2**31)):
    return await downloads.messages(chat_id, filters.model_dump(), before)


@router.post("/telegram/chats/{chat_id}/download")
async def post_download_all(chat_id: ChatId, filters: ChatFilters):
    """Queues every file of a chat that matches."""
    return {**await downloads.add_all(chat_id, filters.model_dump()), **downloads.queue()}


@router.get("/telegram/chats/{chat_id}/photo")
async def get_chat_photo(chat_id: ChatId):
    return Response(await downloads.picture(chat_id), media_type="image/jpeg", headers={"Cache-Control": "private, max-age=86400"})


@router.get("/telegram/chats/{chat_id}/files/{msg_id}/thumb")
async def get_chat_thumb(chat_id: ChatId, msg_id: MessageId):
    return Response(await downloads.picture(chat_id, msg_id), media_type="image/jpeg", headers={"Cache-Control": "private, max-age=86400"})


@router.get("/telegram/chats/{chat_id}/files/{msg_id}/saved")
async def get_saved(chat_id: ChatId, msg_id: MessageId):
    return await downloads.saved(chat_id, msg_id)


@router.get("/telegram/chats/{chat_id}/files/{msg_id}/content")
async def get_chat_content(request: Request, chat_id: ChatId, msg_id: MessageId):
    """Shows a picture, video or song straight from Telegram, without saving it."""
    file = await downloads.open(chat_id, msg_id)
    if preview_kind(file["mime"]) not in ("image", "video", "audio"):
        raise MediaError("This type of file can only be downloaded.", 415)
    size = file["size"]
    wanted = parse_range(request.headers.get("range"), size)
    start, length = wanted or (0, size)
    headers = {"Accept-Ranges": "bytes", "Content-Length": str(length), "Cache-Control": "private, no-cache",
               "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "default-src 'none'; sandbox"}
    if wanted:
        headers["Content-Range"] = f"bytes {start}-{start + length - 1}/{size}"
    chunks = downloads.stream(chat_id, msg_id, start, length)
    first = await anext(chunks, b"")  # problems show up here, while an error status is still possible
    if not first:
        raise MediaError("Telegram sent nothing for this file. Try again.", 502)

    async def body():
        try:
            yield first
            async for chunk in chunks:
                yield chunk
        finally:
            await chunks.aclose()
    return StreamingResponse(body(), status_code=206 if wanted else 200, headers=headers, media_type=base_mime(file["mime"]))


@router.get("/telegram/downloads")
async def get_downloads():
    return downloads.queue()


@router.post("/telegram/downloads")
async def post_downloads(body: TelegramBody):
    added = await downloads.add(body.chat_id, body.chat_title, [f.model_dump() for f in body.files])
    return {"added": added, **downloads.queue()}


@router.post("/telegram/downloads/change")
async def change_downloads(body: QueueBody):
    downloads.change(body.action, body.job_id)
    return downloads.queue()


@router.put("/telegram/downloads/workers")
async def put_workers(body: WorkersBody):
    downloads.set_workers(body.count)
    return downloads.queue()
