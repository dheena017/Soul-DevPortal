"""Cross-process exclusive lock so only one Soul assistant acts on this computer at a time."""

from __future__ import annotations

import os
from contextlib import contextmanager
from pathlib import Path
from typing import Iterator

from shared.paths import DATA_DIR

try:
    import fcntl
except ImportError:
    fcntl = None
try:
    import msvcrt
except ImportError:
    msvcrt = None

FILE_NAME = "assistant_acting.lock"
MESSAGE = (
    "Another Soul assistant session is currently controlling this computer. "
    "Stop it first (Esc twice or Stop button), then try again."
)


class AgentActing(ValueError):
    """Raised when another process holds the acting lock."""

    def __init__(self, message: str = MESSAGE):
        super().__init__(message)


class LockUnavailable(AgentActing):
    """Raised when the acting lock file cannot be created or opened."""

    def __init__(self, exc: OSError):
        why = exc.strerror or type(exc).__name__
        super().__init__(
            f"Soul cannot create its acting lock ({why}), so desktop control will not run. "
            "Check that the data folder is writable, then try again."
        )


def lock_path() -> Path:
    return DATA_DIR / FILE_NAME


def _try_lock(fd: int) -> bool:
    if fcntl is not None:
        try:
            fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError:
            return False
        return True
    if msvcrt is not None:
        os.lseek(fd, 0, os.SEEK_SET)
        try:
            msvcrt.locking(fd, msvcrt.LK_NBLCK, 1)
        except OSError:
            return False
        return True
    return True


@contextmanager
def acting_lock() -> Iterator[None]:
    """Hold the exclusive acting lock for the duration of the block."""
    path = lock_path()
    try:
        path.parent.mkdir(parents=True, exist_ok=True)
        fd = os.open(path, os.O_CREAT | os.O_RDWR, 0o600)
    except OSError as exc:
        raise LockUnavailable(exc) from None
    try:
        if not _try_lock(fd):
            raise AgentActing()
        try:
            yield
        finally:
            if fcntl is None and msvcrt is not None:
                try:
                    os.lseek(fd, 0, os.SEEK_SET)
                    msvcrt.locking(fd, msvcrt.LK_UNLCK, 1)
                except OSError:
                    pass
    finally:
        os.close(fd)
