from __future__ import annotations

import asyncio
import os
from pathlib import Path
from typing import Literal

import httpx
from dotenv import load_dotenv
from livekit.agents import Agent, WorkerOptions, cli
from livekit.agents.llm.tool_context import ToolError, function_tool
from livekit.agents.voice import AgentSession
from livekit.plugins import openai, sarvam, silero

from config.settings import get_settings
from db.session import SessionLocal
from services import sensor_service

ENV_PATH = Path(__file__).resolve().parents[1] / ".env"
load_dotenv(ENV_PATH)

VOICE_AGENT_NAME = os.getenv("VOICE_AGENT_NAME", "farm-voice-agent")
SARVAM_API_KEY = os.getenv("SARVAM_API_KEY", "")
VOICE_LANGUAGE_CODE = os.getenv("VOICE_LANGUAGE_CODE", "mr-IN")
BACKEND_API_BASE = os.getenv("BACKEND_API_BASE", "http://127.0.0.1:8000").strip().rstrip("/")


async def _sarvam_run_with_mp3_output(self, output_emitter) -> None:
    request_id = sarvam.tts.utils.shortuuid()
    self._client_request_id = request_id
    self._server_request_id = None
    output_emitter.initialize(
        request_id=request_id,
        sample_rate=self._opts.speech_sample_rate,
        num_channels=1,
        mime_type="audio/mpeg",
        stream=True,
        frame_size_ms=50,
    )

    async def _tokenize_input() -> None:
        word_stream = None
        async for input_value in self._input_ch:
            if isinstance(input_value, str):
                if word_stream is None:
                    tokenizer_instance = (
                        self._opts.word_tokenizer
                        if self._opts.word_tokenizer is not None
                        else sarvam.tts.tokenize.basic.SentenceTokenizer()
                    )
                    word_stream = tokenizer_instance.stream()
                    self._segments_ch.send_nowait(word_stream)
                word_stream.push_text(input_value)
            elif isinstance(input_value, self._FlushSentinel):
                if word_stream:
                    word_stream.end_input()
                word_stream = None

        if word_stream is not None:
            word_stream.end_input()

        self._segments_ch.close()

    async def _process_segments() -> None:
        async for word_stream in self._segments_ch:
            await self._run_ws(word_stream, output_emitter)

    tasks = [
        asyncio.create_task(_tokenize_input()),
        asyncio.create_task(_process_segments()),
    ]
    try:
        await asyncio.gather(*tasks)
    except (
        sarvam.tts.APIStatusError,
        sarvam.tts.APIConnectionError,
        sarvam.tts.APITimeoutError,
    ):
        raise
    except asyncio.TimeoutError:
        raise sarvam.tts.APITimeoutError() from None
    except sarvam.tts.aiohttp.ClientResponseError as exc:
        raise sarvam.tts.APIStatusError(
            message=exc.message,
            status_code=exc.status,
            request_id=request_id,
            body=None,
        ) from None
    except Exception as exc:
        raise sarvam.tts.APIConnectionError(f"TTS stream failed: {exc}") from exc
    finally:
        await sarvam.tts.utils.aio.gracefully_cancel(*tasks)
        output_emitter.end_input()


sarvam.tts.SynthesizeStream._run = _sarvam_run_with_mp3_output


