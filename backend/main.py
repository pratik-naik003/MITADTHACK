"""
Backend API for AI Smart Farming Platform.

This keeps the original hardware-friendly endpoints (/sensor-data and /led-command)
and adds frontend-oriented endpoints for dashboard and crop advisory screens.
"""

from __future__ import annotations

import asyncio
import json
import logging
import math
from collections import deque
from contextlib import asynccontextmanager
from datetime import datetime
from pathlib import Path
from typing import Any

from fastapi import FastAPI, HTTPException, Query, Request
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from api.ai_routes import router as ai_router
from api.agent_ui_routes import router as agent_ui_router
from api.chat_routes import router as chat_router
from api.crop_routes import router as crop_router
from api.fertilizer_routes import router as fertilizer_router
from api.voice_routes import router as voice_router
from config.settings import get_settings
from db.init_db import create_tables, seed_default_farmer
from db.session import SessionLocal
from services import irrigation_service, sensor_service, weather_service

logger = logging.getLogger(__name__)
_background_tasks: list[asyncio.Task[Any]] = []

# ---------------------------------------------------------------------------
# App lifespan — bootstrap DB on startup
# ---------------------------------------------------------------------------

@asynccontextmanager
async def lifespan(app: FastAPI):
    """Create tables, seed baseline data, and start scheduler loops."""
    logger.info("Starting up: creating tables and baseline records")
    try:
        settings = get_settings()
        create_tables()
        with SessionLocal() as session:
            seed_default_farmer(session)
            zones = irrigation_service.parse_zone_ids(settings.zone_ids)
            for zone_id in zones:
                ensure_device(zone_id)
            irrigation_service.simulate_historical_sensor_data(
                session,
                farmer_id=settings.default_farmer_id,
                zone_ids=zones,
                days=10,
                step_minutes=60,
            )
        _background_tasks.clear()
        _background_tasks.extend(
            [
                asyncio.create_task(_sensor_fetch_loop(), name="sensor-fetch-loop"),
                asyncio.create_task(_irrigation_decision_loop(), name="irrigation-decision-loop"),
            ]
        )
        logger.info("Startup completed")
    except Exception:
        logger.exception(
            "Startup bootstrap failed; server will run but scheduler or DB features may degrade"
        )
    yield
    for task in _background_tasks:
        task.cancel()
    for task in _background_tasks:
        try:
            await task
        except asyncio.CancelledError:
            pass
        except Exception:
            logger.exception("Background task ended with error: %s", task.get_name())
    _background_tasks.clear()

