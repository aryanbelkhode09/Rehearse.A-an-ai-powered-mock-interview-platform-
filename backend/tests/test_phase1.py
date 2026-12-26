from __future__ import annotations

import pytest
import pytest_asyncio
from httpx import ASGITransport, AsyncClient

from app.main import app


@pytest_asyncio.fixture
async def client():
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as ac:
        yield ac


@pytest.mark.asyncio
async def test_health(client: AsyncClient):
    res = await client.get("/health")
    assert res.status_code == 200
    body = res.json()
    assert body["status"] == "ok"
    assert body["app"] == "Rehearse.A!"


@pytest.mark.asyncio
async def test_demo_login_dashboard_and_notifications(client: AsyncClient):
    # Ensure DB seeded via lifespan isn't skipped in ASGITransport
    from app.core.database import AsyncSessionLocal, init_db
    from app.seed.seed_data import seed_database

    await init_db()
    async with AsyncSessionLocal() as session:
        await seed_database(session)

    # Login with seeded demo user
    res = await client.post(
        "/api/v1/auth/login",
        json={"email": "demo@rehearse.a!", "password": "demo@123"},
    )
    assert res.status_code == 200, res.text
    token = res.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    # Me endpoint
    me_res = await client.get("/api/v1/auth/me", headers=headers)
    assert me_res.status_code == 200
    assert me_res.json()["email"] == "demo@rehearse.a!"
    assert me_res.json()["current_streak"] >= 5

    # Dashboard summary
    dash_res = await client.get("/api/v1/dashboard/summary", headers=headers)
    assert dash_res.status_code == 200, dash_res.text
    dash = dash_res.json()
    assert dash["total_sessions"] >= 5
    assert dash["current_streak"] >= 5
    assert dash["badges_earned"] >= 4
    assert len(dash["score_trends"]) >= 5
    assert len(dash["round_breakdown"]) == 3
    assert len(dash["streak_calendar"]) == 14

    # Notifications
    notif_res = await client.get("/api/v1/notifications", headers=headers)
    assert notif_res.status_code == 200
    notifs = notif_res.json()
    assert len(notifs["items"]) >= 1
    first_id = notifs["items"][0]["id"]

    mark_res = await client.patch(f"/api/v1/notifications/{first_id}/read", headers=headers)
    assert mark_res.status_code == 200
    assert mark_res.json()["is_read"] is True


@pytest.mark.asyncio
async def test_register_and_duplicate_conflict(client: AsyncClient):
    import uuid

    from app.core.database import init_db

    await init_db()
    email = f"student_{uuid.uuid4().hex[:8]}@college.edu"
    payload = {
        "email": email,
        "password": "Password123",
        "full_name": "Priya Verma",
        "college": "BITS Pilani",
        "graduation_year": 2026,
        "target_role": "Frontend Engineer",
    }

    r1 = await client.post("/api/v1/auth/register", json=payload)
    assert r1.status_code == 201, r1.text
    assert r1.json()["user"]["email"] == email

    r2 = await client.post("/api/v1/auth/register", json=payload)
    assert r2.status_code == 409