class FarmVoiceAgent(Agent):
    def __init__(self) -> None:
        instructions = (
            "You are a calm, practical farm voice assistant for an agritech platform. "
            "Help with irrigation timing, crop health, fertilizer usage, pests, diseases, and "
            "general field operations. Keep responses short, actionable, and safe. "
            "Respond in Marathi by default in simple farmer-friendly language. "
            "If the user explicitly asks for another language, you may switch. "
            "When the farmer asks to start/stop motor or pump, always call the motor_control tool. "
            "Use action='ON' for start/chalu/on and action='OFF' for stop/band/off. "
            "When the farmer asks for plant disease detection from camera, call request_disease_detection_capture tool first, "
            "then ask the farmer to take a clear leaf photo. "
            "When the farmer asks for live/realtime sensor readings (moisture/temperature/humidity/pH), call get_realtime_sensor_data tool. "
            "If motor direction is unclear, ask one short clarification question. "
            "If you are unsure, say what to inspect next instead of guessing. "
            "Avoid medical, legal, or financial advice unrelated to farming."
        )
        super().__init__(
            instructions=instructions,
            stt=sarvam.STT(
                model="saaras:v3",
                language=VOICE_LANGUAGE_CODE,
                flush_signal=True,
            ),
            llm=openai.LLM(
                base_url="https://api.sarvam.ai/v1",
                api_key=SARVAM_API_KEY,
                model="sarvam-30b",
            ),
            tts=sarvam.TTS(
                model="bulbul:v3",
                target_language_code=VOICE_LANGUAGE_CODE,
                speaker="priya",
            ),
        )

    @function_tool()
    async def motor_control(self, action: Literal["ON", "OFF", "on", "off", "start", "stop"]) -> str:
        """Turn farm motor/pump ON or OFF.

        Args:
            action: Requested motor action. Use ON to start and OFF to stop.
        """
        normalized_map = {
            "on": "ON",
            "start": "ON",
            "off": "OFF",
            "stop": "OFF",
        }
        normalized_action = normalized_map.get(str(action).strip().lower(), str(action).strip().upper())
        if normalized_action not in ("ON", "OFF"):
            raise ToolError("Invalid action. Use ON to start the motor or OFF to stop it.")

        url = f"{BACKEND_API_BASE}/led-command"
        payload = {"state": normalized_action}

        try:
            async with httpx.AsyncClient(timeout=8.0) as client:
                response = await client.put(url, json=payload)
        except Exception as exc:
            raise ToolError(f"Motor control service unreachable: {exc}") from exc

        if response.status_code >= 400:
            detail = response.text.strip() or f"HTTP {response.status_code}"
            raise ToolError(f"Motor command failed: {detail}")

        data = response.json() if response.content else {}
        final_state = str(data.get("status", normalized_action)).upper()
        return f"Motor command successful. Current state is {final_state}."

    @function_tool()
    async def request_disease_detection_capture(self) -> str:
        """Request the app to open camera capture for plant disease detection."""
        # Frontend listens to this stable marker from assistant transcript and opens the camera flow.
        return "DISEASE_CAPTURE_REQUESTED. Please capture a clear close-up photo of the affected leaf now."

    @function_tool()
    async def get_realtime_sensor_data(self, device_id: str = "node_1") -> str:
        """Fetch latest sensor values from database for a farm node.

        Args:
            device_id: Sensor node id like node_1 or node_2.
        """
        settings = get_settings()
        clean_device = (device_id or "node_1").strip()
        try:
            with SessionLocal() as session:
                rows = sensor_service.get_latest_readings(
                    session,
                    farmer_id=settings.default_farmer_id,
                    device_id=clean_device,
                    limit=1,
                )
        except Exception as exc:
            raise ToolError(f"Sensor data fetch failed: {exc}") from exc

        if not rows:
            return f"{clean_device} साठी डेटाबेसमध्ये अद्ययावत सेन्सर रीडिंग उपलब्ध नाही."

        latest = rows[0]
        moisture = latest.get("soil_moisture")
        temperature = latest.get("temperature")
        humidity = latest.get("humidity")
        captured_at = latest.get("captured_at")
        return (
            f"{clean_device} चे नवीनतम सेन्सर रीडिंग: "
            f"मॉइश्चर {moisture}%, "
            f"तापमान {temperature}°C, "
            f"आर्द्रता {humidity}%, "
            f"वेळ {captured_at}."
        )


def _require_env() -> None:
    missing = [
        key
        for key in ("LIVEKIT_URL", "LIVEKIT_API_KEY", "LIVEKIT_API_SECRET", "SARVAM_API_KEY")
        if not os.getenv(key)
    ]
    if missing:
        joined = ", ".join(missing)
        raise RuntimeError(f"Missing required voice agent environment variables: {joined}")


async def entrypoint(ctx) -> None:
    _require_env()
    await ctx.connect()
    participant = await ctx.wait_for_participant()

    session = AgentSession(
        vad=silero.VAD.load(),
        turn_detection="stt",
        min_endpointing_delay=0.4,
        max_endpointing_delay=1.2,
        min_interruption_duration=0.2,
        false_interruption_timeout=1.2,
        resume_false_interruption=True,
    )
    await session.start(agent=FarmVoiceAgent(), room=ctx.room)

    user_name = getattr(participant, "name", None) or "farmer"
    await session.say(
        (
            f"नमस्कार {user_name}. मी तुमचा शेतकरी व्हॉइस असिस्टंट आहे. "
            "तुम्ही मला सिंचन, पिकांचे आरोग्य, खत, कीड किंवा रोग याबद्दल विचारू शकता."
        ),
        allow_interruptions=False,
        add_to_chat_ctx=False,
    )


if __name__ == "__main__":
    cli.run_app(
        WorkerOptions(
            entrypoint_fnc=entrypoint,
            agent_name=VOICE_AGENT_NAME,
        )
    )
