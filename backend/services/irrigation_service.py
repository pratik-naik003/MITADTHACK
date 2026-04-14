"""Service layer for manual ReAct irrigation decisions and command persistence."""

from __future__ import annotations

import logging
import math
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from collections.abc import Callable
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from ai.irrigation_agent import IrrigationAgent, ToolSpec
from config.settings import get_settings
from db.models import IrrigationCommand, IrrigationDecision, SensorReading
from schemas.irrigation import IrrigationDecisionOutput

logger = logging.getLogger(__name__)


def _to_utc(dt: datetime | None) -> datetime | None:
    if dt is None:
        return None
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def parse_zone_ids(raw: str | None = None) -> list[str]:
    settings = get_settings()
    text = raw if raw is not None else settings.zone_ids
    zones = [z.strip() for z in text.split(",") if z.strip()]
    return zones or ["node_1", "node_2"]


@dataclass
class IrrigationToolbox:
    session: Session
    farmer_id: int
    target_threshold: float
    sensor_override: dict[str, float] | None = None

    def get_sensor_data(self, zone_id: int | str) -> dict[str, Any]:
        zone = str(zone_id)
        if self.sensor_override and zone == str(self.sensor_override.get("device_id")):
            temperature = float(self.sensor_override["temperature"])
            humidity = float(self.sensor_override["humidity"])
            soil = float(self.sensor_override["soil_moisture"])
            deficit = max(0.0, self.target_threshold - soil)
            return {
                "zone_id": zone,
                "temperature": temperature,
                "humidity": humidity,
                "soil_moisture": soil,
                "target_threshold": self.target_threshold,
                "moisture_deficit": round(deficit, 2),
                "captured_at": datetime.now(timezone.utc).isoformat(),
            }

        stmt = (
            select(SensorReading)
            .where(
                SensorReading.farmer_id == self.farmer_id,
                SensorReading.device_id == zone,
            )
            .order_by(SensorReading.captured_at.desc())
            .limit(1)
        )
        row = self.session.scalar(stmt)
        if row is None:
            temperature = 27.0
            humidity = 65.0
            soil = 42.0
            captured_at = datetime.now(timezone.utc).isoformat()
        else:
            temperature = float(row.temperature)
            humidity = float(row.humidity)
            soil = float(row.soil_moisture)
            captured_at = _to_utc(row.captured_at).isoformat() if row.captured_at else None

        deficit = max(0.0, self.target_threshold - soil)
        return {
            "zone_id": zone,
            "temperature": round(temperature, 2),
            "humidity": round(humidity, 2),
            "soil_moisture": round(soil, 2),
            "target_threshold": self.target_threshold,
            "moisture_deficit": round(deficit, 2),
            "captured_at": captured_at,
        }

    def get_weather_data(self) -> dict[str, Any]:
        # Deterministic weather profile based on UTC hour (no randomness).
        now = datetime.now(timezone.utc)
        hour_angle = (now.hour / 24.0) * 2 * math.pi
        rain_probability = max(0, min(100, int(45 + 35 * math.sin(hour_angle - 0.8))))
        rainfall_mm = round(max(0.0, (rain_probability - 55) * 0.18), 2)
        return {
            "rain_probability": rain_probability,
            "rainfall_mm": rainfall_mm,
            "temperature_c": round(26 + 4 * math.sin(hour_angle - 1.2), 1),
            "source": "deterministic-weather-profile",
            "captured_at": now.isoformat(),
        }

    def get_last_irrigation_time(self, zone_id: int | str) -> dict[str, Any]:
        zone = str(zone_id)
        stmt = (
            select(IrrigationCommand)
            .where(
                IrrigationCommand.farmer_id == self.farmer_id,
                IrrigationCommand.zone == zone,
                IrrigationCommand.state == "ON",
            )
            .order_by(IrrigationCommand.created_at.desc())
            .limit(1)
        )
        row = self.session.scalar(stmt)
        if row is None:
            return {
                "zone_id": zone,
                "last_irrigation_time": None,
                "minutes_since_last_irrigation": None,
            }
        created_at = _to_utc(row.created_at)
        minutes = (datetime.now(timezone.utc) - created_at).total_seconds() / 60.0
        return {
            "zone_id": zone,
            "last_irrigation_time": created_at.isoformat(),
            "minutes_since_last_irrigation": round(minutes, 2),
        }

    def calculate_water_needed(self, zone_id: int | str) -> dict[str, Any]:
        zone = str(zone_id)
        settings = get_settings()
        sensor = self.get_sensor_data(zone)
        deficit = float(sensor["moisture_deficit"])
        water_amount = round(deficit * settings.soil_conversion_factor, 2)
        valve_time = (
            round(water_amount / settings.irrigation_flow_rate, 2)
            if settings.irrigation_flow_rate > 0
            else 0.0
        )
        return {
            "zone_id": zone,
            "water_amount": water_amount,
            "valve_time": valve_time,
            "moisture_deficit": deficit,
        }


