from __future__ import annotations

import json

from fastapi import APIRouter, WebSocket, WebSocketDisconnect

router = APIRouter(tags=["websocket"])


@router.websocket("/ws/interview/{session_id}")
async def interview_websocket(websocket: WebSocket, session_id: str):
    """Lightweight real-time telemetry & proctoring echo channel for live interview rooms."""
    await websocket.accept()
    await websocket.send_json({"type": "connected", "session_id": session_id})
    try:
        while True:
            raw = await websocket.receive_text()
            try:
                msg = json.loads(raw)
            except json.JSONDecodeError:
                continue
            event_type = msg.get("type", "ping")
            if event_type == "ping":
                await websocket.send_json({"type": "pong"})
            elif event_type == "proctoring_event":
                await websocket.send_json(
                    {
                        "type": "proctoring_ack",
                        "event_type": msg.get("event_type"),
                        "severity": msg.get("severity", "warning"),
                    }
                )
    except WebSocketDisconnect:
        return
