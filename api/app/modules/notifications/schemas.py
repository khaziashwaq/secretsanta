from datetime import datetime
from uuid import UUID

from pydantic import AwareDatetime, BaseModel


class NotificationOut(BaseModel):
    id: UUID
    title: str
    text: str
    link_text: str
    path: str
    is_read: bool
    created_at: datetime


class SeenIn(BaseModel):
    until: AwareDatetime  # the newest one on screen, so anything that arrives meanwhile stays unread