def _priority_from_deficit(deficit: float) -> str:
    if deficit >= 15:
        return "high"
    if deficit >= 7:
        return "medium"
    return "low"


def _build_agent(toolbox: IrrigationToolbox) -> IrrigationAgent:
    tools = [
        ToolSpec(
            name="get_sensor_data",
            description="Returns latest sensor data for zone: temperature, humidity, soil moisture.",
            fn=toolbox.get_sensor_data,
        ),
        ToolSpec(
            name="get_weather_data",
            description="Returns current weather risk including rainfall_mm and rain_probability.",
            fn=toolbox.get_weather_data,
        ),
        ToolSpec(
            name="get_last_irrigation_time",
            description="Returns last irrigation ON command time for the zone.",
            fn=toolbox.get_last_irrigation_time,
        ),
        ToolSpec(
            name="calculate_water_needed",
            description="Returns deterministic water amount from soil deficit.",
            fn=toolbox.calculate_water_needed,
        ),
    ]
    return IrrigationAgent(tools=tools, max_steps=6)


def _apply_safety_constraints(
    *,
    candidate_irrigate: bool,
    candidate_reason: str,
    sensor_data: dict[str, Any],
    weather_data: dict[str, Any],
    last_irrigation: dict[str, Any],
) -> tuple[bool, str]:
    settings = get_settings()
    soil = float(sensor_data.get("soil_moisture", 0))
    threshold = float(sensor_data.get("target_threshold", settings.irrigation_target_threshold_default))
    rainfall_mm = float(weather_data.get("rainfall_mm", 0))
    mins_since = last_irrigation.get("minutes_since_last_irrigation")

    if rainfall_mm > settings.rainfall_skip_threshold_mm:
        return False, (
            f"safety override: rainfall {rainfall_mm}mm is above threshold "
            f"{settings.rainfall_skip_threshold_mm}mm"
        )
    if mins_since is not None and float(mins_since) < settings.min_irrigation_interval_minutes:
        return False, (
            f"safety override: last irrigation {mins_since} minutes ago is below "
            f"{settings.min_irrigation_interval_minutes} minute interval"
        )
    if soil >= threshold:
        return False, f"safety override: soil moisture {soil} is at/above target {threshold}"

    return candidate_irrigate, candidate_reason


def run_ai_decision(
    session: Session,
    *,
    farmer_id: int,
    device_id: str,
    temperature: float,
    humidity: float,
    soil_moisture: float,
    target_threshold: float | None = None,
) -> IrrigationDecisionOutput:
    """
    Run manual ReAct irrigation agent, enforce safety, persist output, and return structured result.
    """
    settings = get_settings()
    threshold = target_threshold or settings.irrigation_target_threshold_default

    toolbox = IrrigationToolbox(
        session=session,
        farmer_id=farmer_id,
        target_threshold=threshold,
        sensor_override={
            "device_id": device_id,
            "temperature": temperature,
            "humidity": humidity,
            "soil_moisture": soil_moisture,
        },
    )

    agent = _build_agent(toolbox)
    agent_output = agent.run(device_id)

    sensor_data = toolbox.get_sensor_data(device_id)
    weather_data = toolbox.get_weather_data()
    last_irrigation = toolbox.get_last_irrigation_time(device_id)

    irrigate, reason = _apply_safety_constraints(
        candidate_irrigate=bool(agent_output.get("irrigate", False)),
        candidate_reason=str(agent_output.get("reason", "fallback triggered")),
        sensor_data=sensor_data,
        weather_data=weather_data,
        last_irrigation=last_irrigation,
    )

    water = toolbox.calculate_water_needed(device_id) if irrigate else {
        "water_amount": 0.0,
        "valve_time": 0.0,
        "moisture_deficit": max(0.0, threshold - float(sensor_data.get("soil_moisture", 0))),
    }
    deficit = float(water["moisture_deficit"])
    priority = _priority_from_deficit(deficit)

    source = str(agent_output.get("source", "fallback"))
    if "safety override" in reason:
        source = "safety_override"

    result = {
        "zone_id": device_id,
        "irrigate": irrigate,
        "water_amount": float(water["water_amount"]),
        "reason": reason,
        # Backward-compatible fields:
        "irrigation_required": irrigate,
        "moisture_deficit": round(deficit, 2),
        "priority": priority,
        "reasoning": reason,
        "water_volume": float(water["water_amount"]),
        "valve_time": float(water["valve_time"]),
        "source": source,
    }

    decision = IrrigationDecision(
        farmer_id=farmer_id,
        device_id=device_id,
        target_threshold=threshold,
        irrigation_required=result["irrigation_required"],
        moisture_deficit=result["moisture_deficit"],
        priority=result["priority"],
        reasoning=result["reasoning"],
        water_volume=result["water_volume"],
        valve_time=result["valve_time"],
        source=result["source"],
    )
    session.add(decision)
    session.commit()
    session.refresh(decision)

    logger.info(
        "AI decision persisted: id=%s device=%s required=%s source=%s",
        decision.id,
        device_id,
        result["irrigation_required"],
        result["source"],
    )

    return IrrigationDecisionOutput(**result)


