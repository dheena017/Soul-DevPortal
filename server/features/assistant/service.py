"""
Swappable AI assistant router.

The user selects which backend to use:
  - Local free model via Ollama (OpenAI-compatible http://localhost:11434/v1)
  - Cloud API key (Gemini, OpenRouter, DeepSeek, or any OpenAI-compatible URL)
  - Signed-in local CLI (Codex / Claude Code / Antigravity) - detected safely without reading tokens

All API keys are read from environment variables only (never stored in config JSON or logged).
Every prompt/reply pair written to assistant_history.json is redacted with shared.redact so it can
double as a clean, private dataset for future custom model fine-tuning.
"""

from __future__ import annotations

import http.client
import json
import os
import shutil
import socket
import subprocess
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Callable, Dict, List, Optional

from features.assistant.accounts import detect_clis
from shared.paths import DATA_DIR
from shared.redact import redact

CONFIG_FILE = DATA_DIR / "assistant_config.json"
HISTORY_FILE = DATA_DIR / "assistant_history.json"
HISTORY_LIMIT = 200
REQUEST_TIMEOUT = 60
LOCAL_TIMEOUT = 300  # the first local answer also loads the model into memory
OLLAMA_PORT = 11434
_OLLAMA_LOCK = threading.Lock()
_TRANSIENT_HTTP = {429, 502, 503, 504}

PROVIDER_DEFS: Dict[str, Dict[str, Any]] = {
    "ollama": {
        "label": "Ollama (Local & Free)",
        "kind": "local",
        "default_base_url": "http://localhost:11434/v1",
        "default_model": "qwen2.5-coder:7b",
        "key_env": "",
    },
    "openrouter": {
        "label": "OpenRouter (Free & Paid API)",
        "kind": "api",
        "default_base_url": "https://openrouter.ai/api/v1",
        "default_model": "openai/gpt-4o-mini",
        "key_env": "OPENROUTER_API_KEY",
    },
    "gemini": {
        "label": "Google Gemini API",
        "kind": "api",
        "default_base_url": "https://generativelanguage.googleapis.com/v1beta/openai",
        "default_model": "gemini-3.5-flash-lite",
        "key_env": "GEMINI_API_KEY",
    },
    "deepseek": {
        "label": "DeepSeek API",
        "kind": "api",
        "default_base_url": "https://api.deepseek.com/v1",
        "default_model": "deepseek-chat",
        "key_env": "DEEPSEEK_API_KEY",
    },
    "openai_compat": {
        "label": "Custom OpenAI-Compatible Server",
        "kind": "api",
        "default_base_url": "http://localhost:8080/v1",
        "default_model": "",
        "key_env": "OPENAI_API_KEY",
    },
    "codex": {
        "label": "Codex CLI (Installed)",
        "kind": "cli",
        "default_base_url": "",
        "default_model": "",
        "key_env": "",
    },
    "claude": {
        "label": "Claude Code CLI (Installed)",
        "kind": "cli",
        "default_base_url": "",
        "default_model": "",
        "key_env": "",
    },
    "agy": {
        "label": "Antigravity CLI (Installed)",
        "kind": "cli",
        "default_base_url": "",
        "default_model": "",
        "key_env": "",
    },
}

DEFAULT_CONFIG: Dict[str, str] = {
    "provider": "ollama",
    "model": "qwen2.5-coder:7b",
    "base_url": "http://localhost:11434/v1",
}

DEFAULT_SYSTEM_PROMPT = (
    "You are a concise personal AI computer assistant running inside Soul-DevPortal on the user's laptop. "
    "Answer directly, write clean code when asked, and never claim to have executed a risky action "
    "without the user's confirmation."
)


class AssistantError(Exception):
    def __init__(self, status: int, message: str):
        super().__init__(message)
        self.status = status
        self.message = message


def _validate_base_url(url: str) -> str:
    cleaned = url.strip().rstrip("/")
    if cleaned and not cleaned.lower().startswith(("http://", "https://")):
        raise AssistantError(400, "Server URL must start with http:// or https://.")
    return cleaned


