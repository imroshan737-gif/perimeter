from pydantic import BaseModel
from typing import Optional

class SecurityEvent(BaseModel):
    id: Optional[int] = None
    timestamp: str
    pin: int
    event_type: str
    state: int
    details: Optional[str] = None
