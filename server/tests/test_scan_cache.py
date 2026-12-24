import threading
import time

from shared.scan_cache import ScanCache


def wait_until(check):
    deadline = time.monotonic() + 5
    while not check() and time.monotonic() < deadline:
        time.sleep(0.01)
    assert check()


def test_a_restart_answers_with_the_saved_scan_then_updates_it(tmp_path):
    ScanCache("x", folder=tmp_path).get(tmp_path, lambda: [{"id": "old"}])
    release = threading.Event()

    def slow_scan():
        release.wait(5)
        return [{"id": "new"}]

    restarted = ScanCache("x", folder=tmp_path)
    assert restarted.get(tmp_path, slow_scan) == [{"id": "old"}]
    assert restarted.refreshing
    release.set()
    wait_until(lambda: not restarted.refreshing)
    assert restarted.get(tmp_path, slow_scan) == [{"id": "new"}]


def test_first_and_forced_scans_are_never_old(tmp_path):
    results = iter([[{"n": 1}], [{"n": 2}]])
    cache = ScanCache("x", folder=tmp_path)
    assert cache.get(tmp_path, lambda: next(results)) == [{"n": 1}]
    assert cache.get(tmp_path, lambda: next(results)) == [{"n": 1}]
    assert cache.get(tmp_path, lambda: next(results), force=True) == [{"n": 2}]


def test_a_failed_background_scan_keeps_the_last_result(tmp_path):
    cache = ScanCache("x", ttl_seconds=0, folder=tmp_path)
    cache.get(tmp_path, lambda: [{"id": "good"}], force=True)

    def broken():
        raise OSError("disk")

    assert cache.get(tmp_path, broken) == [{"id": "good"}]
    wait_until(lambda: not cache.refreshing)
    assert cache.get(tmp_path, lambda: [{"id": "good"}]) == [{"id": "good"}]


def test_saved_scans_of_another_folder_or_a_damaged_file_are_ignored(tmp_path):
    other = tmp_path / "other"
    other.mkdir()
    ScanCache("x", folder=tmp_path).get(other, lambda: [{"id": "other"}])
    assert ScanCache("x", folder=tmp_path).get(tmp_path, lambda: [{"id": "mine"}]) == [{"id": "mine"}]
    (tmp_path / "scan-x.json").write_text("{broken", encoding="utf-8")
    assert ScanCache("x", folder=tmp_path).get(tmp_path, lambda: [{"id": "mine"}]) == [{"id": "mine"}]
