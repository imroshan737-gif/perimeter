from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from contextlib import asynccontextmanager

from app.api.router import router as api_router
from app.db.database import init_db
from app.hardware.security_controller import security_controller
from app.core.concurrency import start_concurrency_integration, stop_concurrency_integration

@asynccontextmanager
async def lifespan(app: FastAPI):
    # Startup tasks
    init_db()
    # Start concurrency manager (sensor worker process, alert thread, monitor thread)
    start_concurrency_integration()
    # Hardware is initialized on import (singletons)
    yield
    # Shutdown tasks
    security_controller.cleanup()
    stop_concurrency_integration()

app = FastAPI(
    title="PERIMETER — Raspberry Pi Intrusion Detection & Alert System",
    description="Backend service providing real-time GPIO intrusion detection, event storage, and WebSocket alerts.",
    version="1.0.0",
    lifespan=lifespan
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(api_router)

if __name__ == "__main__":
    import uvicorn
    uvicorn.run("app.main:app", host="0.0.0.0", port=8000, reload=True)
