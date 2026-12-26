from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Query, status
from fastapi.responses import Response
from pydantic import BaseModel, Field
from sqlalchemy import desc, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user
from app.core.database import get_db
from app.models.career import JobApplication, JobListing
from app.models.gamification import Notification
from app.models.resume import Resume
from app.models.user import User
from app.services.pdf_generator import generate_ats_resume_pdf

router = APIRouter(prefix="/org", tags=["organization"])

VALID_APP_STATUSES = {"applied", "shortlisted", "interviewing", "rejected", "hired"}


def _require_org(user: User) -> User:
    if (user.role or "student").lower() != "organization":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Organization account required to access this resource.",
        )
    return user


def _readiness_tag(score: int) -> str:
    if score >= 78:
        return "Strong Match"
    if score >= 60:
        return "Good Match"
    return "Developing Match"


def _normalize_portal_url(url: str | None) -> str | None:
    if not url:
        return None
    cleaned = url.strip()
    if not cleaned:
        return None
    if cleaned.startswith("http://") or cleaned.startswith("https://"):
        return cleaned
    if "." in cleaned and " " not in cleaned and ":" not in cleaned:
        return f"https://{cleaned}"
    return None


class CreateVacancyRequest(BaseModel):
    title: str = Field(..., min_length=2, max_length=200)
    location: str = Field(default="Remote", max_length=150)
    work_mode: str = Field(default="hybrid", max_length=30)
    job_type: str = Field(default="full_time", max_length=30)
    required_skills: list[str] = Field(default_factory=list)
    description: str = Field(default="", max_length=5000)
    apply_url: str | None = Field(default=None, max_length=500)


class UpdateVacancyRequest(BaseModel):
    title: str | None = Field(default=None, min_length=2, max_length=200)
    location: str | None = Field(default=None, max_length=150)
    work_mode: str | None = Field(default=None, max_length=30)
    job_type: str | None = Field(default=None, max_length=30)
    required_skills: list[str] | None = None
    description: str | None = Field(default=None, max_length=5000)
    apply_url: str | None = Field(default=None, max_length=500)
    status: str | None = Field(default=None, max_length=20)


class UpdateApplicationRequest(BaseModel):
    status: str | None = Field(default=None, max_length=30)
    org_notes: str | None = Field(default=None, max_length=2000)


def _serialize_vacancy(
    job: JobListing, apps: list[JobApplication]
) -> dict[str, Any]:
    avg_match = (
        round(sum(a.match_score for a in apps) / len(apps), 1) if apps else 0.0
    )
    shortlisted = sum(1 for a in apps if a.status in ("shortlisted", "interviewing", "hired"))
    return {
        "id": job.id,
        "title": job.title,
        "company": job.company,
        "location": job.location,
        "work_mode": job.work_mode,
        "job_type": job.job_type,
        "required_skills": job.required_skills or [],
        "description": job.description or "",
        "apply_url": job.apply_url,
        "status": job.status or "open",
        "posted_at": job.posted_at.isoformat(),
        "applicants_count": len(apps),
        "shortlisted_count": shortlisted,
        "avg_match_score": avg_match,
    }


def _serialize_applicant(
    app_row: JobApplication,
    job: JobListing,
    student: User | None,
    resume: Resume | None,
) -> dict[str, Any]:
    """Privacy-by-design payload: exposes ONLY student resume access & 1-100 match score.

    Never exposes private mock interview transcripts, recordings, proctoring logs,
    or raw interview round scores.
    """
    return {
        "id": app_row.id,
        "job_id": job.id,
        "job_title": job.title,
        "student_id": app_row.student_id,
        "student_name": student.full_name if student else "Candidate",
        "student_email": student.email if student else "",
        "student_college": student.college if student else None,
        "student_graduation_year": student.graduation_year if student else None,
        "match_score": max(1, min(100, int(app_row.match_score or 1))),
        "readiness_tag": _readiness_tag(int(app_row.match_score or 0)),
        "matched_skills": app_row.matched_skills or [],
        "missing_skills": app_row.missing_skills or [],
        "status": app_row.status,
        "org_notes": app_row.org_notes or "",
        "has_resume": bool(resume),
        "resume_title": resume.title if resume else None,
        "applied_at": app_row.applied_at.isoformat(),
    }


