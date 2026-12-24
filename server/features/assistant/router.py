"""
Personal AI Assistant API Router: list/select swappable providers, ask prompts, and read redacted history.
"""

from __future__ import annotations

import asyncio
from typing import Literal, Optional

from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, Field

from features.assistant.audio import AudioError, audio_service
from features.assistant.desktop_controller import AgentError, desktop_controller
from features.assistant.mcp import router as mcp_router
from features.assistant.routines import routine_store
from features.assistant import local_models, web_lookup
from features.assistant.brain import robot_brain
from features.assistant.session import assistant_session
from features.assistant.soul_jobs import soul_jobs
from features.assistant.service import AssistantError, assistant_service

router = APIRouter(prefix="/assistant", tags=["AI Assistant"])
router.include_router(local_models.router)
router.include_router(mcp_router)
LIVE_WAIT_SECONDS = 8.0
desktop_controller.planner.on_act = assistant_session.acting
robot_brain.user_busy = lambda: assistant_session.busy() or soul_jobs.active


def require_control() -> None:
    """The AI may look at or touch the desktop only while the user's switch is on."""
    if not assistant_session.control_enabled():
        raise HTTPException(status_code=403, detail="Desktop control is off. Turn it on in the assistant's settings.")


class ControlPayload(BaseModel):
    enabled: bool


class TopicPayload(BaseModel):
    topic: str = Field(min_length=1, max_length=80)


class DailyPayload(BaseModel):
    enabled: bool
    minutes: Optional[Literal[5, 10, 15]] = None


class BrainModelPayload(BaseModel):
    model: str = Field(default="", max_length=120)


class AutonomyPayload(BaseModel):
    energy: float = Field(default=80.0, ge=0.0, le=100.0)
    gravity: bool = True
    mode: str = Field(default="idle", max_length=32)
    music: bool = False


class TestPayload(BaseModel):
    provider: Optional[str] = Field(default=None, max_length=60)
    model: Optional[str] = Field(default=None, max_length=120)
    base_url: Optional[str] = Field(default=None, max_length=300)


class JobPayload(BaseModel):
    request: str = Field(min_length=1, max_length=1000)
    preview: bool = False


class JobAnswerPayload(BaseModel):
    ask_id: str = Field(min_length=1, max_length=60)
    value: str = Field(default="", max_length=500)


class TurnPayload(BaseModel):
    request: str = Field(min_length=1, max_length=12000)
    reply: str = Field(default="", max_length=40000)
    result: Literal["done", "failed", "cancelled"]
    steps: list[str] = Field(default_factory=list, max_length=40)
    spoken: bool = False
    source: str = Field(default="", max_length=200)


class LivePayload(BaseModel):
    page: str = Field(min_length=1, max_length=60)
    stage: Literal["off", "listening", "thinking", "acting", "waiting", "speaking", "done", "error"]
    role: str = Field(default="", max_length=20)
    text: str = Field(default="", max_length=600)
    question: str = Field(default="", max_length=600)
    ask_id: str = Field(default="", max_length=60)
    kind: Literal["", "confirm", "text"] = ""


class CommandPayload(BaseModel):
    kind: Literal["start", "stop", "answer"]
    ask_id: str = Field(default="", max_length=60)
    value: Literal["", "yes", "no"] = ""


class AgentPlanPayload(BaseModel):
    goal: str = Field(min_length=1, max_length=2000)
    provider: Optional[str] = Field(default=None, max_length=60)
    model: Optional[str] = Field(default=None, max_length=120)
    dry_run: bool = True
    history: list[str] = Field(default_factory=list, max_length=20)


class AgentConfirmPayload(BaseModel):
    token: str = Field(min_length=1, max_length=100)


class AgentActPayload(BaseModel):
    action: str = Field(max_length=40)
    x: Optional[float] = None
    y: Optional[float] = None
    x2: Optional[float] = None
    y2: Optional[float] = None
    button: str = Field(default="left", max_length=20)
    text: Optional[str] = Field(default=None, max_length=1000)
    key: Optional[str] = Field(default=None, max_length=40)
    modifiers: Optional[list[str]] = None
    dx: int = 0
    dy: int = 0
    dry_run: bool = False


