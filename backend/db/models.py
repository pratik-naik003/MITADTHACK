from __future__ import annotations

from datetime import datetime

from sqlalchemy import Boolean, DateTime, Float, ForeignKey, Index, Integer, String, Text, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from db.base import Base


class Farmer(Base):
    __tablename__ = "farmers"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )

    sensor_readings: Mapped[list["SensorReading"]] = relationship(back_populates="farmer")
    irrigation_decisions: Mapped[list["IrrigationDecision"]] = relationship(back_populates="farmer")
    irrigation_commands: Mapped[list["IrrigationCommand"]] = relationship(back_populates="farmer")


class SensorReading(Base):
    __tablename__ = "sensor_readings"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    farmer_id: Mapped[int] = mapped_column(ForeignKey("farmers.id"), nullable=False)
    device_id: Mapped[str] = mapped_column(String(80), nullable=False, index=True)
    temperature: Mapped[float] = mapped_column(Float, nullable=False)
    humidity: Mapped[float] = mapped_column(Float, nullable=False)
    soil_moisture: Mapped[float] = mapped_column(Float, nullable=False)
    ph_level: Mapped[float] = mapped_column(Float, nullable=False, default=6.4)
    water_flow_lpm: Mapped[float | None] = mapped_column(Float, nullable=True)
    captured_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=datetime.utcnow)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())

    farmer: Mapped["Farmer"] = relationship(back_populates="sensor_readings")


class IrrigationDecision(Base):
    __tablename__ = "irrigation_decisions"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    farmer_id: Mapped[int] = mapped_column(ForeignKey("farmers.id"), nullable=False)
    device_id: Mapped[str] = mapped_column(String(80), nullable=False, index=True)
    target_threshold: Mapped[float] = mapped_column(Float, nullable=False)
    irrigation_required: Mapped[bool] = mapped_column(Boolean, nullable=False)
    moisture_deficit: Mapped[float] = mapped_column(Float, nullable=False)
    priority: Mapped[str] = mapped_column(String(16), nullable=False)
    reasoning: Mapped[str] = mapped_column(Text, nullable=False)
    water_volume: Mapped[float] = mapped_column(Float, nullable=False)
    valve_time: Mapped[float] = mapped_column(Float, nullable=False)
    source: Mapped[str] = mapped_column(String(16), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())

    farmer: Mapped["Farmer"] = relationship(back_populates="irrigation_decisions")


class IrrigationCommand(Base):
    __tablename__ = "irrigation_commands"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    farmer_id: Mapped[int] = mapped_column(ForeignKey("farmers.id"), nullable=False)
    state: Mapped[str] = mapped_column(String(8), nullable=False)
    zone: Mapped[str] = mapped_column(String(16), nullable=False)
    manual_override: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    source: Mapped[str] = mapped_column(String(64), nullable=False, default="dashboard")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())

    farmer: Mapped["Farmer"] = relationship(back_populates="irrigation_commands")


Index(
    "idx_sensor_farmer_device_captured_desc",
    SensorReading.farmer_id,
    SensorReading.device_id,
    SensorReading.captured_at.desc(),
)
Index(
    "idx_decision_farmer_created_desc",
    IrrigationDecision.farmer_id,
    IrrigationDecision.created_at.desc(),
)
