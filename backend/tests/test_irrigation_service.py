from __future__ import annotations

from db.init_db import create_tables, seed_default_farmer
from db.session import SessionLocal
from services import irrigation_service


def test_safety_override_rainfall():
    irrigate, reason = irrigation_service._apply_safety_constraints(
        candidate_irrigate=True,
        candidate_reason="agent says irrigate",
        sensor_data={"soil_moisture": 20, "target_threshold": 45},
        weather_data={"rainfall_mm": 25},
        last_irrigation={"minutes_since_last_irrigation": 999},
    )
    assert irrigate is False
    assert "rainfall" in reason


def test_simulation_is_idempotent_for_same_window():
    create_tables()
    with SessionLocal() as session:
        seed_default_farmer(session)
        zones = ["node_1", "node_2"]
        first = irrigation_service.simulate_historical_sensor_data(
            session,
            farmer_id=1,
            zone_ids=zones,
            days=10,
            step_minutes=60,
        )
        second = irrigation_service.simulate_historical_sensor_data(
            session,
            farmer_id=1,
            zone_ids=zones,
            days=10,
            step_minutes=60,
        )
    assert first["records_added"] >= 0
    assert second["records_added"] == 0


def test_run_all_zones_returns_two_results():
    create_tables()
    with SessionLocal() as session:
        seed_default_farmer(session)
        irrigation_service.simulate_historical_sensor_data(
            session,
            farmer_id=1,
            zone_ids=["node_1", "node_2"],
            days=1,
            step_minutes=60,
        )
        results = irrigation_service.run_all_zones(
            session,
            farmer_id=1,
            zone_ids=["node_1", "node_2"],
        )
    assert len(results) == 2
    for row in results:
        assert "zone_id" in row
        assert "irrigate" in row
        assert "water_amount" in row
