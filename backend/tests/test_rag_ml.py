from __future__ import annotations

import pytest
from httpx import ASGITransport, AsyncClient

from app.core.database import AsyncSessionLocal, init_db
from app.main import app
from app.seed.seed_data import seed_database
from app.seed.seed_knowledge_bank import seed_knowledge_bank


@pytest.mark.asyncio
async def test_rag_knowledge_bank_and_ml_endpoints():
    await init_db()
    async with AsyncSessionLocal() as session:
        await seed_database(session)
        await seed_knowledge_bank(session)

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        # 1. Stats endpoint reports exact imported counts
        stats_res = await client.get("/api/v1/rag/stats")
        assert stats_res.status_code == 200
        kb = stats_res.json()["knowledge_bank"]
        assert kb["skills"] == 49
        assert kb["aliases"] == 110
        assert kb["questions"] == 39
        assert kb["rubric_points"] == 149
        assert kb["hints"] == 42
        assert kb["coding_problems"] == 5

        # 2. Canonical skill alias resolution (JS -> JavaScript, postgres -> PostgreSQL, k8s -> Kubernetes)
        sk_res = await client.post(
            "/api/v1/rag/skills/extract",
            json={"text": "Built REST apis with js, postgres, fast api, k8s, dsa and sklearn."},
        )
        assert sk_res.status_code == 200
        skills = sk_res.json()["skills"]
        for expected in ("JavaScript", "PostgreSQL", "FastAPI", "Kubernetes", "Data Structures", "Scikit-Learn", "REST APIs"):
            assert expected in skills, f"Missing {expected} in {skills}"

        # 3. Search questions via RAG
        q_res = await client.get("/api/v1/rag/questions?interview_type=technical&q=redis+cache")
        assert q_res.status_code == 200
        assert q_res.json()["count"] >= 1
        assert any(q["code"] == "T098" for q in q_res.json()["questions"])

        # 4. Progressive hints for T001
        h_res = await client.get("/api/v1/rag/hints/T001")
        assert h_res.status_code == 200
        assert len(h_res.json()["hints"]) == 3

        # 5. Evaluate an exemplary answer vs weak answer with RAG Rubric + ML model
        login_res = await client.post(
            "/api/v1/auth/login",
            json={"email": "demo@rehearse.a!", "password": "demo@123"},
        )
        assert login_res.status_code == 200
        headers = {"Authorization": f"Bearer {login_res.json()['access_token']}"}

        strong = await client.post(
            "/api/v1/rag/evaluate",
            headers=headers,
            json={
                "question": "T001",
                "answer_text": (
                    "Lists are mutable while tuples are immutable. Because tuples are hashable when their items are, "
                    "they can be used as dictionary keys. Tuples also use slightly less memory and are faster to create, "
                    "so use lists for collections that change and tuples for fixed records."
                ),
            },
        )
        weak = await client.post(
            "/api/v1/rag/evaluate",
            headers=headers,
            json={
                "question": "T001",
                "answer_text": "Um basically I don't know, like maybe something in python.",
            },
        )
        assert strong.status_code == 200 and weak.status_code == 200
        assert strong.json()["rubric_coverage_pct"] >= 75.0
        assert strong.json()["scores"]["overall"] > weak.json()["scores"]["overall"] + 25.0
