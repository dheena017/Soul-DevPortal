"""High-signal inspection for destructive or dangerous shell/terminal commands."""

from __future__ import annotations

import re
from typing import Optional

_DANGEROUS_PATTERNS: list[tuple[re.Pattern[str], str]] = [
    (re.compile(r"\brm\s+(?:-[a-z]*r[a-z]*f[a-z]*|-[a-z]*f[a-z]*r[a-z]*|-r\s+-f|-f\s+-r)\s+(?:/|~|\$HOME|\*|[A-Za-z]:[\\/])", re.I),
     "recursive force-delete of a root, home, or wildcard directory"),
    (re.compile(r"\b(?:del|erase)\s+(?:/[fqs]+\s+)+[\"']?[A-Za-z]:[\\/]", re.I),
     "recursive force-delete of a Windows drive path"),
    (re.compile(r"\brmdir\s+/s\b|\brd\s+/s\b|\bremove-item\b(?=.*-recurse\b)(?=.*-force\b)", re.I),
     "recursive directory deletion"),
    (re.compile(r"\bformat\s+[A-Za-z]:|\bdiskpart\b|\bclear-disk\b|\bformat-volume\b", re.I),
     "disk formatting or partitioning command"),
    (re.compile(r"\b(?:shutdown|restart-computer|stop-computer)\b", re.I),
     "system shutdown or restart command"),
    (re.compile(r"\breg\s+delete\b|\bremove-itemproperty\b.*hklm:", re.I),
     "Windows registry deletion"),
    (re.compile(r"\b(?:powershell|pwsh)(?:\.exe)?\b.*\s-(?:e|enc|encodedcommand)\s+[A-Za-z0-9+/=]{16,}", re.I),
     "encoded PowerShell command"),
    (re.compile(r"\b(?:curl|wget|iwr|irm|invoke-webrequest|invoke-restmethod)\b.*\|\s*(?:sh|bash|zsh|pwsh|powershell|iex|invoke-expression)\b|\b(?:iex|invoke-expression)\s*\(\s*(?:irm|iwr|invoke-restmethod|invoke-webrequest)\b", re.I),
     "download-and-execute remote script"),
    (re.compile(r"\bsc\s+(?:stop|delete|config)\s+(?:windefend|mpssvc|wscsvc)\b|\bset-mppreference\b.*disablerealtimemonitoring", re.I),
     "disabling Windows Defender or firewall"),
    (re.compile(r"\b(?:bcdedit|vssadmin\s+delete\s+shadows|wbadmin\s+delete)\b", re.I),
     "boot configuration or backup shadow deletion"),
    (re.compile(r"\bnet\s+user\b.*\s/add\b|\bnet\s+localgroup\s+administrators\b", re.I),
     "modifying local user accounts or administrators group"),
    (re.compile(r"\bgit\s+(?:push\s+(?:--force|-f)\b|reset\s+--hard\b|clean\s+-[a-z]*f)", re.I),
     "destructive Git command"),
    (re.compile(r"\b(?:drop\s+(?:table|database|schema)|truncate\s+table)\b", re.I),
     "destructive SQL statement"),
    (re.compile(r"\bcipher\s+/w:\b|\bsdelete\b", re.I),
     "secure wipe of free disk space or files"),
]


def inspect_terminal_text(text: str) -> Optional[str]:
    """Return a plain-English warning if text matches a high-risk command, else None."""
    cleaned = " ".join((text or "").split())
    if not cleaned:
        return None
    for pattern, reason in _DANGEROUS_PATTERNS:
        if pattern.search(cleaned):
            return reason
    return None


def is_dangerous_command(text: str) -> bool:
    """True if text contains a known destructive or security-weakening command."""
    return inspect_terminal_text(text) is not None
