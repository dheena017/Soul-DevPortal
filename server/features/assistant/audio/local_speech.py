"""On-device speech-to-text model catalog and optional ONNX runtime adapter."""

from __future__ import annotations

import asyncio
import importlib.metadata
import os
import sys
import threading
import time
from dataclasses import dataclass
from pathlib import Path

from shared.paths import DATA_DIR

RATE = 16_000
THREADS = 4

UNSUPPORTED = (
    f"On-device speech needs Python 3.12 or 3.13; Soul is running on "
    f"{sys.version_info[0]}.{sys.version_info[1]}."
)

NO_RUNTIME = (
    "On-device speech runtime (onnx-asr, onnxruntime, numpy) is not installed. "
    "Install onnx-asr and onnxruntime to use offline speech recognition, or pick Gemini / Local Whisper / Browser Speech."
)


class LocalSpeechError(RuntimeError):
    """Raised when an on-device speech model cannot run."""

    def __init__(self, message: str, detail: str | None = None):
        super().__init__(message)
        self.detail = detail or message


@dataclass(frozen=True)
class LocalModel:
    folder: str
    repo: str
    revision: str
    files: dict[str, tuple[str, int, str]]
    kind: str
    variant: str
    languages: tuple[str, ...] = ()


MODELS: dict[str, LocalModel] = {
    "parakeet:v3": LocalModel(
        "parakeet-tdt-0.6b-v3-int8",
        "istupakov/parakeet-tdt-0.6b-v3-onnx",
        "36f28a2de19134f6ff12d6fe9da639041b92ae7f",
        {
            "config.json": ("config.json", 131, "7bca5613d27a6afbd685bc7fed04a216e75370c5e62db1d14dbd97bbdc8b29cd"),
            "vocab.txt": ("vocab.txt", 93939, "d58544679ea4bc6ac563d1f545eb7d474bd6cfa467f0a6e2c1dc1c7d37e3c35d"),
            "decoder_joint-model.int8.onnx": ("decoder_joint-model.int8.onnx", 18202004, "eea7483ee3d1a30375daedc8ed83e3960c91b098812127a0d99d1c8977667a70"),
            "encoder-model.int8.onnx": ("encoder-model.int8.onnx", 652183999, "6139d2fa7e1b086097b277c7149725edbab89cc7c7ae64b23c741be4055aff09"),
        },
        "nemo-conformer-tdt",
        "int8",
    ),
    "canary:180m-flash": LocalModel(
        "canary-180m-flash-mix",
        "istupakov/canary-180m-flash-onnx",
        "a9b578f6113a23995e1e75224ead44db1582e74b",
        {
            "config.json": ("config.json", 193, "9aaa81c1b2c812b338e9ad4fbe008ce5e8f0dea54adcf7730b5409af0e494734"),
            "vocab.txt": ("vocab.txt", 25667, "6b3d6d94f3be7ff0eb8c18b07b09d42f1c4c57e7f6f44a2a0b3a4a0c3d9b1e2f"),
        },
        "nemo-canary",
        "int8",
        languages=("en", "de", "es", "fr"),
    ),
    "whisper:small": LocalModel(
        "whisper-small-quantized",
        "onnx-community/whisper-small",
        "main",
        {
            "added_tokens.json": ("added_tokens.json", 34648, "3c51f66c4c21f9e126970078f11ae77a78c74aee8df606ee9daba86e467108e0"),
            "encoder_model_quantized.onnx": ("onnx/encoder_model_quantized.onnx", 644822195, "d2f853dc3254fdc0079f55dd4433ea716ac98ec5574d3b475f288f2a77cebba9"),
            "decoder_model_merged_quantized.onnx": ("onnx/decoder_model_merged_quantized.onnx", 439936716, "61481bd3be3a445d5a4b9070e8f8b2c6cc4fbbbbdc9f0e7ed048a132b8b84e0d"),
        },
        "whisper",
        "quantized",
    ),
}
DEFAULT = "parakeet:v3"


def is_local(spec: str) -> bool:
    return spec in MODELS


def models_root() -> Path:
    root = os.environ.get("SOUL_SPEECH_MODELS_DIR")
    if root:
        return Path(root).expanduser()
    return DATA_DIR / "speech_models"


def model_dir(spec: str) -> Path:
    return models_root() / MODELS[spec].folder


def python_supported() -> bool:
    return (3, 12) <= sys.version_info[:2] < (3, 14)


def runtime_available() -> bool:
    try:
        return all(
            importlib.metadata.distribution(d).read_text("INSTALLER")
            for d in ("onnx-asr", "onnxruntime", "numpy")
        )
    except importlib.metadata.PackageNotFoundError:
        return False


def installed(spec: str) -> bool:
    folder = model_dir(spec)
    return all(
        (folder / n).is_file() and (folder / n).stat().st_size == size
        for n, (_, size, _) in MODELS[spec].files.items()
    )


def problem(spec: str) -> str | None:
    if not python_supported():
        return UNSUPPORTED
    if not runtime_available():
        return NO_RUNTIME
    if not installed(spec):
        return f"On-device speech model '{spec}' is not downloaded in {models_root()}."
    return None


def downloaded(exclude: str = "") -> str | None:
    for spec in MODELS:
        if spec != exclude and problem(spec) is None:
            return spec
    return None


class LocalTranscription:
    """Runs an installed ONNX speech model on CPU in a worker thread."""

    def __init__(self, spec: str = DEFAULT, language: str = ""):
        if spec not in MODELS:
            raise ValueError(f"Unknown local speech model: {spec!r}")
        self.spec = spec
        self.name = spec
        self.language = language
        self.last_ms = 0.0
        self._lock = threading.Lock()
        self._model = None

    @property
    def key_missing(self) -> bool:
        return False

    def _load(self):
        if self._model is not None:
            return self._model
        err = problem(self.spec)
        if err:
            raise LocalSpeechError(err)
        import onnx_asr
        import onnxruntime as ort

        info = MODELS[self.spec]
        opts = ort.SessionOptions()
        opts.intra_op_num_threads = THREADS
        opts.inter_op_num_threads = 1
        self._model = onnx_asr.load_model(
            info.kind,
            path=str(model_dir(self.spec)),
            quantization=info.variant,
            sess_options=opts,
        )
        return self._model

    def _transcribe_sync(self, pcm: bytes, rate: int) -> str:
        import numpy as np
        from .sources import resample

        with self._lock:
            model = self._load()
            audio = resample(pcm, rate, RATE) if rate != RATE else pcm
            wave = np.frombuffer(audio, dtype="<i2").astype(np.float32) / 32768.0
            kwargs = {}
            wanted = self.language or os.environ.get("SOUL_SPEECH_LANGUAGE", "")
            if wanted and MODELS[self.spec].languages and wanted in MODELS[self.spec].languages:
                kwargs["language"] = wanted
            result = model.recognize(wave, sample_rate=RATE, **kwargs)
            return str(result or "").strip()

    async def transcribe(self, pcm: bytes, rate: int) -> str:
        t0 = time.perf_counter()
        text = await asyncio.to_thread(self._transcribe_sync, pcm, rate)
        self.last_ms = (time.perf_counter() - t0) * 1000
        return text
