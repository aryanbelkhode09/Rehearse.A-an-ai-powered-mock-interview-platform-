from __future__ import annotations

import uuid

import pytest
from httpx import ASGITransport, AsyncClient

from app.core.database import AsyncSessionLocal, init_db
from app.main import app
from app.seed.seed_data import seed_database
from app.seed.seed_org import seed_org_data


@pytest.mark.asyncio
async def test_org_portal_full_flow_and_privacy():
    await init_db()
    async with AsyncSessionLocal() as session:
        await seed_database(session)
        await seed_org_data(session)

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        # 1. Demo org login succeeds
        org_login = await client.post(
            "/api/v1/auth/login",
            json={"email": "hr@acme-tech.dev", "password": "demo@123", "role": "organization"},
        )
        assert org_login.status_code == 200, org_login.text
        org_token = org_login.json()["access_token"]
        assert org_login.json()["user"]["role"] == "organization"
        org_headers = {"Authorization": f"Bearer {org_token}"}

        # 2. Role mismatch login is blocked cleanly (403)
        wrong_role = await client.post(
            "/api/v1/auth/login",
            json={"email": "hr@acme-tech.dev", "password": "demo@123", "role": "student"},
        )
        assert wrong_role.status_code == 403

        # 3. Student cannot access org endpoints (403)
        stu_login = await client.post(
            "/api/v1/auth/login",
            json={"email": "demo@rehearse.a!", "password": "demo@123", "role": "student"},
        )
        assert stu_login.status_code == 200
        stu_headers = {"Authorization": f"Bearer {stu_login.json()['access_token']}"}
        forbidden = await client.get("/api/v1/org/dashboard", headers=stu_headers)
        assert forbidden.status_code == 403

        # 4. Org posts a new vacancy
        unique_title = f"QA Platform Engineer {uuid.uuid4().hex[:6]}"
        create_res = await client.post(
            "/api/v1/org/vacancies",
            headers=org_headers,
            json={
                "title": unique_title,
                "location": "Remote",
                "work_mode": "remote",
                "job_type": "full_time",
                "required_skills": ["Python", "SQL", "React"],
                "description": "Test vacancy for automated verification.",
            },
        )
        assert create_res.status_code == 201, create_res.text
        job_id = create_res.json()["id"]

        # 5. Student sees it in Career Hub & applies
        career_res = await client.get("/api/v1/career/matches", headers=stu_headers)
        assert career_res.status_code == 200
        assert any(j["id"] == job_id and j["posted_by_org"] for j in career_res.json()["jobs"])

        apply_res = await client.post(
            f"/api/v1/career/jobs/{job_id}/save",
            headers=stu_headers,
            json={"status": "applied"},
        )
        assert apply_res.status_code == 200

        # 6. Org views applicant & verifies privacy boundary (resume + 1-100 match ONLY)
        apps_res = await client.get(f"/api/v1/org/applicants?job_id={job_id}", headers=org_headers)
        assert apps_res.status_code == 200
        applicants = apps_res.json()["applicants"]
        assert len(applicants) == 1
        app_row = applicants[0]
        assert 1 <= app_row["match_score"] <= 100
        for forbidden_key in ("transcript", "proctoring_events", "interview_score", "technical_score", "rounds"):
            assert forbidden_key not in app_row

        # 7. Org updates applicant status to shortlisted
        patch_res = await client.patch(
            f"/api/v1/org/applications/{app_row['id']}",
            headers=org_headers,
            json={"status": "shortlisted", "org_notes": "Great fit"},
        )
        assert patch_res.status_code == 200
        assert patch_res.json()["status"] == "shortlisted"
        assert patch_res.json()["org_notes"] == "Great fit"

        # 8. Org can fetch student's resume preview & PDF if attached
        if app_row["has_resume"]:
            resume_json = await client.get(
                f"/api/v1/org/applications/{app_row['id']}/resume",
                headers=org_headers,
            )
            assert resume_json.status_code == 200
            assert "resume_title" in resume_json.json()

            resume_pdf = await client.get(
                f"/api/v1/org/applications/{app_row['id']}/resume?download=true",
                headers=org_headers,
            )
            assert resume_pdf.status_code == 200
            assert resume_pdf.headers["content-type"] == "application/pdf"
            assert resume_pdf.content.startswith(b"%PDF")

        # 9. Clean up test vacancy
        del_res = await client.delete(f"/api/v1/org/vacancies/{job_id}", headers=org_headers)
        assert del_res.status_code == 200
