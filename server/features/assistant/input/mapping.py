"""Screenshot pixels <-> global display points mapping."""

from __future__ import annotations

from dataclasses import dataclass

from .win32 import DisplayGeometry


@dataclass(frozen=True)
class Mapping:
    shot_w: int
    shot_h: int
    origin_x: float
    origin_y: float
    width_pt: float
    height_pt: float
    display_id: int = 1

    @classmethod
    def for_geometry(cls, shot_w: int, shot_h: int, display: DisplayGeometry | None = None) -> "Mapping":
        d = display or DisplayGeometry(1, 0.0, 0.0, float(shot_w), float(shot_h), 1.0, True)
        if shot_w <= 0 or shot_h <= 0 or d.width_pt <= 0 or d.height_pt <= 0:
            raise ValueError("Mapping dimensions must be positive.")
        return cls(shot_w, shot_h, d.x, d.y, d.width_pt, d.height_pt, d.display_id)

    def to_global(self, x: float, y: float) -> tuple[float, float]:
        x = min(max(x, 0), self.shot_w - 1)
        y = min(max(y, 0), self.shot_h - 1)
        gx = self.origin_x + (x + 0.5) * self.width_pt / self.shot_w
        gy = self.origin_y + (y + 0.5) * self.height_pt / self.shot_h
        return round(gx, 1), round(gy, 1)

    def to_shot(self, gx: float, gy: float) -> tuple[int, int] | None:
        lx, ly = gx - self.origin_x, gy - self.origin_y
        if not (0 <= lx < self.width_pt and 0 <= ly < self.height_pt):
            return None
        return int(lx * self.shot_w / self.width_pt), int(ly * self.shot_h / self.height_pt)

    def scale_delta(self, dx: float, dy: float) -> tuple[float, float]:
        return dx * self.width_pt / self.shot_w, dy * self.height_pt / self.shot_h
