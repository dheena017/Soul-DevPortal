"""Free, offline speech-to-text: Whisper running inside the Soul server via faster-whisper.

Three sizes trade speed for accuracy. On a low-power laptop CPU (i5-1334U), one sentence took
about 3 s with base.en, 10 s with small.en and 20-30 s with large-v3-turbo, because Whisper always
processes a full 30-second window however short the speech is.
"""

from __future__ import annotations

import asyncio
import importlib.util
import os
import threading
import time
from pathlib import Path

from shared.paths import DATA_DIR

ENGINE = "whisper"
SPEC_PREFIX = "fw:"
RATE = 16_000
THREADS = 4  # more threads were slower on hybrid P/E-core laptop CPUs

# name -> (label, download size)
MODELS: dict[str, tuple[str, str]] = {
    "base.en": ("Fast (base.en)", "145 MB"),
    "small.en": ("Balanced (small.en)", "480 MB"),
    "large-v3-turbo": ("Most accurate (large-v3-turbo)", "1.6 GB"),
}
DEFAULT_MODEL = "large-v3-turbo"

# Words Whisper should expect. It uses them as a spelling hint, which fixes most misheard names.
VOCABULARY = (
    "Soul, Soul DevPortal, GitHub, WhatsApp, YouTube, Chrome, Edge, Notepad, VS Code, Telegram, "
    "Gmail, Google, Spotify, File Explorer, Settings, volume, brightness, screenshot, open, close, search, type."
)

_lock = threading.Lock()
_download: dict[str, object] = {"running": "", "error": ""}
_models: dict[str, object] = {}
_warming: set[str] = set()


def check_model(name: str | None) -> str:
    name = (name or DEFAULT_MODEL).strip()
    if name not in MODELS:
        raise ValueError(f"Unknown Whisper model {name!r}: use one of {', '.join(MODELS)}")
    return name


def spec(name: str) -> str:
    return SPEC_PREFIX + check_model(name)


def model_dir(name: str = DEFAULT_MODEL) -> Path:
    root = os.environ.get("SOUL_SPEECH_MODELS_DIR")
    base = Path(root).expanduser() if root else DATA_DIR / "speech_models"
    return base / f"faster-whisper-{check_model(name)}"


def runtime_available() -> bool:
    return importlib.util.find_spec("faster_whisper") is not None


def downloaded(name: str = DEFAULT_MODEL) -> bool:
    folder = model_dir(name)
    return (folder / "model.bin").is_file() and (folder / "config.json").is_file()


def downloading(name: str = DEFAULT_MODEL) -> bool:
    return _download["running"] == check_model(name)


def status(name: str = DEFAULT_MODEL) -> tuple[bool, str]:
    """(ready, human detail) for the Voice settings page."""
    name = check_model(name)
    label, size = MODELS[name]
    if not runtime_available():
        return False, "faster-whisper is not installed: pip install faster-whisper"
    if downloading(name):
        return False, f"Downloading {label} ({size}, one time)…"
    if not downloaded(name):
        err = _download["error"]
        return False, f"Download failed: {err}" if err else f"{label} is not downloaded yet ({size}, one time)."
    return True, f"Ready: Whisper {name} on this laptop (free, offline)"


def start_download(name: str = DEFAULT_MODEL) -> bool:
    """Download a model in the background. Returns False if it is already there or a download runs."""
    name = check_model(name)
    if not runtime_available() or downloaded(name) or _download["running"]:
        return False
    _download.update(running=name, error="")

    def run() -> None:
        try:
            # The newer "xet" transfer stalled at 0 bytes here; plain HTTPS is reliable.
            os.environ.setdefault("HF_HUB_DISABLE_XET", "1")
            from faster_whisper import download_model

            folder = model_dir(name)
            folder.mkdir(parents=True, exist_ok=True)
            download_model(name, output_dir=str(folder))
            _load(name)
        except Exception as exc:  # network or disk problems are shown on the settings page
            _download["error"] = str(exc)[:200]
        finally:
            _download["running"] = ""

    threading.Thread(target=run, name="whisper-download", daemon=True).start()
    return True


def _load(name: str):
    with _lock:
        if name not in _models:
            from faster_whisper import WhisperModel

            # Keep only one model in memory: turbo alone needs about 1 GB.
            _models.clear()
            _models[name] = WhisperModel(str(model_dir(name)), device="cpu", compute_type="int8", cpu_threads=THREADS)
        return _models[name]


def warm(name: str = DEFAULT_MODEL) -> None:
    """Load the model in the background so the first spoken request is not slow."""
    name = check_model(name)
    if name not in _models and name not in _warming and downloaded(name) and runtime_available():
        _warming.add(name)

        def run() -> None:
            try:
                _load(name)
            finally:
                _warming.discard(name)

        threading.Thread(target=run, name="whisper-warm", daemon=True).start()


class WhisperTurbo:
    """STT adapter: same interface as the cloud engines, but runs locally on the CPU."""

    def __init__(self, language: str = "", model: str = DEFAULT_MODEL):
        self.model = check_model(model)
        self.name = f"{ENGINE}:{self.model}"
        # Short clips make auto-detect guess wrong languages, so English is the default.
        # The ".en" models only know English.
        self.language = "en" if self.model.endswith(".en") else (language or "en")
        self.last_ms = 0.0

    @property
    def key_missing(self) -> bool:
        return False

    def _transcribe_sync(self, pcm: bytes, rate: int) -> str:
        import numpy as np
        from .sources import resample

        if not downloaded(self.model):
            raise RuntimeError(f"Whisper model {self.model} is not downloaded yet.")
        model = _load(self.model)
        audio = resample(pcm, rate, RATE) if rate != RATE else pcm
        wave = np.frombuffer(audio, dtype="<i2").astype(np.float32) / 32768.0
        segments, _ = model.transcribe(
            wave,
            language=self.language,
            # Beam search costs little on the small models; on turbo it only adds delay.
            beam_size=1 if self.model == "large-v3-turbo" else 5,
            vad_filter=True,
            vad_parameters={"min_silence_duration_ms": 500},
            condition_on_previous_text=False,
            initial_prompt=VOCABULARY,
        )
        return " ".join(s.text.strip() for s in segments if s.no_speech_prob < 0.6).strip()

    async def transcribe(self, pcm: bytes, rate: int) -> str:
        t0 = time.perf_counter()
        text = await asyncio.to_thread(self._transcribe_sync, pcm, rate)
        self.last_ms = (time.perf_counter() - t0) * 1000
        return text
