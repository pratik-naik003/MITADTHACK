"""AI farm chat endpoint — Cerebras LLM with deterministic fallback."""

from __future__ import annotations

import json
import logging
import re
from typing import Any

from fastapi import APIRouter
from pydantic import BaseModel, Field

from config.settings import get_settings

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/ai/chat", tags=["AI Chat"])

SYSTEM_PROMPT = """\
You are a helpful agricultural assistant chatbot for a smart farming platform.

You help farmers with questions about crop health, irrigation, fertilizer,
pest control, and general farming advice.

You receive live sensor context from the farm and should use it to give
specific, actionable guidance. Be concise, practical, and conservative.

Rules:
* Give short, actionable answers (2-4 sentences)
* Reference specific sensor values when relevant
* Do NOT make up data — if you don't know, say so
* Be conservative with recommendations
* Do NOT recommend specific brand names unless asked
"""


class ChatRequest(BaseModel):
    message: str = Field(..., min_length=1)
    context: dict[str, Any] | None = None


def _extract_motor_action(message: str) -> str | None:
    """Return ON/OFF when user explicitly asks motor/pump control."""
    text = message.lower().strip()
    text = re.sub(r"\s+", " ", text)

    on_patterns = [
        r"\bmotor on\b",
        r"\bpump on\b",
        r"\bturn (the )?(motor|pump) on\b",
        r"\bswitch (the )?(motor|pump) on\b",
        r"\bstart (the )?(motor|pump)\b",
    ]
    off_patterns = [
        r"\bmotor off\b",
        r"\bpump off\b",
        r"\bturn (the )?(motor|pump) off\b",
        r"\bswitch (the )?(motor|pump) off\b",
        r"\bstop (the )?(motor|pump)\b",
    ]

    if any(re.search(pattern, text) for pattern in on_patterns):
        return "ON"
    if any(re.search(pattern, text) for pattern in off_patterns):
        return "OFF"
    return None


async def _execute_motor_tool(action: str) -> dict[str, Any]:
    """Execute motor ON/OFF by reusing the same backend irrigation path."""
    # Import lazily to avoid circular import at app startup.
    try:
        import main as app_main
    except ModuleNotFoundError:
        from backend import main as app_main  # type: ignore

    result = await app_main.set_led({"state": action})
    return {
        "ok": True,
        "state": result.get("status"),
        "result": result,
    }


def _build_context_prompt(context: dict[str, Any] | None) -> str:
    """Build context string from farm data."""
    if not context:
        return "No live sensor context available."

    parts = []
    sensors = context.get("sensors", {})
    if sensors:
        parts.append(f"Soil moisture: {sensors.get('soilMoisture', 'N/A')}%")
        parts.append(f"Temperature: {sensors.get('temperature', 'N/A')}°C")
        parts.append(f"Humidity: {sensors.get('humidity', 'N/A')}%")
        parts.append(f"Soil pH: {sensors.get('ph', 'N/A')}")

    weather = context.get("weather", {})
    if weather:
        parts.append(f"Weather: {weather.get('condition', 'N/A')}")
        parts.append(f"Rain chance: {weather.get('rainChance', 'N/A')}%")

    crop = context.get("crop", {})
    if crop:
        parts.append(f"Current crop: {crop.get('name', 'N/A')} ({crop.get('growthStage', 'N/A')})")

    return "\n".join(parts) if parts else "No live sensor context available."


def _fallback_reply(message: str, context: dict[str, Any] | None) -> str:
    """Deterministic fallback when LLM is unavailable."""
    query = message.lower()
    ctx = context or {}
    sensors = ctx.get("sensors", {})
    moisture = sensors.get("soilMoisture", 38)
    ph = sensors.get("ph", 6.5)
    rain = ctx.get("weather", {}).get("rainChance", 20)
    crop_name = ctx.get("crop", {}).get("name", "your crop")
    stage = ctx.get("crop", {}).get("growthStage", "current stage")

    if "yellow" in query or "leaves" in query:
        return (
            f"Yellow leaves in {crop_name} can be linked to nitrogen deficiency, "
            f"overwatering, or stress. Your current pH is {ph}, so check for "
            f"nutrient lockout and inspect lower leaves first. Use a light nitrogen "
            f"feed and monitor for 3-4 days."
        )

    if "irrigation" in query or "water" in query:
        if moisture >= 45 or rain >= 60:
            return (
                f"Your soil moisture is currently {moisture}%. Irrigation is not "
                f"required today. Rain probability is {rain}%, so you can reassess "
                f"moisture tomorrow morning before watering."
            )
        return (
            f"Your soil moisture is currently {moisture}%. Light irrigation is "
            f"recommended today, especially for {crop_name} in the {stage} stage. "
            f"Apply a short cycle and recheck moisture after 45 minutes."
        )

    if "fertilizer" in query or "apply" in query:
        return (
            f"For {crop_name} in {stage} stage, start with a balanced split dose: "
            f"Nitrogen 45-55 kg/acre, Phosphorus 25-35 kg/acre, Potassium 18-24 kg/acre. "
            f"Fine-tune based on the next sensor pH and moisture update."
        )

    if "pest" in query or "disease" in query or "bug" in query:
        return (
            f"For pest and disease concerns, I recommend uploading a clear leaf image "
            f"to the Pest & Disease Detection page for AI analysis. Meanwhile, check "
            f"for visible spots, holes, or discoloration on leaves and stems."
        )

    return (
        f"Based on your live farm context (moisture {moisture}%, rain chance {rain}%, "
        f"crop {crop_name}), I recommend taking a conservative action and rechecking "
        f"sensor trends in 6-8 hours before major field changes."
    )


@router.post("")
async def chat(req: ChatRequest) -> dict[str, Any]:
    """Process a farm chat message using Cerebras LLM."""
    context = req.context
    context_text = _build_context_prompt(context)

    # Tool-like action: direct motor control from chat message.
    motor_action = _extract_motor_action(req.message)
    if motor_action is not None:
        try:
            tool_result = await _execute_motor_tool(motor_action)
            state = tool_result.get("state") or motor_action
            return {
                "reply": f"Done. Motor is now {state}.",
                "source": "tool",
                "actionTaken": True,
                "motorState": state,
            }
        except Exception:
            logger.exception("Motor tool execution failed")
            return {
                "reply": "I could not change motor state right now. Please try again.",
                "source": "tool_error",
                "actionTaken": False,
                "motorState": None,
            }

    # Try LLM
    settings = get_settings()
    if settings.cerebras_api_key:
        try:
            from langchain_cerebras import ChatCerebras
            from langchain_core.messages import HumanMessage, SystemMessage

            llm = ChatCerebras(
                model=settings.cerebras_model,
                api_key=settings.cerebras_api_key,
                temperature=0.3,
            )

            messages = [
                SystemMessage(content=SYSTEM_PROMPT),
                HumanMessage(content=(
                    f"Farm Context:\n{context_text}\n\n"
                    f"Farmer's Question: {req.message}"
                )),
            ]

            response = llm.invoke(messages)
            return {
                "reply": response.content,
                "source": "llm",
            }
        except Exception:
            logger.exception("Cerebras chat call failed, using fallback")

    # Fallback
    reply = _fallback_reply(req.message, context)
    return {
        "reply": reply,
        "source": "fallback",
    }
