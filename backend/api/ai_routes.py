"""AI irrigation endpoints — latest, history, and on-demand evaluate."""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from config.settings import get_settings
from db.session import get_db_session
from schemas.irrigation import IrrigationDecisionInput, IrrigationDecisionOutput
from services import irrigation_service

router = APIRouter(prefix="/ai/irrigation", tags=["AI Irrigation"])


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
    settings = get_settings()
    return irrigation_service.run_ai_decision(
        session,
        farmer_id=payload.farmer_id,
        device_id=payload.device,
        temperature=payload.temperature,
        humidity=payload.humidity,
        soil_moisture=payload.soil_moisture,
        target_threshold=payload.target_threshold,
    )