def _build_summary(
    *,
    zone_id: str,
    sensor_data: dict[str, Any],
    weather_data: dict[str, Any],
    last_irrigation: dict[str, Any],
    final_result: dict[str, Any],
) -> str:
    soil = sensor_data.get("soil_moisture")
    threshold = sensor_data.get("target_threshold")
    rain = weather_data.get("rainfall_mm")
    minutes_since = last_irrigation.get("minutes_since_last_irrigation")
    decision = "Irrigate" if final_result.get("irrigate") else "Do not irrigate"
    return (
        f"Zone {zone_id}: {decision}. Soil moisture={soil}, target={threshold}, "
        f"rainfall={rain}mm, minutes_since_last_irrigation={minutes_since}. "
        f"Reason: {final_result.get('reason')}."
    )


def _deterministic_demo_sensor_value(zone_id: str) -> dict[str, float]:
    now = datetime.now(timezone.utc)
    zone_offset = 0.0 if zone_id == "node_1" else 1.0
    hour_angle = (now.hour / 24.0) * 2 * math.pi
    minute_angle = (now.minute / 60.0) * 2 * math.pi
    temperature = 25.5 + 4.0 * math.sin(hour_angle - 1.2) + 0.4 * math.sin(minute_angle) + zone_offset * 0.7
    humidity = 65.0 - 8.0 * math.sin(hour_angle - 1.2) - zone_offset * 1.6
    soil_moisture = 41.0 + 7.0 * math.cos(hour_angle + zone_offset * 0.5) - 1.2 * math.sin(minute_angle)
    return {
        "temperature": round(temperature, 2),
        "humidity": round(max(30.0, min(95.0, humidity)), 2),
        "soil_moisture": round(max(10.0, min(90.0, soil_moisture)), 2),
        "ph_level": round(6.3 + zone_offset * 0.12, 2),
    }


def inject_demo_sensor_tick(
    session: Session,
    *,
    farmer_id: int,
    zone_ids: list[str],
) -> dict[str, Any]:
    inserted: list[dict[str, Any]] = []
    now = datetime.now(timezone.utc).replace(second=0, microsecond=0)
    for zone_id in zone_ids:
        sample = _deterministic_demo_sensor_value(zone_id)
        session.add(
            SensorReading(
                farmer_id=farmer_id,
                device_id=zone_id,
                temperature=sample["temperature"],
                humidity=sample["humidity"],
                soil_moisture=sample["soil_moisture"],
                ph_level=sample["ph_level"],
                water_flow_lpm=None,
                captured_at=now,
            )
        )
        inserted.append({"zone_id": zone_id, **sample, "captured_at": now.isoformat()})
    session.commit()
    return {"status": "ok", "inserted": inserted}


