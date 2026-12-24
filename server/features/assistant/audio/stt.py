"""Pluggable speech-to-text adapters: Gemini, OpenAI-compatible, Local Whisper, DeepSeek, ONNX, and Fake."""

from __future__ import annotations

import base64
import io
import ipaddress
import math
import re
import time
import wave
from typing import Protocol

import httpx

from shared.redact import redact
from .local_speech import LocalSpeechError, LocalTranscription, is_local
from . import whisper_turbo

LOCAL_VENDOR = "whisper-local"
LOCAL_RATE = 16000
LOCAL_DEFAULT_MODEL = "whisper-1"
DEFAULT_WHISPER_URL = "http://127.0.0.1:8178/v1"

LANGUAGES = {
    "en": "English",
    "es": "Spanish",
    "fr": "French",
    "de": "German",
    "pt": "Portuguese",
    "ar": "Arabic",
    "hi": "Hindi",
    "ta": "Tamil",
    "te": "Telugu",
    "ml": "Malayalam",
    "kn": "Kannada",
    "zh": "Chinese",
    "ja": "Japanese",
    "ko": "Korean",
    "ru": "Russian",
    "it": "Italian",
    "nl": "Dutch",
    "pl": "Polish",
    "tr": "Turkish",
    "uk": "Ukrainian",
}
_CODE = re.compile(r"^[a-z]{2,3}$")


def normalize_language(code: str | None) -> str:
    raw = (code or "").strip().lower().replace("_", "-")
    if raw in {"", "auto", "detect"}:
        return ""
    base = raw.split("-", 1)[0]
    if not _CODE.match(base):
        raise ValueError(f"unknown language {code!r}: use an ISO 639-1 code such as en, ta, hi, es, or auto")
    return base


def language_name(code: str | None) -> str:
    base = normalize_language(code)
    return LANGUAGES.get(base, base)


VENDOR_LABELS = {"openai": "OpenAI", "groq": "Groq", "deepseek": "DeepSeek", "gemini": "Gemini"}


class MissingSTTKey(RuntimeError):
    def __init__(self, name: str):
        super().__init__(f"No API key configured for speech-to-text provider '{name}'.")
        vendor = name.partition(":")[0]
        self.vendor_label = VENDOR_LABELS.get(vendor, vendor)


def missing_key(stt: object) -> bool:
    return getattr(stt, "key_missing", False) is True


class STT(Protocol):
    name: str

    async def transcribe(self, pcm: bytes, rate: int) -> str: ...


