from __future__ import annotations

import re
from pathlib import Path

from fastapi import APIRouter, Depends, File, Form, HTTPException, Response, UploadFile, status
from sqlalchemy import desc, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user
from app.core.database import get_db
from app.models.resume import JobDescription, Resume
from app.models.user import User
from app.schemas.resume import (
    ResumeAnalyzeRequest,
    ResumeBuilderPayload,
    ResumeResponse,
    ResumeUpdatePayload,
)
from app.services.pdf_generator import generate_ats_resume_pdf
from app.services.resume_parser import (
    analyze_resume_against_jd,
    extract_text_from_upload,
    heuristic_parse_resume_to_structured,
    structured_resume_to_text,
)

router = APIRouter(prefix="/resumes", tags=["resumes"])

UPLOAD_DIR = Path("uploads/resumes")
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)


def _safe_filename(name: str) -> str:
    return re.sub(r"[^A-Za-z0-9._-]+", "_", name).strip("_") or "resume"


@router.get("", response_model=list[ResumeResponse])
async def list_resumes(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(Resume)
        .where(Resume.user_id == current_user.id)
        .order_by(desc(Resume.updated_at))
    )
    return [ResumeResponse.model_validate(r) for r in result.scalars().all()]


@router.get("/{resume_id}", response_model=ResumeResponse)
async def get_resume(
    resume_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(Resume).where(Resume.id == resume_id, Resume.user_id == current_user.id)
    )
    resume = result.scalar_one_or_none()
    if not resume:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Resume not found")
    return ResumeResponse.model_validate(resume)


@router.post("/builder", response_model=ResumeResponse, status_code=status.HTTP_201_CREATED)
async def create_builder_resume(
    payload: ResumeBuilderPayload,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    raw_text = structured_resume_to_text(payload.structured_data)
    jd_text = None
    if payload.target_jd_id:
        jd_res = await db.execute(
            select(JobDescription).where(
                JobDescription.id == payload.target_jd_id,
                JobDescription.user_id == current_user.id,
            )
        )
        jd = jd_res.scalar_one_or_none()
        if jd:
            jd_text = jd.raw_text

    analysis = await analyze_resume_against_jd(raw_text, jd_text)

    if payload.is_primary:
        await db.execute(
            update(Resume).where(Resume.user_id == current_user.id).values(is_primary=False)
        )

    resume = Resume(
        user_id=current_user.id,
        title=payload.title.strip(),
        source_type="builder",
        raw_text=raw_text,
        structured_data=payload.structured_data,
        target_jd_id=payload.target_jd_id,
        ats_score=int(analysis.get("ats_score", 0)),
        analysis_feedback=analysis,
        is_primary=payload.is_primary,
    )
    db.add(resume)
    await db.commit()
    await db.refresh(resume)
    return ResumeResponse.model_validate(resume)


@router.post("/upload", response_model=ResumeResponse, status_code=status.HTTP_201_CREATED)
async def upload_resume(
    file: UploadFile = File(...),
    title: str = Form(default=""),
    target_jd_id: str | None = Form(default=None),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    content = await file.read()
    if len(content) == 0:
        raise HTTPException(status_code=400, detail="Uploaded file is empty.")
    if len(content) > 8 * 1024 * 1024:
        raise HTTPException(status_code=400, detail="File too large (max 8 MB).")

    filename = _safe_filename(file.filename or "resume.pdf")
    try:
        raw_text = extract_text_from_upload(filename, content)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Could not parse file: {exc}") from exc

    save_path = UPLOAD_DIR / f"{current_user.id}_{filename}"
    save_path.write_bytes(content)

    resume_title = title.strip() or Path(filename).stem.replace("_", " ").title()
    structured = heuristic_parse_resume_to_structured(raw_text, resume_title)

    jd_text = None
    clean_jd_id = target_jd_id if target_jd_id else None
    if clean_jd_id:
        jd_res = await db.execute(
            select(JobDescription).where(
                JobDescription.id == clean_jd_id,
                JobDescription.user_id == current_user.id,
            )
        )
        jd = jd_res.scalar_one_or_none()
        if jd:
            jd_text = jd.raw_text

    analysis = await analyze_resume_against_jd(raw_text, jd_text)

    resume = Resume(
        user_id=current_user.id,
        title=resume_title,
        source_type="uploaded",
        file_url=str(save_path),
        raw_text=raw_text,
        structured_data=structured,
        target_jd_id=clean_jd_id,
        ats_score=int(analysis.get("ats_score", 0)),
        analysis_feedback=analysis,
        is_primary=False,
    )
    db.add(resume)
    await db.commit()
    await db.refresh(resume)
    return ResumeResponse.model_validate(resume)


@router.put("/{resume_id}", response_model=ResumeResponse)
async def update_resume(
    resume_id: str,
    payload: ResumeUpdatePayload,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(Resume).where(Resume.id == resume_id, Resume.user_id == current_user.id)
    )
    resume = result.scalar_one_or_none()
    if not resume:
        raise HTTPException(status_code=404, detail="Resume not found")

    if payload.title is not None:
        resume.title = payload.title.strip()
    if payload.structured_data is not None:
        resume.structured_data = payload.structured_data
        resume.raw_text = structured_resume_to_text(payload.structured_data)
    if payload.raw_text is not None:
        resume.raw_text = payload.raw_text
    if payload.target_jd_id is not None:
        resume.target_jd_id = payload.target_jd_id or None
    if payload.is_primary is not None:
        if payload.is_primary:
            await db.execute(
                update(Resume).where(Resume.user_id == current_user.id).values(is_primary=False)
            )
        resume.is_primary = payload.is_primary

    await db.commit()
    await db.refresh(resume)
    return ResumeResponse.model_validate(resume)


@router.post("/{resume_id}/analyze", response_model=ResumeResponse)
async def analyze_resume(
    resume_id: str,
    payload: ResumeAnalyzeRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(Resume).where(Resume.id == resume_id, Resume.user_id == current_user.id)
    )
    resume = result.scalar_one_or_none()
    if not resume:
        raise HTTPException(status_code=404, detail="Resume not found")

    jd_text = payload.jd_text
    target_jd_id = payload.jd_id or resume.target_jd_id
    if target_jd_id and not jd_text:
        jd_res = await db.execute(
            select(JobDescription).where(
                JobDescription.id == target_jd_id,
                JobDescription.user_id == current_user.id,
            )
        )
        jd = jd_res.scalar_one_or_none()
        if jd:
            jd_text = jd.raw_text
            resume.target_jd_id = jd.id

    analysis = await analyze_resume_against_jd(resume.raw_text, jd_text)
    resume.ats_score = int(analysis.get("ats_score", 0))
    resume.analysis_feedback = analysis
    await db.commit()
    await db.refresh(resume)
    return ResumeResponse.model_validate(resume)


@router.get("/{resume_id}/pdf")
async def download_resume_pdf(
    resume_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(Resume).where(Resume.id == resume_id, Resume.user_id == current_user.id)
    )
    resume = result.scalar_one_or_none()
    if not resume:
        raise HTTPException(status_code=404, detail="Resume not found")

    pdf_bytes = generate_ats_resume_pdf(resume.title, resume.structured_data, resume.raw_text)
    fname = _safe_filename(f"RehearseA_{resume.title}") + ".pdf"
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{fname}"'},
    )


@router.delete("/{resume_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_resume(
    resume_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(Resume).where(Resume.id == resume_id, Resume.user_id == current_user.id)
    )
    resume = result.scalar_one_or_none()
    if not resume:
        raise HTTPException(status_code=404, detail="Resume not found")
    await db.delete(resume)
    await db.commit()