class AgentInstantPayload(BaseModel):
    phrase: str = Field(min_length=1, max_length=200)
    dry_run: bool = False


class AudioConfigPayload(BaseModel):
    mode: Optional[Literal["auto", "browser", "backend"]] = None
    stt_engine: Optional[Literal["auto", "whisper", "groq", "gemini", "openai", "deepseek", "whisper-local", "local", "off"]] = None
    language: Optional[str] = Field(default=None, max_length=16)
    whisper_url: Optional[str] = Field(default=None, max_length=200)
    whisper_model: Optional[Literal["base.en", "small.en", "large-v3-turbo"]] = None
    vad_margin_db: Optional[float] = None
    hangover_ms: Optional[int] = None


class AudioTranscribePayload(BaseModel):
    audio_base64: str = Field(min_length=1)
    engine: Optional[str] = Field(default=None, max_length=60)
    language: Optional[str] = Field(default=None, max_length=16)


class AudioListenPayload(BaseModel):
    max_seconds: float = Field(default=12.0, ge=2.0, le=30.0)
    silence_timeout_s: float = Field(default=6.0, ge=2.0, le=20.0)
    engine: Optional[str] = Field(default=None, max_length=60)
    language: Optional[str] = Field(default=None, max_length=16)


class RoutinePayload(BaseModel):
    name: str = Field(min_length=1, max_length=60)
    steps: list[str] = Field(min_length=1, max_length=12)


class ConfigPayload(BaseModel):
    provider: str = Field(max_length=60)
    model: Optional[str] = Field(default=None, max_length=120)
    base_url: Optional[str] = Field(default=None, max_length=300)


class AskPayload(BaseModel):
    prompt: str = Field(min_length=1, max_length=12000)
    provider: Optional[str] = Field(default=None, max_length=60)
    model: Optional[str] = Field(default=None, max_length=120)
    skill: str = Field(default="general", max_length=60)
    web_search: bool = False


class ReadUrlPayload(BaseModel):
    url: str = Field(min_length=8, max_length=2000)


@router.get("/providers")
def list_providers():
    """All selectable local, API and CLI providers with their current status."""
    return assistant_service.providers()


@router.post("/config")
def set_config(body: ConfigPayload):
    """Selects the active AI provider, model and optional base URL."""
    try:
        return {"selected": assistant_service.set_config(body.provider, body.model, body.base_url)}
    except AssistantError as exc:
        raise HTTPException(status_code=exc.status, detail=exc.message) from exc


@router.post("/test")
def test_connection(body: TestPayload):
    """Tests an AI provider/model/URL directly without fallback or history logging."""
    try:
        return assistant_service.test_connection(body.provider, body.model, body.base_url)
    except AssistantError as exc:
        raise HTTPException(status_code=exc.status, detail=exc.message) from exc


@router.post("/ask")
def ask_assistant(body: AskPayload):
    """Answers with the selected AI, today's date and, when needed, live internet results."""
    try:
        clock = web_lookup.clock_answer(body.prompt)
        if clock:
            return {"reply": clock, "provider": "This computer", "model": "clock", "skill": body.skill, "ms": 0, "note": "", "sources": []}

        def on_search(words: str) -> None:
            assistant_session.acting(f"Searching the internet: {words}")
            if len(words) <= 60:
                robot_brain.hear_topic(words, weight=1.0)  # already searched online, so the robot may look it up too

        return web_lookup.converse(assistant_service.ask, body.prompt, on_search,
                                   recent=assistant_session.recent_talk(), on_step=assistant_session.acting,
                                   local=(body.provider or assistant_service.get_config()["provider"]) == "ollama",
                                   allow_internet=assistant_session.internet_enabled(),
                                   force_search=body.web_search,
                                   provider=body.provider, model=body.model, skill=body.skill)
    except AssistantError as exc:
        raise HTTPException(status_code=exc.status, detail=exc.message) from exc


@router.get("/history")
def get_history():
    """Recent redacted prompt/reply history (safe for future fine-tuning)."""
    return {"history": assistant_service.history()}


@router.get("/routines")
def list_routines():
    """Saved multi-step voice/text routines."""
    return {"routines": routine_store.list()}


