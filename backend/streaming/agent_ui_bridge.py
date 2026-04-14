from __future__ import annotations

import asyncio
import time
from typing import Any

from config.settings import get_settings
from db.session import SessionLocal
from services import irrigation_service

# Global queue requested by spec.
event_queue: asyncio.Queue[dict[str, Any]] = asyncio.Queue()

# Runtime control.
_agent_task: asyncio.Task | None = None
_stop_requested = False

shared_state: dict[str, Any] = {
    "soil_moisture": None,
    "irrigation_status": "OFF",
    "current_action": "idle",
    "agent_running": False,
}


async def emit(event_type: str, payload: dict[str, Any]) -> None:
    event = {
        "type": event_type,
        "timestamp": time.time(),
        "payload": payload,
    }
    await event_queue.put(event)


def _emit_from_thread(loop: asyncio.AbstractEventLoop, event_type: str, payload: dict[str, Any]) -> None:
    """Thread-safe emit: schedule the coroutine on the main event loop."""
    fut = asyncio.run_coroutine_threadsafe(emit(event_type, payload), loop)
    # Wait briefly so events actually flush to the SSE stream in order
    try:
        fut.result(timeout=2.0)
    except Exception:
        pass


async def _emit_state() -> None:
    await emit("STATE_UPDATE", {**shared_state})


def _emit_state_from_thread(loop: asyncio.AbstractEventLoop) -> None:
    _emit_from_thread(loop, "STATE_UPDATE", {**shared_state})


def _set_state(**updates: Any) -> None:
    shared_state.update(updates)


def _check_stop() -> None:
    global _stop_requested
    if _stop_requested:
        raise asyncio.CancelledError("Agent stopped by user")


def _emit_trace_event_sync(loop: asyncio.AbstractEventLoop, zone_id: str, event: dict[str, Any]) -> None:
    """Synchronous version of trace event emission — called from agent thread."""
    event_type = event.get("type", "observation")
    if event_type == "STREAM_DELTA":
        _emit_from_thread(loop, "STREAM_DELTA", {"id": event.get("id"), "delta": event.get("delta"), "zone_id": zone_id})
    elif event_type == "STREAM_END":
        _emit_from_thread(loop, "STREAM_END", {"id": event.get("id"), "zone_id": zone_id})
    elif event_type == "thought":
        pass  # Handled by STREAM_DELTA natively now
    elif event_type == "action":
        step_idx = event.get("step", 0)
        _emit_from_thread(loop, "TOOL_CALL_START", {"id": f"tool_{zone_id}_{step_idx}", "tool": event.get("tool"), "args": event.get("args", {}), "zone_id": zone_id})
    elif event_type == "observation":
        step_idx = event.get("step", 0)
        _emit_from_thread(loop, "TOOL_RESULT", {"id": f"tool_{zone_id}_{step_idx}", "tool": event.get("tool"), "result": event.get("result"), "zone_id": zone_id})
        _emit_from_thread(loop, "TOOL_CALL_END", {"id": f"tool_{zone_id}_{step_idx}", "tool": event.get("tool"), "zone_id": zone_id})
        if event.get("tool") == "get_sensor_data":
            result = event.get("result") or {}
            soil = result.get("soil_moisture")
            if soil is not None:
                _set_state(soil_moisture=soil, current_action=f"observe_sensor:{zone_id}")
                _emit_state_from_thread(loop)
    elif event_type == "final_answer":
        _emit_from_thread(loop, "AGENT_THOUGHT", {"id": f"final_{zone_id}", "text": f"Agent reached final decision: {event.get('payload')}", "zone_id": zone_id})


