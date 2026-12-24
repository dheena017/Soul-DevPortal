"""Backend audio service: manages mic capture (EnergyVAD), pluggable STT, and config persistence."""

from __future__ import annotations

import asyncio
import base64
import json
import os
import socket
import threading
import time
import urllib.parse
from pathlib import Path
from typing import Any, Dict, Optional

from shared.paths import DATA_DIR
from . import local_speech, whisper_turbo
from .sources import CHUNK_MS, condition_pcm, mic_available, preferred_mic_rate, read_wav_bytes, resample
from .stt import (
    DEFAULT_WHISPER_URL,
    LANGUAGES,
    STT,
    loopback_url,
    make_stt,
    normalize_language,
    probe_local,
)
from .utterance import clean_transcript, heard_speech, is_stop
from .vad import EnergyVAD, rms_dbfs

AUDIO_CONFIG_FILE: Path = DATA_DIR / "assistant_audio.json"
ALLOWED_MODES = ("auto", "browser", "backend")
ALLOWED_ENGINES = ("auto", "whisper", "gemini", "groq", "openai", "deepseek", "whisper-local", "local", "off")
SAMPLE_RATE = 16000

DEFAULT_AUDIO_CONFIG: Dict[str, Any] = {
    "mode": "auto",
    "stt_engine": "auto",
    "language": "",
    "whisper_url": DEFAULT_WHISPER_URL,
    "whisper_model": whisper_turbo.DEFAULT_MODEL,
    "vad_margin_db": 8.5,
    "hangover_ms": 1100,
}


class AudioError(Exception):
    def __init__(self, status: int, message: str):
        super().__init__(message)
        self.status = status
        self.message = message


def _read_config() -> Dict[str, Any]:
    try:
        raw = json.loads(AUDIO_CONFIG_FILE.read_text(encoding="utf-8"))
        if isinstance(raw, dict):
            return {**DEFAULT_AUDIO_CONFIG, **raw}
    except (OSError, ValueError):
        pass
    return dict(DEFAULT_AUDIO_CONFIG)


def _write_config(cfg: Dict[str, Any]) -> None:
    from features.assistant.service import _write_json

    _write_json(AUDIO_CONFIG_FILE, cfg)


def _api_keys() -> dict[str, str]:
    return {
        "gemini": os.environ.get("GEMINI_API_KEY", "").strip(),
        "openai": os.environ.get("OPENAI_API_KEY", "").strip(),
        "groq": os.environ.get("GROQ_API_KEY", "").strip(),
        "deepseek": os.environ.get("DEEPSEEK_API_KEY", "").strip(),
    }


