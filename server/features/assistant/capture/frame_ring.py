"""Thread-safe ring buffer of recent timestamped screen frames."""

from __future__ import annotations

import threading
from collections import deque

from .change_gate import Frame


class FrameRing:
    def __init__(self, size: int = 8):
        self._frames: deque[Frame] = deque(maxlen=size)
        self._lock = threading.Lock()
        self._seq = 0
        self.last_changed_t: float | None = None
        self.changes = 0

    def push(self, frame: Frame, *, seq: int | None = None) -> Frame:
        with self._lock:
            self._seq = self._seq + 1 if seq is None else seq
            frame.seq = self._seq
            self._frames.append(frame)
            if frame.changed:
                self.last_changed_t = frame.t
                self.changes += 1
        return frame

    def latest(self, n: int = 1) -> list[Frame]:
        with self._lock:
            return list(self._frames)[-n:] if n > 0 else []

    def newest(self) -> Frame | None:
        with self._lock:
            return self._frames[-1] if self._frames else None

    @property
    def seq(self) -> int:
        with self._lock:
            return self._seq

    def changed_after(self, t: float) -> Frame | None:
        with self._lock:
            for f in self._frames:
                if f.changed and f.t > t:
                    return f
        return None