def _run_zone_sync(
    loop: asyncio.AbstractEventLoop,
    farmer_id: int,
    zone_id: str,
) -> dict[str, Any]:
    """Run agent for a single zone SYNCHRONOUSLY in a worker thread with its own DB session."""

    def _trace_sink(evt: dict[str, Any]) -> None:
        _emit_trace_event_sync(loop, zone_id, evt)

    _emit_from_thread(loop, "AGENT_THOUGHT", {"id": f"planning_{zone_id}", "text": f"Planning next action for {zone_id}", "zone_id": zone_id})
    _set_state(current_action=f"run_zone:{zone_id}")
    _emit_state_from_thread(loop)

    with SessionLocal() as session:
        traced = irrigation_service.run_zone_with_trace(
            session,
            farmer_id=farmer_id,
            zone_id=zone_id,
            on_trace=_trace_sink,
        )
    return traced


def _inject_sensor_tick_sync(
    loop: asyncio.AbstractEventLoop,
    farmer_id: int,
    zones: list[str],
) -> dict[str, Any]:
    """Inject demo sensor data in a worker thread with its own DB session."""
    _emit_from_thread(loop, "TOOL_CALL_START", {"id": "inject_demo_sensor_tick", "tool": "inject_demo_sensor_tick", "args": {"zones": zones}})
    with SessionLocal() as session:
        tick = irrigation_service.inject_demo_sensor_tick(
            session,
            farmer_id=farmer_id,
            zone_ids=zones,
        )
    _emit_from_thread(loop, "TOOL_RESULT", {"id": "inject_demo_sensor_tick", "tool": "inject_demo_sensor_tick", "result": tick})
    _emit_from_thread(loop, "TOOL_CALL_END", {"id": "inject_demo_sensor_tick", "tool": "inject_demo_sensor_tick"})
    return tick


async def run_agent_with_events(intent: str) -> None:
    global _stop_requested
    settings = get_settings()
    zones = irrigation_service.parse_zone_ids(settings.zone_ids)
    _stop_requested = False
    _set_state(agent_running=True, current_action="starting")
    
    await emit("RUN_STARTED", {"intent": intent})
    await emit("AGENT_THOUGHT", {"id": "start_agent", "text": "Starting agent execution", "zones": zones})
    await _emit_state()

    loop = asyncio.get_running_loop()

    try:
        _check_stop()
        _set_state(current_action="simulate_sensor_tick")
        await _emit_state()
        
        # Run sensor tick injection in a thread (DB work must happen in thread)
        await asyncio.to_thread(
            _inject_sensor_tick_sync,
            loop,
            settings.default_farmer_id,
            zones,
        )
        _check_stop()

        final_results: list[dict[str, Any]] = []
        for zone_id in zones:
            _check_stop()

            # Run the blocking agent work in a thread with its own session
            traced = await asyncio.to_thread(
                _run_zone_sync,
                loop,
                settings.default_farmer_id,
                zone_id,
            )

            final_results.append(traced["result"])
            
            await emit("FINAL_MESSAGE", {
                "text": traced["summary"],
                "zone_id": zone_id,
                "result": traced["result"]
            })

            # Update shared state from latest zone output.
            _set_state(
                soil_moisture=traced["result"].get("moisture_deficit"),
                irrigation_status="ON" if traced["result"].get("irrigate") else "OFF",
                current_action=f"completed_zone:{zone_id}",
            )
            await _emit_state()

        _set_state(agent_running=False, current_action="idle")
        await emit("RUN_FINISHED", {"results": final_results, "intent": intent})
        await emit("FINAL_MESSAGE", {"text": "Agent run completed successfully."})
        await _emit_state()


    except asyncio.CancelledError:
        _set_state(agent_running=False, current_action="stopped")
        await emit("RUN_ERROR", {"error": "Agent stopped by user"})
        await _emit_state()
    except Exception as exc:
        _set_state(agent_running=False, current_action="error")
        await emit("RUN_ERROR", {"error": str(exc)})
        await _emit_state()


async def start_agent(intent: str) -> dict[str, Any]:
    global _agent_task
    if _agent_task and not _agent_task.done():
        return {"status": "already_running"}

    _agent_task = asyncio.create_task(run_agent_with_events(intent))
    return {"status": "started"}


async def stop_agent() -> dict[str, Any]:
    global _agent_task, _stop_requested
    _stop_requested = True
    if _agent_task and not _agent_task.done():
        _agent_task.cancel()
    return {"status": "stopping"}

