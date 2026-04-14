"""
Backend API for AI Smart Farming Platform.

This keeps the original hardware-friendly endpoints (/sensor-data and /led-command)
and adds frontend-oriented endpoints for dashboard and crop advisory screens.
"""

from __future__ import annotations

import json
import logging
from collections import deque
from contextlib import asynccontextmanager
from datetime import datetime
from pathlib import Path
from typing import Any

from fastapi import FastAPI, HTTPException, Query, Request, Depends
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from api.ai_routes import router as ai_router
from api.chat_routes import router as chat_router
from api.crop_routes import router as crop_router
from api.fertilizer_routes import router as fertilizer_router
from config.settings import get_settings
from db.init_db import create_tables, seed_default_farmer
from db.session import get_db_session, SessionLocal
from services import irrigation_service, sensor_service

logger = logging.getLogger(__name__)

# ---------------------------------------------------------------------------
# App lifespan — bootstrap DB on startup
# ---------------------------------------------------------------------------

@asynccontextmanager
async def lifespan(app: FastAPI):
    """Create tables and seed default farmer on startup."""
    logger.info("Starting up — creating tables and seeding default farmer")
    try:
        create_tables()
        with SessionLocal() as session:
            seed_default_farmer(session)
        logger.info("Database bootstrapped successfully")
    except Exception:
        logger.exception(
            "Database bootstrap failed — server will start but DB features "
            "may be unavailable until the connection is restored"
        )
    yield

app = FastAPI(title="AI Smart Farming Backend", version="2.0.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

# Include routers
app.include_router(ai_router)
app.include_router(chat_router)
app.include_router(crop_router)
app.include_router(fertilizer_router)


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
    "Zone C": "Start irrigation in 10 minutes. Predicted moisture drop due to wind.",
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

    # --- DB persistence + AI decision (non-blocking to hardware response) ---
    settings = get_settings()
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
    return {
        "summary": "27C, light breeze",
        "rainProbabilityPercent": 64,
        "temperatureForecastC": {"min": 25, "max": 30},
        "humidityPercent": 68,
        "windKmph": 14,
    }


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
    return {
        **irrigation_state,
        "recommendation": irrigation_recommendations[irrigation_state["activeZone"]],
    }


@app.put("/dashboard/irrigation")
async def set_irrigation(payload: IrrigationUpdatePayload) -> dict[str, Any]:
    if payload.state is not None:
        state = payload.state.upper()
        if state not in ("ON", "OFF"):
            raise HTTPException(status_code=400, detail="state must be ON or OFF")
        irrigation_state["status"] = state
        led_command["state"] = state

    if payload.zone is not None:
        if payload.zone not in irrigation_recommendations:
            raise HTTPException(status_code=400, detail="zone must be Zone A, Zone B, or Zone C")
        irrigation_state["activeZone"] = payload.zone

    if payload.manual_override is not None:
        irrigation_state["manualOverride"] = payload.manual_override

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

    # --- Persist irrigation command to DB ---
    settings = get_settings()
    try:
        with SessionLocal() as session:
            irrigation_service.persist_irrigation_command(
                session,
                farmer_id=settings.default_farmer_id,
                state=irrigation_state["status"],
                zone=irrigation_state["activeZone"],
                manual_override=irrigation_state["manualOverride"],
                source=payload.command_source,
            )
    except Exception:
        logger.exception("Failed to persist irrigation command to DB")

    return {
        **irrigation_state,
        "recommendation": irrigation_recommendations[irrigation_state["activeZone"]],
    }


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