class AssistantAudioService:
    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._cancel = threading.Event()
        self._listening = False
        self._speaking = False
        self._rms_db = -120.0
        self._last_engine = ""
        self._probe_cache: Dict[str, tuple[float, bool, str]] = {}

    def get_config(self) -> Dict[str, Any]:
        return _read_config()

    def set_config(
        self,
        *,
        mode: Optional[str] = None,
        stt_engine: Optional[str] = None,
        language: Optional[str] = None,
        whisper_url: Optional[str] = None,
        whisper_model: Optional[str] = None,
        vad_margin_db: Optional[float] = None,
        hangover_ms: Optional[int] = None,
    ) -> Dict[str, Any]:
        with self._lock:
            cfg = _read_config()
            if mode is not None:
                if mode not in ALLOWED_MODES:
                    raise AudioError(400, f"Invalid voice mode '{mode}'. Use one of: {', '.join(ALLOWED_MODES)}.")
                cfg["mode"] = mode
            if stt_engine is not None:
                if stt_engine not in ALLOWED_ENGINES:
                    raise AudioError(400, f"Invalid STT engine '{stt_engine}'. Use one of: {', '.join(ALLOWED_ENGINES)}.")
                cfg["stt_engine"] = stt_engine
            if language is not None:
                try:
                    cfg["language"] = normalize_language(language)
                except ValueError as exc:
                    raise AudioError(400, str(exc)) from exc
            if whisper_url is not None and whisper_url.strip():
                try:
                    cfg["whisper_url"] = loopback_url(whisper_url.strip())
                except ValueError as exc:
                    raise AudioError(400, str(exc)) from exc
                self._probe_cache.pop(cfg["whisper_url"], None)
            if whisper_model is not None:
                try:
                    cfg["whisper_model"] = whisper_turbo.check_model(whisper_model)
                except ValueError as exc:
                    raise AudioError(400, str(exc)) from exc
            if vad_margin_db is not None:
                cfg["vad_margin_db"] = max(4.0, min(30.0, float(vad_margin_db)))
            if hangover_ms is not None:
                cfg["hangover_ms"] = max(250, min(1500, int(hangover_ms)))
            _write_config(cfg)
            return cfg

    def _run_async(self, coro):
        try:
            asyncio.get_running_loop()
        except RuntimeError:
            return asyncio.run(coro)
        result: list[Any] = []
        error: list[BaseException] = []

        def runner() -> None:
            try:
                result.append(asyncio.run(coro))
            except BaseException as exc:
                error.append(exc)

        t = threading.Thread(target=runner, daemon=True)
        t.start()
        t.join()
        if error:
            raise error[0]
        return result[0]

    def _probe_whisper_cached(self, url: str) -> tuple[bool, str]:
        now = time.monotonic()
        cached = self._probe_cache.get(url)
        if cached and now - cached[0] < 15.0:
            return cached[1], cached[2]
        # Fast 150ms TCP pre-check avoids spinning up an HTTP client when nothing listens on the port
        try:
            parsed = urllib.parse.urlsplit(url)
            host = parsed.hostname or "127.0.0.1"
            port = parsed.port or (443 if parsed.scheme == "https" else 80)
            with socket.create_connection((host, port), timeout=0.15):
                pass
        except OSError:
            res = (False, f"Not running ({url})")
            self._probe_cache[url] = (now, *res)
            return res
        res = self._run_async(probe_local(url, timeout_s=0.4))
        self._probe_cache[url] = (now, *res)
        return res

    def _available_engines(self, cfg: Dict[str, Any]) -> Dict[str, Dict[str, Any]]:
        keys = _api_keys()
        local_model = local_speech.downloaded()
        whisper_ok, whisper_note = self._probe_whisper_cached(cfg["whisper_url"])
        wmodel = cfg.get("whisper_model") or whisper_turbo.DEFAULT_MODEL
        if wmodel not in whisper_turbo.MODELS:
            wmodel = whisper_turbo.DEFAULT_MODEL
        whisper_ready, whisper_detail = whisper_turbo.status(wmodel)
        if whisper_ready:
            whisper_turbo.warm(wmodel)
        return {
            "whisper": {
                "ready": whisper_ready,
                "label": "Whisper (this laptop)",
                "detail": whisper_detail,
                "spec": whisper_turbo.spec(wmodel),
                "model": wmodel,
                "models": {name: {"label": lbl, "size": size, "downloaded": whisper_turbo.downloaded(name)}
                           for name, (lbl, size) in whisper_turbo.MODELS.items()},
                "downloadable": whisper_turbo.runtime_available() and not whisper_turbo.downloaded(wmodel),
                "downloading": whisper_turbo.downloading(wmodel),
            },
            "local": {
                "ready": local_model is not None,
                "label": "On-Device ONNX",
                "detail": f"Model ready: {local_model}" if local_model else local_speech.NO_RUNTIME if not local_speech.runtime_available() else "No model downloaded yet.",
                "spec": local_model or "",
            },
            "gemini": {
                "ready": bool(keys["gemini"]),
                "label": "Gemini Audio",
                "detail": "Ready (GEMINI_API_KEY set)" if keys["gemini"] else "Set GEMINI_API_KEY in .env",
                "spec": "gemini:gemini-2.5-flash",
            },
            "groq": {
                "ready": bool(keys["groq"]),
                "label": "Groq Whisper",
                "detail": "Ready (GROQ_API_KEY set)" if keys["groq"] else "Set GROQ_API_KEY in .env",
                "spec": "groq:whisper-large-v3-turbo",
            },
            "openai": {
                "ready": bool(keys["openai"]),
                "label": "OpenAI Whisper API",
                "detail": "Ready (OPENAI_API_KEY set)" if keys["openai"] else "Set OPENAI_API_KEY in .env",
                "spec": "openai:gpt-4o-mini-transcribe",
            },
            "deepseek": {
                "ready": bool(keys["deepseek"]),
                "label": "DeepSeek ASR",
                "detail": "Ready (DEEPSEEK_API_KEY set)" if keys["deepseek"] else "Set DEEPSEEK_API_KEY in .env",
                "spec": "deepseek:asr",
            },
            "whisper-local": {
                "ready": whisper_ok,
                "label": "Local Whisper Server",
                "detail": whisper_note,
                "spec": "whisper-local:whisper-1",
            },
        }

    def status(self) -> Dict[str, Any]:
        cfg = self.get_config()
        engines = self._available_engines(cfg)
        resolved = self._pick_engine_name(cfg, engines)
        return {
            "mic_available": mic_available(),
            "listening": self._listening,
            "speaking": self._speaking,
            "rms_db": round(self._rms_db, 1),
            "stt_ready": bool(resolved and resolved != "off"),
            "active_engine": resolved or "none",
            "last_engine": self._last_engine,
            "config": cfg,
            "engines": engines,
            "languages": LANGUAGES,
        }

    @staticmethod
    def _pick_engine_name(cfg: Dict[str, Any], engines: Dict[str, Dict[str, Any]]) -> str:
        chosen = cfg.get("stt_engine", "auto")
        if chosen == "off":
            return "off"
        if chosen != "auto":
            return chosen if engines.get(chosen, {}).get("ready") else ""
        for candidate in ("whisper", "local", "groq", "gemini", "openai", "deepseek", "whisper-local"):
            if engines.get(candidate, {}).get("ready"):
                return candidate
        return ""

    def resolve_stt(self, engine: Optional[str] = None, language: Optional[str] = None) -> STT:
        cfg = self.get_config()
        chosen = (engine or cfg["stt_engine"] or "auto").strip().lower()
        try:
            lang = cfg["language"] if language is None else normalize_language(language)
        except ValueError as exc:
            raise AudioError(400, str(exc)) from exc
        if chosen == "off":
            raise AudioError(400, "Backend speech-to-text is turned off in Voice settings.")
        if chosen.startswith("fake:"):
            return make_stt(chosen, language=lang)
        keys = _api_keys()
        engines = self._available_engines(cfg)
        if chosen == "auto":
            picked = self._pick_engine_name({**cfg, "stt_engine": "auto"}, engines)
            if not picked:
                raise AudioError(
                    400,
                    "No speech-to-text backend is ready. Download Whisper turbo in Voice settings (free), set GEMINI_API_KEY / OPENAI_API_KEY / DEEPSEEK_API_KEY, "
                    "start a local Whisper server at 127.0.0.1:8178, or use Browser Speech.",
                )
            chosen = picked
        info = engines.get(chosen)
        if not info or not info["spec"]:
            raise AudioError(400, f"Speech-to-text engine '{chosen}' is not available. {info['detail'] if info else ''}".strip())
        if not info["ready"]:
            raise AudioError(400, f"{info['label']} is not ready: {info['detail']}")
        return make_stt(info["spec"], api_keys=keys, whisper_url=cfg["whisper_url"], language=lang)

    def _finish_pcm(self, pcm: bytes, rate: int, *, engine: Optional[str] = None, language: Optional[str] = None) -> Dict[str, Any]:
        duration_s = round(len(pcm) / (2 * max(1, rate)), 2)
        step = max(2, int(rate * 0.03) * 2)
        peak_db = round(max((rms_dbfs(pcm[i : i + step]) for i in range(0, len(pcm), step)), default=-120.0), 1)
        cfg = self.get_config()
        chosen = (engine or cfg["stt_engine"] or "auto").strip().lower()
        try:
            lang = cfg["language"] if language is None else normalize_language(language)
        except ValueError as exc:
            raise AudioError(400, str(exc)) from exc
        if not heard_speech(pcm, rate):
            return {
                "text": "",
                "raw_text": "",
                "heard_speech": False,
                "is_stop": False,
                "duration_s": duration_s,
                "peak_db": peak_db,
                "engine": "vad-gate",
                "ms": 0,
            }

        # Normalize, remove DC offset & fan rumble, and convert cleanly to 16 kHz mono WAV for STT
        clean_pcm = condition_pcm(resample(pcm, rate, SAMPLE_RATE), SAMPLE_RATE)

        # When auto, try ready STT providers in order so one failing model never breaks voice.
        candidates: list[STT] = []
        if chosen == "auto":
            keys = _api_keys()
            engines = self._available_engines(cfg)
            for name in ("whisper", "groq", "gemini", "openai", "local", "whisper-local", "deepseek"):
                info = engines.get(name)
                if info and info.get("ready") and info.get("spec"):
                    candidates.append(make_stt(info["spec"], api_keys=keys, whisper_url=cfg["whisper_url"], language=lang))
            if not candidates:
                raise AudioError(
                    400,
                    "No speech-to-text backend is ready. Download Whisper turbo in Voice settings (free), set GEMINI_API_KEY / GROQ_API_KEY / OPENAI_API_KEY / DEEPSEEK_API_KEY, "
                    "start a local Whisper server at 127.0.0.1:8178, or use Browser Speech.",
                )
        else:
            candidates.append(self.resolve_stt(engine=engine, language=language))

        last_exc: Optional[Exception] = None
        for stt in candidates:
            t0 = time.perf_counter()
            try:
                raw = self._run_async(stt.transcribe(clean_pcm, SAMPLE_RATE))
            except Exception as exc:
                last_exc = exc
                continue
            ms = int((time.perf_counter() - t0) * 1000)
            text = clean_transcript(raw)
            self._last_engine = stt.name
            return {
                "text": text,
                "raw_text": raw,
                "heard_speech": True,
                "is_stop": is_stop(text),
                "duration_s": duration_s,
                "peak_db": peak_db,
                "engine": stt.name,
                "ms": ms,
            }
        raise AudioError(502, f"Transcription failed ({candidates[-1].name}): {last_exc}") from last_exc

    def transcribe_wav_bytes(
        self, wav_bytes: bytes, *, engine: Optional[str] = None, language: Optional[str] = None
    ) -> Dict[str, Any]:
        if not wav_bytes:
            raise AudioError(400, "Audio payload is empty.")
        try:
            pcm, rate = read_wav_bytes(wav_bytes)
        except Exception as exc:
            raise AudioError(400, f"Invalid 16-bit PCM WAV audio: {exc}") from exc
        return self._finish_pcm(pcm, rate, engine=engine, language=language)

    def transcribe_base64(
        self, audio_base64: str, *, engine: Optional[str] = None, language: Optional[str] = None
    ) -> Dict[str, Any]:
        raw = (audio_base64 or "").strip()
        if "," in raw and raw.lower().startswith("data:"):
            raw = raw.split(",", 1)[1]
        try:
            wav_bytes = base64.b64decode(raw, validate=True)
        except Exception as exc:
            raise AudioError(400, "audio_base64 is not valid base64 data.") from exc
        return self.transcribe_wav_bytes(wav_bytes, engine=engine, language=language)

    def stop_listening(self) -> None:
        self._cancel.set()

    def listen_once(
        self,
        *,
        max_seconds: float = 15.0,
        silence_timeout_s: float = 6.0,
        engine: Optional[str] = None,
        language: Optional[str] = None,
    ) -> Dict[str, Any]:
        """Capture one spoken utterance from the laptop microphone via EnergyVAD and transcribe it."""
        if not mic_available():
            raise AudioError(400, "No microphone is available on this laptop (check sounddevice and Windows mic permissions).")
        import sounddevice as sd

        with self._lock:
            if self._listening:
                raise AudioError(409, "Already listening on the microphone.")
            self._cancel.clear()
            self._listening = True
            self._speaking = False

        cfg = self.get_config()
        capture_rate = preferred_mic_rate(SAMPLE_RATE)
        vad = EnergyVAD(
            rate=SAMPLE_RATE,
            margin_db=float(cfg.get("vad_margin_db", 8.5)),
            hangover_ms=int(cfg.get("hangover_ms", 1100)),
            max_utterance_s=max(2.0, min(30.0, float(max_seconds))),
        )
        blocksize = capture_rate * CHUNK_MS // 1000
        captured: Optional[bytes] = None
        cancelled = False
        started_at = time.monotonic()
        warmup_chunks = 6  # ~180ms ambient calibration (skips mic-button click)
        noise_samples: list[float] = []

        try:
            with sd.RawInputStream(samplerate=capture_rate, channels=1, dtype="int16", blocksize=blocksize) as stream:
                while not self._cancel.is_set():
                    elapsed = time.monotonic() - started_at
                    if elapsed >= max_seconds:
                        break
                    if not vad.active and elapsed >= silence_timeout_s:
                        break
                    data, _overflow = stream.read(blocksize)
                    raw_chunk = bytes(data)
                    pcm_chunk = resample(raw_chunk, capture_rate, SAMPLE_RATE) if capture_rate != SAMPLE_RATE else raw_chunk
                    db = rms_dbfs(pcm_chunk)
                    self._rms_db = db
                    if warmup_chunks > 0:
                        warmup_chunks -= 1
                        noise_samples.append(db)
                        if warmup_chunks == 0 and noise_samples:
                            noise_samples.sort()
                            vad.noise_db = max(-68.0, min(-30.0, noise_samples[len(noise_samples) // 2]))
                        continue
                    events = vad.feed(pcm_chunk, emit_speech=False)
                    self._speaking = vad.active
                    for ev in events:
                        if ev.kind == "end":
                            captured = ev.pcm
                            break
                    if captured is not None:
                        break
            if self._cancel.is_set():
                cancelled = True
            elif captured is None:
                flushed = vad.flush()
                if flushed:
                    captured = flushed[-1].pcm
        except Exception as exc:
            raise AudioError(500, f"Microphone recording failed: {exc}") from exc
        finally:
            with self._lock:
                self._listening = False
                self._speaking = False
                self._rms_db = -120.0

        if cancelled or not captured:
            return {
                "text": "",
                "raw_text": "",
                "heard_speech": False,
                "is_stop": False,
                "duration_s": 0.0,
                "peak_db": -120.0,
                "engine": "vad-gate",
                "ms": 0,
                "cancelled": cancelled,
            }
        return {**self._finish_pcm(captured, SAMPLE_RATE, engine=engine, language=language), "cancelled": False}


audio_service = AssistantAudioService()
