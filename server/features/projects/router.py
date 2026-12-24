"""
Projects Domain API Router.
Granular navigation, list-all, live socket health, and per-tab detail endpoints.
"""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException
from features.projects.launcher import LaunchError, project_launcher
from features.projects.service import ProjectService
from shared.security import require_local

router = APIRouter(prefix="/projects", tags=["Pillar 1: Projects"])
service = ProjectService()


@router.get("/navigation")
def get_projects_navigation():
    """Serves the complete dynamic navigation tree for all projects with available tabs."""
    return service.get_navigation()


@router.get("/list-all")
def get_projects_list_all():
    """Lists every workspace app and game with real-time TCP socket probes and assigned ports."""
    return service.get_all_projects()


@router.get("")
def get_projects_alias():
    """Alias for list-all."""
    return service.get_all_projects()


@router.get("/live")
def get_projects_live():
    """Small answer for frequent polling: project ids and whether their ports answer."""
    return service.get_live_states()


@router.get("/runtime")
def get_projects_runtime():
    """Real state (running, starting, failed, stopped) of every registered project."""
    return project_launcher.status_all()


def _launcher_call(action, project_name: str):
    try:
        return action(project_name)
    except LaunchError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc


@router.post("/{project_name}/start", dependencies=[Depends(require_local)])
def start_project(project_name: str):
    """Starts a project's client and server with the commands from projects.json."""
    return _launcher_call(project_launcher.start, project_name)


@router.post("/{project_name}/stop", dependencies=[Depends(require_local)])
def stop_project(project_name: str):
    """Stops the processes the portal started for a project."""
    return _launcher_call(project_launcher.stop, project_name)


@router.get("/{project_name}/logs", dependencies=[Depends(require_local)])
def get_project_logs(project_name: str):
    """Returns recent output of a project started from the portal."""
    return _launcher_call(project_launcher.logs, project_name)


@router.get("/{project_name}/health")
def get_project_health(project_name: str):
    """Instant live TCP socket ping for a single project's client and server ports."""
    health = service.get_project_health(project_name)
    if not health.get("found", True):
        raise HTTPException(status_code=404, detail=f"Project '{project_name}' not found")
    return health


@router.get("/details/{project_name}/{tab}")
def get_project_tab_content(project_name: str, tab: str):
    """Serves granular tab data (overview, api, database, env, scripts, files, readme)."""
    data = service.get_tab_content(project_name, tab)
    if "error" in data:
        raise HTTPException(status_code=404, detail=data["error"])
    return data


@router.get("/details/{project_name}")
@router.get("/{project_name}")
def get_project_detail(project_name: str):
    """Retrieves full specification for a project."""
    proj = service.get_project_by_id(project_name)
    if not proj:
        raise HTTPException(status_code=404, detail=f"Project '{project_name}' not found")
    return proj
