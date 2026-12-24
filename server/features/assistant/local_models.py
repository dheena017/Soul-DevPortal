"""
The AI models that run on this computer through Ollama: what is installed, what can be installed,
downloads with progress, and removal. The sizes are the real download sizes in the Ollama library.
"""

from __future__ import annotations

import json
import os
import re
import shutil
import threading
import urllib.error
import urllib.request
from pathlib import Path
from typing import Any, Dict, Iterator, List, Optional

import psutil
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from features.assistant.service import OLLAMA_PORT, AssistantError, ensure_ollama, saved_local_model

GB = 1_000_000_000
NAME = re.compile(r"[A-Za-z0-9][\w.\-/]*(:[\w.\-]+)?")
MEMORY_FACTOR = 1.2  # a running model needs a bit more memory than its file size

# name, size in GB, good for, license, what it is
_CATALOG = [
    ("gemma3:270m", 0.29, "chat", "Gemma terms", "The tiniest chat model. Very fast, simple answers only."),
    ("qwen2.5:0.5b", 0.40, "chat", "Apache 2.0", "Very small and quick, for short questions."),
    ("qwen3:0.6b", 0.52, "reasoning", "Apache 2.0", "Tiny model that can think before it answers."),
    ("gemma3:1b", 0.81, "chat", "Gemma terms", "Small all-round chat model from Google."),
    ("qwen2.5-coder:1.5b", 0.99, "code", "Apache 2.0", "Small coding helper for slow laptops."),
    ("qwen2.5:1.5b", 0.99, "chat", "Apache 2.0", "Good balance of speed and quality for its size."),
    ("deepseek-r1:1.5b", 1.12, "reasoning", "MIT", "Small step-by-step reasoning model."),
    ("llama3.2:1b", 1.32, "chat", "Llama license", "Small chat model from Meta."),
    ("qwen3:1.7b", 1.36, "reasoning", "Apache 2.0", "Small model that can think before it answers."),
    ("smollm2:1.7b", 1.82, "chat", "Apache 2.0", "Small, fully open model from Hugging Face."),
    ("llama3.2:3b", 2.02, "chat", "Llama license", "Popular everyday chat model from Meta."),
    ("granite4:3b", 2.10, "chat", "Apache 2.0", "IBM model, good at following instructions."),
    ("phi4-mini:3.8b", 2.49, "reasoning", "MIT", "Microsoft model, strong at logic for its size."),
    ("qwen3:4b", 2.50, "reasoning", "Apache 2.0", "Thinks well and still fits most laptops."),
    ("ministral-3:3b", 2.95, "chat", "Apache 2.0", "Small model from Mistral."),
    ("qwen3.5:4b", 3.32, "chat", "Apache 2.0", "Newer Qwen model for everyday questions."),
    ("gemma3:4b", 3.35, "chat", "Gemma terms", "Good writing and many languages."),
    ("olmo-3:7b", 4.47, "chat", "Apache 2.0", "Fully open model, with open training data."),
    ("gemma4:e2b", 4.59, "chat", "Apache 2.0", "Newer Google model made for laptops and phones."),
    ("qwen2.5-coder:7b", 4.68, "code", "Apache 2.0", "Strong coding model. The portal's default."),
    ("llama3.1:8b", 4.92, "chat", "Llama license", "Well-known all-round model from Meta."),
    ("deepseek-r1:8b", 5.23, "reasoning", "MIT", "Step-by-step reasoning. Slower, more careful answers."),
    ("qwen3:8b", 5.23, "reasoning", "Apache 2.0", "Strong all-round model that can think."),
    ("qwen3.5:9b", 6.55, "chat", "Apache 2.0", "High quality for 16 GB laptops."),
    ("mistral-nemo:12b", 7.07, "chat", "Apache 2.0", "Good with long texts and many languages."),
    ("gemma4:12b", 8.02, "chat", "Apache 2.0", "High-quality Google model."),
    ("qwen2.5-coder:14b", 8.99, "code", "Apache 2.0", "Better code than the 7b model, and slower."),
    ("phi4:14b", 9.05, "reasoning", "MIT", "Microsoft model, strong at math and logic."),
    ("gpt-oss:20b", 13.79, "reasoning", "Apache 2.0", "OpenAI's open model."),
    ("devstral-small-2:24b", 15.18, "code", "Apache 2.0", "Made for larger coding tasks."),
    ("qwen3-coder:30b", 18.56, "code", "Apache 2.0", "Large coding model, quick for its size."),
    ("qwen3:32b", 20.20, "reasoning", "Apache 2.0", "Large thinking model for strong computers."),
    ("gemma4:31b", 20.39, "chat", "Apache 2.0", "Google's large open model."),
    ("llama3.3:70b", 42.52, "chat", "Llama license", "Very large. Needs a workstation."),
    ("gpt-oss:120b", 65.37, "reasoning", "Apache 2.0", "OpenAI's largest open model. Needs a server."),
]