@router.get("/dashboard")
async def get_org_dashboard(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    org = _require_org(current_user)
    jobs = list(
        (
            await db.execute(
                select(JobListing)
                .where(JobListing.posted_by_org_id == org.id)
                .order_by(desc(JobListing.posted_at))
            )
        ).scalars().all()
    )
    job_map = {j.id: j for j in jobs}
    job_ids = list(job_map.keys())

    apps: list[JobApplication] = []
    if job_ids:
        apps = list(
            (
                await db.execute(
                    select(JobApplication)
                    .where(JobApplication.job_id.in_(job_ids))
                    .order_by(desc(JobApplication.match_score), desc(JobApplication.applied_at))
                )
            ).scalars().all()
        )

    student_ids = {a.student_id for a in apps}
    resume_ids = {a.resume_id for a in apps if a.resume_id}
    students_map: dict[str, User] = {}
    resumes_map: dict[str, Resume] = {}
    if student_ids:
        s_rows = (await db.execute(select(User).where(User.id.in_(student_ids)))).scalars().all()
        students_map = {s.id: s for s in s_rows}
    if resume_ids:
        r_rows = (await db.execute(select(Resume).where(Resume.id.in_(resume_ids)))).scalars().all()
        resumes_map = {r.id: r for r in r_rows}

    apps_by_job: dict[str, list[JobApplication]] = {jid: [] for jid in job_ids}
    for a in apps:
        apps_by_job.setdefault(a.job_id, []).append(a)

    open_vacancies = sum(1 for j in jobs if (j.status or "open") == "open")
    applied_count = sum(1 for a in apps if a.status == "applied")
    shortlisted_count = sum(1 for a in apps if a.status == "shortlisted")
    interviewing_count = sum(1 for a in apps if a.status == "interviewing")
    hired_count = sum(1 for a in apps if a.status == "hired")
    rejected_count = sum(1 for a in apps if a.status == "rejected")
    avg_match = (
        round(sum(a.match_score for a in apps) / len(apps), 1) if apps else 0.0
    )

    # Chart series (privacy-safe: aggregated from resumes & match scores only)
    pipeline_chart = [
        {"stage": "Applied", "count": applied_count, "color": "#6366f1"},
        {"stage": "Shortlisted", "count": shortlisted_count, "color": "#06b6d4"},
        {"stage": "Interviewing", "count": interviewing_count, "color": "#f59e0b"},
        {"stage": "Hired", "count": hired_count, "color": "#10b981"},
        {"stage": "Rejected", "count": rejected_count, "color": "#f43f5e"},
    ]

    match_buckets = [
        {"band": "85+", "label": "Top Match", "count": sum(1 for a in apps if a.match_score >= 85)},
        {"band": "70-84", "label": "Strong", "count": sum(1 for a in apps if 70 <= a.match_score < 85)},
        {"band": "55-69", "label": "Good", "count": sum(1 for a in apps if 55 <= a.match_score < 70)},
        {"band": "<55", "label": "Early", "count": sum(1 for a in apps if a.match_score < 55)},
    ]

    vacancy_chart = []
    for j in jobs[:6]:
        j_apps = apps_by_job.get(j.id, [])
        j_avg = round(sum(a.match_score for a in j_apps) / len(j_apps), 1) if j_apps else 0.0
        short_title = j.title if len(j.title) <= 18 else j.title[:16].rstrip() + "…"
        vacancy_chart.append(
            {
                "title": short_title,
                "full_title": j.title,
                "applicants": len(j_apps),
                "avg_match": j_avg,
            }
        )

    matched_freq: dict[str, int] = {}
    missing_freq: dict[str, int] = {}
    for a in apps:
        for sk in a.matched_skills or []:
            matched_freq[sk] = matched_freq.get(sk, 0) + 1
        for sk in a.missing_skills or []:
            missing_freq[sk] = missing_freq.get(sk, 0) + 1
    all_skills = set(matched_freq.keys()) | set(missing_freq.keys())
    skill_chart = sorted(
        [
            {
                "skill": sk,
                "matched": matched_freq.get(sk, 0),
                "missing": missing_freq.get(sk, 0),
                "total": matched_freq.get(sk, 0) + missing_freq.get(sk, 0),
            }
            for sk in all_skills
        ],
        key=lambda row: row["total"],
        reverse=True,
    )[:6]

    top_applicants = [
        _serialize_applicant(
            a,
            job_map[a.job_id],
            students_map.get(a.student_id),
            resumes_map.get(a.resume_id) if a.resume_id else None,
        )
        for a in apps[:6]
        if a.job_id in job_map
    ]

    return {
        "org_name": org.org_name or org.full_name,
        "stats": {
            "total_vacancies": len(jobs),
            "open_vacancies": open_vacancies,
            "total_applicants": len(apps),
            "shortlisted": shortlisted_count,
            "interviewing": interviewing_count,
            "hired": hired_count,
            "avg_match_score": avg_match,
        },
        "charts": {
            "pipeline": pipeline_chart,
            "match_distribution": match_buckets,
            "by_vacancy": vacancy_chart,
            "skills": skill_chart,
        },
        "recent_vacancies": [
            _serialize_vacancy(j, apps_by_job.get(j.id, [])) for j in jobs[:5]
        ],
        "top_applicants": top_applicants,
    }


@router.get("/vacancies")
async def list_org_vacancies(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    org = _require_org(current_user)
    jobs = list(
        (
            await db.execute(
                select(JobListing)
                .where(JobListing.posted_by_org_id == org.id)
                .order_by(desc(JobListing.posted_at))
            )
        ).scalars().all()
    )
    job_ids = [j.id for j in jobs]
    apps_by_job: dict[str, list[JobApplication]] = {jid: [] for jid in job_ids}
    if job_ids:
        apps = (
            await db.execute(select(JobApplication).where(JobApplication.job_id.in_(job_ids)))
        ).scalars().all()
        for a in apps:
            apps_by_job.setdefault(a.job_id, []).append(a)

    return {"vacancies": [_serialize_vacancy(j, apps_by_job.get(j.id, [])) for j in jobs]}


@router.post("/vacancies", status_code=status.HTTP_201_CREATED)
async def create_org_vacancy(
    payload: CreateVacancyRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    org = _require_org(current_user)
    clean_skills = [s.strip() for s in payload.required_skills if s and s.strip()]
    job = JobListing(
        source="organization",
        title=payload.title.strip(),
        company=(org.org_name or org.full_name).strip(),
        location=payload.location.strip() or "Remote",
        work_mode=payload.work_mode if payload.work_mode in {"remote", "hybrid", "onsite"} else "hybrid",
        job_type=payload.job_type if payload.job_type in {"internship", "full_time"} else "full_time",
        required_skills=clean_skills,
        description=payload.description.strip(),
        apply_url=_normalize_portal_url(payload.apply_url) or _normalize_portal_url(org.org_website),
        posted_by_org_id=org.id,
        status="open",
    )
    db.add(job)
    await db.commit()
    await db.refresh(job)
    return _serialize_vacancy(job, [])


@router.patch("/vacancies/{job_id}")
async def update_org_vacancy(
    job_id: str,
    payload: UpdateVacancyRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    org = _require_org(current_user)
    job = (
        await db.execute(
            select(JobListing).where(
                JobListing.id == job_id,
                JobListing.posted_by_org_id == org.id,
            )
        )
    ).scalar_one_or_none()
    if not job:
        raise HTTPException(status_code=404, detail="Vacancy not found")

    if payload.title is not None:
        job.title = payload.title.strip()
    if payload.location is not None:
        job.location = payload.location.strip()
    if payload.work_mode is not None and payload.work_mode in {"remote", "hybrid", "onsite"}:
        job.work_mode = payload.work_mode
    if payload.job_type is not None and payload.job_type in {"internship", "full_time"}:
        job.job_type = payload.job_type
    if payload.required_skills is not None:
        job.required_skills = [s.strip() for s in payload.required_skills if s and s.strip()]
    if payload.description is not None:
        job.description = payload.description.strip()
    if payload.apply_url is not None:
        job.apply_url = _normalize_portal_url(payload.apply_url)
    if payload.status is not None and payload.status in {"open", "closed"}:
        job.status = payload.status

    await db.commit()
    await db.refresh(job)
    apps = list(
        (await db.execute(select(JobApplication).where(JobApplication.job_id == job.id))).scalars().all()
    )
    return _serialize_vacancy(job, apps)


@router.delete("/vacancies/{job_id}")
async def delete_org_vacancy(
    job_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    org = _require_org(current_user)
    job = (
        await db.execute(
            select(JobListing).where(
                JobListing.id == job_id,
                JobListing.posted_by_org_id == org.id,
            )
        )
    ).scalar_one_or_none()
    if not job:
        raise HTTPException(status_code=404, detail="Vacancy not found")
    await db.delete(job)
    await db.commit()
    return {"deleted": True, "id": job_id}


@router.get("/applicants")
async def list_org_applicants(
    job_id: str | None = Query(default=None),
    status_filter: str | None = Query(default=None, alias="status"),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    org = _require_org(current_user)
    jobs = list(
        (
            await db.execute(
                select(JobListing).where(JobListing.posted_by_org_id == org.id)
            )
        ).scalars().all()
    )
    job_map = {j.id: j for j in jobs}
    if not job_map:
        return {"applicants": [], "vacancies": []}

    stmt = select(JobApplication).where(JobApplication.job_id.in_(list(job_map.keys())))
    if job_id:
        if job_id not in job_map:
            return {"applicants": [], "vacancies": [{"id": j.id, "title": j.title} for j in jobs]}
        stmt = stmt.where(JobApplication.job_id == job_id)
    if status_filter and status_filter in VALID_APP_STATUSES:
        stmt = stmt.where(JobApplication.status == status_filter)
    stmt = stmt.order_by(desc(JobApplication.match_score), desc(JobApplication.applied_at))

    apps = list((await db.execute(stmt)).scalars().all())
    student_ids = {a.student_id for a in apps}
    resume_ids = {a.resume_id for a in apps if a.resume_id}

    students_map: dict[str, User] = {}
    resumes_map: dict[str, Resume] = {}
    if student_ids:
        s_rows = (await db.execute(select(User).where(User.id.in_(student_ids)))).scalars().all()
        students_map = {s.id: s for s in s_rows}
    if resume_ids:
        r_rows = (await db.execute(select(Resume).where(Resume.id.in_(resume_ids)))).scalars().all()
        resumes_map = {r.id: r for r in r_rows}

    return {
        "applicants": [
            _serialize_applicant(
                a,
                job_map[a.job_id],
                students_map.get(a.student_id),
                resumes_map.get(a.resume_id) if a.resume_id else None,
            )
            for a in apps
        ],
        "vacancies": [{"id": j.id, "title": j.title} for j in jobs],
    }


@router.patch("/applications/{app_id}")
async def update_application_status(
    app_id: str,
    payload: UpdateApplicationRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    org = _require_org(current_user)
    app_row = (
        await db.execute(select(JobApplication).where(JobApplication.id == app_id))
    ).scalar_one_or_none()
    if not app_row:
        raise HTTPException(status_code=404, detail="Application not found")

    job = (
        await db.execute(
            select(JobListing).where(
                JobListing.id == app_row.job_id,
                JobListing.posted_by_org_id == org.id,
            )
        )
    ).scalar_one_or_none()
    if not job:
        raise HTTPException(status_code=403, detail="Not authorized to manage this application")

    old_status = app_row.status
    if payload.status is not None:
        new_status = payload.status.strip().lower()
        if new_status not in VALID_APP_STATUSES:
            raise HTTPException(status_code=400, detail="Invalid application status")
        app_row.status = new_status
        if new_status != old_status and new_status in {"shortlisted", "interviewing", "hired", "rejected"}:
            status_title = {
                "shortlisted": "You've been Shortlisted!",
                "interviewing": "Interview Stage Unlocked",
                "hired": "Congratulations — Selected!",
                "rejected": "Application Update",
            }[new_status]
            db.add(
                Notification(
                    user_id=app_row.student_id,
                    title=status_title,
                    body=f"{org.org_name or org.full_name} updated your application for {job.title} to '{new_status}'.",
                    category="career",
                    action_url="/career",
                )
            )

    if payload.org_notes is not None:
        app_row.org_notes = payload.org_notes.strip()

    await db.commit()
    await db.refresh(app_row)

    student = (
        await db.execute(select(User).where(User.id == app_row.student_id))
    ).scalar_one_or_none()
    resume = (
        (await db.execute(select(Resume).where(Resume.id == app_row.resume_id))).scalar_one_or_none()
        if app_row.resume_id
        else None
    )
    return _serialize_applicant(app_row, job, student, resume)


@router.get("/applications/{app_id}/resume")
async def get_applicant_resume(
    app_id: str,
    download: bool = Query(default=False),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Return ONLY the applicant's resume (preview JSON or generated ATS PDF)."""
    org = _require_org(current_user)
    app_row = (
        await db.execute(select(JobApplication).where(JobApplication.id == app_id))
    ).scalar_one_or_none()
    if not app_row:
        raise HTTPException(status_code=404, detail="Application not found")

    job = (
        await db.execute(
            select(JobListing).where(
                JobListing.id == app_row.job_id,
                JobListing.posted_by_org_id == org.id,
            )
        )
    ).scalar_one_or_none()
    if not job:
        raise HTTPException(status_code=403, detail="Not authorized to view this resume")

    if not app_row.resume_id:
        raise HTTPException(status_code=404, detail="Student has not attached a resume yet")

    resume = (
        await db.execute(select(Resume).where(Resume.id == app_row.resume_id))
    ).scalar_one_or_none()
    if not resume:
        raise HTTPException(status_code=404, detail="Resume not found")

    student = (
        await db.execute(select(User).where(User.id == app_row.student_id))
    ).scalar_one_or_none()

    if download:
        pdf_bytes = generate_ats_resume_pdf(
            title=resume.title,
            structured=resume.structured_data or {},
            raw_text=resume.raw_text or "",
        )
        safe_name = "".join(
            ch if ch.isalnum() or ch in ("-", "_") else "_"
            for ch in (student.full_name if student else "candidate")
        ).strip("_") or "candidate"
        return Response(
            content=pdf_bytes,
            media_type="application/pdf",
            headers={"Content-Disposition": f'attachment; filename="{safe_name}_Resume.pdf"'},
        )

    return {
        "application_id": app_row.id,
        "student_name": student.full_name if student else "Candidate",
        "student_email": student.email if student else "",
        "match_score": max(1, min(100, int(app_row.match_score or 1))),
        "resume_title": resume.title,
        "structured_data": resume.structured_data or {},
        "raw_text": (resume.raw_text or "")[:6000],
    }
