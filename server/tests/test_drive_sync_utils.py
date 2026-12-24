"""Tests for Tele2Drive-inspired helpers: categories, three-way merge, rotating log, and preview cache."""

from __future__ import annotations

import sys
from pathlib import Path

SERVER_DIR = Path(__file__).resolve().parent.parent
if str(SERVER_DIR) not in sys.path:
    sys.path.insert(0, str(SERVER_DIR))

from features.drive.sync_utils import DriveLog, PreviewCache, classify_file, three_way_merge


def test_classify_file_categories():
    assert classify_file("vacation.JPG") == "Photos"
    assert classify_file("clip.mp4") == "Videos"
    assert classify_file("song.flac") == "Music"
    assert classify_file("report.pdf") == "Documents"
    assert classify_file("setup.exe") == "Programs"
    assert classify_file("backup.7z") == "Archives"
    assert classify_file("blob.unknownext", "image/webp") == "Photos"
    assert classify_file("data.bin", "application/octet-stream") == "Other"


def test_three_way_merge_keeps_both_and_renames_collisions():
    local = [
        {"id": "f1", "parent_id": "root", "name": "notes.txt", "kind": "file", "modified_at": "2026-01-01T10:00:00Z"},
        {"id": "f2", "parent_id": "root", "name": "shared.txt", "kind": "file", "modified_at": "2026-01-01T10:00:00Z"},
        {"id": "d1", "parent_id": "root", "name": "Docs", "kind": "folder", "modified_at": "2026-01-01T09:00:00Z"},
    ]
    remote = [
        {"id": "f3", "parent_id": "root", "name": "notes.txt", "kind": "file", "modified_at": "2026-01-01T11:00:00Z"},
        {"id": "f2", "parent_id": "root", "name": "shared-updated.txt", "kind": "file", "modified_at": "2026-01-01T12:00:00Z"},
        {"id": "f4", "parent_id": "missing-parent", "name": "orphan.bin", "kind": "file", "modified_at": "2026-01-01T11:00:00Z"},
    ]
    merged, stats = three_way_merge(local, remote)
    by_id = {n["id"]: n for n in merged}
    assert set(by_id) == {"f1", "f2", "f3", "f4", "d1"}
    assert by_id["f2"]["name"] == "shared-updated.txt"
    assert by_id["f4"]["parent_id"] == "root"
    assert by_id["f1"]["name"] != by_id["f3"]["name"]
    assert stats["renamed"] == 1


def test_drive_log_and_preview_cache(tmp_path):
    log = DriveLog(tmp_path / "registro.log")
    log.write("first line")
    log.write("second line")
    tail = log.tail(10)
    assert any("first line" in line for line in tail)
    assert any("second line" in line for line in tail)

    cache = PreviewCache(tmp_path / "previews", limit_mb=1)
    cache.put("a", b"hello")
    assert cache.get("a") == b"hello"
    assert cache.stats()["files"] == 1
    cleared = cache.clear()
    assert cleared["files"] == 0
    assert cache.get("a") is None
