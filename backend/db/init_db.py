from __future__ import annotations

from sqlalchemy import select
from sqlalchemy.orm import Session

from config.settings import get_settings
from db.base import Base
from db.models import Farmer
from db.session import engine


def create_tables() -> None:
    Base.metadata.create_all(bind=engine)


def seed_default_farmer(session: Session) -> None:
    settings = get_settings()
    farmer = session.scalar(select(Farmer).where(Farmer.id == settings.default_farmer_id))
    if farmer is None:
        farmer = Farmer(id=settings.default_farmer_id, name=settings.default_farmer_name)
        session.add(farmer)
        session.commit()
