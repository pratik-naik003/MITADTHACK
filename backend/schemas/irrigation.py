from __future__ import annotations

from pydantic import BaseModel


class IrrigationUpdatePayload(BaseModel):
    state: str | None = None
    zone: str | None = None
    manual_override: bool | None = None
    command_source: str = "dashboard"


class IrrigationDecisionInput(BaseModel):
    temperature: float
    humidity: float
    soil_moisture: float
    target_threshold: float
    device: str = "node_1"
    farmer_id: int = 1


class IrrigationDecisionOutput(BaseModel):
    zone_id: str | int | None = None
    irrigate: bool | None = None
    water_amount: float | None = None
    reason: str | None = None
    irrigation_required: bool
    moisture_deficit: float
    priority: str
    reasoning: str
    water_volume: float
    valve_time: float
    source: str
