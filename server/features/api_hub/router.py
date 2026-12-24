"""Serves /api/api-hub/*: the catalog of free APIs, with a request runner."""

from __future__ import annotations

import sqlite3
from typing import Optional

from fastapi import APIRouter, Query, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse, Response
from fastapi.routing import APIRoute
from pydantic import BaseModel, Field

from features.api_hub.service import ApiHub, ApiHubError
from shared.paths import DATA_DIR

hub = ApiHub(DATA_DIR / "api_hub.db")


class _Route(APIRoute):
    def get_route_handler(self):
        handler = super().get_route_handler()

        async def handle(request: Request) -> Response:
            try:
                return await handler(request)
            except ApiHubError as error:
                return JSONResponse({"detail": error.message}, status_code=error.status)
            except RequestValidationError as error:
                # The usual answer repeats what was typed, which may be a key or a broken character
                fields = sorted({str(e["loc"][1]) for e in error.errors() if len(e["loc"]) > 1})
                return JSONResponse({"detail": f"Please check: {', '.join(fields) or 'the request'}."}, status_code=422)
            except sqlite3.Error:
                return JSONResponse({"detail": "Your favourites and test results could not be read or saved."}, status_code=503)
        return handle


router = APIRouter(prefix="/api-hub", tags=["Free API Hub"], route_class=_Route)


class RunBody(BaseModel):
    method: str = Field(default="GET", max_length=10)
    url: str = Field(min_length=1, max_length=8000)
    params: dict[str, str] = Field(default_factory=dict, max_length=60)
    headers: dict[str, str] = Field(default_factory=dict, max_length=40)
    body: Optional[str] = Field(default=None, max_length=500_000)


class FavoriteBody(BaseModel):
    on: bool


@router.get("/apis")
def get_apis(q: str = Query("", max_length=200), category: str = "", auth: str = "", only: str = "",
             limit: int = Query(40, ge=1, le=1000), offset: int = Query(0, ge=0)):
    return hub.list(q, category, auth, only, limit, offset)


@router.get("/apis/{slug}")
def get_api(slug: str):
    return hub.detail(slug)


@router.put("/apis/{slug}/favorite")
def put_favorite(slug: str, body: FavoriteBody):
    hub.favorite(slug, body.on)
    return {"favorite": body.on}


@router.post("/apis/{slug}/check")
def post_check(slug: str):
    return hub.check(slug)


@router.post("/apis/{slug}/run")
def post_run(slug: str, body: RunBody):
    return hub.run(slug, body.method.upper(), body.url, body.params, body.headers, body.body)