def pcm_to_wav(pcm: bytes, rate: int) -> bytes:
    buf = io.BytesIO()
    with wave.open(buf, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(rate)
        w.writeframes(pcm)
    return buf.getvalue()


def pcm_seconds(pcm: bytes, rate: int) -> float:
    return len(pcm) / (2 * rate) if rate > 0 else 0.0


def _scrub(body: bytes, limit: int = 200) -> str:
    return redact(body.decode("utf-8", "replace"))[:limit]


KEYLESS_VENDORS = {"openai-compatible"}


class OpenAITranscription:
    def __init__(
        self,
        model: str,
        api_key: str | None,
        base_url: str = "https://api.openai.com/v1",
        vendor: str = "openai",
        language: str = "",
    ):
        self.model = model
        self.vendor = vendor
        self.name = f"{vendor}:{model}"
        self._key = api_key
        self.base_url = base_url.rstrip("/")
        self.language = normalize_language(language)
        self.last_ms = 0.0
        self.last_request: dict[str, str] = {}

    def form(self) -> dict[str, str]:
        data = {"model": self.model, "response_format": "json"}
        if self.language:
            data["language"] = self.language
        return data

    @property
    def key_missing(self) -> bool:
        return not self._key and self.vendor not in KEYLESS_VENDORS

    async def transcribe(self, pcm: bytes, rate: int) -> str:
        if self.key_missing:
            raise MissingSTTKey(self.name)
        t0 = time.perf_counter()
        data = self.form()
        self.last_request = data
        headers = {"authorization": f"Bearer {self._key}"} if self._key else {}
        async with httpx.AsyncClient(timeout=httpx.Timeout(30.0)) as c:
            resp = await c.post(
                f"{self.base_url}/audio/transcriptions",
                headers=headers,
                data=data,
                files={"file": ("audio.wav", pcm_to_wav(pcm, rate), "audio/wav")},
            )
        self.last_ms = (time.perf_counter() - t0) * 1000
        if resp.status_code >= 400:
            raise RuntimeError(f"STT HTTP {resp.status_code}: {_scrub(resp.content)}")
        data = resp.json()
        return (data.get("text") or "").strip() if isinstance(data, dict) else ""


class GeminiTranscription:
    _SYSTEM = (
        "You are an accurate speech-to-text transcription engine. "
        "Transcribe the spoken audio verbatim with clean natural punctuation and capitalization. "
        "Support English, Indian accents, multilingual code-switching, and developer/computer terms "
        "(e.g., Soul, DevPortal, GitHub, Ctrl+C, NumPad, browser, VS Code). "
        "Do NOT answer questions, do NOT add commentary, quotes, or timestamps. "
        "If the audio contains only silence or non-speech background noise, return an empty string."
    )
    _PROMPT = "Transcribe the exact spoken words from this audio."

    def __init__(
        self,
        model: str,
        api_key: str | None,
        base_url: str = "https://generativelanguage.googleapis.com/v1beta",
        language: str = "",
    ):
        self.model = (model or "gemini-2.5-flash").removeprefix("models/")
        self.name = f"gemini:{self.model}"
        self._key = api_key
        self.base_url = base_url.rstrip("/")
        self.language = normalize_language(language)
        self.last_ms = 0.0

    @property
    def prompt(self) -> str:
        if not self.language:
            return self._PROMPT
        return f"Primary spoken language: {language_name(self.language)}. " + self._PROMPT

    @property
    def key_missing(self) -> bool:
        return not self._key

    async def _call_model(self, model_id: str, audio_b64: str) -> str:
        payload = {
            "systemInstruction": {"parts": [{"text": self._SYSTEM}]},
            "contents": [
                {
                    "role": "user",
                    "parts": [
                        {"inline_data": {"mime_type": "audio/wav", "data": audio_b64}},
                        {"text": self.prompt},
                    ],
                }
            ],
            "generationConfig": {"temperature": 0.0, "maxOutputTokens": 512},
        }
        async with httpx.AsyncClient(timeout=httpx.Timeout(30.0)) as c:
            resp = await c.post(
                f"{self.base_url}/models/{model_id}:generateContent",
                headers={"x-goog-api-key": self._key or "", "content-type": "application/json"},
                json=payload,
            )
        if resp.status_code >= 400:
            raise RuntimeError(f"STT HTTP {resp.status_code}: {_scrub(resp.content)}")
        data = resp.json()
        if not isinstance(data, dict):
            return ""
        parts = [
            part.get("text", "")
            for cand in (data.get("candidates") or [])
            if isinstance(cand, dict)
            for part in ((cand.get("content") or {}).get("parts") or [])
            if isinstance(part, dict) and part.get("text") and not part.get("thought")
        ]
        return "".join(parts).strip()

    async def transcribe(self, pcm: bytes, rate: int) -> str:
        if self.key_missing:
            raise MissingSTTKey(self.name)
        audio_b64 = base64.b64encode(pcm_to_wav(pcm, rate)).decode("ascii")
        t0 = time.perf_counter()
        models_to_try = [self.model]
        for fb in ("gemini-2.5-flash", "gemini-3.5-flash-lite"):
            if fb not in models_to_try:
                models_to_try.append(fb)
        last_err: Exception | None = None
        for model_id in models_to_try:
            try:
                text = await self._call_model(model_id, audio_b64)
                self.last_ms = (time.perf_counter() - t0) * 1000
                self.name = f"gemini:{model_id}"
                return text
            except Exception as exc:
                last_err = exc
        raise last_err or RuntimeError("Gemini transcription failed.")


class LocalURLError(ValueError):
    """Raised when a local speech-to-text URL is not a loopback address."""


def loopback_url(url: str) -> str:
    try:
        u = httpx.URL(url)
    except Exception as exc:
        raise LocalURLError(f"Invalid local speech-to-text URL: {url!r}") from exc
    if u.scheme not in {"http", "https"} or not u.host:
        raise LocalURLError(f"Local Whisper URL must be http://127.0.0.1:PORT/v1, got {url!r}")
    if u.host.lower() == "localhost":
        ok = True
    else:
        try:
            ok = ipaddress.ip_address(u.host).is_loopback
        except ValueError:
            ok = False
    if not ok:
        raise LocalURLError(f"Local Whisper must listen on loopback (127.0.0.1 or ::1), got {u.host!r}")
    if u.userinfo:
        raise LocalURLError("Local Whisper URL must not contain credentials.")
    return str(u).rstrip("/")


class LocalWhisper(OpenAITranscription):
    """OpenAI-compatible transcription on a loopback Whisper server (whisper.cpp / faster-whisper)."""

    def __init__(self, model: str = LOCAL_DEFAULT_MODEL, base_url: str = DEFAULT_WHISPER_URL, language: str = "", timeout_s: float = 60.0):
        super().__init__(model or LOCAL_DEFAULT_MODEL, None, loopback_url(base_url), LOCAL_VENDOR, language)
        self.timeout_s = timeout_s

    @property
    def key_missing(self) -> bool:
        return False

    async def transcribe(self, pcm: bytes, rate: int) -> str:
        from .sources import resample

        t0 = time.perf_counter()
        data = self.form()
        self.last_request = data
        wav = pcm_to_wav(resample(pcm, rate, LOCAL_RATE), LOCAL_RATE)
        try:
            async with httpx.AsyncClient(
                trust_env=False, follow_redirects=False, timeout=httpx.Timeout(self.timeout_s, connect=2.0)
            ) as c:
                resp = await c.post(
                    f"{self.base_url}/audio/transcriptions",
                    data=data,
                    files={"file": ("audio.wav", wav, "audio/wav")},
                )
        except httpx.TransportError as exc:
            where = httpx.URL(self.base_url).netloc.decode("ascii")
            raise LocalSpeechError(
                "No local Whisper server answered.",
                f"No local Whisper server at {where} ({type(exc).__name__}). Start whisper.cpp or faster-whisper locally, or pick another STT engine.",
            ) from exc
        self.last_ms = (time.perf_counter() - t0) * 1000
        if resp.is_redirect or 300 <= resp.status_code < 400:
            raise LocalSpeechError(f"Local Whisper redirected (HTTP {resp.status_code}).")
        if resp.status_code >= 400:
            raise LocalSpeechError(f"Local Whisper error (HTTP {resp.status_code}).")
        try:
            return (resp.json().get("text") or "").strip()
        except (ValueError, AttributeError):
            raise LocalSpeechError("Local Whisper returned an unreadable answer.") from None


async def probe_local(base_url: str = DEFAULT_WHISPER_URL, timeout_s: float = 0.8) -> tuple[bool, str]:
    """Quick GET probe to check whether a loopback Whisper server responds."""
    try:
        base = loopback_url(base_url)
    except LocalURLError as exc:
        return False, str(exc)
    origin = str(httpx.URL(base).copy_with(path="/", query=None, fragment=None))
    async with httpx.AsyncClient(trust_env=False, follow_redirects=False, timeout=timeout_s) as c:
        for url in (f"{base}/models", origin):
            try:
                r = await c.get(url)
            except httpx.TransportError:
                return False, f"Not running ({base})"
            if r.is_redirect:
                return False, f"Redirect refused ({url})"
            if 200 <= r.status_code < 400:
                return True, f"Ready at {base}"
    return False, f"No valid endpoint at {base}"


class AudioTooLong(RuntimeError):
    def __init__(self, vendor_label: str, seconds: float, limit_s: float):
        super().__init__(
            f"{vendor_label} speech-to-text takes at most {limit_s:.0f}s at a time; "
            f"this recording was {math.ceil(seconds)}s, so nothing was sent."
        )
        self.vendor_label, self.seconds, self.limit_s = vendor_label, seconds, limit_s


class DeepSeekTranscription:
    MAX_SECONDS = 120.0

    def __init__(self, api_key: str | None, base_url: str = "https://api.deepseek.com"):
        self.name = "deepseek:asr"
        self._key = api_key
        self.base_url = base_url.rstrip("/")
        self.last_ms = 0.0

    @property
    def key_missing(self) -> bool:
        return not self._key

    async def transcribe(self, pcm: bytes, rate: int) -> str:
        if self.key_missing:
            raise MissingSTTKey(self.name)
        if (seconds := pcm_seconds(pcm, rate)) > self.MAX_SECONDS:
            raise AudioTooLong("DeepSeek", seconds, self.MAX_SECONDS)
        t0 = time.perf_counter()
        async with httpx.AsyncClient(timeout=httpx.Timeout(30.0)) as c:
            resp = await c.post(
                f"{self.base_url}/v1/tools/asr",
                headers={"authorization": f"Bearer {self._key}"},
                files={"file": ("audio.wav", pcm_to_wav(pcm, rate), "audio/wav")},
            )
        self.last_ms = (time.perf_counter() - t0) * 1000
        if resp.status_code >= 400:
            raise RuntimeError(f"STT HTTP {resp.status_code}: {_scrub(resp.content)}")
        data = resp.json()
        return (data.get("text") or "").strip() if isinstance(data, dict) else ""


class SpeechOff(RuntimeError):
    """Raised when speech-to-text is explicitly disabled."""


class OffSTT:
    name = "off"

    async def transcribe(self, pcm: bytes, rate: int) -> str:
        raise SpeechOff("Speech-to-text is turned off in Audio settings.")


class FakeSTT:
    def __init__(self, text: str = ""):
        self.text = text
        self.name = "fake"
        self.calls = 0

    async def transcribe(self, pcm: bytes, rate: int) -> str:
        self.calls += 1
        words = self.text.split()
        secs = len(pcm) / 2 / max(1, rate)
        n = max(1, min(len(words), int(secs * 3)))
        return " ".join(words[:n]) if words else ""


def make_stt(
    spec: str,
    *,
    api_keys: dict[str, str] | None = None,
    whisper_url: str = DEFAULT_WHISPER_URL,
    language: str = "",
) -> STT:
    vendor, _, model = spec.partition(":")
    keys = api_keys or {}
    if vendor == "fake":
        return FakeSTT(model)
    if vendor == "off":
        return OffSTT()
    if vendor == LOCAL_VENDOR:
        return LocalWhisper(model or LOCAL_DEFAULT_MODEL, whisper_url, language)
    if vendor == "gemini":
        return GeminiTranscription(model or "gemini-3.5-flash-lite", keys.get("gemini"), language=language)
    if vendor == "openai":
        return OpenAITranscription(model or "gpt-4o-mini-transcribe", keys.get("openai"), vendor="openai", language=language)
    if vendor == "groq":
        return OpenAITranscription(
            model or "whisper-large-v3-turbo",
            keys.get("groq"),
            base_url="https://api.groq.com/openai/v1",
            vendor="groq",
            language=language,
        )
    if vendor == "deepseek":
        return DeepSeekTranscription(keys.get("deepseek"))
    if spec.startswith(whisper_turbo.SPEC_PREFIX):
        return whisper_turbo.WhisperTurbo(normalize_language(language), spec.removeprefix(whisper_turbo.SPEC_PREFIX))
    if is_local(spec):
        return LocalTranscription(spec, normalize_language(language))
    raise ValueError(f"Unknown STT engine: {spec!r}")
