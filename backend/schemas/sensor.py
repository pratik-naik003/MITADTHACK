from __future__ import annotations

from pydantic import BaseModel, Field


class SensorPayload(BaseModel):
    device: str = Field(default="node_1")
    temperature: float | None = None
    humidity: float | None = None
    soil_moisture: float | None = None
    ph_level: float | None = 6.4
    water_flow_lpm: float | None = None
    target_threshold: float | None = None
