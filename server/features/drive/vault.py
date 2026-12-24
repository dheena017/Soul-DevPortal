"""Encryption for Drive: one random master key, locked with the user's password."""

from __future__ import annotations

import base64
import hashlib
import hmac
import os
import unicodedata

from cryptography.exceptions import InvalidTag
from cryptography.hazmat.primitives.ciphers import Cipher, algorithms, modes
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives.kdf.scrypt import Scrypt

from .index_store import DriveError

MIN_PASSWORD = 8
SCRYPT = {"n": 2**16, "r": 8, "p": 1}
NONCE = 12


def _b64(data: bytes) -> str:
    return base64.b64encode(data).decode("ascii")


def _unb64(text: str) -> bytes:
    return base64.b64decode(text, validate=True)


def _derive(master: bytes, purpose: bytes) -> bytes:
    """Separate keys for files, sealed data and the public key id."""
    return hmac.new(master, b"drive/1/" + purpose, hashlib.sha256).digest()


def _password_key(password: str, salt: bytes, n: int, r: int, p: int) -> bytes:
    secret = unicodedata.normalize("NFC", password).encode("utf-8", "surrogatepass")
    return Scrypt(salt=salt, length=32, n=n, r=r, p=p).derive(secret)


def key_id(master: bytes) -> str:
    return _derive(master, b"id").hex()[:16]


def create_vault(password: str) -> tuple[bytes, dict]:
    master = os.urandom(32)
    return master, rewrap(master, password)


def rewrap(master: bytes, password: str) -> dict:
    if len(unicodedata.normalize("NFC", password)) < MIN_PASSWORD:
        raise DriveError(f"The password needs at least {MIN_PASSWORD} characters.", 422, "weak_password")
    salt, nonce, kid = os.urandom(16), os.urandom(NONCE), key_id(master)
    locked = AESGCM(_password_key(password, salt, **SCRYPT)).encrypt(nonce, master, kid.encode())
    return {
        "v": 1, "kdf": "scrypt", **SCRYPT,
        "salt": _b64(salt), "nonce": _b64(nonce), "key": _b64(locked), "key_id": kid,
    }


def open_vault(wrapped: dict, password: str) -> bytes:
    damaged = DriveError("The encryption details are damaged or not supported.", 422, "bad_vault")
    try:
        n, r, p = (wrapped[k] for k in ("n", "r", "p"))
        salt, nonce, locked = (_unb64(wrapped[k]) for k in ("salt", "nonce", "key"))
        kid = wrapped["key_id"].encode()
        # Limits stop a tampered backup from eating all memory or weakening the key.
        valid = (
            wrapped["v"] == 1 and wrapped["kdf"] == "scrypt" and all(type(x) is int for x in (n, r, p))
            and 2**14 <= n <= 2**18 and n & (n - 1) == 0 and r == 8 and 1 <= p <= 4
            and len(salt) >= 16 and len(nonce) == NONCE and len(locked) == 48
        )
    except (KeyError, TypeError, ValueError, AttributeError):
        raise damaged from None
    if not valid:
        raise damaged
    try:
        return AESGCM(_password_key(password, salt, n, r, p)).decrypt(nonce, locked, kid)
    except InvalidTag:
        raise DriveError("The password is not right.", 403, "wrong_password") from None


def new_iv() -> str:
    return _b64(os.urandom(16))


def ctr(master: bytes, iv_b64: str, offset: int = 0):
    """AES-CTR stream that starts at any byte of the file. Encrypting and decrypting are the same."""
    if offset < 0:
        raise ValueError("offset must not be negative")
    try:
        iv = _unb64(iv_b64)
    except (TypeError, ValueError):
        iv = b""
    if len(iv) != 16:
        raise DriveError("The encryption details of this file are damaged.", 422, "bad_iv")
    counter = (int.from_bytes(iv, "big") + offset // 16) % 2**128
    stream = Cipher(algorithms.AES(_derive(master, b"file")), modes.CTR(counter.to_bytes(16, "big"))).encryptor()
    stream.update(bytes(offset % 16))
    return stream


def seal(master: bytes, data: bytes) -> str:
    nonce = os.urandom(NONCE)
    return _b64(nonce + AESGCM(_derive(master, b"seal")).encrypt(nonce, data, None))


def unseal(master: bytes, text: str) -> bytes:
    try:
        raw = _unb64(text)
        return AESGCM(_derive(master, b"seal")).decrypt(raw[:NONCE], raw[NONCE:], None)
    except (InvalidTag, TypeError, ValueError):
        raise DriveError("This data cannot be opened with the current key.", 403, "bad_seal") from None
