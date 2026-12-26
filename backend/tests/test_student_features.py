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
async def test_personas_weakness_detector_and_improvement_lab(auth_headers: dict[str, str]):
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as ac:
        # 1. 4 exact personas
        p_res = await ac.get("/api/v1/interviews/personas", headers=auth_headers)
        assert p_res.status_code == 200
        ids = {p["id"] for p in p_res.json()["personas"]}
        assert ids == {"friendly_hr", "strict_recruiter", "senior_executive", "startup_founder"}

        # 2. Launch session with strict_recruiter
        s_res = await ac.post(
            "/api/v1/interviews/sessions",
            headers=auth_headers,
            json={"role_title": "Backend Python Engineer", "interviewer_mode": "strict_recruiter"},
        )
        assert s_res.status_code == 201, s_res.text
        sess = s_res.json()
        assert sess["interviewer_mode"] == "strict_recruiter"
        assert sess["persona"]["agent_name"] == "Vikram"

        # Add a weak answer with fillers
        await ac.post(
            f"/api/v1/interviews/sessions/{sess['id']}/message",
            headers=auth_headers,
            json={"content": "Um, basically I worked on a project and it was good."},
        )

        # 3. Cross-session Weakness Detector
        w_res = await ac.get("/api/v1/interviews/weakness-profile", headers=auth_headers)
        assert w_res.status_code == 200
        prof = w_res.json()
        assert prof["sessions_analyzed"] >= 1
        assert len(prof["recurring_patterns"]) >= 1
        assert prof["priority_area"] in {"Answer clarity", "Confidence", "Answer structure"}

        # 4. Improvement Lab with evaluator lens switch
        lab_hr = await ac.get(
            f"/api/v1/interviews/sessions/{sess['id']}/improvement-lab?evaluator_mode=friendly_hr",
            headers=auth_headers,
        )
        lab_strict = await ac.get(
            f"/api/v1/interviews/sessions/{sess['id']}/improvement-lab?evaluator_mode=strict_recruiter",
            headers=auth_headers,
        )
        assert lab_hr.status_code == 200 and lab_strict.status_code == 200
        note_hr = lab_hr.json()["items"][0]["evaluator_note"]
        note_strict = lab_strict.json()["items"][0]["evaluator_note"]
        assert note_hr != note_strict
        assert len(lab_strict.json()["items"][0]["mistakes"]) >= 2
        assert len(lab_strict.json()["replay_annotations"]) >= 1

        # 5. Inline retry
        retry = await ac.post(
            f"/api/v1/interviews/sessions/{sess['id']}/improvement-lab/retry",
            headers=auth_headers,
            json={
                "question": "Tell me about a project.",
                "revised_answer": "I engineered a FastAPI service handling 1200 users and reduced p95 latency by 35% using PostgreSQL composite indexes.",
                "round_type": "hr",
                "evaluator_mode": "strict_recruiter",
            },
        )
        assert retry.status_code == 200
        assert retry.json()["score"] >= 75


@pytest.mark.asyncio
async def test_dream_job_roadmap_lifecycle(auth_headers: dict[str, str]):
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as ac:
        gen = await ac.post(
            "/api/v1/roadmap/generate",
            headers=auth_headers,
            json={
                "dream_role": "Backend Python Engineer",
                "current_level": "beginner",
                "duration_weeks": 8,
            },
        )
        assert gen.status_code == 201, gen.text
        rm = gen.json()
        assert len(rm["stages"]) == 4
        assert rm["stages"][3]["mock_cta"]["interviewer_mode"] == "strict_recruiter"

        first_task_id = rm["stages"][0]["tasks"][0]["id"]
        tog = await ac.patch(
            f"/api/v1/roadmap/{rm['id']}/toggle-task",
            headers=auth_headers,
            json={"task_id": first_task_id},
        )
        assert tog.status_code == 200
        assert tog.json()["completed_count"] == 1
        assert tog.json()["progress_pct"] > 0

        d = await ac.delete(f"/api/v1/roadmap/{rm['id']}", headers=auth_headers)
        assert d.status_code == 204
