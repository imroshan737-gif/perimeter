"""Process management API endpoints for PERIMETER."""

from fastapi import APIRouter
from datetime import datetime, timezone
from app.core.concurrency import (
    concurrency_manager,
    start_concurrency_integration,
    stop_concurrency_integration,
)

router = APIRouter(prefix="/process", tags=["Process"])


@router.get("/status")
def get_process_status():
    """Get process and thread status."""
    return concurrency_manager.get_process_status()


@router.post("/start")
def start_processes():
    """Start sensor worker process and threads."""
    start_concurrency_integration()
    return {"status": "started", "process": concurrency_manager.get_process_status()}


@router.post("/stop")
def stop_processes():
    """Stop sensor worker process and threads."""
    stop_concurrency_integration()
    return {"status": "stopped"}


@router.post("/restart")
def restart_processes():
    """Restart sensor worker process."""
    concurrency_manager.restart()
    return {"status": "restarted", "process": concurrency_manager.get_process_status()}


@router.get("/events/queue")
def get_queue_status():
    """Get event queue sizes."""
    return {
        "event_queue_size": concurrency_manager.event_queue.qsize(),
        "alert_queue_size": concurrency_manager.alert_queue.qsize(),
        "events_processed": concurrency_manager._events_processed,
        "events_dropped": concurrency_manager._events_dropped,
    }


@router.get("/health")
def get_concurrency_health():
    """Get health status of concurrency components."""
    status = concurrency_manager.get_process_status()
    is_healthy = (
        status["sensor_process"]["alive"]
        and status["alert_thread"]["alive"]
        and status["monitor_thread"]["alive"]
    )
    return {
        "healthy": is_healthy,
        "details": status,
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }