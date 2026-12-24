"""Zero-dependency MCP 2025-03-26 JSON-RPC 2.0 server dispatcher and stdio runner."""

from __future__ import annotations

import json
import sys
from typing import Any, Dict, List, Optional

from features.assistant import screen_reader
from features.assistant.audio import audio_service
from features.assistant.brain import robot_brain
from features.assistant.desktop_controller import desktop_controller
from features.assistant.routines import routine_store
from features.assistant.session import assistant_session
from shared.paths import ROOT_PROJECTS_JSON
from shared.redact import redact
from .tools import TOOL_MAP, TOOLS

PROTOCOL_VERSION = "2025-03-26"
SERVER_NAME = "soul-assistant"
SERVER_VERSION = "1.0.0"

RESOURCES: List[Dict[str, str]] = [
    {"uri": "soul://status", "name": "Soul Assistant Status", "description": "Desktop control, killswitch, displays, and audio engine status.", "mimeType": "application/json"},
    {"uri": "soul://windows", "name": "Open Windows", "description": "Visible titled windows on this laptop.", "mimeType": "application/json"},
    {"uri": "soul://routines", "name": "Saved Routines", "description": "User-defined multi-step voice/text routines.", "mimeType": "application/json"},
    {"uri": "soul://brain/memory", "name": "Soul Brain Memory", "description": "Topics, learned facts, and diary entries from Soul's free time.", "mimeType": "application/json"},
    {"uri": "soul://workspace/projects", "name": "Workspace Projects", "description": "Registered Soul DevPortal projects and port allocations.", "mimeType": "application/json"},
]


def _read_resource(uri: str) -> Dict[str, Any]:
    if uri == "soul://status":
        return {"desktop": desktop_controller.status(), "control_enabled": assistant_session.control_enabled(), "audio": audio_service.status()}
    if uri == "soul://windows":
        return {"windows": screen_reader.list_windows() if screen_reader.IS_WINDOWS else []}
    if uri == "soul://routines":
        return {"routines": routine_store.list()}
    if uri == "soul://brain/memory":
        return robot_brain.state()
    if uri == "soul://workspace/projects":
        try:
            return json.loads(ROOT_PROJECTS_JSON.read_text(encoding="utf-8"))
        except Exception as exc:
            return {"projects": [], "error": str(exc)}
    raise KeyError(f"Unknown resource URI: {uri}")


def _ok(msg_id: Any, result: Any) -> Dict[str, Any]:
    return {"jsonrpc": "2.0", "id": msg_id, "result": result}


def _err(msg_id: Any, code: int, message: str) -> Dict[str, Any]:
    return {"jsonrpc": "2.0", "id": msg_id, "error": {"code": code, "message": message}}


def call_tool(name: str, arguments: Optional[Dict[str, Any]] = None) -> Dict[str, Any]:
    tool = TOOL_MAP.get(name)
    if tool is None:
        return {"content": [{"type": "text", "text": f"Unknown tool: {name}"}], "isError": True}
    try:
        output = tool.handler(arguments or {})
        if isinstance(output, dict) and "_mcp_content" in output:
            return {"content": output["_mcp_content"], "isError": False}
        text = redact(json.dumps(output, ensure_ascii=False, indent=2) if not isinstance(output, str) else output)
        return {"content": [{"type": "text", "text": text}], "isError": False}
    except Exception as exc:
        return {"content": [{"type": "text", "text": redact(str(exc))}], "isError": True}


def handle_jsonrpc(payload: Any) -> Optional[Dict[str, Any]]:
    if not isinstance(payload, dict) or payload.get("jsonrpc") != "2.0":
        return _err(payload.get("id") if isinstance(payload, dict) else None, -32600, "Invalid JSON-RPC 2.0 request")
    method = payload.get("method")
    if not isinstance(method, str) or not method:
        return _err(payload.get("id"), -32600, "Invalid Request: method must be a non-empty string")
    msg_id = payload.get("id")
    raw_params = payload.get("params")
    if raw_params is None:
        params: Dict[str, Any] = {}
    elif isinstance(raw_params, dict):
        params = raw_params
    else:
        return _err(msg_id, -32602, "Invalid params: expected an object")

    # Notifications (no id field) expect no reply
    if method == "notifications/initialized" or "id" not in payload or (msg_id is None and method.startswith("notifications/")):
        return None
    if method == "initialize":
        return _ok(
            msg_id,
            {
                "protocolVersion": PROTOCOL_VERSION,
                "capabilities": {"tools": {"listChanged": False}, "resources": {"subscribe": False}},
                "serverInfo": {"name": SERVER_NAME, "version": SERVER_VERSION},
            },
        )
    if method == "ping":
        return _ok(msg_id, {})
    if method == "tools/list":
        return _ok(
            msg_id,
            {
                "tools": [
                    {"name": t.name, "description": t.description, "inputSchema": t.input_schema}
                    for t in TOOLS
                ]
            },
        )
    if method == "tools/call":
        name = params.get("name")
        if not isinstance(name, str) or not name.strip():
            return _err(msg_id, -32602, "Tool name must be a non-empty string")
        raw_args = params.get("arguments")
        if raw_args is None:
            args: Dict[str, Any] = {}
        elif isinstance(raw_args, dict):
            args = raw_args
        else:
            return _err(msg_id, -32602, "Tool arguments must be an object")
        return _ok(msg_id, call_tool(name.strip(), args))
    if method == "resources/list":
        return _ok(msg_id, {"resources": RESOURCES})
    if method == "resources/read":
        uri = params.get("uri")
        if not isinstance(uri, str) or not uri.strip():
            return _err(msg_id, -32602, "Resource URI must be a non-empty string")
        try:
            data = _read_resource(uri.strip())
        except KeyError as exc:
            return _err(msg_id, -32002, str(exc))
        except Exception as exc:
            return _err(msg_id, -32603, redact(f"Failed to read resource: {exc}"))
        text = redact(json.dumps(data, ensure_ascii=False, indent=2))
        return _ok(msg_id, {"contents": [{"uri": uri.strip(), "mimeType": "application/json", "text": text}]})
    return _err(msg_id, -32601, f"Method not found: {method}")


def server_status() -> Dict[str, Any]:
    categories: Dict[str, int] = {}
    for t in TOOLS:
        categories[t.category] = categories.get(t.category, 0) + 1
    return {
        "enabled": True,
        "server_name": SERVER_NAME,
        "version": SERVER_VERSION,
        "protocol_version": PROTOCOL_VERSION,
        "endpoint": "/api/assistant/mcp",
        "stdio_command": "python -m features.assistant.mcp",
        "tool_count": len(TOOLS),
        "resource_count": len(RESOURCES),
        "categories": categories,
        "client_config": {
            "mcpServers": {
                "soul-assistant": {
                    "command": "python",
                    "args": ["-m", "features.assistant.mcp"],
                }
            }
        },
    }


def run_stdio() -> None:
    for line in sys.stdin:
        raw = line.strip()
        if not raw:
            continue
        try:
            payload = json.loads(raw)
        except ValueError:
            sys.stdout.write(json.dumps(_err(None, -32700, "Parse error")) + "\n")
            sys.stdout.flush()
            continue
        try:
            reply = handle_jsonrpc(payload)
        except Exception as exc:
            msg_id = payload.get("id") if isinstance(payload, dict) else None
            reply = _err(msg_id, -32603, redact(str(exc)))
        if reply is not None:
            sys.stdout.write(json.dumps(reply, ensure_ascii=False) + "\n")
            sys.stdout.flush()