def _http_post_json(url: str, payload: Dict[str, Any], headers: Dict[str, str], timeout: int = REQUEST_TIMEOUT) -> Dict[str, Any]:
    data = json.dumps(payload).encode("utf-8")
    last_exc: Optional[Exception] = None
    for attempt in range(2):
        req = urllib.request.Request(url, data=data, headers={"Content-Type": "application/json", **headers}, method="POST")
        try:
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                return json.loads(resp.read().decode("utf-8", errors="replace"))
        except urllib.error.HTTPError as exc:
            try:
                body = exc.read().decode("utf-8", errors="replace")[:300]
            except (OSError, http.client.HTTPException):
                body = ""
            finally:
                try:
                    exc.close()
                except Exception:
                    pass
            if exc.code in _TRANSIENT_HTTP and attempt == 0:
                time.sleep(0.6)
                last_exc = exc
                continue
            raise AssistantError(502, f"Provider returned HTTP {exc.code}: {redact(body)}") from exc
        except urllib.error.URLError as exc:
            raise AssistantError(502, f"Could not reach provider at {url}: {redact(str(exc.reason))}") from exc
        except http.client.HTTPException as exc:
            last_exc = exc
            if attempt == 0:
                time.sleep(0.6)
                continue
            raise AssistantError(502, f"Connection interrupted by provider: {redact(str(exc))}") from exc
        except (ValueError, OSError) as exc:
            raise AssistantError(502, f"Invalid response from provider: {redact(str(exc))}") from exc
    raise AssistantError(502, f"Provider request failed: {redact(str(last_exc))}")


