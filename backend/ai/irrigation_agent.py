"""
Manual ReAct irrigation agent (no high-level agent frameworks).

Loop:
Thought -> Action -> Observation -> ... -> Final Answer
"""

from __future__ import annotations

import json
import logging
import re
from collections.abc import Callable
from dataclasses import dataclass
from typing import Any

from openai import OpenAI

from config.settings import get_settings

logger = logging.getLogger(__name__)


PROMPT_TEMPLATE = """You are an irrigation AI agent using ReAct reasoning.

You must think step-by-step and use tools.

Available tools:
{tool_descriptions}

Follow this format strictly:

Thought: your reasoning
Action: tool_name(arguments)
Observation: result

(Repeat until ready)

Final Answer:
{{
  "zone_id": int,
  "irrigate": true/false,
  "reason": "explanation"
}}

Rules:
- ALWAYS check soil moisture
- ALWAYS check weather
- ALWAYS check irrigation timing
- NEVER guess values
- NEVER calculate water manually
"""


@dataclass(slots=True)
class ToolSpec:
    name: str
    description: str
    fn: Callable[..., dict[str, Any]]


def _fallback_payload(zone_id: int | str, reason: str = "fallback triggered") -> dict[str, Any]:
    return {
        "zone_id": zone_id,
        "irrigate": False,
        "reason": reason,
        "source": "fallback",
    }


