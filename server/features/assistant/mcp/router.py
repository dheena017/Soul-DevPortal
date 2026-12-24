"""FastAPI router exposing the Soul Assistant MCP server and tool catalog."""

from __future__ import annotations

import asyncio
from typing import Any, Dict

from fastapi import APIRouter, Request, Response
from pydantic import BaseModel, Field

from .server import call_tool, handle_jsonrpc, server_status
from .tools import TOOLS

router = APIRouter(prefix="/mcp", tags=["Assistant MCP"])


class ToolCallPayload(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    arguments: Dict[str, Any] = Field(default_factory=dict)


@router.get("/status")
async def get_mcp_status():
    return await asyncio.to_thread(server_status)


@router.get("/tools")
async def list_mcp_tools():
    return {
        "tools": [
            {
                "name": t.name,
                "category": t.category,
                "description": t.description,
                "requires_control": t.requires_control,
                "input_schema": t.input_schema,
            }
            for t in TOOLS
        ]
    }


@router.post("/call")
async def call_mcp_tool(body: ToolCallPayload):
    return await asyncio.to_thread(call_tool, body.name, body.arguments)


@router.post("")
async def mcp_jsonrpc(request: Request):
    try:
        payload = await request.json()
    except (ValueError, UnicodeDecodeError):
        return {"jsonrpc": "2.0", "id": None, "error": {"code": -32700, "message": "Parse error"}}
    reply = await asyncio.to_thread(handle_jsonrpc, payload)
    if reply is None:
        return Response(status_code=202)
    return reply
