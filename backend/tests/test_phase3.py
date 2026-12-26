from __future__ import annotations

import pytest
import pytest_asyncio
from httpx import ASGITransport, AsyncClient

from app.core.database import AsyncSessionLocal, init_db
from app.main import app
from app.seed.seed_data import seed_database


@pytest_asyncio.fixture
async def auth_headers():
    await init_db()
    async with AsyncSessionLocal() as session:
        await seed_database(session)

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as ac:
        res = await ac.post(
            "/api/v1/auth/login",
            json={"email": "demo@rehearse.a!", "password": "demo@123"},
        )
        assert res.status_code == 200
        return {"Authorization": f"Bearer {res.json()['access_token']}"}


@pytest.mark.asyncio
async def test_full_three_round_interview_lifecycle(auth_headers: dict[str, str]):
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as ac:
        # 1. Start session
        create_res = await ac.post(
            "/api/v1/interviews/sessions",
            headers=auth_headers,
            json={"role_title": "Full-Stack Software Engineer"},
        )
        assert create_res.status_code == 201, create_res.text
        sess = create_res.json()
        sid = sess["id"]
        assert sess["current_round"] == 1
        assert len(sess["rounds"]) == 3
        assert sess["rounds"][0]["round_type"] == "technical"
        assert sess["rounds"][1]["round_type"] == "hr"
        assert sess["rounds"][2]["round_type"] == "managerial"
        assert sess["rounds"][0]["coding_prompt"] is not None
        # Confirm NO auto-filled code in interview starter_code
        for lang_code in sess["rounds"][0]["coding_prompt"]["starter_code"].values():
            assert lang_code == ""
        tech_round_id = sess["rounds"][0]["id"]

        # 2. Send Technical voice answer with filler words (saved for analysis & upskilling)
        msg_res = await ac.post(
            f"/api/v1/interviews/sessions/{sid}/message",
            headers=auth_headers,
            json={
                "content": "Um, basically I built a React and FastAPI portal that reduced latency by 35% for 500 students.",
                "duration_ms": 9500,
            },
        )
        assert msg_res.status_code == 200, msg_res.text
        msg_body = msg_res.json()
        assert msg_body["candidate_message"]["filler_word_count"] >= 2
        assert msg_body["interviewer_message"]["sender"] == "interviewer"

        # 3. Log proctoring violation
        proc_res = await ac.post(
            f"/api/v1/interviews/sessions/{sid}/proctoring",
            headers=auth_headers,
            json={"event_type": "tab_switch", "severity": "warning", "metadata": {"test": True}},
        )
        assert proc_res.status_code == 200
        assert proc_res.json()["integrity_score"] == 95

        # 4. Execute Round 1 Technical Python code (written by candidate)
        code_res = await ac.post(
            "/api/v1/code/execute",
            headers=auth_headers,
            json={
                "round_id": tech_round_id,
                "language": "python",
                "source_code": (
                    "def solve(nums, target):\n"
                    "    seen = {}\n"
                    "    for i, n in enumerate(nums):\n"
                    "        if target - n in seen:\n"
                    "            return [seen[target - n], i]\n"
                    "        seen[n] = i\n"
                    "    return []\n"
                    "print(solve([2, 7, 11, 15], 9))\n"
                ),
            },
        )
        assert code_res.status_code == 200, code_res.text
        assert code_res.json()["status"] in {"accepted", "wrong_answer"}

        # 5. Advance Round 1 (Technical) -> Round 2 (HR)
        adv1 = await ac.post(f"/api/v1/interviews/sessions/{sid}/advance-round", headers=auth_headers)
        assert adv1.status_code == 200
        assert adv1.json()["current_round"] == 2
        assert adv1.json()["rounds"][0]["status"] == "completed"

        # 6. Advance Round 2 (HR) -> Round 3 (Managerial)
        adv2 = await ac.post(f"/api/v1/interviews/sessions/{sid}/advance-round", headers=auth_headers)
        assert adv2.status_code == 200
        assert adv2.json()["current_round"] == 3

        # 7. Complete session & generate scorecard
        done_res = await ac.post(f"/api/v1/interviews/sessions/{sid}/complete", headers=auth_headers)
        assert done_res.status_code == 200, done_res.text
        done = done_res.json()
        assert done["overall_score"] > 0
        assert done["report_url"] == f"/reports/{sid}"

        # 8. Confirm scorecard PDF endpoint works on the newly completed session
        pdf_res = await ac.get(f"/api/v1/interviews/sessions/{sid}/report/pdf", headers=auth_headers)
        assert pdf_res.status_code == 200
        assert pdf_res.content.startswith(b"%PDF")
