from __future__ import annotations

import pytest
import pytest_asyncio
from httpx import ASGITransport, AsyncClient

from app.core.database import AsyncSessionLocal, init_db
from app.main import app
from app.seed.seed_data import seed_database
from app.seed.seed_phase2_4 import seed_phase2_and_4_data
from app.seed.seed_phase5 import seed_phase5_data


@pytest_asyncio.fixture
async def auth_headers():
    await init_db()
    async with AsyncSessionLocal() as session:
        await seed_database(session)
        await seed_phase2_and_4_data(session)
        await seed_phase5_data(session)

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as ac:
        res = await ac.post(
            "/api/v1/auth/login",
            json={"email": "demo@rehearse.a!", "password": "demo@123"},
        )
        assert res.status_code == 200
        return {"Authorization": f"Bearer {res.json()['access_token']}"}


@pytest.mark.asyncio
async def test_adaptive_modules_generate_and_complete(auth_headers: dict[str, str]):
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as ac:
        gen_res = await ac.post("/api/v1/modules/generate", headers=auth_headers)
        assert gen_res.status_code == 201, gen_res.text
        mod = gen_res.json()
        assert mod["is_personalized"] is True
        assert len(mod["steps"]) >= 3

        list_res = await ac.get("/api/v1/modules", headers=auth_headers)
        assert list_res.status_code == 200
        assert any(m["id"] == mod["id"] for m in list_res.json())

        comp_res = await ac.post(
            f"/api/v1/modules/{mod['id']}/complete",
            headers=auth_headers,
            json={"score": 100},
        )
        assert comp_res.status_code == 200
        assert comp_res.json()["status"] == "completed"
        assert comp_res.json()["xp_earned"] > 0


@pytest.mark.asyncio
async def test_arena_coding_and_filler_challenges(auth_headers: dict[str, str]):
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as ac:
        list_res = await ac.get("/api/v1/arena/challenges", headers=auth_headers)
        assert list_res.status_code == 200
        challenges = list_res.json()
        assert len(challenges) >= 6

        # Test filler elimination speaking challenge
        filler_ch = next(c for c in challenges if c["category"] == "filler_elimination")
        att1 = await ac.post(
            f"/api/v1/arena/challenges/{filler_ch['id']}/attempt",
            headers=auth_headers,
            json={
                "transcript": "I built a real-time analytics platform in React and FastAPI that reduced latency by 34 percent for twelve hundred student users.",
                "duration_sec": 35,
            },
        )
        assert att1.status_code == 201, att1.text
        assert att1.json()["filler_count"] == 0
        assert att1.json()["score"] >= 90

        # Test coding challenge (confirm NO auto-filled starter code)
        code_ch = next(c for c in challenges if c["category"] == "timed_coding")
        assert not code_ch["starter_code"]
        att2 = await ac.post(
            f"/api/v1/arena/challenges/{code_ch['id']}/attempt",
            headers=auth_headers,
            json={
                "language": "python",
                "source_code": (
                    "def max_sum_subarray(nums, k):\n"
                    "    w = sum(nums[:k])\n"
                    "    best = w\n"
                    "    for i in range(k, len(nums)):\n"
                    "        w += nums[i] - nums[i - k]\n"
                    "        best = max(best, w)\n"
                    "    return best\n"
                    "print(max_sum_subarray([2, 1, 5, 1, 3, 2], 3))\n"
                ),
                "duration_sec": 90,
            },
        )
        assert att2.status_code == 201, att2.text
        assert att2.json()["score"] >= 0


@pytest.mark.asyncio
async def test_career_hub_matches_and_save(auth_headers: dict[str, str]):
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as ac:
        res = await ac.get("/api/v1/career/matches", headers=auth_headers)
        assert res.status_code == 200, res.text
        data = res.json()
        jobs = data["jobs"]
        assert len(jobs) >= 8
        # Verify sorted descending by match_score
        scores = [j["match_score"] for j in jobs]
        assert scores == sorted(scores, reverse=True)

        first_id = jobs[0]["id"]
        save_res = await ac.post(
            f"/api/v1/career/jobs/{first_id}/save",
            headers=auth_headers,
            json={"status": "saved"},
        )
        assert save_res.status_code == 200
        assert save_res.json()["saved_status"] == "saved"

        unsave_res = await ac.post(
            f"/api/v1/career/jobs/{first_id}/save",
            headers=auth_headers,
            json={"status": "unsave"},
        )
        assert unsave_res.status_code == 200
        assert unsave_res.json()["saved_status"] is None
