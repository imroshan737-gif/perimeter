from pydantic import BaseModel
from typing import Optional

class HealthResponse(BaseModel):
    status: str
    system: str
    version: str
    database: str
    timestamp: str
