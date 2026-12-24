"""
FastAPI Application Factory.
Configures lifespan, CORS, @workspace/logger middleware, and registers all feature routers under /api.
"""

from __future__ import annotations

import sys
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from pathlib import Path

from fastapi import APIRouter, Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware

from shared.paths import PACKAGES_ROOT
from shared.config import PORT, APP_VERSION, SERVICE_NAME
from shared.security import LOCAL_ORIGIN_REGEX, require_local

# Ensure shared packages can be imported
if str(PACKAGES_ROOT) not in sys.path:
    sys.path.insert(0, str(PACKAGES_ROOT))

# Feature routers
from features.dashboard.router import router as dashboard_router
from features.soul_dev_portal.router import router as portal_router
from features.projects.router import router as projects_router
from features.packages.router import router as packages_router
from features.docs.router import router as docs_router
from features.system.router import router as system_router
from features.workspace_tools.router import router as workspace_tools_router
from features.drive.router import drive_service, router as drive_router
from features.terminal.router import router as terminal_router
from features.laptop.router import router as laptop_router
from features.github_monitor.router import router as github_router
from features.media.router import downloads as media_downloads, router as media_router
from features.api_hub.router import router as api_hub_router
from features.assistant.router import router as assistant_router
from features.dashboard.service import DashboardService


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Perform background warm-up scan after HTTP socket bind so the API responds immediately
    import asyncio
    from features.system.sampler import system_sampler

    async def _delayed_warmup():
        try:
            await asyncio.sleep(0.25)
            await asyncio.to_thread(DashboardService().get_dashboard_overview, True)
        finally:
            # The hardware probes make the project scan several times slower, so they go second
            system_sampler.allow_probes.set()
            system_sampler.warm_up_async()

    system_sampler.allow_probes.clear()
    app.state.warmup = asyncio.create_task(_delayed_warmup())
    yield
    await media_downloads.shutdown()
    await drive_service.shutdown()


def create_app() -> FastAPI:
    """Builds and returns the configured FastAPI application."""
    app = FastAPI(
        title="Soul Workspace Monorepo API",
        description="Pure-live FastAPI backend providing granular navigation, live AST symbols, port status, and monorepo telemetry.",
        version=APP_VERSION,
        lifespan=lifespan,
    )

    # 1. CORS Middleware
    app.add_middleware(
        CORSMiddleware,
        allow_origin_regex=LOCAL_ORIGIN_REGEX,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    # 2. Consume @workspace/logger middleware if available
    try:
        from logger.external import RequestLoggingMiddleware
        app.add_middleware(RequestLoggingMiddleware, service_name="SOUL-PORTAL-API")
    except Exception:
        pass

    # 3. Master /api router
    api_router = APIRouter(prefix="/api")
    # Notes, tasks, files and system details are private, so only this computer may ask for them
    for router in (
        dashboard_router,
        portal_router,
        projects_router,
        packages_router,
        docs_router,
        system_router,
        workspace_tools_router,
        drive_router,
        laptop_router,
        github_router,
        media_router,
        api_hub_router,
        assistant_router,
    ):
        api_router.include_router(router, dependencies=[Depends(require_local)])
    # Guards itself: a refused WebSocket has to be closed, not answered with an HTTP error
    api_router.include_router(terminal_router)

    # Global /api/health probe
    @api_router.get("/health", tags=["Health"])
    def global_health_probe():
        return {
            "status": "healthy",
            "service": SERVICE_NAME,
            "version": APP_VERSION,
            "port": PORT,
            "timestamp": datetime.now(timezone.utc).isoformat(),
        }

    app.include_router(api_router)

    # Root service index
    @app.get("/", tags=["Root"])
    def root_landing():
        return {
            "service": "Soul Workspace Monorepo API",
            "version": APP_VERSION,
            "status": "online",
            "docsUrl": "/docs",
            "openapiUrl": "/openapi.json",
            "endpoints": {
                "dashboard": "/api/dashboard/overview",
                "workspace": "/api/workspace",
                "portalCommands": "/api/soul-dev-portal/commands",
                "portalHealth": "/api/soul-dev-portal/health",
                "projectsNav": "/api/projects/navigation",
                "projectsList": "/api/projects/list-all",
                "packagesNav": "/api/packages/navigation",
                "packagesList": "/api/packages/list-all",
                "docsNav": "/api/docs/navigation",
                "docsList": "/api/docs/list-all",
                "health": "/api/health",
            },
        }

    return app
