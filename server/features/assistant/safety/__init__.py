"""Safety primitives: Esc-twice killswitch, cross-process acting lock, and command inspection."""

from .acting_lock import AgentActing, LockUnavailable, acting_lock, lock_path
from .command_gate import inspect_terminal_text, is_dangerous_command
from .killswitch import KillSwitch

__all__ = [
    "AgentActing",
    "KillSwitch",
    "LockUnavailable",
    "acting_lock",
    "inspect_terminal_text",
    "is_dangerous_command",
    "lock_path",
]
