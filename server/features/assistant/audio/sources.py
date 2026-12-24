"""Audio sources yielding mono PCM16 chunks: WAV files/bytes, resampling, and live microphone."""

from __future__ import annotations

import array
import asyncio
import io
import os
import wave
from pathlib import Path
from typing import AsyncIterator

CHUNK_MS = 30


def mic_available() -> bool:
    """True when sounddevice is installed and at least one input device is usable."""
    try:
        import sounddevice as sd

        devices = sd.query_devices()
        return any(d.get("max_input_channels", 0) > 0 for d in devices)
    except Exception:
        return False


def _decode_wave(src: str | Path | io.BytesIO) -> tuple[bytes, int]:
    with wave.open(src if isinstance(src, io.BytesIO) else str(src), "rb") as w:
        if w.getsampwidth() != 2:
            raise ValueError("only 16-bit PCM WAV is supported")
        rate = w.getframerate()
        ch = w.getnchannels()
        if rate <= 0 or ch <= 0:
            raise ValueError("WAV sample rate and channel count must be positive")
        frames = w.getnframes()
        data = w.readframes(frames)
        if len(data) != frames * ch * 2:
            raise ValueError("truncated PCM WAV: audio ends before the declared frame count")
        if w.readframes(1):
            raise ValueError("truncated PCM WAV: incomplete final frame")
    if ch == 1:
        return data, rate
    samples = array.array("h")
    samples.frombytes(data)
    mono = array.array("h", (sum(samples[i : i + ch]) // ch for i in range(0, len(samples), ch)))
    return mono.tobytes(), rate


def read_wav(path: str | Path) -> tuple[bytes, int]:
    """Return (mono PCM16LE bytes, sample_rate) from a WAV file path."""
    return _decode_wave(path)


def read_wav_bytes(data: bytes) -> tuple[bytes, int]:
    """Return (mono PCM16LE bytes, sample_rate) from in-memory WAV bytes."""
    return _decode_wave(io.BytesIO(data))


def write_wav(path: str | Path, pcm: bytes, rate: int) -> None:
    if rate <= 0:
        raise ValueError("WAV sample rate must be positive")
    if len(pcm) % 2:
        raise ValueError("PCM16 audio must contain whole samples")
    with wave.open(str(path), "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(rate)
        w.writeframes(pcm)


def preferred_mic_rate(default: int = 16000) -> int:
    """Pick the input device's native rate (preferring 48 kHz on Windows Realtek mics where 16 kHz can be silent)."""
    try:
        import sounddevice as sd

        info = sd.query_devices(kind="input")
        native = int(round(float(info.get("default_samplerate") or 0)))
        for candidate in (48000, native, 44100, default):
            if candidate <= 0:
                continue
            try:
                sd.check_input_settings(samplerate=candidate, channels=1, dtype="int16")
                return candidate
            except Exception:
                continue
    except Exception:
        pass
    return default


def condition_pcm(pcm: bytes, rate: int) -> bytes:
    """Production speech conditioning: DC removal, ~80 Hz high-pass rumble filter, and capped AGC normalization."""
    import math

    if len(pcm) < 4 or rate <= 0:
        return pcm
    if len(pcm) % 2:
        pcm = pcm[:-1]
    samples = array.array("h")
    samples.frombytes(pcm)
    n = len(samples)
    if n == 0:
        return pcm

    # 1. Remove DC offset
    mean = sum(samples) / n
    # 2. First-order high-pass filter (~80 Hz cutoff) to remove fan/AC hum and desk thumps
    alpha = 1.0 / (1.0 + (2.0 * math.pi * 80.0 / rate))
    hp = [0.0] * n
    prev_x = samples[0] - mean
    prev_y = 0.0
    for i in range(n):
        x = samples[i] - mean
        y = alpha * (prev_y + x - prev_x)
        hp[i] = y
        prev_x = x
        prev_y = y

    # 3. Gentle peak normalization toward -3 dBFS (~23170), capped at 8x so silence never blasts noise
    peak = max(abs(v) for v in hp)
    if peak < 180.0:
        return pcm
    target = 23170.0
    gain = min(8.0, max(0.9, target / peak))
    out = array.array("h", [0]) * n
    for i in range(n):
        v = int(round(hp[i] * gain))
        if v > 32767:
            v = 32767
        elif v < -32768:
            v = -32768
        out[i] = v
    return out.tobytes()


def resample(pcm: bytes, src: int, dst: int) -> bytes:
    """Anti-aliased resampling of mono PCM16, keeping speech consonants crisp."""
    if src <= 0 or dst <= 0:
        raise ValueError("Resample rates must be positive")
    if src == dst:
        return pcm
    if len(pcm) % 2:
        pcm = pcm[:-1]
    s = array.array("h")
    s.frombytes(pcm)
    n = int(len(s) * dst / src)
    if src > dst > 0 and src % dst == 0:
        step = src // dst
        out = array.array("h", [0]) * n
        for i in range(n):
            base = i * step
            out[i] = sum(s[base : base + step]) // step
        return out.tobytes()
    out = array.array("h", [0]) * n
    if 2 * src == 3 * dst:
        out[::2] = s[:-1:3]
        for i, a, b in zip(range(1, n, 2), s[1::3], s[2::3]):
            out[i] = int((a + b) / 2)
        return out.tobytes()
    for i in range(n):
        pos = i * src / dst
        j = int(pos)
        frac = pos - j
        a = s[j] if j < len(s) else 0
        b = s[j + 1] if j + 1 < len(s) else a
        out[i] = int(a + (b - a) * frac)
    return out.tobytes()


async def wav_chunks(
    path: str | Path, realtime: bool = True, chunk_ms: int = CHUNK_MS
) -> AsyncIterator[tuple[bytes, int]]:
    source = Path(path).expanduser() if str(path).startswith(("~/", "~" + os.sep)) else path
    try:
        pcm, rate = read_wav(source)
    except OSError as exc:
        if exc.filename == str(source):
            exc.filename = str(path)
        raise
    step = max(2, rate * chunk_ms // 1000 * 2)
    for i in range(0, len(pcm), step):
        if realtime:
            await asyncio.sleep(chunk_ms / 1000)
        yield pcm[i : i + step], rate


async def mic_chunks(rate: int = 16000, chunk_ms: int = CHUNK_MS) -> AsyncIterator[tuple[bytes, int]]:
    """Live microphone stream via sounddevice."""
    try:
        import sounddevice as sd
    except ImportError as exc:
        raise RuntimeError("Live microphone requires sounddevice (pip install sounddevice).") from exc
    loop = asyncio.get_running_loop()
    q: asyncio.Queue[bytes] = asyncio.Queue(maxsize=64)

    def cb(indata, frames, t, status):
        chunk = bytes(indata)
        def push() -> None:
            if not q.full():
                q.put_nowait(chunk)
        try:
            loop.call_soon_threadsafe(push)
        except RuntimeError:
            pass

    blocksize = rate * chunk_ms // 1000
    with sd.RawInputStream(samplerate=rate, channels=1, dtype="int16", blocksize=blocksize, callback=cb):
        while True:
            yield await q.get(), rate