def run_zone_with_trace(
    session: Session,
    *,
    farmer_id: int,
    zone_id: str,
    on_trace: Callable[[dict[str, Any]], None] | None = None,
) -> dict[str, Any]:
    stmt = (
        select(SensorReading)
        .where(
            SensorReading.farmer_id == farmer_id,
            SensorReading.device_id == zone_id,
        )
        .order_by(SensorReading.captured_at.desc())
        .limit(1)
    )
    latest = session.scalar(stmt)
    if latest is None:
        fallback = {"zone_id": zone_id, "irrigate": False, "water_amount": 0.0, "reason": "fallback triggered"}
        return {"result": fallback, "trace": [{"type": "fallback", "reason": "no_sensor_data"}], "summary": _build_summary(
            zone_id=zone_id,
            sensor_data={"soil_moisture": None, "target_threshold": get_settings().irrigation_target_threshold_default},
            weather_data={"rainfall_mm": None},
            last_irrigation={"minutes_since_last_irrigation": None},
            final_result=fallback,
        )}

    settings = get_settings()
    threshold = settings.irrigation_target_threshold_default
    toolbox = IrrigationToolbox(
        session=session,
        farmer_id=farmer_id,
        target_threshold=threshold,
        sensor_override={
            "device_id": zone_id,
            "temperature": float(latest.temperature),
            "humidity": float(latest.humidity),
            "soil_moisture": float(latest.soil_moisture),
        },
    )
    trace: list[dict[str, Any]] = []
    def _trace_sink(event: dict[str, Any]) -> None:
        trace.append(event)
        if on_trace is not None:
            on_trace(event)
    agent = _build_agent(toolbox)
    agent_output = agent.run(zone_id, on_event=_trace_sink)

    sensor_data = toolbox.get_sensor_data(zone_id)
    weather_data = toolbox.get_weather_data()
    last_irrigation = toolbox.get_last_irrigation_time(zone_id)
    irrigate, reason = _apply_safety_constraints(
        candidate_irrigate=bool(agent_output.get("irrigate", False)),
        candidate_reason=str(agent_output.get("reason", "fallback triggered")),
        sensor_data=sensor_data,
        weather_data=weather_data,
        last_irrigation=last_irrigation,
    )
    water = toolbox.calculate_water_needed(zone_id) if irrigate else {
        "water_amount": 0.0,
        "valve_time": 0.0,
        "moisture_deficit": max(0.0, threshold - float(sensor_data.get("soil_moisture", 0))),
    }
    deficit = float(water["moisture_deficit"])
    priority = _priority_from_deficit(deficit)
    source = str(agent_output.get("source", "fallback"))
    if "safety override" in reason:
        source = "safety_override"

    result = {
        "zone_id": zone_id,
        "irrigate": irrigate,
        "water_amount": float(water["water_amount"]),
        "reason": reason,
        "irrigation_required": irrigate,
        "moisture_deficit": round(deficit, 2),
        "priority": priority,
        "reasoning": reason,
        "water_volume": float(water["water_amount"]),
        "valve_time": float(water["valve_time"]),
        "source": source,
    }

    decision = IrrigationDecision(
        farmer_id=farmer_id,
        device_id=zone_id,
        target_threshold=threshold,
        irrigation_required=result["irrigation_required"],
        moisture_deficit=result["moisture_deficit"],
        priority=result["priority"],
        reasoning=result["reasoning"],
        water_volume=result["water_volume"],
        valve_time=result["valve_time"],
        source=result["source"],
    )
    session.add(decision)
    session.commit()
    session.refresh(decision)

    summary = _build_summary(
        zone_id=zone_id,
        sensor_data=sensor_data,
        weather_data=weather_data,
        last_irrigation=last_irrigation,
        final_result=result,
    )
    return {"result": result, "trace": trace, "summary": summary}


def run_zone(session: Session, *, farmer_id: int, zone_id: str) -> dict[str, Any]:
    """
    Run agent for one zone using latest sensor reading.
    """
    stmt = (
        select(SensorReading)
        .where(
            SensorReading.farmer_id == farmer_id,
            SensorReading.device_id == zone_id,
        )
        .order_by(SensorReading.captured_at.desc())
        .limit(1)
    )
    latest = session.scalar(stmt)
    if latest is None:
        return {
            "zone_id": zone_id,
            "irrigate": False,
            "water_amount": 0.0,
            "reason": "fallback triggered",
        }
    output = run_ai_decision(
        session,
        farmer_id=farmer_id,
        device_id=zone_id,
        temperature=float(latest.temperature),
        humidity=float(latest.humidity),
        soil_moisture=float(latest.soil_moisture),
    )
    return output.model_dump()


def run_all_zones(session: Session, *, farmer_id: int, zone_ids: list[str]) -> list[dict[str, Any]]:
    return [run_zone(session, farmer_id=farmer_id, zone_id=zone_id) for zone_id in zone_ids]


def persist_irrigation_command(
    session: Session,
    *,
    farmer_id: int,
    state: str,
    zone: str,
    manual_override: bool,
    source: str,
) -> IrrigationCommand:
    """Write an irrigation command audit row."""
    command = IrrigationCommand(
        farmer_id=farmer_id,
        state=state,
        zone=zone,
        manual_override=manual_override,
        source=source,
    )
    session.add(command)
    session.commit()
    session.refresh(command)
    return command


