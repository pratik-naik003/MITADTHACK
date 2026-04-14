from __future__ import annotations

from ai.irrigation_agent import IrrigationAgent, ToolSpec


def _dummy_tool(**kwargs):
    return {"ok": True, "kwargs": kwargs}


def _build_agent() -> IrrigationAgent:
    return IrrigationAgent(
        tools=[
            ToolSpec(name="get_sensor_data", description="x", fn=_dummy_tool),
            ToolSpec(name="get_weather_data", description="x", fn=_dummy_tool),
            ToolSpec(name="get_last_irrigation_time", description="x", fn=_dummy_tool),
            ToolSpec(name="calculate_water_needed", description="x", fn=_dummy_tool),
        ],
        max_steps=2,
    )


def test_parse_action_keyword_args():
    agent = _build_agent()
    parsed = agent._extract_action('Thought: test\nAction: get_sensor_data(zone_id="node_1")')
    assert parsed is not None
    name, args = parsed
    assert name == "get_sensor_data"
    assert args == {"zone_id": "node_1"}


def test_parse_final_answer_json():
    agent = _build_agent()
    payload = agent._extract_final_json(
        'Thought: done\nFinal Answer:\n{"zone_id":"node_1","irrigate":true,"reason":"ok"}'
    )
    assert payload is not None
    assert payload["irrigate"] is True
    assert payload["zone_id"] == "node_1"


def test_fallback_when_no_action_or_final():
    agent = _build_agent()
    agent._call_llm = lambda state: "Thought: uncertain"
    result = agent.run("node_1")
    assert result["irrigate"] is False
    assert result["reason"] == "fallback triggered"
