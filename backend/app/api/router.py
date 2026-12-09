from fastapi import APIRouter
from app.api.health import router as health_router
from app.api.websocket import router as ws_router
from app.api.hardware import router as hardware_router
from app.api.process import router as process_router

router = APIRouter(prefix="/api/v1")
router.include_router(health_router, tags=["Health"])
router.include_router(ws_router, tags=["WebSockets"])
router.include_router(hardware_router, tags=["Hardware"])
router.include_router(process_router, tags=["Process"])
