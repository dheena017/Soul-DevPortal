"""Screen capture helpers: change gating and rolling frame ring buffer."""

from .change_gate import ChangeGate, Frame, diff_score, downscale, encode_jpeg, fit_size, thumbnail
from .frame_ring import FrameRing

__all__ = [
    "ChangeGate",
    "Frame",
    "FrameRing",
    "diff_score",
    "downscale",
    "encode_jpeg",
    "fit_size",
    "thumbnail",
]