app = FastAPI(title="AI Smart Farming Backend", version="2.0.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

# Include routers
app.include_router(ai_router)
app.include_router(agent_ui_router)
app.include_router(chat_router)
app.include_router(crop_router)
app.include_router(fertilizer_router)
app.include_router(voice_router)


# ---------------------------------------------------------------------------
# Shared helpers (unchanged)
# ---------------------------------------------------------------------------

def now_iso() -> str:
    return datetime.now().isoformat(timespec="seconds")


def today_str() -> str:
    return datetime.now().strftime("%Y-%m-%d")


crop_data_path = Path(__file__).parent / "data" / "crop_lifecycle.json"
crop_lifecycle_data: dict[str, Any] = json.loads(crop_data_path.read_text(encoding="utf-8"))

irrigation_recommendations = {
    "Zone A": "Hold irrigation for 35 minutes. Soil level is currently above threshold.",
    "Zone B": "Continue low-flow irrigation for 20 minutes to maintain moisture balance.",
}
zone_to_label = {"node_1": "Zone A", "node_2": "Zone B"}
label_to_zone = {value: key for key, value in zone_to_label.items()}
zone_irrigation_state: dict[str, str] = {
    zone_id: "OFF" for zone_id in zone_to_label
}

device_state: dict[str, dict[str, Any]] = {
    "node_1": {
        "Temperature": None,
        "Humidity": None,
        "SoilMoisture": None,
        "pHLevel": 6.4,
        "updatedAt": None,
    }
}

sensor_history: dict[str, deque[dict[str, Any]]] = {
    "node_1": deque(maxlen=500),
}

led_command = {"state": "OFF"}
SOIL_MOISTURE_THRESHOLD_PERCENT = 20.0

irrigation_state = {
    "status": "OFF",
    "activeZone": "Zone B",
    "manualOverride": False,
    "lastChangedAt": now_iso(),
}

water_usage = {
    "date": today_str(),
    "litersToday": 2480.0,
}

activity_feed: deque[dict[str, str]] = deque(maxlen=100)


def add_activity(event: str, detail: str, tag: str) -> None:
    activity_feed.appendleft(
        {
            "event": event,
            "detail": detail,
            "tag": tag,
            "time": now_iso(),
        }
    )


add_activity("Backend initialized", "Smart farming backend started", "System")


def ensure_day_rollover() -> None:
    if water_usage["date"] != today_str():
        water_usage["date"] = today_str()
        water_usage["litersToday"] = 0.0
        add_activity("Daily water counter reset", "New day started", "System")


def ensure_device(device_id: str) -> None:
    if device_id not in device_state:
        device_state[device_id] = {
            "Temperature": None,
            "Humidity": None,
            "SoilMoisture": None,
            "pHLevel": 6.4,
            "updatedAt": None,
        }
        sensor_history[device_id] = deque(maxlen=500)


def _sync_runtime_irrigation_summary(preferred_zone_label: str | None = None) -> None:
    active_zone = preferred_zone_label or irrigation_state["activeZone"]
    if active_zone not in irrigation_recommendations:
        active_zone = "Zone A"

    on_zone_ids = [zone_id for zone_id, state in zone_irrigation_state.items() if state == "ON"]
    on_zone_labels = [zone_to_label.get(zone_id, zone_id) for zone_id in on_zone_ids]

    irrigation_state["status"] = "ON" if on_zone_labels else "OFF"
    if on_zone_labels:
        if active_zone in on_zone_labels:
            irrigation_state["activeZone"] = active_zone
        else:
            irrigation_state["activeZone"] = on_zone_labels[0]
    else:
        irrigation_state["activeZone"] = active_zone

    led_command["state"] = irrigation_state["status"]


def _current_irrigation_payload() -> dict[str, Any]:
    return {
        **irrigation_state,
        "zoneStates": {
            zone_to_label.get(zone_id, zone_id): state
            for zone_id, state in zone_irrigation_state.items()
        },
        "recommendation": irrigation_recommendations[irrigation_state["activeZone"]],
    }


def _apply_soil_threshold_control(*, farmer_id: int, command_source: str = "soil-threshold-auto") -> None:
    """Simple fallback motor control based on soil moisture threshold."""
    if irrigation_state.get("manualOverride"):
        return

    moistures = [
        float(state["SoilMoisture"])
        for state in device_state.values()
        if state.get("SoilMoisture") is not None
    ]
    if not moistures:
        return

    desired_state = "ON" if any(value < SOIL_MOISTURE_THRESHOLD_PERCENT for value in moistures) else "OFF"
    if irrigation_state.get("status") == desired_state:
        return

    _apply_irrigation_update(
        IrrigationUpdatePayload(
            state=desired_state,
            command_source=command_source,
        ),
        farmer_id=farmer_id,
    )


def _apply_irrigation_update(
    payload: "IrrigationUpdatePayload",
    *,
    farmer_id: int,
    persist_command: bool = True,
) -> dict[str, Any]:
    if payload.state is not None:
        state = payload.state.upper()
        if state not in ("ON", "OFF"):
            raise HTTPException(status_code=400, detail="state must be ON or OFF")
    else:
        state = None

    if payload.zone is not None:
        if payload.zone not in irrigation_recommendations:
            raise HTTPException(status_code=400, detail="zone must be Zone A or Zone B")
        irrigation_state["activeZone"] = payload.zone

    if payload.manual_override is not None:
        irrigation_state["manualOverride"] = payload.manual_override

    target_zone_label = payload.zone or irrigation_state["activeZone"]
    target_zone_id = label_to_zone.get(target_zone_label)
    if state is not None:
        if payload.zone is None:
            for zone_id in zone_irrigation_state:
                zone_irrigation_state[zone_id] = state
        elif target_zone_id is not None:
            zone_irrigation_state[target_zone_id] = state
        else:
            irrigation_state["status"] = state

    _sync_runtime_irrigation_summary(preferred_zone_label=target_zone_label)
    irrigation_state["lastChangedAt"] = now_iso()
    add_activity(
        "Irrigation state changed",
        (
            f"State={irrigation_state['status']} "
            f"Zone={irrigation_state['activeZone']} "
            f"Manual={irrigation_state['manualOverride']} "
            f"Source={payload.command_source}"
        ),
        "Irrigation",
    )

    if persist_command:
        persist_state = state if state is not None else irrigation_state["status"]
        persist_zone = target_zone_id or label_to_zone.get(
            irrigation_state["activeZone"], irrigation_state["activeZone"]
        )
        try:
            with SessionLocal() as session:
                irrigation_service.persist_irrigation_command(
                    session,
                    farmer_id=farmer_id,
                    state=persist_state,
                    zone=persist_zone,
                    manual_override=irrigation_state["manualOverride"],
                    source=payload.command_source,
                )
        except Exception:
            logger.exception("Failed to persist irrigation command to DB")

    return _current_irrigation_payload()


def _deterministic_live_sample(device_id: str) -> dict[str, float]:
    """Generate deterministic live sensor values for scheduler fetch cycles."""
    now = datetime.now()
    zone_offset = 0.0 if device_id == "node_1" else 1.0
    hour_angle = (now.hour / 24.0) * 2 * math.pi
    minute_angle = (now.minute / 60.0) * 2 * math.pi
    temperature = 25.0 + 4.2 * math.sin(hour_angle - 1.0) + 0.5 * math.sin(minute_angle) + zone_offset * 0.6
    humidity = 66.0 - 8.5 * math.sin(hour_angle - 1.0) - zone_offset * 1.7
    soil_moisture = 43.0 + 6.2 * math.cos(hour_angle + zone_offset * 0.4) - 0.9 * math.sin(minute_angle)
    ph_level = 6.3 + zone_offset * 0.1
    return {
        "temperature": round(temperature, 2),
        "humidity": round(max(30.0, min(95.0, humidity)), 2),
        "soil_moisture": round(max(12.0, min(90.0, soil_moisture)), 2),
        "ph_level": round(ph_level, 2),
    }


def _update_runtime_sensor_state(
    *,
    device_id: str,
    temperature: float,
    humidity: float,
    soil_moisture: float,
    ph_level: float,
) -> None:
    ensure_day_rollover()
    ensure_device(device_id)
    updated_at = now_iso()
    device_state[device_id] = {
        "Temperature": temperature,
        "Humidity": humidity,
        "SoilMoisture": soil_moisture,
        "pHLevel": ph_level,
        "updatedAt": updated_at,
    }
    sensor_history[device_id].append(
        {
            "time": datetime.now().strftime("%H:%M"),
            "temperature": temperature,
            "humidity": humidity,
            "soil": soil_moisture,
            "updatedAt": updated_at,
        }
    )


async def _sensor_fetch_loop() -> None:
    settings = get_settings()
    zone_ids = irrigation_service.parse_zone_ids(settings.zone_ids)
    while True:
        try:
            with SessionLocal() as session:
                for zone_id in zone_ids:
                    sample = _deterministic_live_sample(zone_id)
                    _update_runtime_sensor_state(device_id=zone_id, **sample)
                    sensor_service.persist_sensor_reading(
                        session,
                        farmer_id=settings.default_farmer_id,
                        device_id=zone_id,
                        temperature=sample["temperature"],
                        humidity=sample["humidity"],
                        soil_moisture=sample["soil_moisture"],
                        ph_level=sample["ph_level"],
                        water_flow_lpm=None,
                    )
            _apply_soil_threshold_control(
                farmer_id=settings.default_farmer_id,
                command_source="scheduled-soil-threshold",
            )
            add_activity("Scheduled sensor fetch", f"Updated zones: {', '.join(zone_ids)}", "Scheduler")
        except Exception:
            logger.exception("Scheduled sensor fetch failed")

        await asyncio.sleep(max(1, settings.sensor_fetch_interval_seconds))


async def _irrigation_decision_loop() -> None:
    settings = get_settings()
    zone_ids = irrigation_service.parse_zone_ids(settings.zone_ids)
    while True:
        try:
            if irrigation_state.get("manualOverride"):
                await asyncio.sleep(max(1, settings.irrigation_decision_interval_seconds))
                continue

            with SessionLocal() as session:
                results = irrigation_service.run_all_zones(
                    session,
                    farmer_id=settings.default_farmer_id,
                    zone_ids=zone_ids,
                )
                for item in results:
                    zone_id = str(item.get("zone_id", "node_1"))
                    label = zone_to_label.get(zone_id, "Zone A")
                    should_irrigate = bool(item.get("irrigate", False))
                    reason = str(item.get("reason", "scheduled decision"))
                    state = "ON" if should_irrigate else "OFF"
                    _apply_irrigation_update(
                        IrrigationUpdatePayload(
                            state=state,
                            zone=label,
                            manual_override=None,
                            command_source="scheduled-react-agent",
                        ),
                        farmer_id=settings.default_farmer_id,
                    )
                    add_activity(
                        "Scheduled irrigation decision",
                        f"{zone_id}: irrigate={should_irrigate} reason={reason}",
                        "AI",
                    )
        except Exception:
            logger.exception("Scheduled irrigation decision loop failed")

        await asyncio.sleep(max(1, settings.irrigation_decision_interval_seconds))


class SensorPayload(BaseModel):
    device: str = Field(default="node_1")
    temperature: float | None = None
    humidity: float | None = None
    soil_moisture: float | None = None
    ph_level: float | None = 6.4
    water_flow_lpm: float | None = None


class IrrigationUpdatePayload(BaseModel):
    state: str | None = None
    zone: str | None = None
    manual_override: bool | None = None
    command_source: str = "dashboard"


# ---------------------------------------------------------------------------
# Hardware / sensor endpoints (contracts preserved exactly)
# ---------------------------------------------------------------------------

@app.post("/sensor-data")
async def receive_data(payload: SensorPayload, request: Request) -> dict[str, Any]:
    if payload.temperature is None or payload.humidity is None or payload.soil_moisture is None:
        raise HTTPException(
            status_code=400,
            detail="missing temperature, humidity, or soil_moisture",
        )

    settings = get_settings()
    ensure_day_rollover()
    ensure_device(payload.device)

    updated_at = now_iso()
    device_state[payload.device] = {
        "Temperature": payload.temperature,
        "Humidity": payload.humidity,
        "SoilMoisture": payload.soil_moisture,
        "pHLevel": payload.ph_level if payload.ph_level is not None else 6.4,
        "updatedAt": updated_at,
    }

    sensor_history[payload.device].append(
        {
            "time": datetime.now().strftime("%H:%M"),
            "temperature": payload.temperature,
            "humidity": payload.humidity,
            "soil": payload.soil_moisture,
            "updatedAt": updated_at,
        }
    )

    if irrigation_state["status"] == "ON":
        flow_lpm = payload.water_flow_lpm if payload.water_flow_lpm is not None else 12.0
        water_usage["litersToday"] += flow_lpm * 0.05

    add_activity(
        "Sensor sync complete",
        f"{payload.device} updated by {request.client.host if request.client else 'unknown-host'}",
        "Sensor",
    )

    _apply_soil_threshold_control(
        farmer_id=settings.default_farmer_id,
        command_source="live-soil-threshold",
    )

    # --- DB persistence + AI decision (non-blocking to hardware response) ---
    try:
        with SessionLocal() as session:
            sensor_service.persist_sensor_reading(
                session,
                farmer_id=settings.default_farmer_id,
                device_id=payload.device,
                temperature=payload.temperature,
                humidity=payload.humidity,
                soil_moisture=payload.soil_moisture,
                ph_level=payload.ph_level if payload.ph_level is not None else 6.4,
                water_flow_lpm=payload.water_flow_lpm,
            )
            ai_result = irrigation_service.run_ai_decision(
                session,
                farmer_id=settings.default_farmer_id,
                device_id=payload.device,
                temperature=payload.temperature,
                humidity=payload.humidity,
                soil_moisture=payload.soil_moisture,
            )
            add_activity(
                "AI irrigation decision",
                f"Device={payload.device} Required={ai_result.irrigation_required} "
                f"Priority={ai_result.priority} Source={ai_result.source}",
                "AI",
            )
    except Exception:
        logger.exception("DB/AI persistence failed for sensor data — in-memory state still updated")

    return {"status": "ok", "device": payload.device, "updatedAt": updated_at}


@app.get("/sensor-data")
async def get_sensor_data() -> dict[str, dict[str, Any]]:
    return device_state


@app.get("/dashboard/overview")
async def get_dashboard_overview(
    device: str = Query(default="node_1"),
) -> dict[str, Any]:
    ensure_day_rollover()
    ensure_device(device)
    current = device_state[device]

    moisture = current["SoilMoisture"] if current["SoilMoisture"] is not None else 63
    temp = current["Temperature"] if current["Temperature"] is not None else 27.4
    humidity = current["Humidity"] if current["Humidity"] is not None else 71
    ph_value = current["pHLevel"] if current["pHLevel"] is not None else 6.4

    return {
        "device": device,
        "soilMoisturePercent": round(float(moisture), 1),
        "temperatureC": round(float(temp), 1),
        "humidityPercent": round(float(humidity), 1),
        "phLevel": round(float(ph_value), 1),
        "waterUsageTodayLiters": round(float(water_usage["litersToday"]), 1),
        "irrigationStatus": irrigation_state["status"],
        "activeZone": irrigation_state["activeZone"],
        "manualOverride": irrigation_state["manualOverride"],
        "updatedAt": current["updatedAt"],
    }


@app.get("/dashboard/sensor-trends")
async def get_sensor_trends(
    device: str = Query(default="node_1"),
    limit: int = Query(default=12, ge=1, le=96),
) -> dict[str, Any]:
    ensure_device(device)
    series = list(sensor_history[device])[-limit:]

    if not series:
        series = [
            {"time": "06:00", "soil": 54, "temperature": 22, "humidity": 78},
            {"time": "08:00", "soil": 56, "temperature": 23, "humidity": 76},
            {"time": "10:00", "soil": 59, "temperature": 25, "humidity": 74},
            {"time": "12:00", "soil": 61, "temperature": 27, "humidity": 72},
            {"time": "14:00", "soil": 64, "temperature": 29, "humidity": 69},
            {"time": "16:00", "soil": 63, "temperature": 28, "humidity": 70},
            {"time": "18:00", "soil": 62, "temperature": 27, "humidity": 71},
        ]

    return {
        "device": device,
        "lastUpdated": now_iso(),
        "series": series,
    }


@app.get("/dashboard/weather")
async def get_weather() -> dict[str, Any]:
    return await weather_service.get_realtime_weather()


@app.get("/dashboard/ai-insights")
async def get_ai_insights() -> dict[str, list[str]]:
    return {
        "insights": [
            "Mild yellowing detected in north field tomatoes. Consider nitrogen boost in 48 hours.",
            "Leaf spot risk is moderate due to rising humidity. Schedule preventive spray tomorrow morning.",
            "Irrigation pattern can be reduced by 9% in Zone A this week without crop stress.",
        ]
    }


@app.get("/dashboard/recent-activity")
async def get_recent_activity(limit: int = Query(default=10, ge=1, le=50)) -> dict[str, Any]:
    return {"items": list(activity_feed)[:limit]}


@app.get("/dashboard/irrigation")
async def get_irrigation() -> dict[str, Any]:
    return _current_irrigation_payload()


@app.put("/dashboard/irrigation")
async def set_irrigation(payload: IrrigationUpdatePayload) -> dict[str, Any]:
    settings = get_settings()
    return _apply_irrigation_update(payload, farmer_id=settings.default_farmer_id)


# Backward-compatible hardware polling endpoints
@app.get("/led-command")
async def get_led() -> dict[str, str]:
    return led_command


@app.put("/led-command")
async def set_led(data: dict[str, Any]) -> dict[str, Any]:
    state = str(data.get("state", "OFF")).upper()
    if state not in ("ON", "OFF"):
        raise HTTPException(status_code=400, detail="state must be ON or OFF")
    return await set_irrigation(
        IrrigationUpdatePayload(state=state, command_source="legacy-led-endpoint")
    )


@app.get("/led/on")
async def led_on() -> dict[str, Any]:
    return await set_irrigation(
        IrrigationUpdatePayload(state="ON", command_source="legacy-led-shortcut")
    )


@app.get("/led/off")
async def led_off() -> dict[str, Any]:
    return await set_irrigation(
        IrrigationUpdatePayload(state="OFF", command_source="legacy-led-shortcut")
    )


@app.get("/crop-advisor/crops")
async def get_crops() -> dict[str, Any]:
    crops = [
        {
            "key": key,
            "name": value["name"],
        }
        for key, value in crop_lifecycle_data.items()
    ]
    return {"crops": crops}


@app.get("/crop-advisor/lifecycle")
async def get_all_lifecycles() -> dict[str, Any]:
    return crop_lifecycle_data


@app.get("/crop-advisor/lifecycle/{crop_key}")
async def get_crop_lifecycle(crop_key: str) -> dict[str, Any]:
    crop = crop_lifecycle_data.get(crop_key.lower())
    if crop is None:
        raise HTTPException(status_code=404, detail=f"crop '{crop_key}' not found")
    return crop
