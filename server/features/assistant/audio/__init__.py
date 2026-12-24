"""Soul Assistant native audio pipeline: VAD, sources, utterance cleaning, STT, and audio service."""

from .service import AssistantAudioService, AudioError, audio_service
from .sources import CHUNK_MS, mic_available, mic_chunks, read_wav, read_wav_bytes, resample, wav_chunks, write_wav
from .stt import FakeSTT, LANGUAGES, make_stt
from .utterance import clean_transcript, heard_speech, is_stop
from .vad import EnergyVAD, rms_dbfs
from .pipeline import VoiceEvent, VoicePipeline

__all__ = [
    "AssistantAudioService",
    "AudioError",
    "CHUNK_MS",
    "EnergyVAD",
    "FakeSTT",
    "LANGUAGES",
    "VoiceEvent",
    "VoicePipeline",
    "audio_service",
    "clean_transcript",
    "heard_speech",
    "is_stop",
    "make_stt",
    "mic_available",
    "mic_chunks",
    "read_wav",
    "read_wav_bytes",
    "resample",
    "rms_dbfs",
    "wav_chunks",
    "write_wav",
]
