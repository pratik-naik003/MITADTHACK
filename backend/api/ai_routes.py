"""AI irrigation endpoints — latest, history, and on-demand evaluate."""

from __future__ import annotations

import json
from typing import Any

from fastapi import APIRouter, Depends, Query
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from db.session import SessionLocal, get_db_session
from schemas.irrigation import IrrigationDecisionInput, IrrigationDecisionOutput
from services import irrigation_service

router = APIRouter(prefix="/ai/irrigation", tags=["AI Irrigation"])


class RunAllZonesRequest(BaseModel):
    zone_ids: list[str] | None = None
    farmer_id: int = 1


class SimulateHistoryRequest(BaseModel):
    days: int = Field(default=10, ge=1, le=30)
    step_minutes: int = Field(default=60, ge=15, le=240)
    zone_ids: list[str] | None = None
    farmer_id: int = 1


class DemoStreamRequest(BaseModel):
    zone_ids: list[str] | None = None
    farmer_id: int = 1


@router.get("/latest")
async def get_latest_decision(
    farmer_id: int = Query(default=1),
    device: str = Query(default="node_1"),
    session: Session = Depends(get_db_session),
) -> dict[str, Any]:
    """Return the most recent AI irrigation decision for a device."""
    decision = irrigation_service.get_latest_decision(session, farmer_id, device)
    if decision is None:
        return {"detail": "No decisions found", "decision": None}
    return {"decision": decision}


@router.get("/history")
async def get_decision_history(
    farmer_id: int = Query(default=1),
    device: str = Query(default="node_1"),
    limit: int = Query(default=20, ge=1, le=100),
    session: Session = Depends(get_db_session),
) -> dict[str, Any]:
    """Return decision history for a device, newest first."""
    decisions = irrigation_service.get_decision_history(session, farmer_id, device, limit)
    return {"count": len(decisions), "decisions": decisions}


@router.post("/evaluate")
async def evaluate_irrigation(
    payload: IrrigationDecisionInput,
    session: Session = Depends(get_db_session),
) -> IrrigationDecisionOutput:
    """Run an on-demand AI irrigation evaluation with provided inputs."""
    return irrigation_service.run_ai_decision(
        session,
        farmer_id=payload.farmer_id,
        device_id=payload.device,
        temperature=payload.temperature,
        humidity=payload.humidity,
        soil_moisture=payload.soil_moisture,
        target_threshold=payload.target_threshold,
    )


@router.post("/run/{zone_id}")
async def run_for_zone(
    zone_id: str,
    farmer_id: int = Query(default=1),
    session: Session = Depends(get_db_session),
) -> dict[str, Any]:
    return {"result": irrigation_service.run_zone(session, farmer_id=farmer_id, zone_id=zone_id)}


@router.post("/run-all")
async def run_for_all_zones(
    payload: RunAllZonesRequest,
    session: Session = Depends(get_db_session),
) -> dict[str, Any]:
    zones = payload.zone_ids or irrigation_service.parse_zone_ids()
    results = irrigation_service.run_all_zones(
        session,
        farmer_id=payload.farmer_id,
        zone_ids=zones,
    )
    return {"count": len(results), "results": results}


@router.post("/simulate-history")
async def simulate_history(
    payload: SimulateHistoryRequest,
    session: Session = Depends(get_db_session),
) -> dict[str, Any]:
    zones = payload.zone_ids or irrigation_service.parse_zone_ids()
    return irrigation_service.simulate_historical_sensor_data(
        session,
        farmer_id=payload.farmer_id,
        zone_ids=zones,
        days=payload.days,
        step_minutes=payload.step_minutes,
    )


@router.get("/config")
async def get_agent_config() -> dict[str, Any]:
    return irrigation_service.get_agent_config()


@router.post("/demo/stream")
async def stream_demo(payload: DemoStreamRequest) -> StreamingResponse:
    zones = payload.zone_ids or irrigation_service.parse_zone_ids()

    def _encode(event_type: str, data: dict[str, Any]) -> bytes:
        return (json.dumps({"type": event_type, "data": data}, default=str) + "\n").encode("utf-8")

    def event_stream():
        yield _encode("start", {"zones": zones, "farmer_id": payload.farmer_id})
        with SessionLocal() as session:
            tick = irrigation_service.inject_demo_sensor_tick(
                session,
                farmer_id=payload.farmer_id,
                zone_ids=zones,
            )
            yield _encode("demo_sensor_tick", tick)
            for zone_id in zones:
                yield _encode("zone_start", {"zone_id": zone_id})
                traced = irrigation_service.run_zone_with_trace(
                    session,
                    farmer_id=payload.farmer_id,
                    zone_id=zone_id,
                )
                for item in traced["trace"]:
                    yield _encode("trace", {"zone_id": zone_id, **item})
                yield _encode("zone_result", traced["result"])
                yield _encode("zone_summary", {"zone_id": zone_id, "summary": traced["summary"]})
        yield _encode("complete", {"status": "ok"})

    return StreamingResponse(event_stream(), media_type="application/x-ndjson")