def get_latest_decision(
    session: Session,
    farmer_id: int,
    device_id: str,
) -> dict[str, Any] | None:
    """Return the most recent AI irrigation decision for a device."""
    stmt = (
        select(IrrigationDecision)
        .where(
            IrrigationDecision.farmer_id == farmer_id,
            IrrigationDecision.device_id == device_id,
        )
        .order_by(IrrigationDecision.created_at.desc())
        .limit(1)
    )
    row = session.scalar(stmt)
    if row is None:
        return None
    return _decision_to_dict(row)


def get_decision_history(
    session: Session,
    farmer_id: int,
    device_id: str,
    limit: int = 20,
) -> list[dict[str, Any]]:
    """Return decision history for a device, newest first."""
    stmt = (
        select(IrrigationDecision)
        .where(
            IrrigationDecision.farmer_id == farmer_id,
            IrrigationDecision.device_id == device_id,
        )
        .order_by(IrrigationDecision.created_at.desc())
        .limit(limit)
    )
    rows = session.scalars(stmt).all()
    return [_decision_to_dict(r) for r in rows]


def _decision_to_dict(row: IrrigationDecision) -> dict[str, Any]:
    return {
        "id": row.id,
        "farmer_id": row.farmer_id,
        "device_id": row.device_id,
        "zone_id": row.device_id,
        "target_threshold": row.target_threshold,
        "irrigation_required": row.irrigation_required,
        "irrigate": row.irrigation_required,
        "moisture_deficit": row.moisture_deficit,
        "priority": row.priority,
        "reasoning": row.reasoning,
        "reason": row.reasoning,
        "water_volume": row.water_volume,
        "water_amount": row.water_volume,
        "valve_time": row.valve_time,
        "source": row.source,
        "created_at": row.created_at.isoformat() if row.created_at else None,
    }


def simulate_historical_sensor_data(
    session: Session,
    *,
    farmer_id: int,
    zone_ids: list[str],
    days: int = 10,
    step_minutes: int = 60,
) -> dict[str, Any]:
    """
    Seed deterministic sensor data for past N days, idempotent per (zone_id, captured_at).
    """
    end = datetime.now(timezone.utc).replace(minute=0, second=0, microsecond=0)
    start = end - timedelta(days=days)

    existing_stmt = select(SensorReading.device_id, SensorReading.captured_at).where(
        SensorReading.farmer_id == farmer_id,
        SensorReading.device_id.in_(zone_ids),
        SensorReading.captured_at >= start,
        SensorReading.captured_at <= end,
    )
    existing_rows = session.execute(existing_stmt).all()
    existing = {
        (device, _to_utc(captured).replace(second=0, microsecond=0))
        for device, captured in existing_rows
    }

    added = 0
    for zone_index, zone_id in enumerate(zone_ids):
        current = start
        while current <= end:
            ts = current.replace(second=0, microsecond=0)
            key = (zone_id, ts)
            if key not in existing:
                # Deterministic diurnal profile + zone offsets.
                hour_angle = (ts.hour / 24.0) * 2 * math.pi
                day_factor = ((ts - start).days % 7) * 0.15
                temperature = 24 + 5 * math.sin(hour_angle - 1.0) + zone_index * 0.6 + day_factor
                humidity = 67 - 9 * math.sin(hour_angle - 1.0) - zone_index * 1.8
                soil = 43 + 7 * math.cos(hour_angle + zone_index * 0.4) - day_factor * 0.8
                ph = 6.3 + zone_index * 0.12

                session.add(
                    SensorReading(
                        farmer_id=farmer_id,
                        device_id=zone_id,
                        temperature=round(temperature, 2),
                        humidity=round(max(30.0, min(95.0, humidity)), 2),
                        soil_moisture=round(max(15.0, min(90.0, soil)), 2),
                        ph_level=round(ph, 2),
                        water_flow_lpm=None,
                        captured_at=ts,
                    )
                )
                added += 1
            current += timedelta(minutes=step_minutes)

    session.commit()
    return {
        "status": "ok",
        "days": days,
        "step_minutes": step_minutes,
        "zones": zone_ids,
        "records_added": added,
    }


def get_agent_config() -> dict[str, Any]:
    settings = get_settings()
    return {
        "sensor_fetch_interval_seconds": settings.sensor_fetch_interval_seconds,
        "irrigation_decision_interval_seconds": settings.irrigation_decision_interval_seconds,
        "rainfall_skip_threshold_mm": settings.rainfall_skip_threshold_mm,
        "min_irrigation_interval_minutes": settings.min_irrigation_interval_minutes,
        "target_threshold_default": settings.irrigation_target_threshold_default,
        "zone_ids": parse_zone_ids(),
    }
