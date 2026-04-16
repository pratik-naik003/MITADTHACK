from __future__ import annotations

from main import (
    IrrigationUpdatePayload,
    _apply_irrigation_update,
    irrigation_state,
    led_command,
    zone_irrigation_state,
)


def _reset_runtime_irrigation_state() -> None:
    zone_irrigation_state["node_1"] = "OFF"
    zone_irrigation_state["node_2"] = "OFF"
    irrigation_state["status"] = "OFF"
    irrigation_state["activeZone"] = "Zone A"
    irrigation_state["manualOverride"] = False
    led_command["state"] = "OFF"


def test_zone_states_are_applied_independently() -> None:
    _reset_runtime_irrigation_state()

    _apply_irrigation_update(
        IrrigationUpdatePayload(state="ON", zone="Zone A", command_source="test"),
        farmer_id=1,
        persist_command=False,
    )
    assert zone_irrigation_state["node_1"] == "ON"
    assert zone_irrigation_state["node_2"] == "OFF"
    assert irrigation_state["status"] == "ON"
    assert led_command["state"] == "ON"

    _apply_irrigation_update(
        IrrigationUpdatePayload(state="ON", zone="Zone B", command_source="test"),
        farmer_id=1,
        persist_command=False,
    )
    assert zone_irrigation_state["node_1"] == "ON"
    assert zone_irrigation_state["node_2"] == "ON"
    assert irrigation_state["status"] == "ON"
    assert irrigation_state["activeZone"] == "Zone B"

    _apply_irrigation_update(
        IrrigationUpdatePayload(state="OFF", zone="Zone A", command_source="test"),
        farmer_id=1,
        persist_command=False,
    )
    assert zone_irrigation_state["node_1"] == "OFF"
    assert zone_irrigation_state["node_2"] == "ON"
    assert irrigation_state["status"] == "ON"
    assert irrigation_state["activeZone"] == "Zone B"

    _apply_irrigation_update(
        IrrigationUpdatePayload(state="OFF", command_source="test"),
        farmer_id=1,
        persist_command=False,
    )
    assert zone_irrigation_state["node_1"] == "OFF"
    assert zone_irrigation_state["node_2"] == "OFF"
    assert irrigation_state["status"] == "OFF"
