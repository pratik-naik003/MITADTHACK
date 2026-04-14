"""Fertilizer recommendation endpoint — Cerebras LLM with deterministic fallback."""

from __future__ import annotations

import json
import logging
import re
from typing import Any

from fastapi import APIRouter
from pydantic import BaseModel, Field

from config.settings import get_settings

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/ai/fertilizer", tags=["AI Fertilizer"])

SYSTEM_PROMPT = """\
You are an agricultural fertilizer advisor.

Given crop type, growth stage, farm area, soil pH, and live sensor readings,
calculate the recommended NPK (Nitrogen, Phosphorus, Potassium) dosage and
suggest specific fertilizer products with quantities and approximate price ranges.

You MUST return a JSON object with exactly these fields:
{{
  "nutrients": {{
    "nitrogen": "<dosage string, e.g. 50 kg/acre>",
    "phosphorus": "<dosage string>",
    "potassium": "<dosage string>"
  }},
  "products": [
    {{
      "name": "<product name>",
      "type": "Nitrogen | Phosphorus | Potassium",
      "quantity": "<quantity per acre>",
      "priceRange": "<approximate price range>"
    }}
  ],
  "advice": "<brief actionable advice for the farmer>"
}}

Rules:
* Be conservative and realistic with dosages
* Consider soil pH when recommending — acidic soils need different treatment
* Factor in growth stage — seedlings need less, flowering/fruiting need more
* Output ONLY valid JSON, no extra text
"""

HUMAN_TEMPLATE = """\
Crop: {crop_type}
Growth Stage: {growth_stage}
Farm Area: {farm_area} acres
Soil pH: {soil_ph}

Live Sensor Readings:
- Soil Moisture: {soil_moisture}%
- Temperature: {temperature}°C
- Humidity: {humidity}%

Provide your fertilizer recommendation.
"""


class FertilizerRequest(BaseModel):
    cropType: str = Field(default="Tomato")
    farmArea: float = Field(default=5.0)
    soilPh: float = Field(default=6.5)
    growthStage: str = Field(default="Vegetative")
    sensors: dict[str, Any] | None = None


FALLBACK_RECOMMENDATIONS: dict[str, dict[str, Any]] = {
    "Seedling": {
        "nutrients": {"nitrogen": "25 kg/acre", "phosphorus": "35 kg/acre", "potassium": "15 kg/acre"},
        "products": [
            {"name": "Urea 46% N", "type": "Nitrogen", "quantity": "27 kg/acre", "priceRange": "$21 - $26 / bag"},
            {"name": "DAP 18-46-0", "type": "Phosphorus", "quantity": "76 kg/acre", "priceRange": "$26 - $33 / bag"},
            {"name": "MOP 0-0-60", "type": "Potassium", "quantity": "25 kg/acre", "priceRange": "$19 - $24 / bag"},
        ],
        "advice": "Focus on root establishment. Apply phosphorus-heavy mix at planting.",
    },
    "Vegetative": {
        "nutrients": {"nitrogen": "50 kg/acre", "phosphorus": "30 kg/acre", "potassium": "20 kg/acre"},
        "products": [
            {"name": "Urea 46% N", "type": "Nitrogen", "quantity": "54 kg/acre", "priceRange": "$21 - $26 / bag"},
            {"name": "DAP 18-46-0", "type": "Phosphorus", "quantity": "65 kg/acre", "priceRange": "$26 - $33 / bag"},
            {"name": "MOP 0-0-60", "type": "Potassium", "quantity": "34 kg/acre", "priceRange": "$19 - $24 / bag"},
        ],
        "advice": "Boost nitrogen for leaf growth. Split application recommended.",
    },
    "Flowering": {
        "nutrients": {"nitrogen": "35 kg/acre", "phosphorus": "40 kg/acre", "potassium": "40 kg/acre"},
        "products": [
            {"name": "Urea 46% N", "type": "Nitrogen", "quantity": "38 kg/acre", "priceRange": "$21 - $26 / bag"},
            {"name": "DAP 18-46-0", "type": "Phosphorus", "quantity": "87 kg/acre", "priceRange": "$26 - $33 / bag"},
            {"name": "MOP 0-0-60", "type": "Potassium", "quantity": "67 kg/acre", "priceRange": "$19 - $24 / bag"},
        ],
        "advice": "Increase phosphorus and potassium for flower development. Reduce nitrogen slightly.",
    },
    "Fruiting": {
        "nutrients": {"nitrogen": "30 kg/acre", "phosphorus": "35 kg/acre", "potassium": "50 kg/acre"},
        "products": [
            {"name": "Urea 46% N", "type": "Nitrogen", "quantity": "33 kg/acre", "priceRange": "$21 - $26 / bag"},
            {"name": "DAP 18-46-0", "type": "Phosphorus", "quantity": "76 kg/acre", "priceRange": "$26 - $33 / bag"},
            {"name": "MOP 0-0-60", "type": "Potassium", "quantity": "84 kg/acre", "priceRange": "$19 - $24 / bag"},
        ],
        "advice": "Potassium is critical for fruit quality. Apply calcium nitrate foliar spray weekly.",
    },
    "Maturity": {
        "nutrients": {"nitrogen": "15 kg/acre", "phosphorus": "20 kg/acre", "potassium": "25 kg/acre"},
        "products": [
            {"name": "Urea 46% N", "type": "Nitrogen", "quantity": "16 kg/acre", "priceRange": "$21 - $26 / bag"},
            {"name": "DAP 18-46-0", "type": "Phosphorus", "quantity": "44 kg/acre", "priceRange": "$26 - $33 / bag"},
            {"name": "MOP 0-0-60", "type": "Potassium", "quantity": "42 kg/acre", "priceRange": "$19 - $24 / bag"},
        ],
        "advice": "Minimal fertilizer needed. Focus on harvest preparation and soil health.",
    },
}


