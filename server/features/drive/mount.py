"""
Windows File Explorer mounter for Telegram Drive.
Primary mode: rclone + WinFsp (no 50 MB limit, direct upload with --vfs-cache-mode=off by default).
Fallback mode: native Windows WebClient via `net use` (50 MB per file limit).
"""

from __future__ import annotations

import asyncio
import contextlib
import ctypes
import logging
import os
import secrets
import shutil
import socket
import subprocess
from pathlib import Path
from typing import Literal, Optional

import uvicorn

from features.drive.index_store import DriveError
from features.drive.service import DriveService, usable_folder
from features.drive.webdav import create_webdav_app

log = logging.getLogger("drive.mount")

CacheMode = Literal["off", "full"]
_CREATE_NO_WINDOW = getattr(subprocess, "CREATE_NO_WINDOW", 0)
_WINFSP_CANDIDATES = (
    Path(r"C:\Program Files (x86)\WinFsp\bin\winfsp-x64.dll"),
    Path(r"C:\Program Files\WinFsp\bin\winfsp-x64.dll"),
)


def winfsp_installed() -> bool:
    return any(path.exists() for path in _WINFSP_CANDIDATES)


def find_rclone(base_dir: Optional[Path] = None) -> Optional[str]:
    found = shutil.which("rclone")
    if found:
        return found
    candidates = [
        Path.cwd() / "server" / "vendor" / "rclone.exe",
        Path.cwd() / "vendor" / "rclone.exe",
    ]
    if base_dir is not None:
        candidates.insert(0, base_dir / "vendor" / "rclone.exe")
    for path in candidates:
        if path.exists():
            return str(path)
    return None


def _drive_in_use(letter: str) -> bool:
    # Asking Windows for the list does not touch the drives; looking at a mounted one could wait for this server
    if os.name == "nt":
        try:
            return bool(ctypes.windll.kernel32.GetLogicalDrives() >> (ord(letter.upper()) - ord("A")) & 1)
        except (AttributeError, OSError):
            pass
    return os.path.exists(f"{letter}:\\")


def free_drive_letters() -> list[str]:
    return [chr(code) for code in range(ord("D"), ord("Z") + 1) if not _drive_in_use(chr(code))]


def pick_drive_letter(preferred: str = "T", available: Optional[list[str]] = None) -> str:
    clean = (preferred or "T").strip().upper().rstrip(":")[:1]
    if not clean or not ("D" <= clean <= "Z"):
        clean = "T"
    free = free_drive_letters() if available is None else [c.upper()[:1] for c in available]
    if clean in free:
        return clean
    if free:
        return free[0]
    raise DriveError("No free drive letters are available (D–Z).", 409, "no_drive_letter")


def _free_port() -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
        sock.bind(("127.0.0.1", 0))
        return int(sock.getsockname()[1])


