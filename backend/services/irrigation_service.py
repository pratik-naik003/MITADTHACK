"""Service layer for irrigation AI decisions and command persistence."""

from __future__ import annotations

import logging
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from ai.irrigation_agent import run_irrigation_agent
from config.settings import get_settings
from db.models import IrrigationCommand, IrrigationDecision
from schemas.irrigation import IrrigationDecisionOutput

logger = logging.getLogger(__name__)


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
    Run the AI irrigation agent, persist the decision, and return structured output.
    """
    settings = get_settings()
    threshold = target_threshold or settings.irrigation_target_threshold_default

    # Run the LangGraph agent (handles LLM + fallback internally)
    result = run_irrigation_agent(
        temperature=temperature,
        humidity=humidity,
        soil_moisture=soil_moisture,
        target_threshold=threshold,
    )

    # Persist to DB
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
        "AI decision persisted: id=%s device=%s required=%s priority=%s source=%s",
        decision.id, device_id, result["irrigation_required"], result["priority"], result["source"],
    )

    return IrrigationDecisionOutput(**result)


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
        "target_threshold": row.target_threshold,
        "irrigation_required": row.irrigation_required,
        "moisture_deficit": row.moisture_deficit,
        "priority": row.priority,
        "reasoning": row.reasoning,
        "water_volume": row.water_volume,
        "valve_time": row.valve_time,
        "source": row.source,
        "created_at": row.created_at.isoformat() if row.created_at else None,
    }
