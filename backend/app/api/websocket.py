from fastapi import APIRouter, WebSocket, WebSocketDisconnect
from typing import List
import json
import asyncio
from datetime import datetime, timezone

router = APIRouter()

class ConnectionManager:
    def __init__(self):
        self.active_connections: List[WebSocket] = []

    async def connect(self, websocket: WebSocket):
        await websocket.accept()
        self.active_connections.append(websocket)

    def disconnect(self, websocket: WebSocket):
        if websocket in self.active_connections:
            self.active_connections.remove(websocket)

    async def broadcast(self, message: dict):
        for connection in self.active_connections:
            try:
                await connection.send_json(message)
            except Exception:
                pass

manager = ConnectionManager()

# Hardware event broadcaster (set by security controller)
_hardware_broadcaster = None

def set_hardware_broadcaster(broadcaster):
    """Set the hardware event broadcaster callback."""
    global _hardware_broadcaster
    _hardware_broadcaster = broadcaster

async def broadcast_hardware_event(event_type: str, data: dict):
    """Broadcast hardware event to all WebSocket connections."""
    message = {
        "type": event_type,
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "data": data
    }
    await manager.broadcast(message)

@router.websocket("/ws")
async def websocket_endpoint(websocket: WebSocket):
    await manager.connect(websocket)
    try:
        # Send initial connection handshake confirmation
        await websocket.send_json({
            "type": "CONNECTION_ESTABLISHED",
            "system": "PERIMETER",
            "timestamp": datetime.now(timezone.utc).isoformat()
        })
        while True:
            data = await websocket.receive_text()
            # Handle incoming client messages (e.g., ping)
            try:
                payload = json.loads(data)
                if payload.get("type") == "PING":
                    await websocket.send_json({"type": "PONG", "timestamp": datetime.now(timezone.utc).isoformat()})
            except Exception:
                await websocket.send_json({"type": "ECHO", "data": data})
    except WebSocketDisconnect:
        manager.disconnect(websocket)