@router.post("/routines")
def save_routine(body: RoutinePayload):
    """Saves or updates a named multi-step routine."""
    try:
        return {"routines": routine_store.save(body.name, body.steps)}
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.delete("/routines/{name}")
def delete_routine(name: str):
    """Deletes a saved routine by name."""
    try:
        return {"routines": routine_store.delete(name)}
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@router.post("/stop")
def stop_assistant():
    """Killswitch acknowledgement endpoint for double-Esc / Stop button."""
    soul_jobs.stop()
    return desktop_controller.stop("Stopped by user")


# -- Native Soul Desktop Controller Endpoints ----------------------------------------------------

@router.get("/agent/status")
def agent_status():
    """Status, displays, and capabilities of the native Soul desktop controller."""
    return desktop_controller.status()


@router.get("/agent/displays")
def agent_displays():
    """Connected displays and pixel geometries."""
    displays = desktop_controller.displays()
    return {"count": len(displays), "displays": displays}


@router.post("/agent/reset")
def agent_reset():
    """Clear the killswitch so mouse/keyboard actions can resume."""
    desktop_controller.reset_killswitch()
    return desktop_controller.status()


@router.post("/agent/screenshot")
def agent_screenshot(max_width: int = 1280, quality: int = 75, display_id: int = 1):
    """Capture a display as a base64 JPEG preview."""
    require_control()
    try:
        return desktop_controller.screenshot(max_width=max_width, quality=quality, display_id=display_id)
    except AgentError as exc:
        raise HTTPException(status_code=exc.status, detail=exc.message) from exc


@router.get("/agent/screen")
def agent_screen():
    """Live screen, cursor position, and active avatar action telemetry."""
    require_control()
    try:
        return desktop_controller.live_screen()
    except AgentError as exc:
        raise HTTPException(status_code=exc.status, detail=exc.message) from exc


@router.post("/agent/instant")
def agent_instant(body: AgentInstantPayload):
    """Run an instant local desktop command (scroll, tabs, zoom, shortcuts) without calling an LLM."""
    if not body.dry_run:
        require_control()
    try:
        return desktop_controller.instant(body.phrase, dry_run=body.dry_run)
    except AgentError as exc:
        raise HTTPException(status_code=exc.status, detail=exc.message) from exc


@router.post("/agent/act")
def agent_act(body: AgentActPayload):
    """Run one mouse/keyboard action through Soul's WindowsBackend (SendInput)."""
    if not body.dry_run:
        require_control()
    try:
        return desktop_controller.act(
            action=body.action,
            x=body.x,
            y=body.y,
            x2=body.x2,
            y2=body.y2,
            button=body.button,
            text=body.text,
            key=body.key,
            modifiers=body.modifiers,
            dx=body.dx,
            dy=body.dy,
            dry_run=body.dry_run,
        )
    except AgentError as exc:
        raise HTTPException(status_code=exc.status, detail=exc.message) from exc


@router.post("/agent/plan")
def agent_plan(body: AgentPlanPayload):
    """Look at the screen, ask the AI for one action, then run it or ask the user to confirm it."""
    require_control()
    if soul_jobs.active:
        raise HTTPException(status_code=409, detail="Soul is doing a job with the mouse and keyboard. Wait for it, or stop it first.")
    try:
        return desktop_controller.plan_step(
            goal=body.goal,
            provider=body.provider,
            model=body.model,
            history=[h[:300] for h in body.history],
            dry_run=body.dry_run,
        )
    except AgentError as exc:
        raise HTTPException(status_code=exc.status, detail=exc.message) from exc


@router.post("/agent/confirm")
def agent_confirm(body: AgentConfirmPayload):
    """Run one risky action the user approved. The token works once and expires."""
    require_control()
    try:
        return desktop_controller.confirm(body.token)
    except AgentError as exc:
        raise HTTPException(status_code=exc.status, detail=exc.message) from exc


# -- Backend Audio Pipeline (VAD + STT) -----------------------------------------------------------

@router.get("/audio/status")
async def audio_status():
    return await asyncio.to_thread(audio_service.status)


