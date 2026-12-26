from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import desc, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user
from app.core.database import get_db
from app.models.resume import JobDescription
from app.models.user import User
from app.schemas.resume import JobDescriptionCreate, JobDescriptionResponse
from app.services.resume_parser import parse_jd_skills

router = APIRouter(prefix="/jds", tags=["job-descriptions"])


@router.get("", response_model=list[JobDescriptionResponse])
async def list_jds(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(JobDescription)
        .where(JobDescription.user_id == current_user.id)
        .order_by(desc(JobDescription.created_at))
    )
    return [JobDescriptionResponse.model_validate(j) for j in result.scalars().all()]


@router.post("", response_model=JobDescriptionResponse, status_code=status.HTTP_201_CREATED)
async def create_jd(
    payload: JobDescriptionCreate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    parsed = parse_jd_skills(payload.raw_text)
    jd = JobDescription(
        user_id=current_user.id,
        title=payload.title.strip(),
        company=payload.company.strip() if payload.company else None,
        raw_text=payload.raw_text.strip(),
        parsed_skills=parsed,
        difficulty=payload.difficulty,
    )
    db.add(jd)
    await db.commit()
    await db.refresh(jd)
    return JobDescriptionResponse.model_validate(jd)


@router.delete("/{jd_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_jd(
    jd_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(JobDescription).where(
            JobDescription.id == jd_id,
            JobDescription.user_id == current_user.id,
        )
    )
    jd = result.scalar_one_or_none()
    if jd is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Job description not found")
    await db.delete(jd)
    await db.commit()