def ensure_ollama(wait_s: float = 20.0) -> None:
    """Starts the installed Ollama in the background when it is not answering yet."""
    def up() -> bool:
        try:
            with socket.create_connection(("127.0.0.1", OLLAMA_PORT), timeout=0.5):
                return True
        except OSError:
            return False

    if up():
        return
    with _OLLAMA_LOCK:
        if up():
            return
        exe = shutil.which("ollama")
        if not exe:
            raise AssistantError(502, "Ollama is not installed. Install it, or choose another AI provider.")
        flags = getattr(subprocess, "CREATE_NO_WINDOW", 0)
        try:
            subprocess.Popen([exe, "serve"], creationflags=flags, stdin=subprocess.DEVNULL,
                             stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        except OSError as exc:
            raise AssistantError(502, f"Could not start Ollama: {redact(str(exc))}") from exc
        deadline = time.monotonic() + wait_s
        while time.monotonic() < deadline:
            if up():
                return
            time.sleep(0.3)
    raise AssistantError(502, "Ollama did not start. Open the Ollama app, then try again.")


def _read_json(path: Path, default: Any) -> Any:
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return default


def _write_json(path: Path, data: Any) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_name(f"{path.name}.{os.getpid()}.{threading.get_ident()}.tmp")
    encoded = json.dumps(data, indent=2)
    try:
        tmp.write_text(encoded, encoding="utf-8")
        last_err: Optional[OSError] = None
        for attempt in range(5):
            try:
                tmp.replace(path)
                return
            except OSError as exc:
                last_err = exc
                time.sleep(0.02 * (attempt + 1))
        if last_err is not None:
            raise last_err
    finally:
        try:
            if tmp.exists():
                tmp.unlink()
        except OSError:
            pass


def saved_local_model() -> str:
    """The local model the user chose last, also while an online AI is selected."""
    raw = _read_json(CONFIG_FILE, {})
    if not isinstance(raw, dict):
        raw = {}
    chosen = raw.get("local_model") or (raw.get("model") if raw.get("provider") == "ollama" else "")
    return str(chosen or PROVIDER_DEFS["ollama"]["default_model"])


class AssistantService:
    def __init__(
        self,
        post_json: Callable[..., Dict[str, Any]] = _http_post_json,
        cli_detector: Callable[[], List[Dict[str, str]]] = detect_clis,
    ):
        self._lock = threading.Lock()
        self._post_json = post_json
        self._cli_detector = cli_detector

    def get_config(self) -> Dict[str, str]:
        raw = _read_json(CONFIG_FILE, {})
        if not isinstance(raw, dict):
            raw = {}
        provider = str(raw.get("provider") or DEFAULT_CONFIG["provider"])
        if provider not in PROVIDER_DEFS:
            provider = "ollama"
        pdef = PROVIDER_DEFS[provider]
        return {
            "provider": provider,
            "model": str(raw.get("model") if raw.get("model") is not None else pdef["default_model"]),
            "base_url": str(raw.get("base_url") or pdef["default_base_url"]),
        }

    def set_config(self, provider: str, model: Optional[str] = None, base_url: Optional[str] = None) -> Dict[str, str]:
        if provider not in PROVIDER_DEFS:
            raise AssistantError(400, f"Unknown provider '{provider}'. Choose one of: {', '.join(PROVIDER_DEFS)}.")
        pdef = PROVIDER_DEFS[provider]
        with self._lock:
            current = self.get_config()
            if base_url is None:
                resolved_url = (current["base_url"] if provider == current["provider"] and current["base_url"] else pdef["default_base_url"]).rstrip("/")
            elif not base_url.strip():
                resolved_url = pdef["default_base_url"].rstrip("/")
            else:
                resolved_url = _validate_base_url(base_url)
            cfg = {
                "provider": provider,
                "model": pdef["default_model"] if model is None else model.strip(),
                "base_url": resolved_url,
            }
            local = cfg["model"] if provider == "ollama" and cfg["model"] else saved_local_model()
            _write_json(CONFIG_FILE, {**cfg, "local_model": local})
        return cfg

    def providers(self) -> Dict[str, Any]:
        cli_status = {c["id"]: c["status"] for c in self._cli_detector()}
        items: List[Dict[str, Any]] = []
        for pid, pdef in PROVIDER_DEFS.items():
            key_env = pdef["key_env"]
            has_key = bool(os.environ.get(key_env)) if key_env else False
            status = cli_status.get(pid) if pdef["kind"] in ("cli", "local") else ("key-set" if has_key else "no-key")
            items.append({
                "id": pid,
                "label": pdef["label"],
                "kind": pdef["kind"],
                "default_model": pdef["default_model"],
                "default_base_url": pdef["default_base_url"],
                "key_env": key_env,
                "has_key": has_key,
                "status": status or "unknown",
            })
        return {"selected": self.get_config(), "providers": items}

    def _record(self, prompt: str, reply: str, provider: str, model: str, skill: str, ms: int, ok: bool) -> None:
        entry = {
            "time": datetime.now(timezone.utc).isoformat(),
            "provider": provider,
            "model": model,
            "skill": skill,
            "ok": ok,
            "ms": ms,
            "prompt": redact(prompt)[:4000],
            "reply": redact(reply)[:8000],
        }
        with self._lock:
            entries = _read_json(HISTORY_FILE, [])
            if not isinstance(entries, list):
                entries = []
            entries.append(entry)
            try:
                _write_json(HISTORY_FILE, entries[-HISTORY_LIMIT:])
            except OSError:
                pass

    def history(self) -> List[Dict[str, Any]]:
        entries = _read_json(HISTORY_FILE, [])
        return entries if isinstance(entries, list) else []

    def ask(
        self,
        prompt: str,
        provider: Optional[str] = None,
        model: Optional[str] = None,
        **options: Any,
    ) -> Dict[str, Any]:
        """Asks the chosen AI. When an online one fails, the local one answers instead and `note` says why."""
        try:
            return {**self._ask_one(prompt, provider, model, **options), "note": ""}
        except AssistantError as exc:
            chosen = provider or self.get_config()["provider"]
            if PROVIDER_DEFS.get(chosen, {}).get("kind") != "api" or not (prompt or "").strip():
                raise
            if exc.status == 400 and "Missing API key" not in exc.message:
                raise
            if not any(c["id"] == "ollama" and c["status"] == "available" for c in self._cli_detector()):
                raise
            reason = exc.message.rstrip(".")[:200]
            from features.assistant.screen_planner import AgentError, local_model

            fallback_opts = {**options, "image_data_url": None}  # local models read text only
            fallback_opts.pop("base_url", None)  # never send Ollama fallback to a failed cloud URL
            try:
                small = local_model(saved_local_model()) if self._post_json is _http_post_json else None
                res = self._ask_one(prompt, "ollama", small, **fallback_opts)
            except (AssistantError, AgentError) as local:
                raise AssistantError(exc.status, f"{reason}. The local AI did not answer either: {local.message}") from local
            return {**res, "note": f"{PROVIDER_DEFS[chosen]['label']} failed, so the local AI answered. {reason}."}

    def test_connection(
        self,
        provider: Optional[str] = None,
        model: Optional[str] = None,
        base_url: Optional[str] = None,
    ) -> Dict[str, Any]:
        """Tests the selected provider/model directly without fallback or history logging."""
        res = self._ask_one(
            "This is a connection test. Reply with only the word OK.",
            provider=provider,
            model=model,
            skill="test",
            base_url=base_url,
            record=False,
        )
        return {
            "ok": True,
            "provider": res["provider"],
            "model": res["model"],
            "ms": res["ms"],
            "reply": res["reply"],
        }

    def _ask_one(
        self,
        prompt: str,
        provider: Optional[str] = None,
        model: Optional[str] = None,
        skill: str = "general",
        system_prompt: Optional[str] = None,
        image_data_url: Optional[str] = None,
        json_reply: bool = False,
        log_prompt: Optional[str] = None,
        base_url: Optional[str] = None,
        record: bool = True,
    ) -> Dict[str, Any]:
        """`log_prompt` replaces the prompt in the saved history, for prompts that contain screen text."""
        prompt = (prompt or "").strip()
        if not prompt:
            raise AssistantError(400, "Prompt cannot be empty.")

        cfg = self.get_config()
        chosen = provider or cfg["provider"]
        if chosen not in PROVIDER_DEFS:
            raise AssistantError(400, f"Unknown provider '{chosen}'.")
        pdef = PROVIDER_DEFS[chosen]

        if pdef["kind"] == "cli":
            raise AssistantError(
                400,
                f"{pdef['label']} is detected for status. Direct CLI execution is not enabled yet; "
                "select Ollama (local free) or an API provider (Gemini, OpenRouter, DeepSeek).",
            )

        chosen_model = (model or (cfg["model"] if chosen == cfg["provider"] else pdef["default_model"])).strip()
        if base_url and base_url.strip():
            resolved_url = _validate_base_url(base_url)
        else:
            resolved_url = (cfg["base_url"] if chosen == cfg["provider"] and cfg["base_url"] else pdef["default_base_url"]).rstrip("/")
        if not resolved_url:
            raise AssistantError(400, f"No base URL configured for '{chosen}'.")
        if not chosen_model:
            raise AssistantError(400, f"No model selected for '{chosen}'.")

        headers: Dict[str, str] = {}
        key_env = pdef["key_env"]
        if key_env:
            key = os.environ.get(key_env, "").strip()
            if not key and chosen != "openai_compat":
                raise AssistantError(400, f"Missing API key: set {key_env} in your environment or switch to Ollama (local free).")
            if key:
                headers["Authorization"] = f"Bearer {key}"

        url = f"{resolved_url}/chat/completions"
        payload = {
            "model": chosen_model,
            "messages": [
                {"role": "system", "content": system_prompt or DEFAULT_SYSTEM_PROMPT},
                {"role": "user", "content": prompt if not image_data_url else [
                    {"type": "text", "text": prompt},
                    {"type": "image_url", "image_url": {"url": image_data_url}},
                ]},
            ],
        }
        if json_reply:
            payload["response_format"] = {"type": "json_object"}
            payload["temperature"] = 0
        logged = log_prompt or prompt
        started = time.monotonic()
        try:
            if chosen == "ollama" and self._post_json is _http_post_json:
                host = (urllib.parse.urlsplit(resolved_url).hostname or "").lower()
                if host in ("localhost", "127.0.0.1", "::1"):
                    ensure_ollama()
                data = self._post_json(url, payload, headers, timeout=LOCAL_TIMEOUT)
            else:
                data = self._post_json(url, payload, headers)
            if not isinstance(data, dict):
                raise AssistantError(502, "Provider returned an unexpected response format.")
            if data.get("error"):
                err_obj = data["error"]
                err_msg = err_obj.get("message") if isinstance(err_obj, dict) else str(err_obj)
                raise AssistantError(502, f"Provider error: {redact(str(err_msg))[:300]}")
            choices = data.get("choices")
            first = choices[0] if isinstance(choices, list) and choices and isinstance(choices[0], dict) else {}
            msg = first.get("message") if isinstance(first.get("message"), dict) else {}
            content = msg.get("content")
            if isinstance(content, list):
                reply = "".join(
                    str(part.get("text", "")) for part in content if isinstance(part, dict) and part.get("type", "text") == "text"
                ).strip()
            else:
                reply = str(content or "").strip()
            if not reply:
                raise AssistantError(502, "Provider returned an empty reply.")
        except AssistantError as exc:
            ms = int((time.monotonic() - started) * 1000)
            if record:
                self._record(logged, exc.message, chosen, chosen_model, skill, ms, False)
            raise

        ms = int((time.monotonic() - started) * 1000)
        if record:
            self._record(logged, reply, chosen, chosen_model, skill, ms, True)
        return {
            "reply": reply,
            "provider": chosen,
            "model": chosen_model,
            "skill": skill,
            "ms": ms,
        }


assistant_service = AssistantService()
