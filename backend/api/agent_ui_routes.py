"""AG-UI bridge endpoints: SSE stream + start/stop controls."""

from __future__ import annotations

import asyncio
import json
import time
from typing import Any

from fastapi import APIRouter
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field

from streaming.agent_ui_bridge import emit, event_queue, shared_state, start_agent, stop_agent

router = APIRouter(prefix="/agent", tags=["Agent UI"])


class StartAgentRequest(BaseModel):
    intent: str = Field(default="Optimize irrigation")


@router.get("/stream")
async def stream_events() -> StreamingResponse:
    async def event_generator():
        # Send initial state snapshot immediately.
        initial = {
            "type": "STATE_UPDATE",
            "timestamp": time.time(),
            "payload": {**shared_state},
        }
        yield f"data: {json.dumps(initial, default=str)}\n\n"

        while True:
            try:
                event = await asyncio.wait_for(event_queue.get(), timeout=15)
                yield f"data: {json.dumps(event, default=str)}\n\n"
            except asyncio.TimeoutError:
                # Keep connection alive.
                heartbeat = {
                    "type": "STATE_UPDATE",
                    "timestamp": time.time(),
                    "payload": {**shared_state},
                }
                yield f"data: {json.dumps(heartbeat, default=str)}\n\n"

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )


@router.post("/start")
async def start(payload: StartAgentRequest) -> dict[str, Any]:
    return await start_agent(payload.intent)


@router.post("/stop")
async def stop() -> dict[str, Any]:
    return await stop_agent()


@router.get("/state")
async def get_state() -> dict[str, Any]:
    return {**shared_state}
