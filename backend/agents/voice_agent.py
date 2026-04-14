from __future__ import annotations

import asyncio
import os
from pathlib import Path

from dotenv import load_dotenv
from livekit.agents import Agent, WorkerOptions, cli
from livekit.agents.voice import AgentSession
from livekit.plugins import openai, sarvam, silero

ENV_PATH = Path(__file__).resolve().parents[1] / ".env"
load_dotenv(ENV_PATH)

VOICE_AGENT_NAME = os.getenv("VOICE_AGENT_NAME", "farm-voice-agent")
SARVAM_API_KEY = os.getenv("SARVAM_API_KEY", "")
VOICE_LANGUAGE_CODE = os.getenv("VOICE_LANGUAGE_CODE", "en-IN")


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
            f"Hello {user_name}. I am your farm assistant. "
            "I will start us off with a quick introduction, and then it will be your turn. "
            "You can ask me about irrigation, crop health, fertilizer, pests, or diseases."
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
