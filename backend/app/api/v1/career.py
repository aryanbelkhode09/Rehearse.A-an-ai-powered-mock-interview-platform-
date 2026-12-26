from __future__ import annotations

from urllib.parse import urlparse

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy import desc, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user
from app.core.database import get_db
from app.models.career import JobApplication, JobListing, SavedJob
from app.models.gamification import Notification
from app.models.interview import InterviewSession
from app.models.resume import Resume
from app.models.user import User
from app.services.resume_parser import extract_skills_from_text

router = APIRouter(prefix="/career", tags=["career-hub"])

PLACEHOLDER_PORTAL_HOSTS = {
    "example.com",
    "www.example.com",
    "example.org",
    "example.net",
    "acme-tech.dev",
    "www.acme-tech.dev",
}


def _clean_external_portal_url(url: str | None) -> str | None:
    """Return a validated external company portal URL, ignoring dead/placeholder domains."""
    if not url:
        return None
    raw = url.strip()
    if not (raw.startswith("https://") or raw.startswith("http://")):
        return None
    host = (urlparse(raw).hostname or "").lower()
    if not host or host in PLACEHOLDER_PORTAL_HOSTS:
        return None
    return raw


class SaveJobRequest(BaseModel):
    status: str = "saved"  # saved | applied | unsave


class ApplyJobRequest(BaseModel):
    resume_id: str | None = None
    portfolio_url: str | None = Field(default=None, max_length=500)
    cover_note: str | None = Field(default=None, max_length=2000)


async def _compute_user_profile_metrics(
    db: AsyncSession, user_id: str
) -> tuple[set[str], float, list[Resume]]:
    resumes = list(
        (
            await db.execute(
                select(Resume)
                .where(Resume.user_id == user_id)
                .order_by(desc(Resume.is_primary), desc(Resume.updated_at))
            )
        ).scalars().all()
    )
    user_skills_lower: set[str] = set()
    for r in resumes:
        for sk in (r.structured_data or {}).get("skills") or []:
            user_skills_lower.add(str(sk).strip().lower())
        for sk in extract_skills_from_text(r.raw_text or ""):
            user_skills_lower.add(sk.lower())

    sessions = (
        await db.execute(
            select(InterviewSession).where(
                InterviewSession.user_id == user_id,
                InterviewSession.status == "completed",
                InterviewSession.overall_score.is_not(None),
            )
        )
    ).scalars().all()
    avg_interview = (
        sum(float(s.overall_score or 0) for s in sessions) / len(sessions)
        if sessions
        else 65.0
    )
    return user_skills_lower, avg_interview, resumes


def _score_job(
    job: JobListing, user_skills_lower: set[str], avg_interview: float
) -> tuple[int, str, list[str], list[str]]:
    req = job.required_skills or []
    matched = [sk for sk in req if sk.lower() in user_skills_lower]
    missing = [sk for sk in req if sk.lower() not in user_skills_lower]
    skill_ratio = (len(matched) / len(req)) if req else 0.5
    match_score = int(
        round(min(99, max(20, (skill_ratio * 60.0) + (avg_interview / 100.0 * 40.0))))
    )
    if match_score >= 78:
        readiness_tag = "Strong Match"
    elif match_score >= 60:
        readiness_tag = "Good Match"
    else:
        readiness_tag = "Growth Role"
    return match_score, readiness_tag, matched, missing


