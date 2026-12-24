"""Tests for the native Soul Assistant audio pipeline (VAD, WAV, STT, utterance, API)."""

from __future__ import annotations

import asyncio
import base64
import math
import struct

from fastapi.testclient import TestClient

from app.server import app
from features.assistant.audio import (
    EnergyVAD,
    FakeSTT,
    VoicePipeline,
    clean_transcript,
    heard_speech,
    is_stop,
    read_wav_bytes,
    resample,
    rms_dbfs,
)
from features.assistant.audio import service as audio_svc
from features.assistant.audio.stt import pcm_to_wav


def _tone(freq: float = 440.0, ms: int = 300, rate: int = 16000, amp: float = 0.35) -> bytes:
    n = int(rate * ms / 1000)
    samples = [int(max(-32767, min(32767, math.sin(2 * math.pi * freq * i / rate) * 32767 * amp))) for i in range(n)]
    return struct.pack(f"<{n}h", *samples)


def _silence(ms: int = 600, rate: int = 16000) -> bytes:
    return b"\x00\x00" * int(rate * ms / 1000)


def test_wav_roundtrip_and_resample():
    pcm = _tone(ms=100, rate=16000)
    wav_bytes = pcm_to_wav(pcm, 16000)
    decoded, rate = read_wav_bytes(wav_bytes)
    assert rate == 16000
    assert decoded == pcm
    down = resample(pcm, 16000, 8000)
    assert len(down) == len(pcm) // 2


def test_vad_detects_speech_and_silence():
    silence = _silence(ms=300)
    speech = _tone(ms=400, amp=0.4)
    assert rms_dbfs(silence) <= -100.0
    assert rms_dbfs(speech) > -20.0
    assert not heard_speech(silence, 16000)
    assert heard_speech(speech, 16000)

    vad = EnergyVAD(rate=16000, start_ms=90, hangover_ms=240)
    step = 16000 * 30 // 1000 * 2
    stream = silence + speech + _silence(ms=400)
    events = []
    for i in range(0, len(stream), step):
        events.extend(vad.feed(stream[i : i + step]))
    kinds = [e.kind for e in events]
    assert "start" in kinds and "end" in kinds


def test_clean_transcript_and_stop_words():
    assert clean_transcript("[BLANK_AUDIO] (coughing)") == ""
    assert clean_transcript("Hello [laughter] world!") == "Hello world!"
    assert is_stop("stop")
    assert is_stop("Hey Soul, please stop.")
    assert is_stop("arrête")
    assert is_stop("रुको")
    assert is_stop("توقف")
    assert not is_stop("stop the timer")


def test_voice_pipeline_emits_final():
    async def _gen():
        stream = _silence(ms=150) + _tone(ms=450, amp=0.4) + _silence(ms=700)
        step = 16000 * 30 // 1000 * 2
        for i in range(0, len(stream), step):
            yield stream[i : i + step], 16000

    finals = []
    pipeline = VoicePipeline(stt=FakeSTT("open downloads folder now"), on_final=lambda t: finals.append(t))
    events = asyncio.run(pipeline.run(_gen()))
    assert finals
    assert any(e.kind == "final" for e in events)


def test_audio_api_endpoints(tmp_path, monkeypatch):
    monkeypatch.setattr(audio_svc, "AUDIO_CONFIG_FILE", tmp_path / "audio.json")
    client = TestClient(app)

    st = client.get("/api/assistant/audio/status")
    assert st.status_code == 200
    body = st.json()
    assert "mic_available" in body and "engines" in body and "languages" in body

    cfg = client.post("/api/assistant/audio/config", json={"mode": "backend", "stt_engine": "auto", "language": "en"})
    assert cfg.status_code == 200
    assert cfg.json()["config"]["mode"] == "backend"
    assert cfg.json()["config"]["language"] == "en"

    # Silent WAV short-circuits through VAD gate without hitting any external STT
    silent_b64 = base64.b64encode(pcm_to_wav(_silence(ms=300), 16000)).decode("ascii")
    res_silent = client.post("/api/assistant/audio/transcribe", json={"audio_base64": silent_b64})
    assert res_silent.status_code == 200
    assert res_silent.json()["heard_speech"] is False
    assert res_silent.json()["engine"] == "vad-gate"

    # Speech WAV with fake STT engine transcribes cleanly
    speech_b64 = base64.b64encode(pcm_to_wav(_tone(ms=1000, amp=0.4), 16000)).decode("ascii")
    res_speech = client.post(
        "/api/assistant/audio/transcribe",
        json={"audio_base64": speech_b64, "engine": "fake:hey soul stop"},
    )
    assert res_speech.status_code == 200
    data = res_speech.json()
    assert data["heard_speech"] is True
    assert data["is_stop"] is True
    assert "stop" in data["text"]


def test_whisper_turbo_engine_is_offered_and_preferred(monkeypatch):
    from features.assistant.audio import whisper_turbo
    from features.assistant.audio.stt import make_stt

    stt = make_stt(whisper_turbo.spec("large-v3-turbo"), language="ta-IN")
    assert isinstance(stt, whisper_turbo.WhisperTurbo)
    assert stt.model == "large-v3-turbo" and stt.language == "ta" and not stt.key_missing
    assert whisper_turbo.WhisperTurbo().language == "en"
    assert make_stt(whisper_turbo.spec("small.en"), language="ta").language == "en"

    monkeypatch.setattr(whisper_turbo, "status", lambda name: (True, "Ready"))
    monkeypatch.setattr(whisper_turbo, "warm", lambda name: None)
    svc = audio_svc.AssistantAudioService()
    engines = svc._available_engines(audio_svc._read_config())
    assert engines["whisper"]["ready"]
    assert svc._pick_engine_name({"stt_engine": "auto"}, engines) == "whisper"


def test_whisper_model_setting_is_checked(tmp_path, monkeypatch):
    monkeypatch.setattr(audio_svc, "AUDIO_CONFIG_FILE", tmp_path / "audio.json")
    svc = audio_svc.AssistantAudioService()
    assert svc.set_config(whisper_model="small.en")["whisper_model"] == "small.en"
    try:
        svc.set_config(whisper_model="huge")
    except audio_svc.AudioError as exc:
        assert exc.status == 400
    else:
        raise AssertionError("bad model name was accepted")