@router.post("/audio/config")
async def set_audio_config(body: AudioConfigPayload):
    try:
        cfg = await asyncio.to_thread(audio_service.set_config, **body.model_dump())
        return {"config": cfg, "status": await asyncio.to_thread(audio_service.status)}
    except AudioError as exc:
        raise HTTPException(status_code=exc.status, detail=exc.message) from exc


@router.post("/audio/transcribe")
async def transcribe_audio(body: AudioTranscribePayload):
    try:
        return await asyncio.to_thread(
            audio_service.transcribe_base64,
            body.audio_base64,
            engine=body.engine,
            language=body.language,
        )
    except AudioError as exc:
        raise HTTPException(status_code=exc.status, detail=exc.message) from exc


@router.post("/audio/listen")
async def listen_audio(body: AudioListenPayload):
    try:
        return await asyncio.to_thread(
            audio_service.listen_once,
            max_seconds=body.max_seconds,
            silence_timeout_s=body.silence_timeout_s,
            engine=body.engine,
            language=body.language,
        )
    except AudioError as exc:
        raise HTTPException(status_code=exc.status, detail=exc.message) from exc


@router.post("/audio/stop")
def stop_audio():
    audio_service.stop_listening()
    return {"status": "stopping"}


@router.post("/audio/whisper/download")
async def download_whisper_model():
    from features.assistant.audio import whisper_turbo

    model = (await asyncio.to_thread(audio_service.get_config)).get("whisper_model")
    try:
        started = whisper_turbo.start_download(whisper_turbo.check_model(model))
    except ValueError as exc:
        raise HTTPException(400, str(exc)) from exc
    return {"started": started, "status": await asyncio.to_thread(audio_service.status)}


# -- Desktop control switch ------------------------------------------------------------------------

@router.get("/control")
def get_control():
    """Whether the user lets the assistant see and control the desktop."""
    return {"enabled": assistant_session.control_enabled()}


@router.post("/control")
def set_control(body: ControlPayload):
    """Turns desktop control on or off. Off also stops whatever is running right now."""
    enabled = assistant_session.set_control(body.enabled)
    if enabled:
        desktop_controller.reset_killswitch()
    else:
        soul_jobs.stop()
        desktop_controller.stop("Desktop control was turned off")
    return {"enabled": enabled}


@router.get("/internet")
def get_internet():
    """Whether the assistant is allowed to access the internet for live web lookups."""
    return {"enabled": assistant_session.internet_enabled()}


@router.post("/internet")
def set_internet(body: ControlPayload):
    """Turns internet access on or off for web searches, news, and weather."""
    return {"enabled": assistant_session.set_internet(body.enabled)}


@router.get("/search")
def search_web_api(q: str, kind: Literal["auto", "web", "news", "tech", "weather", "wiki", "define", "exchange"] = "auto"):
    """Direct keyless internet search (web, news, Hacker News, weather, wiki, dictionary, currency)."""
    if not assistant_session.internet_enabled():
        raise HTTPException(status_code=403, detail="Internet access is turned off. Turn it on in the assistant sidebar.")
    query = q.strip()[:240]
    if not query:
        raise HTTPException(status_code=400, detail="Search query cannot be empty.")
    assistant_session.acting(f"Searching the internet: {query[:80]}")
    if len(query) <= 60 and kind in ("auto", "web", "wiki", "news"):
        robot_brain.hear_topic(query, weight=1.0)
    results = web_lookup.search_internet(query, kind=kind)
    return {"query": query, "kind": kind, "results": results}


@router.post("/web/read")
def read_web_page_api(body: ReadUrlPayload):
    """Safely fetches and extracts text from a public http(s) URL."""
    if not assistant_session.internet_enabled():
        raise HTTPException(status_code=403, detail="Internet access is turned off. Turn it on in the assistant sidebar.")
    try:
        return web_lookup.read_page(body.url)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Could not read page: {exc}") from exc


# -- History ---------------------------------------------------------------------------------------

@router.get("/turns")
def list_turns():
    """Every request with its steps and result, oldest first."""
    return {"turns": assistant_session.turns()}


@router.post("/turns")
def add_turn(body: TurnPayload):
    return assistant_session.add_turn(body.request, body.reply, body.result, body.steps, body.spoken, body.source)


@router.delete("/turns")
def clear_turns():
    return {"turns": assistant_session.delete_turns()}


