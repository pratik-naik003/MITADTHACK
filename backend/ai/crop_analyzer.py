"""
Crop image analysis module using LangChain + Google Gemini 2.5 Flash.

Accepts a plant leaf image and returns structured JSON with:
symptoms, possible causes, severity, confidence, and advice.
"""

from __future__ import annotations

import base64
import json
import logging
import re
from pathlib import Path
from typing import Any

from PIL import Image
from langchain_core.messages import HumanMessage
from langchain_google_genai import ChatGoogleGenerativeAI

from config.settings import get_settings

logger = logging.getLogger(__name__)

SYSTEM_PROMPT = (
    "You are an agricultural assistant.\n\n"
    "Analyze the plant leaf image and provide output in STRICT JSON format:\n\n"
    "{\n"
    '  "symptoms": "Describe visible symptoms like spots, yellowing, dryness, holes",\n'
    '  "possible_causes": ["List 2-4 possible causes (broad, not exact disease names)"],\n'
    '  "severity": "low | medium | high",\n'
    '  "confidence": "low | medium | high",\n'
    '  "advice": "Give practical actionable advice for a farmer"\n'
    "}\n\n"
    "Rules:\n"
    "* DO NOT assume exact disease names\n"
    "* DO NOT hallucinate scientific claims\n"
    "* Be conservative and realistic\n"
    "* Output ONLY valid JSON, no extra text"
)

FALLBACK_RESPONSE: dict[str, Any] = {
    "symptoms": "Unable to analyze",
    "possible_causes": [],
    "severity": "unknown",
    "confidence": "low",
    "advice": "Please retake the image clearly",
}


def _build_prompt(
    soil_moisture: float | None = None,
    temperature: float | None = None,
) -> str:
    """Build the analysis prompt, optionally including environmental context."""
    parts = [SYSTEM_PROMPT]

    if soil_moisture is not None or temperature is not None:
        parts.append("\n\nAdditional environmental context:")
        if soil_moisture is not None:
            parts.append(f"- Current soil moisture: {soil_moisture}%")
        if temperature is not None:
            parts.append(f"- Current temperature: {temperature}°C")
        parts.append(
            "\nConsider these environmental factors in your analysis and advice."
        )

    return "\n".join(parts)


def _image_to_base64(image_path: str) -> tuple[str, str]:
    """Load image, determine MIME type, and return base64 encoded data."""
    path = Path(image_path)

    suffix = path.suffix.lower()
    mime_map = {
        ".jpg": "image/jpeg",
        ".jpeg": "image/jpeg",
        ".png": "image/png",
        ".webp": "image/webp",
        ".gif": "image/gif",
    }
    mime_type = mime_map.get(suffix, "image/jpeg")

    # Validate the image can be opened
    img = Image.open(path)
    img.verify()

    with open(path, "rb") as f:
        data = base64.standard_b64encode(f.read()).decode("utf-8")

    return data, mime_type


def validate_json_output(response_text: str) -> dict[str, Any]:
    """
    Safely parse JSON from LLM response text.

    Handles responses wrapped in markdown code blocks or containing
    extra text around the JSON object.
    """
    text = response_text.strip()

    # Strip markdown code fences if present
    if text.startswith("```"):
        text = re.sub(r"^```(?:json)?\s*", "", text)
        text = re.sub(r"\s*```$", "", text)

    # Try direct parse first
    try:
        return json.loads(text)
    except json.JSONDecodeError:
        pass

    # Try to extract a JSON object from the text
    match = re.search(r"\{.*\}", text, re.DOTALL)
    if match:
        try:
            return json.loads(match.group())
        except json.JSONDecodeError:
            pass

    raise ValueError(f"Could not parse JSON from response: {text[:200]}")


def analyze_crop_image(
    image_path: str,
    *,
    soil_moisture: float | None = None,
    temperature: float | None = None,
    google_api_key: str | None = None,
) -> dict[str, Any]:
    """
    Analyze a crop/plant leaf image using Google Gemini 2.5 Flash.

    Args:
        image_path: Path to the image file.
        soil_moisture: Optional current soil moisture percentage.
        temperature: Optional current temperature in °C.
        google_api_key: Optional API key override (falls back to env var).

    Returns:
        Structured dict with symptoms, possible_causes, severity,
        confidence, and advice.
    """
    settings = get_settings()
    api_key = google_api_key or settings.google_api_key

    if not api_key:
        logger.error("No Google API key provided")
        return {**FALLBACK_RESPONSE, "advice": "Google API key is not configured"}

    # Load and encode image
    try:
        image_data, mime_type = _image_to_base64(image_path)
    except Exception:
        logger.exception("Failed to load image: %s", image_path)
        return {**FALLBACK_RESPONSE, "advice": "Failed to load the image file"}

    # Build prompt with optional environmental context
    prompt_text = _build_prompt(
        soil_moisture=soil_moisture,
        temperature=temperature,
    )

    # Build multimodal message
    message = HumanMessage(
        content=[
            {"type": "text", "text": prompt_text},
            {
                "type": "image_url",
                "image_url": {
                    "url": f"data:{mime_type};base64,{image_data}",
                },
            },
        ]
    )

    # Initialize Gemini model
    llm = ChatGoogleGenerativeAI(
        model="gemini-2.5-flash",
        google_api_key=api_key,
        temperature=0.3,
    )

    # Attempt with one retry
    for attempt in range(2):
        try:
            response = llm.invoke([message])
            result = validate_json_output(response.content)
            logger.info("Crop image analysis succeeded on attempt %d", attempt + 1)
            return result
        except (ValueError, json.JSONDecodeError) as e:
            logger.warning(
                "JSON parse failed on attempt %d: %s", attempt + 1, e
            )
        except Exception:
            logger.exception("Gemini API call failed on attempt %d", attempt + 1)
            break  # Don't retry on API-level failures

    logger.error("All analysis attempts failed, returning fallback")
    return {**FALLBACK_RESPONSE}
