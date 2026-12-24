"""The first project scan must not compete with the hardware probes: together they took over 20 seconds."""

import time

import pytest
from fastapi.testclient import TestClient

import app.factory as factory
from app.server import app
from features.system.sampler import system_sampler


@pytest.mark.parametrize("scan_fails", [False, True])
def test_hardware_probes_wait_for_the_project_scan(monkeypatch, scan_fails):
    events = []

    def scan(_self, force_refresh=False):
        events.append(("scan", system_sampler.allow_probes.is_set()))
        if scan_fails:
            raise OSError("disk")

    monkeypatch.setattr(factory.DashboardService, "get_dashboard_overview", scan)
    monkeypatch.setattr(system_sampler, "warm_up_async", lambda: events.append(("probes", system_sampler.allow_probes.is_set())))

    with TestClient(app):
        deadline = time.monotonic() + 5
        while len(events) < 2 and time.monotonic() < deadline:
            time.sleep(0.02)

    assert events == [("scan", False), ("probes", True)]
