"""Small encrypted store for secrets on this computer (Telegram keys, session, remembered key)."""

from __future__ import annotations

import base64
import ctypes
import json
import logging
import os
import threading
import time
from pathlib import Path

from cryptography.hazmat.primitives.ciphers.aead import AESGCM

log = logging.getLogger("drive.secrets")

USE_DPAPI = os.name == "nt"
NO_PROMPT = 0x1  # CRYPTPROTECT_UI_FORBIDDEN


class _Blob(ctypes.Structure):
    _fields_ = [("size", ctypes.c_uint32), ("data", ctypes.c_void_p)]


def _dpapi(function: str, data: bytes, entropy: bytes) -> bytes:
    crypt32 = ctypes.WinDLL("crypt32", use_last_error=True)
    kernel32 = ctypes.WinDLL("kernel32")
    kernel32.LocalFree.argtypes = [ctypes.c_void_p]
    kernel32.LocalFree.restype = ctypes.c_void_p
    call = getattr(crypt32, function)
    call.argtypes = [
        ctypes.POINTER(_Blob), ctypes.c_void_p, ctypes.POINTER(_Blob), ctypes.c_void_p,
        ctypes.c_void_p, ctypes.c_uint32, ctypes.POINTER(_Blob),
    ]
    call.restype = ctypes.c_int

    buffers = [ctypes.create_string_buffer(raw, len(raw) or 1) for raw in (data, entropy)]
    source = _Blob(len(data), ctypes.addressof(buffers[0]))
    extra = _Blob(len(entropy), ctypes.addressof(buffers[1]))
    result = _Blob()
    if not call(ctypes.byref(source), None, ctypes.byref(extra), None, None, NO_PROMPT, ctypes.byref(result)):
        raise OSError(ctypes.get_last_error(), "Windows could not protect or open a saved secret")
    try:
        return ctypes.string_at(result.data, result.size)
    finally:
        kernel32.LocalFree(result.data)


class SecretBox:
    def __init__(self, path):
        self._path = Path(path)
        self._backup_path = self._path.with_name(self._path.name + ".bak")
        self._key_path = self._path.with_name(self._path.name + ".key")
        self._lock = threading.RLock()

    def has(self, name: str) -> bool:
        with self._lock:
            return name in self._load()

    def get(self, name: str) -> str | None:
        with self._lock:
            values = self._load()
            if name not in values:
                return None
            try:
                return self._open(name, base64.b64decode(values[name])).decode("utf-8")
            except Exception as exc:  # damaged, or saved by another Windows user
                log.warning("Could not decrypt saved secret '%s' (%s); keeping value intact.", name, type(exc).__name__)
                return None

    def set(self, name: str, value: str | None) -> None:
        with self._lock:
            values = self._load()
            if value is None:
                if values.pop(name, None) is None:
                    return
            else:
                values[name] = base64.b64encode(self._protect(name, value.encode("utf-8"))).decode("ascii")
            self._save(values)

    def clear(self) -> None:
        with self._lock:
            self._path.unlink(missing_ok=True)
            self._backup_path.unlink(missing_ok=True)
            self._key_path.unlink(missing_ok=True)

    def _load(self) -> dict:
        for candidate in (self._path, self._backup_path):
            try:
                values = json.loads(candidate.read_text("utf-8"))
            except FileNotFoundError:
                continue
            except ValueError as exc:
                log.warning("Secret file '%s' is unreadable (%s).", candidate.name, type(exc).__name__)
                continue
            if isinstance(values, dict):
                if candidate == self._backup_path:
                    log.warning("Recovered saved secrets from backup '%s'.", candidate.name)
                return values
        return {}

    def _save(self, values: dict) -> None:
        self._path.parent.mkdir(parents=True, exist_ok=True)
        payload = json.dumps(values)
        temp = self._path.with_name(self._path.name + ".tmp")
        with os.fdopen(os.open(temp, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600), "w", encoding="utf-8") as file:
            file.write(payload)
            file.flush()
            os.fsync(file.fileno())
        for attempt in range(5):
            try:
                os.replace(temp, self._path)
                break
            except PermissionError:  # a virus scanner may hold the file for a moment
                if attempt == 4:
                    raise
                time.sleep(0.05)
        try:
            with os.fdopen(os.open(self._backup_path, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600), "w", encoding="utf-8") as bak:
                bak.write(payload)
                bak.flush()
                os.fsync(bak.fileno())
        except OSError as exc:
            log.warning("Could not write secrets backup '%s' (%s).", self._backup_path.name, type(exc).__name__)

    # The name is mixed in, so one saved value cannot be passed off as another.
    def _protect(self, name: str, data: bytes) -> bytes:
        if USE_DPAPI:
            return _dpapi("CryptProtectData", data, name.encode())
        nonce = os.urandom(12)
        return nonce + AESGCM(self._file_key(create=True)).encrypt(nonce, data, name.encode())

    def _open(self, name: str, data: bytes) -> bytes:
        if USE_DPAPI:
            return _dpapi("CryptUnprotectData", data, name.encode())
        return AESGCM(self._file_key()).decrypt(data[:12], data[12:], name.encode())

    def _file_key(self, create: bool = False) -> bytes:
        if create and not self._key_path.exists():
            self._key_path.parent.mkdir(parents=True, exist_ok=True)
            with os.fdopen(os.open(self._key_path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), "wb") as file:
                file.write(AESGCM.generate_key(256).hex().encode())
        return bytes.fromhex(self._key_path.read_text("ascii"))
