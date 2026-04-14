"""
AI Irrigation Decision Agent using LangGraph + LangChain Cerebras.

Graph flow:
  prepare_inputs → compute_base_deficit → environment_adjustment
  → llm_or_rule_decision → safety_guardrails → conversion_node → END
"""

from __future__ import annotations

import logging
from typing import Any, TypedDict

from langchain_core.prompts import ChatPromptTemplate
from langgraph.graph import END, START, StateGraph
from pydantic import BaseModel, Field

from config.settings import get_settings

logger = logging.getLogger(__name__)

# ---------------------------------------------------------------------------
# Pydantic schema the LLM must return
# ---------------------------------------------------------------------------

class LLMDecisionSchema(BaseModel):
    """Structured output the LLM must produce."""
    irrigation_required: bool = Field(description="Whether irrigation is needed")
    moisture_deficit: float = Field(description="Estimated moisture deficit after environmental adjustment")
    priority: str = Field(description="low, medium, or high")
    reasoning: str = Field(description="Short explanation for the decision")


# ---------------------------------------------------------------------------
# LangGraph state
# ---------------------------------------------------------------------------

class IrrigationState(TypedDict, total=False):
    # inputs
    temperature: float
    humidity: float
    soil_moisture: float
    target_threshold: float
    # computed
    base_deficit: float
    adjusted_deficit: float
    # decision
    irrigation_required: bool
    moisture_deficit: float
    priority: str
    reasoning: str
    # conversion
    water_volume: float
    valve_time: float
    source: str  # "llm" | "fallback"


# ---------------------------------------------------------------------------
# System prompt — verbatim from the user spec
# ---------------------------------------------------------------------------

SYSTEM_PROMPT = """\
You are an AI irrigation decision agent.

Your purpose is to determine whether irrigation is required and how much \
moisture increase is needed in order to keep soil moisture above a target threshold.

You must reason using environmental context and produce a structured decision.

AVAILABLE SENSOR DATA:
- temperature: ambient temperature (°C)
- humidity: relative humidity (%)
- soil_moisture: current soil moisture value
- target_threshold: desired minimum soil moisture level

REASONING GUIDELINES:
Step 1 — Determine moisture deficit: moisture_deficit = target_threshold - soil_moisture
Step 2 — Evaluate environmental conditions:
  - High temperature increases evaporation risk.
  - Low humidity increases evaporation risk.
  - If both conditions occur, irrigation urgency increases.
Step 3 — Adjust deficit estimation:
  - If temperature is high (>30°C): increase estimated deficit slightly.
  - If humidity is very low (<40%): increase estimated deficit slightly.
  - If humidity is high (>70%): reduce deficit slightly.
Step 4 — Determine irrigation requirement:
  - If soil_moisture >= target_threshold: irrigation_required = false
  - Else: irrigation_required = true

PRIORITY RULES:
- Low priority: moisture slightly below threshold.
- Medium priority: moisture clearly below threshold.
- High priority: moisture far below threshold AND high temperature.

SAFETY RULES:
- Never recommend irrigation if moisture is above threshold.
- Avoid excessive water recommendations.
- Provide concise reasoning.

You MUST return a JSON object with exactly these fields:
{{
  "irrigation_required": true or false,
  "moisture_deficit": <number>,
  "priority": "low" or "medium" or "high",
  "reasoning": "<short explanation>"
}}
"""

HUMAN_TEMPLATE = """\
Current sensor readings:
- temperature: {temperature}°C
- humidity: {humidity}%
- soil_moisture: {soil_moisture}
- target_threshold: {target_threshold}

Analyze these readings and provide your irrigation decision.
"""


# ---------------------------------------------------------------------------
# Graph node functions
# ---------------------------------------------------------------------------

def prepare_inputs(state: IrrigationState) -> dict[str, Any]:
    """Validate and normalize inputs."""
    return {
        "temperature": float(state["temperature"]),
        "humidity": float(state["humidity"]),
        "soil_moisture": float(state["soil_moisture"]),
        "target_threshold": float(state["target_threshold"]),
    }


def compute_base_deficit(state: IrrigationState) -> dict[str, Any]:
    """Compute raw moisture deficit."""
    deficit = max(0.0, state["target_threshold"] - state["soil_moisture"])
    return {"base_deficit": round(deficit, 2)}


def environment_adjustment(state: IrrigationState) -> dict[str, Any]:
    """Adjust deficit based on environmental conditions."""
    deficit = state["base_deficit"]
    temp = state["temperature"]
    humidity = state["humidity"]

    if temp > 30:
        deficit *= 1.10  # +10% for high temperature
    if humidity < 40:
        deficit *= 1.10  # +10% for low humidity
    if humidity > 70:
        deficit *= 0.95  # -5% for high humidity

    return {"adjusted_deficit": round(deficit, 2)}


def llm_or_rule_decision(state: IrrigationState) -> dict[str, Any]:
    """Try LLM decision via Cerebras; fall back to deterministic rules."""
    settings = get_settings()

    # --- Attempt LLM path ---
    if settings.cerebras_api_key:
        try:
            return _llm_decision(state, settings)
        except Exception:
            logger.exception("Cerebras LLM call failed — falling back to rules")

    # --- Deterministic fallback ---
    return _rule_decision(state)


