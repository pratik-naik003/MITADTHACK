"""Service layer for sensor reading persistence."""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from db.models import SensorReading


def persist_sensor_reading(
    session: Session,
    *,
    farmer_id: int,
    device_id: str,
    temperature: float,
    humidity: float,
    soil_moisture: float,
    ph_level: float = 6.4,
    water_flow_lpm: float | None = None,
) -> SensorReading:
    """Write a sensor reading row and return the ORM instance."""
    reading = SensorReading(
        farmer_id=farmer_id,
        device_id=device_id,
        temperature=temperature,
        humidity=humidity,
        soil_moisture=soil_moisture,
        ph_level=ph_level,
        water_flow_lpm=water_flow_lpm,
        captured_at=datetime.now(timezone.utc),
    )
    session.add(reading)
    session.commit()
    session.refresh(reading)
    return reading


def get_latest_readings(
    session: Session,
    farmer_id: int,
    device_id: str,
    limit: int = 12,
) -> list[dict[str, Any]]:
    """Return the most recent sensor readings for a device, newest first."""
    stmt = (
        select(SensorReading)
        .where(
            SensorReading.farmer_id == farmer_id,
            SensorReading.device_id == device_id,
        )
        .order_by(SensorReading.captured_at.desc())
        .limit(limit)
    )
    rows = session.scalars(stmt).all()
    return [
        {
            "id": r.id,
            "temperature": r.temperature,
            "humidity": r.humidity,
            "soil_moisture": r.soil_moisture,
            "ph_level": r.ph_level,
            "water_flow_lpm": r.water_flow_lpm,
            "captured_at": r.captured_at.isoformat() if r.captured_at else None,
        }
        for r in rows
    ]
