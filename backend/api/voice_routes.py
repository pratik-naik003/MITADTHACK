from __future__ import annotations

import re
from datetime import timedelta
from uuid import uuid4

from fastapi import APIRouter, HTTPException
from livekit.api import AccessToken, LiveKitAPI, VideoGrants
from livekit.protocol.agent_dispatch import CreateAgentDispatchRequest
from livekit.protocol.room import CreateRoomRequest, ListRoomsRequest

from config.settings import get_settings
from schemas.voice import VoiceTokenRequest, VoiceTokenResponse

router = APIRouter(prefix="/voice", tags=["Voice Assistant"])


def _slugify(value: str) -> str:
    normalized = re.sub(r"[^a-zA-Z0-9_-]+", "-", value.strip().lower())
    normalized = re.sub(r"-{2,}", "-", normalized).strip("-")
    return normalized or "farmer"


def _build_room_name() -> str:
    return f"farm-voice-{uuid4().hex[:12]}"


def _build_token_response(participant_name: str) -> VoiceTokenResponse:
    settings = get_settings()
    if not settings.livekit_url or not settings.livekit_api_key or not settings.livekit_api_secret:
        raise HTTPException(
            status_code=500,
            detail="LiveKit credentials are not configured on the backend.",
        )

    room_name = _build_room_name()
    participant_identity = f"{_slugify(participant_name)}-{uuid4().hex[:8]}"
    grant = VideoGrants(
        room_join=True,
        room=room_name,
        can_publish=True,
        can_subscribe=True,
        can_publish_data=False,
        can_publish_sources=["microphone"],
    )
    token = (
        AccessToken(settings.livekit_api_key, settings.livekit_api_secret)
        .with_identity(participant_identity)
        .with_name(participant_name)
        .with_grants(grant)
        .with_ttl(timedelta(minutes=settings.livekit_token_ttl_minutes))
        .to_jwt()
    )

    return VoiceTokenResponse(
        token=token,
        room_name=room_name,
        participant_name=participant_name,
        participant_identity=participant_identity,
        server_url=settings.livekit_url,
        expires_in_seconds=settings.livekit_token_ttl_minutes * 60,
    )


async def _ensure_voice_agent_dispatch(room_name: str) -> None:
    settings = get_settings()
    try:
        async with LiveKitAPI(
            url=settings.livekit_url,
            api_key=settings.livekit_api_key,
            api_secret=settings.livekit_api_secret,
        ) as livekit_api:
            rooms = await livekit_api.room.list_rooms(ListRoomsRequest(names=[room_name]))
            if not rooms.rooms:
                await livekit_api.room.create_room(CreateRoomRequest(name=room_name))

            dispatches = await livekit_api.agent_dispatch.list_dispatch(room_name)
            if any(dispatch.agent_name == settings.voice_agent_name for dispatch in dispatches):
                return

            await livekit_api.agent_dispatch.create_dispatch(
                CreateAgentDispatchRequest(
                    room=room_name,
                    agent_name=settings.voice_agent_name,
                    metadata="farm-voice-assistant",
                )
            )
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(
            status_code=500,
            detail="Voice agent worker could not be dispatched.",
        ) from exc


@router.post("/token", response_model=VoiceTokenResponse)
async def create_voice_token(payload: VoiceTokenRequest) -> VoiceTokenResponse:
    response = _build_token_response(payload.participant_name)
    await _ensure_voice_agent_dispatch(response.room_name)
    return response