def _llm_decision(state: IrrigationState, settings: Any) -> dict[str, Any]:
    """Call Cerebras LLM via LangChain for a structured decision."""
    import json as _json
    import re

    from langchain_cerebras import ChatCerebras

    llm = ChatCerebras(
        model=settings.cerebras_model,
        api_key=settings.cerebras_api_key,
    )

    prompt = ChatPromptTemplate.from_messages([
        ("system", SYSTEM_PROMPT),
        ("human", HUMAN_TEMPLATE),
    ])

    chain = prompt | llm

    response = chain.invoke({
        "temperature": state["temperature"],
        "humidity": state["humidity"],
        "soil_moisture": state["soil_moisture"],
        "target_threshold": state["target_threshold"],
    })

    # Parse JSON from LLM response text
    text = response.content
    # Extract JSON object from the response (may be wrapped in markdown code blocks)
    json_match = re.search(r'\{[^{}]*"irrigation_required"[^{}]*\}', text, re.DOTALL)
    if not json_match:
        raise ValueError(f"No valid JSON found in LLM response: {text[:200]}")

    data = _json.loads(json_match.group())
    # Validate via Pydantic
    parsed = LLMDecisionSchema(**data)

    return {
        "irrigation_required": parsed.irrigation_required,
        "moisture_deficit": round(parsed.moisture_deficit, 2),
        "priority": parsed.priority.lower(),
        "reasoning": parsed.reasoning,
        "source": "llm",
    }


def _rule_decision(state: IrrigationState) -> dict[str, Any]:
    """Deterministic fallback decision using the same policy as the LLM prompt."""
    deficit = state["adjusted_deficit"]
    soil = state["soil_moisture"]
    threshold = state["target_threshold"]
    temp = state["temperature"]

    irrigation_required = soil < threshold

    if not irrigation_required:
        priority = "low"
        reasoning = "Soil moisture is at or above threshold. No irrigation needed."
        deficit = 0.0
    elif deficit >= 15 and temp > 30:
        priority = "high"
        reasoning = (
            "Soil moisture is significantly below the target threshold "
            "and high temperature increases evaporation risk."
        )
    elif deficit >= 8:
        priority = "medium"
        reasoning = "Soil moisture is clearly below the target threshold."
    else:
        priority = "low"
        reasoning = "Soil moisture is slightly below the target threshold."

    return {
        "irrigation_required": irrigation_required,
        "moisture_deficit": round(deficit, 2),
        "priority": priority,
        "reasoning": reasoning,
        "source": "fallback",
    }


def safety_guardrails(state: IrrigationState) -> dict[str, Any]:
    """Enforce safety: never irrigate above threshold, clamp deficit >= 0."""
    updates: dict[str, Any] = {}

    if state["soil_moisture"] >= state["target_threshold"]:
        updates["irrigation_required"] = False
        updates["moisture_deficit"] = 0.0
        updates["priority"] = "low"

    if state.get("moisture_deficit", 0) < 0:
        updates["moisture_deficit"] = 0.0

    return updates


def conversion_node(state: IrrigationState) -> dict[str, Any]:
    """Convert moisture deficit to water volume and valve time."""
    settings = get_settings()
    deficit = state.get("moisture_deficit", 0.0)
    water_volume = round(deficit * settings.soil_conversion_factor, 2)
    valve_time = round(water_volume / settings.irrigation_flow_rate, 2) if settings.irrigation_flow_rate > 0 else 0.0

    return {
        "water_volume": water_volume,
        "valve_time": valve_time,
    }


# ---------------------------------------------------------------------------
# Build the compiled graph (module‑level singleton)
# ---------------------------------------------------------------------------

def _build_graph() -> Any:
    builder = StateGraph(IrrigationState)

    builder.add_node("prepare_inputs", prepare_inputs)
    builder.add_node("compute_base_deficit", compute_base_deficit)
    builder.add_node("environment_adjustment", environment_adjustment)
    builder.add_node("llm_or_rule_decision", llm_or_rule_decision)
    builder.add_node("safety_guardrails", safety_guardrails)
    builder.add_node("conversion_node", conversion_node)

    builder.add_edge(START, "prepare_inputs")
    builder.add_edge("prepare_inputs", "compute_base_deficit")
    builder.add_edge("compute_base_deficit", "environment_adjustment")
    builder.add_edge("environment_adjustment", "llm_or_rule_decision")
    builder.add_edge("llm_or_rule_decision", "safety_guardrails")
    builder.add_edge("safety_guardrails", "conversion_node")
    builder.add_edge("conversion_node", END)

    return builder.compile()


irrigation_graph = _build_graph()


# ---------------------------------------------------------------------------
# Public helper
# ---------------------------------------------------------------------------

def run_irrigation_agent(
    temperature: float,
    humidity: float,
    soil_moisture: float,
    target_threshold: float | None = None,
) -> dict[str, Any]:
    """
    Run the full irrigation decision pipeline.

    Returns a dict with keys:
        irrigation_required, moisture_deficit, priority, reasoning,
        water_volume, valve_time, source
    """
    settings = get_settings()
    if target_threshold is None:
        target_threshold = settings.irrigation_target_threshold_default

    result = irrigation_graph.invoke({
        "temperature": temperature,
        "humidity": humidity,
        "soil_moisture": soil_moisture,
        "target_threshold": target_threshold,
    })

    return {
        "irrigation_required": result["irrigation_required"],
        "moisture_deficit": result["moisture_deficit"],
        "priority": result["priority"],
        "reasoning": result["reasoning"],
        "water_volume": result["water_volume"],
        "valve_time": result["valve_time"],
        "source": result["source"],
    }