def _validate_json(text: str) -> dict[str, Any]:
    """Parse JSON from LLM response, handling markdown fences."""
    text = text.strip()
    if text.startswith("```"):
        text = re.sub(r"^```(?:json)?\s*", "", text)
        text = re.sub(r"\s*```$", "", text)
    try:
        return json.loads(text)
    except json.JSONDecodeError:
        pass
    match = re.search(r"\{.*\}", text, re.DOTALL)
    if match:
        return json.loads(match.group())
    raise ValueError("Could not parse JSON")


def _llm_recommendation(req: FertilizerRequest, sensors: dict) -> dict[str, Any]:
    """Call Cerebras LLM for fertilizer recommendation."""
    from langchain_cerebras import ChatCerebras
    from langchain_core.prompts import ChatPromptTemplate

    settings = get_settings()
    if not settings.cerebras_api_key:
        raise RuntimeError("No Cerebras API key")

    llm = ChatCerebras(model=settings.cerebras_model, api_key=settings.cerebras_api_key)
    prompt = ChatPromptTemplate.from_messages([
        ("system", SYSTEM_PROMPT),
        ("human", HUMAN_TEMPLATE),
    ])
    chain = prompt | llm

    response = chain.invoke({
        "crop_type": req.cropType,
        "growth_stage": req.growthStage,
        "farm_area": req.farmArea,
        "soil_ph": req.soilPh,
        "soil_moisture": sensors.get("soilMoisture", 60),
        "temperature": sensors.get("temperature", 28),
        "humidity": sensors.get("humidity", 65),
    })

    return _validate_json(response.content)


def _fallback_recommendation(req: FertilizerRequest) -> dict[str, Any]:
    """Deterministic fallback based on growth stage."""
    base = FALLBACK_RECOMMENDATIONS.get(req.growthStage, FALLBACK_RECOMMENDATIONS["Vegetative"])
    return {**base}


@router.post("/recommend")
async def recommend_fertilizer(req: FertilizerRequest) -> dict[str, Any]:
    """Generate AI-powered fertilizer recommendation."""
    sensors = req.sensors or {"soilMoisture": 60, "temperature": 28, "humidity": 65}

    # Try LLM, fallback to rules
    for attempt in range(2):
        try:
            result = _llm_recommendation(req, sensors)
            return {**result, "source": "llm"}
        except Exception:
            logger.warning("LLM fertilizer attempt %d failed", attempt + 1)

    result = _fallback_recommendation(req)
    return {**result, "source": "fallback"}
