from __future__ import annotations

import pytest
from httpx import ASGITransport, AsyncClient

from app.main import app
from app.services.tts_service import resolve_voice_profile, sanitize_for_speech


@pytest.mark.asyncio
async def test_tts_voices_endpoint():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        res = await client.get("/api/v1/tts/voices")
    assert res.status_code == 200
    data = res.json()
    assert data["engine"] == "edge-tts"
    assert isinstance(data["available"], bool)
    for persona_id in ("friendly_hr", "strict_recruiter", "senior_executive", "startup_founder"):
        assert persona_id in data["voices"]
        assert data["voices"][persona_id]["voice"]


def test_tts_helpers_sanitize_and_resolve():
    cleaned = sanitize_for_speech("Hello **Aarav**! Use `HashMap` here.\n```py\nx=1\n```")
    assert "**" not in cleaned
    assert "`" not in cleaned
    assert "HashMap" in cleaned
    assert "```" not in cleaned

    assert resolve_voice_profile("friendly_hr")["voice"] == "en-IN-NeerjaNeural"
    assert resolve_voice_profile("strict_recruiter")["voice"] == "en-IN-PrabhatNeural"
    assert resolve_voice_profile("senior_executive")["voice"] == "en-GB-RyanNeural"
    assert resolve_voice_profile("startup_founder")["voice"] == "en-US-AndrewNeural"
    assert resolve_voice_profile("unknown_mode")["voice"] == "en-IN-NeerjaNeural"


@pytest.mark.asyncio
async def test_tts_speak_requires_auth():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        res = await client.post("/api/v1/tts/speak", json={"text": "Hello", "persona_id": "friendly_hr"})
    assert res.status_code in (401, 403)