def level(size: float) -> str:
    return "light" if size < 2 * GB else "medium" if size < 6 * GB else "large" if size < 16 * GB else "huge"


def fit(size: float) -> str:
    """Whether this computer has the memory: now, only after closing apps, or not at all."""
    memory = psutil.virtual_memory()
    need = size * MEMORY_FACTOR
    return "good" if need <= memory.available else "tight" if need <= memory.total * 0.8 else "too_big"


def full_name(name: str) -> str:
    name = name.strip()
    if not NAME.fullmatch(name):
        raise AssistantError(400, "That is not a valid model name. Example: qwen3:4b")
    if name.lower().endswith("cloud"):
        raise AssistantError(400, "Cloud models do not run on this computer, so they cannot be installed here.")
    return name if ":" in name else f"{name}:latest"


def _open(path: str, body: Optional[dict] = None, method: Optional[str] = None, timeout: float = 10) -> Any:
    request = urllib.request.Request(
        f"http://127.0.0.1:{OLLAMA_PORT}{path}", data=None if body is None else json.dumps(body).encode(),
        headers={"Content-Type": "application/json"}, method=method)
    # A system proxy must never see this: Ollama is on this computer
    return urllib.request.build_opener(urllib.request.ProxyHandler({})).open(request, timeout=timeout)


def _pull(name: str) -> Iterator[Dict[str, Any]]:
    with _open("/api/pull", {"model": name, "stream": True}, timeout=600) as lines:
        for line in lines:
            if line.strip():
                yield json.loads(line)


def _free_disk() -> int:
    folder = Path(os.environ.get("OLLAMA_MODELS") or Path.home() / ".ollama" / "models")
    while not folder.exists() and folder != folder.parent:
        folder = folder.parent
    return shutil.disk_usage(folder).free


