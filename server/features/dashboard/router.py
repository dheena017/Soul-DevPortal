"""
Dashboard Aggregator Router.
Serves GET /api/dashboard/overview, GET /api/workspace, and POST /api/workspace/refresh.
"""

from __future__ import annotations

from fastapi import APIRouter
from fastapi.responses import JSONResponse
from features.dashboard.service import DashboardService

router = APIRouter(tags=["Dashboard & Workspace"])
service = DashboardService()


@router.get("/dashboard/overview")
def get_dashboard_overview():
    """Consolidates ALL Projects, ALL Packages, and ALL Docs for Overview.tsx."""
    return service.get_dashboard_overview()


# Large fields that only a detail page shows; that page fetches them from /details/{id}/{tab}
_PACKAGE_DETAIL_FIELDS = {"symbols", "preview", "readmeBlocks"}
_PROJECT_DETAIL_FIELDS = {"tree", "fileTree", "rawEndpoints"}


def _without(items, fields):
    return [{key: value for key, value in item.items() if key not in fields} for item in items]


@router.get("/workspace")
def get_workspace_bundle():
    """Master contract for DevPortal client (fetchWorkspaceData in api.ts), without detail-page data."""
    data = service.get_dashboard_overview()
    # Plain JSON types only, so skip FastAPI's slow recursive conversion
    return JSONResponse({
        **data,
        "packages": _without(data["packages"], _PACKAGE_DETAIL_FIELDS),
        "projects": _without(data["projects"], _PROJECT_DETAIL_FIELDS),
    })


@router.post("/workspace/refresh")
def refresh_workspace_bundle():
    """Triggers live filesystem re-scan, re-computes telemetry, and syncs SQLite."""
    data = service.get_dashboard_overview(force_refresh=True)
    return {
        "success": True,
        "message": "Workspace refreshed successfully.",
        "stats": data.get("stats", {}),
    }