class DriveMounter:
    """Manages the local WebDAV server and Windows drive letter mount lifecycle."""

    def __init__(self, service: DriveService, cache_dir: Path, preferred_letter: str = "T"):
        self._service = service
        self._default_cache_dir = cache_dir
        self._cache_dir = cache_dir
        self._cache_size_gb = 10
        self._preferred_letter = preferred_letter
        self._lock = asyncio.Lock()
        self._server: Optional[uvicorn.Server] = None
        self._server_task: Optional[asyncio.Task] = None
        self._proc: Optional[subprocess.Popen] = None
        self._letter: Optional[str] = None
        self._mode: Optional[Literal["rclone", "netuse"]] = None
        self._port: Optional[int] = None
        self._cache_mode: CacheMode = "off"
        self._label: str = "Telegram Drive"
        self._message: Optional[str] = None
        self._log_file = None
        hook = getattr(service, "add_shutdown_hook", None)
        if hook:
            hook(self.close)

    async def close(self) -> None:
        """When the portal stops: no drive letter may stay behind that nothing answers."""
        if self._server is not None or self._proc is not None or self._letter:
            await self.unmount()

    def _is_alive(self) -> bool:
        if self._mode == "rclone" and self._proc is not None:
            if self._proc.poll() is not None:
                return False
            return bool(self._letter)
        if self._mode == "netuse" and self._letter:
            return True
        return False

    def status(self) -> dict:
        mounted = self._is_alive()
        if not mounted and self._mode is not None:
            self._letter = None
            self._mode = None
        rclone_path = find_rclone(self._default_cache_dir.parent)
        has_winfsp = winfsp_installed()
        return {
            "mounted": mounted,
            "letter": self._letter if mounted else None,
            "preferred_letter": self._preferred_letter,
            "mode": self._mode if mounted else None,
            "port": self._port if mounted else None,
            "cache_mode": self._cache_mode,
            "cache_size_gb": self._cache_size_gb,
            "cache_dir": str(self._cache_dir),
            "label": self._label,
            "winfsp_installed": has_winfsp,
            "rclone_installed": bool(rclone_path),
            "rclone_path": rclone_path,
            "free_letters": free_drive_letters(),
            "message": self._message,
        }

    async def _start_webdav(self, label: str, token: Optional[str], prefix: str = "") -> int:
        # Our own socket: no other program can take the port in between, and a failed bind cannot stop the portal
        sock = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
        sock.bind(("127.0.0.1", 0))
        port = int(sock.getsockname()[1])
        app = create_webdav_app(self._service, token=token, label=label, prefix=prefix)
        # No log settings: they are shared with the portal's own server and would change its log
        config = uvicorn.Config(app, log_config=None, lifespan="off")
        config.access_log = False
        server = uvicorn.Server(config)
        server.capture_signals = contextlib.nullcontext  # Ctrl+C belongs to the portal
        task = asyncio.create_task(server.serve(sockets=[sock]))
        self._server = server
        self._server_task = task
        self._port = port
        for _ in range(50):
            if server.started:
                return port
            if task.done():
                sock.close()
                raise DriveError("Could not start the local server for the drive letter.", 500, "webdav_failed")
            await asyncio.sleep(0.05)
        return port

    async def _stop_webdav(self) -> None:
        server, task = self._server, self._server_task
        self._server = None
        self._server_task = None
        self._port = None
        if server is not None:
            server.should_exit = True
        if task is not None:
            try:
                await asyncio.wait_for(task, timeout=5)
            except Exception:
                task.cancel()

    def _run_cmd(self, args: list[str]) -> tuple[bool, str]:
        try:
            proc = subprocess.run(
                args,
                capture_output=True,
                text=True,
                errors="replace",
                timeout=30,
                creationflags=_CREATE_NO_WINDOW,
            )
            return proc.returncode == 0, (proc.stdout + proc.stderr).strip()
        except Exception as exc:
            return False, str(exc)

    async def mount(
        self,
        letter: Optional[str] = None,
        label: Optional[str] = None,
        cache_mode: CacheMode = "off",
        cache_size_gb: int = 10,
        cache_dir: Optional[str] = None,
    ) -> dict:
        async with self._lock:
            if self._is_alive():
                return self.status()
            if os.name != "nt":
                raise DriveError("Drive letter mounting is only available on Windows.", 400, "unsupported_os")

            status = await self._service.status()
            if not status.get("drive"):
                raise DriveError("Choose a drive channel before mounting.", 400, "no_drive")
            if status["encryption"]["has_vault"] and not status["encryption"]["unlocked"]:
                raise DriveError("Unlock this drive before mounting it.", 423, "locked")
            clean_cache_dir = (cache_dir or "").strip()
            if clean_cache_dir:
                await asyncio.to_thread(usable_folder, clean_cache_dir)
            await self._clean_up()  # what is left of a mount whose rclone stopped by itself

            chosen_letter = await asyncio.to_thread(pick_drive_letter, letter or self._preferred_letter)
            drive_label = (label or status["drive"]["title"] or "Telegram Drive").strip()[:64] or "Telegram Drive"
            self._cache_dir = Path(clean_cache_dir) if clean_cache_dir else self._default_cache_dir
            self._cache_size_gb = max(1, min(int(cache_size_gb or 10), 500))
            self._preferred_letter = chosen_letter
            self._label = drive_label
            self._cache_mode = cache_mode
            self._message = None

            token = secrets.token_hex(24)
            # Only from the portal's own folder: a binary next to a cache folder the user typed is not trusted
            rclone_path = find_rclone(self._default_cache_dir.parent)
            has_winfsp = winfsp_installed()
            full = bool(rclone_path and has_winfsp)
            # Windows WebClient cannot send a token, so it gets a secret address instead
            port = await self._start_webdav(drive_label, token if full else None, "" if full else token)

            try:
                if rclone_path and has_winfsp:
                    await self._mount_rclone(
                        rclone_path,
                        chosen_letter,
                        port,
                        token,
                        drive_label,
                        cache_mode,
                        self._cache_size_gb,
                    )
                    self._mode = "rclone"
                    self._letter = chosen_letter
                    self._message = None
                else:
                    if not rclone_path:
                        note = "rclone not found — mounted via Windows WebClient (50 MB file limit). Install rclone for unlimited file sizes."
                    else:
                        note = "WinFsp not found — mounted via Windows WebClient (50 MB file limit). Install WinFsp for unlimited file sizes."
                    await self._mount_netuse(chosen_letter, port, token)
                    self._mode = "netuse"
                    self._letter = chosen_letter
                    self._message = note
            except Exception:
                await self._stop_webdav()
                raise

            return self.status()

    async def _mount_rclone(
        self,
        rclone_path: str,
        letter: str,
        port: int,
        token: str,
        label: str,
        cache_mode: CacheMode,
        cache_size_gb: int,
    ) -> None:
        self._cache_dir.mkdir(parents=True, exist_ok=True)
        tmp_dir = self._cache_dir / "tmp"
        tmp_dir.mkdir(parents=True, exist_ok=True)
        empty_conf = self._cache_dir / "rclone-empty.conf"
        if not empty_conf.exists():
            empty_conf.write_text("", encoding="utf-8")

        cache_args = (
            [
                "--vfs-cache-mode=full",
                f"--cache-dir={self._cache_dir}",
                f"--vfs-cache-max-size={max(1, int(cache_size_gb))}G",
                "--vfs-cache-max-age=168h",
                "--vfs-write-back=3s",
            ]
            if cache_mode == "full"
            else ["--vfs-cache-mode=off"]
        )
        args = [
            rclone_path,
            "mount",
            ":webdav:",
            f"{letter}:",
            f"--webdav-url=http://127.0.0.1:{port}/",
            "--webdav-vendor=other",
            f"--temp-dir={tmp_dir}",
            *cache_args,
            "--vfs-read-chunk-size=16M",
            "--vfs-read-chunk-size-limit=256M",
            "--buffer-size=1M",
            "--dir-cache-time=10s",
            "--poll-interval=0",
            "--timeout=2h",
            "--contimeout=30s",
            "--low-level-retries=20",
            "--transfers=2",
            f"--cache-dir={self._cache_dir}",
            f"--volname={label}",
            "-o",
            "FileSystemName=TelegramDrive",
            "--log-level=NOTICE",
            "--no-checksum",
            f"--config={empty_conf}",
        ]
        # The token goes in the environment: any program can read a command line
        env = {**os.environ, "TMPDIR": str(tmp_dir), "TEMP": str(tmp_dir), "TMP": str(tmp_dir),
               "RCLONE_WEBDAV_BEARER_TOKEN": token}
        log_path = self._cache_dir / "rclone.log"
        # A file, not a pipe: nobody reads a pipe while rclone runs, and a full one would freeze the drive
        self._log_file = open(log_path, "wb")
        proc = subprocess.Popen(
            args,
            stdin=subprocess.DEVNULL,
            stdout=subprocess.DEVNULL,
            stderr=self._log_file,
            env=env,
            creationflags=_CREATE_NO_WINDOW,
        )
        self._proc = proc
        for _ in range(40):
            if proc.poll() is not None:
                self._proc = None
                self._close_log()
                try:
                    err_out = log_path.read_bytes()[-500:].decode("utf-8", errors="ignore").strip()
                except OSError:
                    err_out = ""
                raise DriveError(f"rclone could not mount {letter}: {err_out}", 500, "mount_failed")
            if await asyncio.to_thread(_drive_in_use, letter):
                return
            await asyncio.sleep(0.5)
        proc.terminate()
        self._proc = None
        self._close_log()
        raise DriveError(f"Timed out waiting for drive {letter}: to appear.", 504, "mount_timeout")

    def _close_log(self) -> None:
        if self._log_file is not None:
            try:
                self._log_file.close()
            except OSError:
                pass
            self._log_file = None

    async def _clean_up(self) -> None:
        proc, self._proc = self._proc, None
        if proc is not None and proc.poll() is None:
            await self._stop_process(proc)
        self._close_log()
        if self._server is not None:
            await self._stop_webdav()

    async def _stop_process(self, proc) -> None:
        try:
            proc.terminate()
            await asyncio.to_thread(proc.wait, 5)
        except Exception:
            await asyncio.to_thread(self._run_cmd, ["taskkill", "/PID", str(proc.pid), "/T", "/F"])

    async def _mount_netuse(self, letter: str, port: int, secret: str) -> None:
        await asyncio.to_thread(self._run_cmd, ["sc", "start", "WebClient"])
        ok, out = await asyncio.to_thread(
            self._run_cmd,
            ["net", "use", f"{letter}:", f"http://127.0.0.1:{port}/{secret}/", "/persistent:no"],
        )
        out = out.replace(secret, "…")
        if not ok:
            raise DriveError(
                f"Could not mount {letter}: with Windows WebClient ({out}). Install rclone + WinFsp for full mode.",
                500,
                "mount_failed",
            )

    async def unmount(self) -> dict:
        async with self._lock:
            letter = self._letter
            mode = self._mode
            proc = self._proc
            self._letter = None
            self._mode = None
            self._proc = None
            self._message = None

            if mode == "netuse" and letter:
                await asyncio.to_thread(self._run_cmd, ["net", "use", f"{letter}:", "/delete", "/y"])
            if proc is not None and proc.poll() is None:
                await self._stop_process(proc)
            self._close_log()
            await self._stop_webdav()
            return await asyncio.to_thread(self.status)
