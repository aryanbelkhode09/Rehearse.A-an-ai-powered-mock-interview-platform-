from __future__ import annotations

from sqlalchemy import desc, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import hash_password
from app.models.career import JobApplication, JobListing
from app.models.resume import Resume
from app.models.user import User

DEMO_ORG_EMAIL = "hr@acme-tech.dev"
DEMO_ORG_LOGO = "/avatars/acme-tech-logo.jpg"


async def seed_org_data(db: AsyncSession) -> None:
    """Idempotently seed a demo organization account, 2 vacancies, and sample applications."""
    org = (
        await db.execute(select(User).where(User.email == DEMO_ORG_EMAIL))
    ).scalar_one_or_none()

    if not org:
        org = User(
            email=DEMO_ORG_EMAIL,
            password_hash=hash_password("demo@123"),
            full_name="Meera Nair",
            role="organization",
            org_name="Acme Tech Labs",
            org_website="https://acme-tech.dev",
            org_location="Bengaluru, India",
            org_description=(
                "Building fast, developer-first cloud tools used by engineering teams worldwide. "
                "We hire campus graduates who ship cleanly and communicate clearly."
            ),
            avatar_url=DEMO_ORG_LOGO,
            xp_points=0,
            current_streak=0,
            longest_streak=0,
        )
        db.add(org)
        await db.flush()
    elif not org.avatar_url:
        org.avatar_url = DEMO_ORG_LOGO
        await db.flush()

    existing_jobs = list(
        (
            await db.execute(
                select(JobListing).where(JobListing.posted_by_org_id == org.id)
            )
        ).scalars().all()
    )
    if not existing_jobs:
        j1 = JobListing(
            source="organization",
            external_id="org-seed-acme-sde",
            title="Junior Full-Stack Engineer",
            company="Acme Tech Labs",
            location="Bengaluru, India",
            work_mode="hybrid",
            job_type="full_time",
            required_skills=["Python", "React", "TypeScript", "SQL", "FastAPI", "Docker"],
            description=(
                "Join our core product squad to build real-time APIs and fluid React interfaces. "
                "Strong fundamentals in data structures, SQL, and REST APIs preferred."
            ),
            apply_url=None,
            posted_by_org_id=org.id,
            status="open",
        )
        j2 = JobListing(
            source="organization",
            external_id="org-seed-acme-intern",
            title="Backend Engineering Intern",
            company="Acme Tech Labs",
            location="Remote",
            work_mode="remote",
            job_type="internship",
            required_skills=["Python", "SQL", "Git", "REST API", "Redis"],
            description=(
                "6-month paid internship focusing on high-throughput Python services, "
                "automated testing, and database query optimization."
            ),
            apply_url=None,
            posted_by_org_id=org.id,
            status="open",
        )
        db.add_all([j1, j2])
        await db.flush()
        existing_jobs = [j1, j2]
    else:
        for ej in existing_jobs:
            if ej.apply_url and "acme-tech.dev" in ej.apply_url:
                ej.apply_url = None
        await db.flush()

    # Seed sample application from demo student (Aarav Sharma) if present and no apps yet
    existing_apps = (
        await db.execute(
            select(JobApplication).where(
                JobApplication.job_id.in_([j.id for j in existing_jobs])
            )
        )
    ).scalars().first()
    if not existing_apps:
        demo_student = (
            await db.execute(select(User).where(User.email == "demo@rehearse.a!"))
        ).scalar_one_or_none()
        if demo_student:
            primary_resume = (
                await db.execute(
                    select(Resume)
                    .where(Resume.user_id == demo_student.id)
                    .order_by(desc(Resume.is_primary), desc(Resume.updated_at))
                )
            ).scalars().first()
            db.add(
                JobApplication(
                    job_id=existing_jobs[0].id,
                    student_id=demo_student.id,
                    resume_id=primary_resume.id if primary_resume else None,
                    match_score=84,
                    matched_skills=["Python", "React", "TypeScript", "SQL"],
                    missing_skills=["FastAPI", "Docker"],
                    status="shortlisted",
                    org_notes="Strong full-stack resume; schedule technical screen.",
                )
            )
            if len(existing_jobs) > 1:
                db.add(
                    JobApplication(
                        job_id=existing_jobs[1].id,
                        student_id=demo_student.id,
                        resume_id=primary_resume.id if primary_resume else None,
                        match_score=76,
                        matched_skills=["Python", "SQL", "Git"],
                        missing_skills=["REST API", "Redis"],
                        status="applied",
                        org_notes="",
                    )
                )

    await db.commit()
