"""
Laptop Control API Router: lists what the portal may open on this computer and runs one item by id.
"""

from __future__ import annotations

from typing import Optional

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from features.laptop import controls
from features.laptop.service import LaptopError, laptop_service, launch_robot, robot_running, stop_robot

router = APIRouter(prefix="/laptop", tags=["Laptop Control"])


class RunPayload(BaseModel):
    id: str = Field(max_length=200)
    token: Optional[str] = Field(default=None, max_length=100)


class PhrasePayload(BaseModel):
    text: str = Field(min_length=1, max_length=200)


class RobotLaunchPayload(BaseModel):
    x: Optional[int] = Field(default=None, ge=-10000, le=20000)
    y: Optional[int] = Field(default=None, ge=-10000, le=20000)


@router.post("/say")
def run_phrase(body: PhrasePayload):
    """Runs a plain phrase such as "volume 30" or "next song". The message is empty when it is something else."""
    control = controls.understand(body.text)
    try:
        return {"message": controls.apply(control) if control else ""}
    except controls.ControlError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc


@router.get("/items")
def list_items(refresh: bool = False):
    """The catalog of things that can be opened, with a message when part of it could not be read."""
    return laptop_service.items(refresh)


@router.post("/run")
def run_item(body: RunPayload):
    """Runs one catalog item. A risky item first answers with a question and a one-minute token."""
    try:
        return laptop_service.run(body.id, body.token)
    except LaptopError as exc:
        raise HTTPException(status_code=exc.status, detail=exc.message) from exc


@router.get("/robot")
def get_robot():
    """Whether the floating robot is on the desktop, so the page does not show a second one."""
    return {"running": robot_running()}


@router.post("/robot/launch")
def post_robot_launch(body: RobotLaunchPayload):
    """Launches the floating desktop robot, optionally emerging from the given screen coordinates."""
    try:
        return launch_robot(body.x, body.y)
    except LaptopError as exc:
        raise HTTPException(status_code=exc.status, detail=exc.message) from exc


@router.post("/robot/stop")
def post_robot_stop():
    """Closes the floating desktop robot so it returns to the portal website."""
    return stop_robot()