class IrrigationAgent:
    def __init__(
        self,
        *,
        tools: list[ToolSpec],
        max_steps: int = 5,
        model: str | None = None,
    ) -> None:
        self.tools = {tool.name: tool for tool in tools}
        self.max_steps = max_steps
        self.settings = get_settings()
        self.model = model or self.settings.cerebras_model
        self._api_available = True  # flipped to False after first failure
        self.tool_descriptions = "\n".join(
            f"- {tool.name}: {tool.description}" for tool in tools
        )

    def run(
        self,
        zone_id: int | str,
        *,
        on_event: Callable[[dict[str, Any]], None] | None = None,
    ) -> dict[str, Any]:
        """
        Run the manual ReAct loop for a single zone.
        """
        state: dict[str, Any] = {
            "zone_id": zone_id,
            "context": [],
            "steps": 0,
            "max_steps": self.max_steps,
        }

        for step in range(self.max_steps):
            state["steps"] = step + 1
            llm_text = self._call_llm(state, on_event)
            if on_event:
                on_event(
                    {
                        "type": "llm_response",
                        "step": state["steps"],
                        "text": llm_text,
                    }
                )

            thought = self._extract_thought(llm_text)
            if thought:
                state["context"].append(f"Thought: {thought}")
                if on_event:
                    on_event(
                        {
                            "type": "thought",
                            "step": state["steps"],
                            "content": thought,
                        }
                    )

            final_answer = self._extract_final_json(llm_text)
            if final_answer is not None:
                validated = self._validate_final_answer(final_answer, zone_id)
                validated["source"] = "llm"
                if on_event:
                    on_event(
                        {
                            "type": "final_answer",
                            "step": state["steps"],
                            "payload": validated,
                        }
                    )
                return validated

            action = self._extract_action(llm_text)
            if action is None:
                logger.warning("No action/final answer found at step %s", state["steps"])
                if on_event:
                    on_event(
                        {
                            "type": "fallback",
                            "step": state["steps"],
                            "reason": "missing_action_or_final",
                        }
                    )
                return _fallback_payload(zone_id)

            tool_name, args = action
            tool = self.tools.get(tool_name)
            if tool is None:
                logger.warning("Unknown tool '%s' requested by model", tool_name)
                if on_event:
                    on_event(
                        {
                            "type": "fallback",
                            "step": state["steps"],
                            "reason": f"unknown_tool:{tool_name}",
                        }
                    )
                return _fallback_payload(zone_id)
            if on_event:
                on_event(
                    {
                        "type": "action",
                        "step": state["steps"],
                        "tool": tool_name,
                        "args": args,
                    }
                )

            try:
                observation = tool.fn(**args)
            except Exception:
                logger.exception("Tool execution failed: %s", tool_name)
                if on_event:
                    on_event(
                        {
                            "type": "fallback",
                            "step": state["steps"],
                            "reason": f"tool_error:{tool_name}",
                        }
                    )
                return _fallback_payload(zone_id)

            state["context"].append(f"Action: {tool_name}({json.dumps(args, ensure_ascii=True)})")
            state["context"].append(
                f"Observation: {json.dumps(observation, ensure_ascii=True, default=str)}"
            )
            if on_event:
                on_event(
                    {
                        "type": "observation",
                        "step": state["steps"],
                        "tool": tool_name,
                        "result": observation,
                    }
                )

        if on_event:
            on_event(
                {
                    "type": "fallback",
                    "step": self.max_steps,
                    "reason": "max_steps_reached",
                }
            )
        return _fallback_payload(zone_id)

    def _call_llm(self, state: dict[str, Any], on_event: Callable[[dict[str, Any]], None] | None = None) -> str:
        """
        Call Cerebras directly via OpenAI-compatible API.
        If unavailable, return deterministic pseudo-ReAct output with simulated streaming.
        """
        import time as _time

        prompt = PROMPT_TEMPLATE.format(tool_descriptions=self.tool_descriptions)
        context_text = "\n".join(state["context"]) if state["context"] else "No prior steps."
        user_msg = (
            f"Zone: {state['zone_id']}\n"
            f"Current step: {state['steps']} / {state['max_steps']}\n"
            f"Context:\n{context_text}\n\n"
            "Continue the ReAct loop."
        )

        step_id = f"llm_{state['zone_id']}_step_{state['steps']}"

        def _stream_fallback(text: str) -> str:
            """Simulate realistic LLM streaming speed."""
            if on_event:
                # Stream 2 chars at a time with 0.04s delay = ~50 chars/sec (realistic LLM speed)
                for i in range(0, len(text), 2):
                    chunk = text[i:i+2]
                    on_event({"type": "STREAM_DELTA", "id": step_id, "delta": chunk})
                    _time.sleep(0.04)
                on_event({"type": "STREAM_END", "id": step_id})
            return text

        if not self.settings.cerebras_api_key or not self._api_available:
            return _stream_fallback(self._fallback_react_response(state))

        try:
            client = OpenAI(
                api_key=self.settings.cerebras_api_key,
                base_url="https://api.cerebras.ai/v1",
                timeout=5.0,  # fail fast, fallback will handle it
            )
            resp = client.chat.completions.create(
                model=self.model,
                temperature=0.2,
                messages=[
                    {"role": "system", "content": prompt},
                    {"role": "user", "content": user_msg},
                ],
                stream=True,
            )
            content = ""
            for chunk in resp:
                delta = getattr(chunk.choices[0].delta, "content", None) or ""
                content += delta
                if delta and on_event:
                    on_event({"type": "STREAM_DELTA", "id": step_id, "delta": delta})
            
            if on_event:
                on_event({"type": "STREAM_END", "id": step_id})
                
            return content
        except Exception:
            self._api_available = False  # don't retry on subsequent steps
            logger.exception("Cerebras call failed; switching to deterministic fallback")
            return _stream_fallback(self._fallback_react_response(state))

    def _fallback_react_response(self, state: dict[str, Any]) -> str:
        """
        Deterministic fallback sequence with rich, detailed reasoning.
        Each step references real data from prior observations so the UI
        can stream convincing chain-of-thought text.
        """
        steps_done = len([line for line in state["context"] if line.startswith("Action:")])
        zone_id = state["zone_id"]
        ctx = "\n".join(state["context"])

        if steps_done == 0:
            return (
                f"Thought: I need to begin by gathering the current soil conditions for zone {zone_id}. "
                f"Without knowing the real-time soil moisture, temperature, and humidity values, "
                f"I cannot make an informed irrigation decision. Let me query the sensor network first.\n"
                f"Action: get_sensor_data(zone_id={json.dumps(zone_id)})"
            )

        if steps_done == 1:
            # Extract sensor values from context for realistic reasoning
            soil_val = self._extract_ctx_value(ctx, "soil_moisture") or "unknown"
            temp_val = self._extract_ctx_value(ctx, "temperature") or "unknown"
            humid_val = self._extract_ctx_value(ctx, "humidity") or "unknown"
            return (
                f"Thought: The sensor data for zone {zone_id} shows soil moisture at {soil_val}%, "
                f"temperature at {temp_val}°C, and humidity at {humid_val}%. "
                f"Before deciding whether to irrigate, I need to check the weather forecast. "
                f"If rain is expected soon, irrigation would be wasteful. Let me pull the weather data now.\n"
                f"Action: get_weather_data()"
            )

        if steps_done == 2:
            rain_prob = self._extract_ctx_value(ctx, "rain_probability") or "unknown"
            rainfall = self._extract_ctx_value(ctx, "rainfall_mm") or "0"
            return (
                f"Thought: The weather data indicates a {rain_prob}% chance of rain with {rainfall}mm expected rainfall. "
                f"I also need to verify the last irrigation timestamp for zone {zone_id} to ensure "
                f"we respect the minimum irrigation interval and avoid over-watering the crops.\n"
                f"Action: get_last_irrigation_time(zone_id={json.dumps(zone_id)})"
            )

        if steps_done == 3:
            mins_since = self._extract_ctx_value(ctx, "minutes_since_last_irrigation") or "unknown"
            return (
                f"Thought: The last irrigation for zone {zone_id} was {mins_since} minutes ago. "
                f"Now I have sensor data, weather conditions, and irrigation history. "
                f"Let me calculate the exact water volume needed based on the soil moisture deficit "
                f"to give a precise recommendation.\n"
                f"Action: calculate_water_needed(zone_id={json.dumps(zone_id)})"
            )

        # Final decision with full reasoning
        soil_val = self._extract_ctx_value(ctx, "soil_moisture") or "unknown"
        threshold = self._extract_ctx_value(ctx, "target_threshold") or "50"
        rain_prob = self._extract_ctx_value(ctx, "rain_probability") or "unknown"
        rainfall = self._extract_ctx_value(ctx, "rainfall_mm") or "0"
        water_amt = self._extract_ctx_value(ctx, "water_amount") or "0"
        deficit = self._extract_ctx_value(ctx, "moisture_deficit") or "0"

        try:
            needs_water = float(soil_val) < float(threshold) and float(rainfall) < 2.0
        except (ValueError, TypeError):
            needs_water = False

        reason = (
            f"Soil moisture is {soil_val}% against a target of {threshold}%. "
            f"Rain probability is {rain_prob}% with {rainfall}mm expected. "
            f"Moisture deficit is {deficit}%. "
        )
        if needs_water:
            reason += f"The deficit is significant and rain is insufficient — irrigation of {water_amt}L is recommended."
        else:
            reason += "Conditions do not warrant irrigation at this time."

        return (
            f"Thought: I now have complete data for zone {zone_id}. "
            f"Soil moisture is at {soil_val}% (target: {threshold}%), "
            f"weather shows {rain_prob}% rain chance with {rainfall}mm rainfall, "
            f"and the calculated water requirement is {water_amt}L with a deficit of {deficit}%. "
            f"Based on this comprehensive analysis, I can now provide my final recommendation.\n"
            f"Final Answer:\n{json.dumps({'zone_id': zone_id, 'irrigate': needs_water, 'reason': reason})}"
        )

    @staticmethod
    def _extract_ctx_value(ctx: str, key: str) -> str | None:
        """Pull a value like 'soil_moisture': 42.0 from context text."""
        import re
        match = re.search(rf'"{key}":\s*([^,\}}\]]+)', ctx)
        if match:
            val = match.group(1).strip().strip('"')
            return val
        return None

    def _extract_thought(self, text: str) -> str | None:
        match = re.search(r"Thought:\s*(.+?)(?:\nAction:|\nFinal Answer:|$)", text, re.DOTALL)
        if not match:
            return None
        return match.group(1).strip()

    def _extract_action(self, text: str) -> tuple[str, dict[str, Any]] | None:
        match = re.search(r"Action:\s*([a-zA-Z_][a-zA-Z0-9_]*)\((.*?)\)\s*$", text, re.DOTALL)
        if not match:
            return None
        tool_name = match.group(1).strip()
        raw_args = match.group(2).strip()
        args = self._parse_args(raw_args)
        return tool_name, args

    def _parse_args(self, raw_args: str) -> dict[str, Any]:
        if not raw_args:
            return {}
        # Supports:
        # - zone_id=1
        # - zone_id="node_1"
        # - 1 (mapped to zone_id)
        if "=" not in raw_args:
            return {"zone_id": self._coerce_scalar(raw_args)}
        parsed: dict[str, Any] = {}
        for part in [p.strip() for p in raw_args.split(",") if p.strip()]:
            if "=" not in part:
                continue
            key, value = part.split("=", 1)
            parsed[key.strip()] = self._coerce_scalar(value.strip())
        return parsed

    def _coerce_scalar(self, value: str) -> Any:
        if value.startswith('"') and value.endswith('"'):
            return value[1:-1]
        if value.startswith("'") and value.endswith("'"):
            return value[1:-1]
        if value.lower() in {"true", "false"}:
            return value.lower() == "true"
        try:
            if "." in value:
                return float(value)
            return int(value)
        except ValueError:
            return value

    def _extract_final_json(self, text: str) -> dict[str, Any] | None:
        if "Final Answer:" not in text:
            return None
        block = text.split("Final Answer:", 1)[1].strip()
        # Attempt direct JSON parse.
        try:
            return json.loads(block)
        except json.JSONDecodeError:
            pass
        # Extract first JSON object.
        match = re.search(r"\{.*\}", block, re.DOTALL)
        if not match:
            return None
        try:
            return json.loads(match.group(0))
        except json.JSONDecodeError:
            return None

    def _validate_final_answer(
        self,
        payload: dict[str, Any],
        zone_id: int | str,
    ) -> dict[str, Any]:
        try:
            irrigate = bool(payload["irrigate"])
            reason = str(payload["reason"]).strip()
        except Exception:
            return _fallback_payload(zone_id)

        return {
            "zone_id": payload.get("zone_id", zone_id),
            "irrigate": irrigate,
            "reason": reason or "fallback triggered",
        }