@router.get("/matches")
async def get_career_matches(
    job_type: str | None = Query(default=None),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    user_skills_lower, avg_interview, _ = await _compute_user_profile_metrics(
        db, current_user.id
    )

    stmt = (
        select(JobListing)
        .where(JobListing.status == "open")
        .order_by(desc(JobListing.posted_at))
    )
    if job_type and job_type in {"internship", "full_time"}:
        stmt = stmt.where(JobListing.job_type == job_type)
    jobs = list((await db.execute(stmt)).scalars().all())

    saved_rows = (
        await db.execute(select(SavedJob).where(SavedJob.user_id == current_user.id))
    ).scalars().all()
    saved_map = {s.job_id: s.status for s in saved_rows}

    org_ids = {j.posted_by_org_id for j in jobs if j.posted_by_org_id}
    org_website_map: dict[str, str | None] = {}
    if org_ids:
        org_rows = (await db.execute(select(User).where(User.id.in_(org_ids)))).scalars().all()
        org_website_map = {o.id: o.org_website for o in org_rows}

    matches = []
    for j in jobs:
        match_score, readiness_tag, matched, missing = _score_job(
            j, user_skills_lower, avg_interview
        )
        external_url = _clean_external_portal_url(j.apply_url) or (
            _clean_external_portal_url(org_website_map.get(j.posted_by_org_id))
            if j.posted_by_org_id
            else None
        )
        matches.append(
            {
                "id": j.id,
                "title": j.title,
                "company": j.company,
                "location": j.location,
                "work_mode": j.work_mode,
                "job_type": j.job_type,
                "description": j.description,
                "apply_url": external_url,
                "external_apply_url": external_url,
                "portal_url": external_url or f"/career/{j.id}/portal",
                "posted_by_org": bool(j.posted_by_org_id),
                "required_skills": j.required_skills or [],
                "matched_skills": matched,
                "missing_skills": missing,
                "match_score": match_score,
                "readiness_tag": readiness_tag,
                "saved_status": saved_map.get(j.id),
                "posted_at": j.posted_at.isoformat(),
            }
        )

    matches.sort(key=lambda m: m["match_score"], reverse=True)
    return {
        "interview_readiness_avg": round(avg_interview, 1),
        "resume_skills_count": len(user_skills_lower),
        "jobs": matches,
    }


@router.get("/jobs/{job_id}")
async def get_job_portal_detail(
    job_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    job = (
        await db.execute(select(JobListing).where(JobListing.id == job_id))
    ).scalar_one_or_none()
    if not job:
        raise HTTPException(status_code=404, detail="Job listing not found")

    user_skills_lower, avg_interview, resumes = await _compute_user_profile_metrics(
        db, current_user.id
    )
    match_score, readiness_tag, matched, missing = _score_job(
        job, user_skills_lower, avg_interview
    )

    org_user: User | None = None
    if job.posted_by_org_id:
        org_user = (
            await db.execute(select(User).where(User.id == job.posted_by_org_id))
        ).scalar_one_or_none()

    saved_row = (
        await db.execute(
            select(SavedJob).where(
                SavedJob.user_id == current_user.id,
                SavedJob.job_id == job.id,
            )
        )
    ).scalar_one_or_none()

    app_row = (
        await db.execute(
            select(JobApplication).where(
                JobApplication.job_id == job.id,
                JobApplication.student_id == current_user.id,
            )
        )
    ).scalar_one_or_none()

    external_url = _clean_external_portal_url(job.apply_url) or (
        _clean_external_portal_url(org_user.org_website) if org_user else None
    )

    return {
        "id": job.id,
        "title": job.title,
        "company": job.company,
        "location": job.location,
        "work_mode": job.work_mode,
        "job_type": job.job_type,
        "status": job.status or "open",
        "description": job.description,
        "required_skills": job.required_skills or [],
        "matched_skills": matched,
        "missing_skills": missing,
        "match_score": match_score,
        "readiness_tag": readiness_tag,
        "posted_by_org": bool(job.posted_by_org_id),
        "org_logo_url": org_user.avatar_url if org_user else None,
        "org_description": org_user.org_description if org_user else None,
        "org_location": org_user.org_location if org_user else None,
        "external_apply_url": external_url,
        "saved_status": saved_row.status if saved_row else None,
        "has_applied": bool(app_row),
        "application_status": app_row.status if app_row else None,
        "applied_at": app_row.applied_at.isoformat() if app_row else None,
        "applied_resume_id": app_row.resume_id if app_row else None,
        "posted_at": job.posted_at.isoformat(),
        "resumes": [
            {
                "id": r.id,
                "title": r.title,
                "is_primary": bool(r.is_primary),
                "ats_score": r.ats_score,
            }
            for r in resumes
        ],
    }


@router.post("/jobs/{job_id}/apply")
async def apply_on_job_portal(
    job_id: str,
    payload: ApplyJobRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    job = (
        await db.execute(select(JobListing).where(JobListing.id == job_id))
    ).scalar_one_or_none()
    if not job:
        raise HTTPException(status_code=404, detail="Job listing not found")

    user_skills_lower, avg_interview, resumes = await _compute_user_profile_metrics(
        db, current_user.id
    )
    match_score, _, matched, missing = _score_job(job, user_skills_lower, avg_interview)
    match_score = int(round(min(100, max(1, match_score))))

    selected_resume_id: str | None = None
    if payload.resume_id:
        match_r = next((r for r in resumes if r.id == payload.resume_id), None)
        if match_r:
            selected_resume_id = match_r.id
    if not selected_resume_id and resumes:
        selected_resume_id = resumes[0].id

    saved_row = (
        await db.execute(
            select(SavedJob).where(
                SavedJob.user_id == current_user.id,
                SavedJob.job_id == job.id,
            )
        )
    ).scalar_one_or_none()
    if saved_row:
        saved_row.status = "applied"
        saved_row.match_score = match_score
    else:
        db.add(
            SavedJob(
                user_id=current_user.id,
                job_id=job.id,
                match_score=match_score,
                status="applied",
            )
        )

    app_row = (
        await db.execute(
            select(JobApplication).where(
                JobApplication.job_id == job.id,
                JobApplication.student_id == current_user.id,
            )
        )
    ).scalar_one_or_none()

    is_new = False
    if app_row:
        app_row.resume_id = selected_resume_id or app_row.resume_id
        app_row.match_score = match_score
        app_row.matched_skills = matched
        app_row.missing_skills = missing
    else:
        is_new = True
        app_row = JobApplication(
            job_id=job.id,
            student_id=current_user.id,
            resume_id=selected_resume_id,
            match_score=match_score,
            matched_skills=matched,
            missing_skills=missing,
            status="applied",
        )
        db.add(app_row)
        if job.posted_by_org_id:
            db.add(
                Notification(
                    user_id=job.posted_by_org_id,
                    title=f"New Applicant: {current_user.full_name}",
                    body=f"Applied for {job.title} via the application portal.",
                    category="career",
                    action_url="/org/applicants",
                )
            )

    await db.commit()
    await db.refresh(app_row)

    return {
        "application_id": app_row.id,
        "job_id": job.id,
        "job_title": job.title,
        "company": job.company,
        "status": app_row.status,
        "match_score": match_score,
        "applied_at": app_row.applied_at.isoformat(),
        "resume_id": app_row.resume_id,
        "is_new": is_new,
    }


@router.post("/jobs/{job_id}/save")
async def save_or_apply_job(
    job_id: str,
    payload: SaveJobRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    job = (
        await db.execute(select(JobListing).where(JobListing.id == job_id))
    ).scalar_one_or_none()
    if not job:
        raise HTTPException(status_code=404, detail="Job listing not found")

    existing = (
        await db.execute(
            select(SavedJob).where(
                SavedJob.user_id == current_user.id,
                SavedJob.job_id == job.id,
            )
        )
    ).scalar_one_or_none()

    if payload.status == "unsave":
        if existing:
            await db.delete(existing)
            await db.commit()
        return {"job_id": job.id, "saved_status": None}

    if existing:
        existing.status = payload.status
    else:
        db.add(
            SavedJob(
                user_id=current_user.id,
                job_id=job.id,
                match_score=0,
                status=payload.status,
            )
        )

    # When a student applies, create/update a JobApplication with ONLY their resume & match score
    if payload.status == "applied":
        user_skills_lower, avg_interview, resumes = await _compute_user_profile_metrics(
            db, current_user.id
        )
        primary_resume = resumes[0] if resumes else None
        match_score, _, matched, missing = _score_job(
            job, user_skills_lower, avg_interview
        )
        match_score = int(round(min(100, max(1, match_score))))

        app_row = (
            await db.execute(
                select(JobApplication).where(
                    JobApplication.job_id == job.id,
                    JobApplication.student_id == current_user.id,
                )
            )
        ).scalar_one_or_none()
        if app_row:
            app_row.resume_id = primary_resume.id if primary_resume else app_row.resume_id
            app_row.match_score = match_score
            app_row.matched_skills = matched
            app_row.missing_skills = missing
        else:
            db.add(
                JobApplication(
                    job_id=job.id,
                    student_id=current_user.id,
                    resume_id=primary_resume.id if primary_resume else None,
                    match_score=match_score,
                    matched_skills=matched,
                    missing_skills=missing,
                    status="applied",
                )
            )
            if job.posted_by_org_id:
                db.add(
                    Notification(
                        user_id=job.posted_by_org_id,
                        title=f"New Applicant: {current_user.full_name}",
                        body=f"Applied for {job.title} with a {match_score}/100 match score.",
                        category="career",
                        action_url="/org/applicants",
                    )
                )

    await db.commit()
    return {"job_id": job.id, "saved_status": payload.status}
