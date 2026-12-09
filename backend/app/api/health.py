from fastapi import APIRouter
from datetime import datetime, timezone
from app.models.health import HealthResponse
from app.db.database import get_db_connection

router = APIRouter()

@router.get("/health", response_model=HealthResponse)
def health_check():
    db_status = "connected"
    try:
        with get_db_connection() as conn:
            cursor = conn.cursor()
            cursor.execute("SELECT 1")
    except Exception:
        db_status = "disconnected"

    return HealthResponse(
        status="online",
        system="PERIMETER",
        version="1.0.0",
        database=db_status,
        timestamp=datetime.now(timezone.utc).isoformat()
    )