class LocalModels:
    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._one_at_a_time = threading.Lock()
        self._jobs: Dict[str, Dict[str, Any]] = {}

    def installed(self) -> List[Dict[str, Any]]:
        with _open("/api/tags") as reply:
            found = json.loads(reply.read()).get("models") or []
        return [m for m in found if not m.get("remote_host") and "embed" not in m["name"]
                and "completion" in (m.get("capabilities") or ["completion"])]

    def overview(self) -> Dict[str, Any]:
        state, problem, found = "ready", "", []
        try:
            ensure_ollama()
            found = self.installed()
        except AssistantError as exc:
            state, problem = ("stopped" if shutil.which("ollama") else "missing"), exc.message
        except (OSError, ValueError, KeyError):
            state, problem = "stopped", "Ollama did not answer. Open the Ollama app, then try again."

        rows = {name: {"name": name, "size": int(size * GB), "use": use, "license": terms, "about": about, "installed": False}
                for name, size, use, terms, about in _CATALOG}
        for m in found:
            details = m.get("details") or {}
            about = " ".join(filter(None, [details.get("parameter_size"), details.get("quantization_level")]))
            row = rows.setdefault(m["name"], {"name": m["name"], "use": "code" if "code" in m["name"] else "chat", "license": "",
                                              "about": f"Installed by you. {about}".strip()})
            row.update(installed=True, size=int(m["size"]))
        for row in rows.values():
            row.update(level=level(row["size"]), fit=fit(row["size"]))
        with self._lock:
            jobs = [{k: v for k, v in job.items() if k != "cancel"} for job in self._jobs.values()]
        memory = psutil.virtual_memory()
        return {"state": state, "problem": problem, "selected": saved_local_model(),
                "models": sorted(rows.values(), key=lambda r: r["size"]), "jobs": jobs,
                "memory_total": memory.total, "memory_free": memory.available, "disk_free": _free_disk()}

    def install(self, name: str) -> None:
        name = full_name(name)
        ensure_ollama()
        size = next((int(gb * GB) for n, gb, *_ in _CATALOG if n == name), 0)
        self._need_disk(size)
        with self._lock:
            if self._jobs.get(name, {}).get("state") in ("waiting", "downloading"):
                return
            job = {"name": name, "state": "waiting", "done": 0, "total": size, "error": "", "cancel": threading.Event()}
            self._jobs[name] = job
        threading.Thread(target=self._download, args=(job,), daemon=True, name=f"model-{name}").start()

    @staticmethod
    def _need_disk(size: int) -> None:
        free = _free_disk()
        if size + GB > free:
            raise AssistantError(507, f"Not enough disk space: the model needs {size / GB:.1f} GB and {free / GB:.1f} GB is free.")

    def _download(self, job: Dict[str, Any]) -> None:
        layers: Dict[str, List[int]] = {}
        try:
            with self._one_at_a_time:
                if job["cancel"].is_set():
                    return
                job["state"] = "downloading"
                finished = False
                for event in _pull(job["name"]):
                    if job["cancel"].is_set():
                        return  # Ollama keeps the finished part, so a new install continues there
                    if event.get("error"):
                        missing = "file does not exist" in str(event["error"])
                        raise AssistantError(502, "There is no model with this name on ollama.com." if missing else str(event["error"])[:300])
                    if event.get("digest") and event.get("total"):
                        if event["digest"] not in layers:
                            self._need_disk(int(event["total"]) - int(event.get("completed") or 0))
                        layers[event["digest"]] = [int(event.get("completed") or 0), int(event["total"])]
                        job["done"] = sum(done for done, _ in layers.values())
                        job["total"] = max(job["total"], sum(total for _, total in layers.values()))
                    finished = event.get("status") == "success"
                if not finished:
                    raise AssistantError(502, "The download stopped early. Press Install to continue it.")
                job["state"] = "done"
        except AssistantError as exc:
            job.update(state="failed", error=exc.message)
        except urllib.error.HTTPError as exc:
            job.update(state="failed", error=f"Ollama refused the download (HTTP {exc.code}).")
        except (OSError, ValueError):
            job.update(state="failed", error="The connection to Ollama was lost. Press Install to continue the download.")
        finally:
            if job["state"] in ("waiting", "downloading", "done"):
                with self._lock:
                    if self._jobs.get(job["name"]) is job:
                        del self._jobs[job["name"]]

    def cancel(self, name: str) -> None:
        with self._lock:
            job = self._jobs.pop(full_name(name), None)
        if job:
            job["cancel"].set()

    def remove(self, name: str) -> None:
        name = full_name(name)
        if name == saved_local_model():
            raise AssistantError(409, "This is the local AI in use. Choose another one first.")
        try:
            ensure_ollama()
            _open("/api/delete", {"model": name}, method="DELETE", timeout=30).close()
        except urllib.error.HTTPError as exc:
            raise AssistantError(404 if exc.code == 404 else 502, f"{name} could not be removed.") from exc
        except OSError as exc:
            raise AssistantError(502, "Ollama did not answer.") from exc


local_models = LocalModels()
router = APIRouter(prefix="/models")


class ModelPayload(BaseModel):
    name: str = Field(min_length=1, max_length=120)


def _do(work: Any, name: str) -> Dict[str, bool]:
    try:
        work(name)
        return {"ok": True}
    except AssistantError as exc:
        raise HTTPException(status_code=exc.status, detail=exc.message) from exc


@router.get("")
def list_models():
    """Installed and installable local models, with running downloads and what fits this computer."""
    return local_models.overview()


@router.post("/install")
def install_model(body: ModelPayload):
    """Starts a download in the background."""
    return _do(local_models.install, body.name)


@router.post("/cancel")
def cancel_install(body: ModelPayload):
    """Stops a download, or clears a failed one."""
    return _do(local_models.cancel, body.name)


@router.post("/remove")
def remove_model(body: ModelPayload):
    """Deletes an installed model from the disk."""
    return _do(local_models.remove, body.name)
