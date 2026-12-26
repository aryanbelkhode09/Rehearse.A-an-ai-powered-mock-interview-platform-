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
async def test_jd_resume_builder_analyze_and_pdf(auth_headers: dict[str, str]):
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as ac:
        # 1. Create JD
        jd_res = await ac.post(
            "/api/v1/jds",
            headers=auth_headers,
            json={
                "title": "Platform Engineer",
                "company": "TestCorp",
                "raw_text": "Looking for Python, FastAPI, PostgreSQL, Docker, Kubernetes, Redis, and AWS experience.",
                "difficulty": "medium",
            },
        )
        assert jd_res.status_code == 201, jd_res.text
        jd = jd_res.json()
        assert len(jd["parsed_skills"]["required"]) >= 4

        # 2. Build resume
        r_res = await ac.post(
            "/api/v1/resumes/builder",
            headers=auth_headers,
            json={
                "title": "Test Builder Resume",
                "target_jd_id": jd["id"],
                "structured_data": {
                    "contact": {
                        "full_name": "Aarav Sharma",
                        "email": "demo@rehearse.a!",
                        "phone": "9876543210",
                        "location": "India",
                        "linkedin": "linkedin.com/in/aarav",
                        "github": "github.com/aarav",
                    },
                    "summary": "Full-stack student developer focused on Python and React.",
                    "education": [{"degree": "B.Tech CS", "institution": "VIT", "year": "2026", "gpa": "8.9"}],
                    "experience": [
                        {
                            "role": "SDE Intern",
                            "company": "FinPulse",
                            "duration": "2025",
                            "bullets": ["Built FastAPI APIs serving 1200 users, reducing latency by 34%."],
                        }
                    ],
                    "projects": [],
                    "skills": ["Python", "FastAPI", "PostgreSQL", "Git"],
                    "certifications": ["AWS Certified"],
                },
            },
        )
        assert r_res.status_code == 201, r_res.text
        resume = r_res.json()
        assert 0 <= resume["ats_score"] <= 100
        assert "missing_keywords" in resume["analysis_feedback"]

        # 3. Download ATS Resume PDF
        pdf_res = await ac.get(f"/api/v1/resumes/{resume['id']}/pdf", headers=auth_headers)
        assert pdf_res.status_code == 200
        assert pdf_res.headers["content-type"] == "application/pdf"
        assert pdf_res.content.startswith(b"%PDF")
        assert len(pdf_res.content) > 1500

        # Cleanup
        await ac.delete(f"/api/v1/resumes/{resume['id']}", headers=auth_headers)
        await ac.delete(f"/api/v1/jds/{jd['id']}", headers=auth_headers)


@pytest.mark.asyncio
async def test_resume_upload_txt(auth_headers: dict[str, str]):
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as ac:
        sample = (
            b"Priya Verma\npriya@college.edu | 9988776655\n"
            b"Skills: Python, React, TypeScript, SQL, Docker, Git\n"
            b"- Built a React + FastAPI portal reducing booking time by 40% for 500 users.\n"
        )
        res = await ac.post(
            "/api/v1/resumes/upload",
            headers=auth_headers,
            files={"file": ("priya_resume.txt", sample, "text/plain")},
            data={"title": "Uploaded Test Resume"},
        )
        assert res.status_code == 201, res.text
        body = res.json()
        assert body["source_type"] == "uploaded"
        assert body["ats_score"] > 30
        await ac.delete(f"/api/v1/resumes/{body['id']}", headers=auth_headers)


@pytest.mark.asyncio
async def test_scorecard_soft_skills_and_pdf(auth_headers: dict[str, str]):
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as ac:
        sessions_res = await ac.get("/api/v1/interviews/sessions", headers=auth_headers)
        assert sessions_res.status_code == 200
        sessions = sessions_res.json()
        assert len(sessions) >= 1
        sid = sessions[0]["id"]

        # Full scorecard report
        rep_res = await ac.get(f"/api/v1/interviews/sessions/{sid}/report", headers=auth_headers)
        assert rep_res.status_code == 200, rep_res.text
        rep = rep_res.json()
        assert len(rep["rounds"]) == 3
        assert len(rep["actionable_tips"]) >= 1
        assert len(rep["soft_skill_timeline"]) >= 1

        # Record a new soft-skill window
        sm_res = await ac.post(
            f"/api/v1/interviews/sessions/{sid}/soft-skills",
            headers=auth_headers,
            json={
                "window_start_sec": 300,
                "window_end_sec": 330,
                "eye_contact_pct": 88.5,
                "posture_score": 86.0,
                "gesture_score": 81.0,
                "face_detected_pct": 99.0,
                "head_pose_avg": {"yaw": 1.0, "pitch": -0.5, "roll": 0.2},
            },
        )
        assert sm_res.status_code == 201, sm_res.text

        # Branded Rehearse.A! PDF Scorecard download
        pdf_res = await ac.get(
            f"/api/v1/interviews/sessions/{sid}/report/pdf",
            headers=auth_headers,
        )
        assert pdf_res.status_code == 200
        assert pdf_res.headers["content-type"] == "application/pdf"
        assert pdf_res.content.startswith(b"%PDF")
        assert len(pdf_res.content) > 2500
