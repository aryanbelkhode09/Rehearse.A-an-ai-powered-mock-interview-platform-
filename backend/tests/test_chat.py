from __future__ import annotations

import pytest
import pytest_asyncio
from httpx import ASGITransport, AsyncClient

from app.core.database import AsyncSessionLocal, init_db
from app.main import app
from app.seed.seed_data import seed_database
from app.seed.seed_phase2_4 import seed_phase2_and_4_data


@pytest_asyncio.fixture
async def auth_headers():
    await init_db()
    async with AsyncSessionLocal() as session:
        await seed_database(session)
        await seed_phase2_and_4_data(session)

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as ac:
        res = await ac.post(
            "/api/v1/auth/login",
            json={"email": "demo@rehearse.a!", "password": "demo@123"},
        )
        assert res.status_code == 200
        return {"Authorization": f"Bearer {res.json()['access_token']}"}


@pytest.mark.asyncio
async def test_coach_chatbot_flow(auth_headers: dict[str, str]):
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as ac:
        # 1. History auto-seeds greeting
        hist = await ac.get("/api/v1/chat/history", headers=auth_headers)
        assert hist.status_code == 200, hist.text
        assert len(hist.json()["messages"]) >= 1

        # 2. Ask about weak areas (reads real interview scores)
        m1 = await ac.post(
            "/api/v1/chat/message",
            headers=auth_headers,
            json={"content": "Check my weak areas and latest score"},
        )
        assert m1.status_code == 200, m1.text
        reply1 = m1.json()["assistant_message"]
        assert "100" in reply1["content"]
        assert len(reply1["suggested_actions"]) >= 1

        # 3. Ask about resume ATS score
        m2 = await ac.post(
            "/api/v1/chat/message",
            headers=auth_headers,
            json={"content": "Review my resume ATS gaps"},
        )
        assert m2.status_code == 200
        reply2 = m2.json()["assistant_message"]
        assert "ATS" in reply2["content"]

        # 4. Clear chat resets cleanly
        clr = await ac.delete("/api/v1/chat/history", headers=auth_headers)
        assert clr.status_code == 200
        assert clr.json()["cleared"] is True
