"""
Hides passwords, keys and tokens in text before the portal shows it.

Adapted from Freefall (src/freefall/redact.py), MIT License, Copyright (c) 2026 Freefall
contributors. See THIRD_PARTY_NOTICES.md. Added here: GitHub tokens and keys from .env files.
"""

from __future__ import annotations

import os
import re
from pathlib import Path
from typing import Iterable, List

MARK = "[redacted]"
_SECRET_SUFFIXES = ("_API_KEY", "_KEY", "_TOKEN", "_SECRET", "_PASSWORD")
_MIN_SECRET_LEN = 8  # shorter values would also hide ordinary words

# Auth schemes beyond Bearer/Basic (compat gateways echo these back): after
# `Authorization:` the token is the word AFTER the scheme, not the scheme itself.
_AUTH_SCHEMES = (
    r"(?:Token|ApiKey|API-Key|OAuth|Digest|Negotiate|Hawk|Mutual|HOBA"
    r"|MAC|HMAC|AWS4-HMAC-SHA256|SCRAM-SHA-[0-9]+)"
)
_TOKEN = re.compile(r"\S+")


def _scrub_url_credentials(match: re.Match[str]) -> str:
    """user:password@ in a URL (a proxy URL in a connection error). The
    password may hold "/" or "@", so scrub from the first :// to the last "@"
    of the whitespace-free token; the host and port after it stay readable.
    find/rfind keep this linear (the regex ://\\S*@ was quadratic)."""
    token = match.group(0)
    start = token.find("://")
    if start < 0:
        return token
    at = token.rfind("@")
    if at < start + 3:
        return token
    return token[:start] + "://" + MARK + token[at:]


_PATTERNS: list[tuple[re.Pattern[str], str]] = [
    # Authorization: Bearer <token>, Basic <token>
    (re.compile(r"\b(Bearer|Basic)\s+[A-Za-z0-9._~+/=\-]{6,}", re.I), r"\1 " + MARK),
    # Authorization: <scheme> <token> — scrub the token, keep the scheme word, so
    # the value pattern below cannot eat the scheme and leave the token plain.
    (re.compile(r"(authorization\"?\s*[:=]\s*\"?" + _AUTH_SCHEMES + r"\s+)[^\s\"',;&}]{6,}", re.I), r"\1" + MARK),
    # Authorization: a scheme not listed above. An unknown scheme cannot be
    # told apart from the token, so nothing of the value survives (checking
    # only the first word let a long scheme be eaten and its token stay).
    (
        re.compile(
            r"(authorization\"?\s*[:=]\s*\"?)"
            r"(?!\s*(?:(?:Bearer|Basic)|" + _AUTH_SCHEMES + r")\b)[^\r\n\"']+",
            re.I,
        ),
        r"\1" + MARK,
    ),
    # ?key=... &api_key=... &access_token=..., and the signature of a signed
    # URL (?sig=... in Azure SAS, X-Amz-Signature / X-Goog-Signature): anyone
    # holding a signed URL can use it until it expires.
    (
        re.compile(
            r"([?&;](?:key|api[_-]?key|apikey|access[_-]?token|token|secret|sig|signature"
            r"|x-amz-signature|x-amz-security-token|x-amz-credential|x-goog-signature|x-goog-credential)=)"
            r"[^&\s\"'<>]+",
            re.I,
        ),
        r"\1" + MARK,
    ),
    # api-key: ..., x-api-key=..., "api_key": "...", Authorization: <raw token>
    (
        re.compile(
            r"((?:x-goog-api-key|x-api-key|api[_-]?key|access[_-]?token|authorization)\"?\s*[:=]\s*\"?)"
            r"(?!Bearer\b|Basic\b|" + _AUTH_SCHEMES + r"\b)[^\s\"',;&}]{6,}",
            re.I,
        ),
        r"\1" + MARK,
    ),
    # Signature=... outside a query (AWS SigV4 "Authorization: ... Signature=<hex>"
    # quoted in a message), and Azure connection-string secrets: AccountKey=,
    # SharedAccessKey=, SharedAccessSignature=. Base64 values hold "/", "+" and
    # "=", so the value runs to the next separator, not the next non-word.
    (
        re.compile(
            r"(\b(?:signature|accountkey|sharedaccesskey|sharedaccesssignature)\"?\s*=\s*\"?)[^\s\"',;&}]{6,}",
            re.I,
        ),
        r"\1" + MARK,
    ),
    # OpenAI, OpenRouter, Anthropic, DashScope style: sk-..., sk-or-v1-..., sk-ant-...
    (re.compile(r"\bsk-[A-Za-z0-9_\-]{8,}"), MARK),
    # Slack tokens: xoxb- (bot), xoxp- (user), xoxa-, xoxo-, xoxs-, xoxr-
    (re.compile(r"\bxox[abposr]-[A-Za-z0-9\-]{8,}"), MARK),
    # Vercel AI Gateway keys
    (re.compile(r"\bvck_[A-Za-z0-9_\-]{16,}"), MARK),
    # GitHub tokens
    (re.compile(r"\b(?:gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,})"), MARK),
    # Google API keys
    (re.compile(r"\bAIza[0-9A-Za-z_\-]{30,}"), MARK),
    # JWTs: three base64url segments, the first carrying the {"alg"... header (eyJ...)
    (re.compile(r"\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{4,}\.[A-Za-z0-9_-]{4,}"), MARK),
]


def _is_secret(name: str, value: str) -> bool:
    return name.strip().upper().endswith(_SECRET_SUFFIXES) and len(value) >= _MIN_SECRET_LEN


def env_file_secrets(*files: Path) -> List[str]:
    """Values of the secret-looking settings in .env files; missing files are skipped."""
    found: List[str] = []
    for file in files:
        try:
            lines = file.read_text(encoding="utf-8-sig", errors="replace").splitlines()
        except OSError:
            continue
        for line in lines:
            name, _, value = line.strip().removeprefix("export ").partition("=")
            value = value.strip()
            if value[:1] in ("'", '"'):
                value = value[1:].split(value[0], 1)[0]
            else:
                value = value.split(" #", 1)[0].strip()
            if not name.startswith("#") and _is_secret(name, value):
                found.append(value)
    return found


def redact(text: str, extra: Iterable[str] = ()) -> str:
    """The text without known secret values, URL passwords and common token shapes."""
    if not text:
        return text
    # Longest first: replacing a short value first could leave the end of a longer one visible
    known = {v for k, v in os.environ.items() if _is_secret(k, v)} | {v for v in extra if len(v) >= _MIN_SECRET_LEN}
    for value in sorted(known, key=len, reverse=True):
        text = text.replace(value, MARK)
    if "://" in text:
        text = _TOKEN.sub(_scrub_url_credentials, text)
    for pattern, replacement in _PATTERNS:
        text = pattern.sub(replacement, text)
    return text