@router.delete("/turns/{turn_id}")
def delete_turn(turn_id: str):
    return {"turns": assistant_session.delete_turns(turn_id)}


# -- Live stage, shared by the page and the desktop robot --------------------------------------------

@router.get("/live")
def get_live(robot: bool = False):
    """What the assistant is doing right now ("off" when no page is open), and what the robot acts out."""
    if robot:
        robot_brain.daily_check()
    live = assistant_session.live()
    if live["stage"] == "off":
        live = soul_jobs.live() or live
    working = live["stage"] in ("thinking", "acting", "waiting")
    return {
        **live,
        "work": desktop_controller.work() if working else None,
        "avatar": desktop_controller.avatar_state(),
        "brain": robot_brain.body(),
    }


@router.post("/live")
def publish_live(body: LivePayload):
    assistant_session.publish(body.model_dump())
    return {"ok": True}


@router.post("/live/command")
def send_command(body: CommandPayload):
    """A press on the robot: start, stop, or the answer to the question it shows."""
    if not assistant_session.busy() and soul_jobs.active and body.kind != "start":
        if body.kind == "stop":
            soul_jobs.stop()
        else:
            soul_jobs.answer(body.ask_id, body.value)
        return {"page": True}
    return {"page": assistant_session.command(body.kind, body.ask_id, body.value)}


@router.get("/live/commands")
async def wait_for_commands(page: str, request: Request):
    """The page waits here, so a press on the robot arrives at once even when the page is in the background."""
    page = page[:60]
    loop = asyncio.get_running_loop()
    until = loop.time() + LIVE_WAIT_SECONDS
    while True:
        commands = assistant_session.take(page)
        if commands or loop.time() >= until or await request.is_disconnected():
            return {"commands": commands}
        await asyncio.sleep(0.2)


@router.delete("/live/{page}")
def leave_live(page: str):
    """The page was closed."""
    assistant_session.leave(page)
    return {"ok": True}


# -- The robot's own brain -------------------------------------------------------------------------

@router.get("/brain")
def get_brain():
    """The robot's free time, interests and memory, and the job it is doing."""
    return {**robot_brain.state(), "job": soul_jobs.state()}


@router.post("/brain/job")
def give_job(body: JobPayload):
    """Gives Soul itself something to do on the laptop. It works without the assistant page."""
    require_control()
    if assistant_session.busy():
        raise HTTPException(status_code=409, detail="The assistant is working. Stop it first, or wait until it is finished.")
    try:
        soul_jobs.start(body.request.strip() or "nothing", body.preview)
    except AgentError as exc:
        raise HTTPException(status_code=exc.status, detail=exc.message) from exc
    return get_brain()


@router.post("/brain/job/answer")
def answer_job(body: JobAnswerPayload):
    soul_jobs.answer(body.ask_id, body.value)
    return get_brain()


@router.post("/brain/job/stop")
def stop_job():
    soul_jobs.stop()
    return get_brain()


@router.post("/brain/free-time")
def give_free_time():
    """Gives the robot 5 minutes to do what it likes. Nothing changes when it already has some."""
    robot_brain.give_free_time()
    return get_brain()


@router.post("/brain/stop")
def stop_free_time():
    robot_brain.stop()
    return get_brain()


@router.post("/brain/autonomy")
def brain_autonomy(body: AutonomyPayload):
    """Lets the open-source local AI (Ollama) decide Soul's next autonomous action, mood, and thought."""
    return robot_brain.autonomous_decision(
        energy=body.energy,
        gravity=body.gravity,
        mode=body.mode,
        music=body.music,
    )


@router.post("/brain/daily")
def set_daily_free_time(body: DailyPayload):
    robot_brain.set_daily(body.enabled, body.minutes)
    return get_brain()


@router.post("/brain/model")
def set_brain_model(body: BrainModelPayload):
    robot_brain.set_model(body.model)
    return get_brain()


@router.post("/brain/topics")
def add_brain_topic(body: TopicPayload):
    robot_brain.hear_topic(body.topic)
    return get_brain()


@router.delete("/brain/memory")
def forget_memory(what: str):
    """Forgets one fact (by id) or one topic (by name)."""
    robot_brain.forget(what)
    return get_brain()
