from __future__ import annotations

from pydantic import BaseModel


class ActivityItem(BaseModel):
    event: str
    detail: str
    tag: str
    time: str
