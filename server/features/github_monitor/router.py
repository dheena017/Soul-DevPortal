"""Serves /api/github/*: find, report on, watch and download GitHub projects."""

from __future__ import annotations

import sqlite3
from typing import Literal

from fastapi import APIRouter, HTTPException, Query, Request
from fastapi.responses import JSONResponse, Response
from fastapi.routing import APIRoute
from pydantic import BaseModel, Field

from features.github_monitor.client import GitHubError
from features.github_monitor.instructions import clean_full_name, project_addresses
from features.github_monitor.service import BATCH, github_monitor as monitor


class _Route(APIRoute):
    def get_route_handler(self):
        handler = super().get_route_handler()

        async def handle(request: Request) -> Response:
            try:
                return await handler(request)
            except GitHubError as error:
                return JSONResponse({"detail": error.message}, status_code=error.status)
            except sqlite3.Error:
                return JSONResponse({"detail": "The saved GitHub data is busy. Try again in a moment."}, status_code=503)
        return handle


DAY = r"^(\d{4}-\d{2}-\d{2})?$"

router = APIRouter(prefix="/github", tags=["GitHub Monitor"], route_class=_Route)


class SearchBody(BaseModel):
    instruction: str = Field(min_length=1, max_length=4000)
    use_ai: bool = False
    page: int = Field(default=1, ge=1, le=33)


class InstructionBody(BaseModel):
    text: str = Field(min_length=1, max_length=300)


class NamesBody(BaseModel):
    names: list[str] = Field(min_length=1, max_length=BATCH)
    look_up: bool = True


class RepoBody(BaseModel):
    full_name: str = Field(max_length=200)


class WatchBody(RepoBody):
    on: bool = True


class TopicBody(BaseModel):
    topic: str = Field(pattern=r"^[a-z0-9][a-z0-9-]{0,49}$")
    on: bool = True


def _name(value: str) -> str:
    name = clean_full_name(value)
    if not name:
        raise HTTPException(status_code=400, detail="Use a name like owner/project.")
    return name


def _text(value: str) -> str:
    if not value.strip():
        raise HTTPException(status_code=400, detail="Type what to look for.")
    return value.strip()


@router.get("/status")
def get_status():
    return monitor.status()


@router.get("/limits")
def get_limits():
    """How many GitHub requests are left this hour. Asking GitHub this is free."""
    return monitor.limits()


@router.post("/search")
def post_search(body: SearchBody):
    """Finds projects from a plain-words instruction, a project name or a GitHub address."""
    text = _text(body.instruction)
    if len(text) > 300 and len(project_addresses(text)) < 2:
        raise HTTPException(status_code=400, detail="Use at most 300 letters, or paste GitHub addresses.")
    return monitor.search(text, body.use_ai, body.page)


@router.get("/collection")
def get_collection(q: str = Query("", max_length=200), language: str = Query("", max_length=300), sort: str = "score",
                   limit: int = Query(30, ge=1, le=100), offset: int = Query(0, ge=0), topic: str = Query("", max_length=300),
                   min_stars: int = Query(0, ge=0), min_forks: int = Query(0, ge=0), created_after: str = Query("", pattern=DAY),
                   updated_after: str = Query("", pattern=DAY), licensed: bool = False, active: bool = False):
    """Every project seen so far, from the portal's own database."""
    return monitor.collection(q, language, sort, limit, offset, topic, min_stars=min_stars, min_forks=min_forks,
                              created_after=created_after, updated_after=updated_after, licensed=licensed, active=active)


@router.get("/dashboard")
def get_dashboard():
    """Totals, the best projects and the languages of the catalogue."""
    return monitor.dashboard()


@router.get("/peek/{owner}/{name}")
def get_peek(owner: str, name: str):
    """The newest commits and their authors. Does not count towards GitHub's hourly limit."""
    return monitor.peek(_name(f"{owner}/{name}"))


@router.get("/readme/{owner}/{name}")
def get_readme(owner: str, name: str):
    return monitor.readme(_name(f"{owner}/{name}"))


@router.get("/people")
def get_people(q: str = Query("", max_length=100), kind: Literal["all", "humans", "bots"] = "all", limit: int = Query(60, ge=1, le=200)):
    """Who made the most of the newest commits in the projects looked at so far."""
    return monitor.store.top_people(q.strip(), kind, limit)


@router.post("/people/read")
def post_people():
    return monitor.read_people()


@router.post("/topics")
def post_topic(body: TopicBody):
    if not monitor.store.pin_topic(body.topic, body.on):
        raise HTTPException(status_code=409, detail="Eight topics are pinned already. Remove one first.")
    return {"topics": monitor.store.topics()}


@router.post("/refresh")
def post_refresh(body: NamesBody):
    """Reads saved projects from GitHub again, so the catalogue shows today's facts."""
    return monitor.refresh([_name(n) for n in body.names], body.look_up)


@router.get("/report/{owner}/{name}")
def get_report(owner: str, name: str, refresh: bool = False):
    return monitor.report(_name(f"{owner}/{name}"), refresh)


@router.post("/summary")
def post_summary(body: RepoBody):
    """A short text written by the AI model on this computer."""
    return monitor.summary(_name(body.full_name))


@router.get("/monitor")
def get_monitor():
    return monitor.monitor()


@router.post("/monitor/check")
def post_check():
    return monitor.check()


@router.post("/monitor/instructions")
def post_instruction(body: InstructionBody):
    monitor.add_instruction(_text(body.text))
    return monitor.monitor()


@router.delete("/monitor/instructions/{item_id}")
def delete_instruction(item_id: int):
    if not monitor.store.remove_instruction(item_id):
        raise HTTPException(status_code=404, detail="This instruction is already gone.")
    return monitor.monitor()


@router.post("/watch")
def post_watch(body: WatchBody):
    monitor.store.watch(_name(body.full_name), body.on)
    return monitor.monitor()


@router.get("/downloads")
def get_downloads():
    return {"items": monitor.downloads.jobs()}


@router.post("/downloads")
def post_download(body: RepoBody):
    """Copies the newest code into the reference folder. Nothing in it is run."""
    return monitor.downloads.start(_name(body.full_name))


@router.post("/downloads/cancel")
def post_cancel(body: RepoBody):
    monitor.downloads.cancel(_name(body.full_name))
    return {"items": monitor.downloads.jobs()}
