"""Tests for the local WebDAV server and DriveMounter helpers."""

from __future__ import annotations

import asyncio
import sys
from pathlib import Path

import httpx

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
sys.path.insert(0, str(Path(__file__).resolve().parent))

from drive_fakes import PASSWORD, FakeTelegram  # noqa: E402
from features.drive.mount import pick_drive_letter  # noqa: E402
from features.drive.service import DriveService  # noqa: E402
from features.drive.webdav import FAKE_TOTAL_BYTES, create_webdav_app  # noqa: E402

API_HASH = "0123456789abcdef0123456789abcdef"


def test_pick_drive_letter_prefers_t_and_falls_back():
    assert pick_drive_letter("T", ["E", "T", "Z"]) == "T"
    assert pick_drive_letter("T", ["E", "F"]) == "E"
    assert pick_drive_letter("t:", ["T", "U"]) == "T"
    assert pick_drive_letter("A", ["X"]) == "X"


def test_webdav_auth_and_crud(tmp_path: Path):
    async def run():
        world = FakeTelegram()
        service = DriveService(tmp_path / "drive", world, save_delay=1000)
        try:
            await service.set_credentials(12345, API_HASH)
            await service.login_phone("+15550001111")
            await service.login_code("12345")
            await service.login_password(PASSWORD)
            await service.create_channel("My Vault", force=False)

            token = "secret-token"
            app = create_webdav_app(service, token=token, label="TeleDrive")
            headers = {"Authorization": f"Bearer {token}"}
            async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://127.0.0.1") as client:
                # Auth required
                assert (await client.request("OPTIONS", "/")).status_code == 401
                assert (await client.request("OPTIONS", "/", headers=headers)).status_code == 200

                # Root PROPFIND includes 1 PB virtual quota
                prop = await client.request("PROPFIND", "/", headers={**headers, "Depth": "1"})
                assert prop.status_code == 207
                assert "<D:quota-available-bytes>" in prop.text
                assert str(FAKE_TOTAL_BYTES) in prop.text

                # Create folder, upload file, download full & range
                assert (await client.request("MKCOL", "/Docs", headers=headers)).status_code == 201
                payload = b"Hello Telegram WebDAV!"
                put = await client.put("/Docs/hello.txt", content=payload, headers=headers)
                assert put.status_code == 201

                get = await client.get("/Docs/hello.txt", headers=headers)
                assert get.status_code == 200
                assert get.content == payload

                partial = await client.get("/Docs/hello.txt", headers={**headers, "Range": "bytes=0-4"})
                assert partial.status_code == 206
                assert partial.content == b"Hello"

                # Rename via MOVE
                move = await client.request(
                    "MOVE",
                    "/Docs/hello.txt",
                    headers={**headers, "Destination": "http://127.0.0.1/Docs/renamed.txt"},
                )
                assert move.status_code == 201
                assert (await client.get("/Docs/renamed.txt", headers=headers)).content == payload

                # LOCK / UNLOCK
                lock = await client.request("LOCK", "/Docs/renamed.txt", headers=headers)
                assert lock.status_code == 200
                assert "Lock-Token" in lock.headers
                assert (await client.request("UNLOCK", "/Docs/renamed.txt", headers=headers)).status_code == 204

                # DELETE
                assert (await client.delete("/Docs/renamed.txt", headers=headers)).status_code == 204
                assert (await client.get("/Docs/renamed.txt", headers=headers)).status_code == 404
        finally:
            await service.shutdown()

    asyncio.run(run())
