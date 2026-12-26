from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy import desc, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user
from app.core.database import get_db
from app.models.roadmap import CareerRoadmap
from app.models.user import User
from app.services.roadmap_engine import ROLE_TEMPLATES, generate_dream_roadmap

router = APIRouter(prefix="/roadmap", tags=["dream-job-roadmap"])


class GenerateRoadmapRequest(BaseModel):
    dream_role: str = Field(min_length=2, max_length=200)
    current_level: str = Field(default="beginner", pattern="^(beginner|intermediate|advanced)$")
    duration_weeks: int = Field(default=8, ge=2, le=24)


class ToggleTaskRequest(BaseModel):
    task_id: str = Field(min_length=1, max_length=80)


def _serialize_roadmap(r: CareerRoadmap) -> dict:
    all_task_ids = [
        t["id"]
        for s in (r.stages or [])
        for t in (s.get("tasks") or [])
        if "id" in t
    ]
    completed = [tid for tid in (r.completed_task_ids or []) if tid in all_task_ids]
    total = max(1, len(all_task_ids))
    pct = int(round((len(completed) / total) * 100)) if all_task_ids else 0
    return {
        "id": r.id,
        "dream_role": r.dream_role,
        "current_level": r.current_level,
        "duration_weeks": r.duration_weeks,
        "stages": r.stages or [],
        "completed_task_ids": completed,
        "completed_count": len(completed),
        "total_tasks": len(all_task_ids),
        "progress_pct": pct,
        "created_at": r.created_at.isoformat(),
    }


@router.get("")
async def list_roadmaps(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    rows = list(
        (
            await db.execute(
                select(CareerRoadmap)
                .where(CareerRoadmap.user_id == current_user.id)
                .order_by(desc(CareerRoadmap.updated_at))
            )
        )
        .scalars()
        .all()
    )
    return {
        "preset_roles": list(ROLE_TEMPLATES.keys()),
        "roadmaps": [_serialize_roadmap(r) for r in rows],
    }


@router.post("/generate", status_code=status.HTTP_201_CREATED)
async def create_roadmap(
    payload: GenerateRoadmapRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    stages = await generate_dream_roadmap(
        dream_role=payload.dream_role.strip(),
        current_level=payload.current_level,
        duration_weeks=payload.duration_weeks,
    )
    rm = CareerRoadmap(
        user_id=current_user.id,
        dream_role=payload.dream_role.strip(),
        current_level=payload.current_level,
        duration_weeks=payload.duration_weeks,
        stages=stages,
        completed_task_ids=[],
    )
    db.add(rm)
    await db.commit()
    await db.refresh(rm)
    return _serialize_roadmap(rm)


@router.patch("/{roadmap_id}/toggle-task")
async def toggle_roadmap_task(
    roadmap_id: str,
    payload: ToggleTaskRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    rm = (
        await db.execute(
            select(CareerRoadmap).where(
                CareerRoadmap.id == roadmap_id,
                CareerRoadmap.user_id == current_user.id,
            )
        )
    ).scalar_one_or_none()
    if not rm:
        raise HTTPException(status_code=404, detail="Roadmap not found")

    done = list(rm.completed_task_ids or [])
    xp_delta = 0
    if payload.task_id in done:
        done.remove(payload.task_id)
    else:
        done.append(payload.task_id)
        xp_delta = 15
        current_user.xp_points += xp_delta
    rm.completed_task_ids = done
    await db.commit()
    await db.refresh(rm)
    data = _serialize_roadmap(rm)
    data["xp_earned"] = xp_delta
    return data


@router.delete("/{roadmap_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_roadmap(
    roadmap_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    rm = (
        await db.execute(
            select(CareerRoadmap).where(
                CareerRoadmap.id == roadmap_id,
                CareerRoadmap.user_id == current_user.id,
            )
        )
    ).scalar_one_or_none()
    if not rm:
        raise HTTPException(status_code=404, detail="Roadmap not found")
    await db.delete(rm)
    await db.commit()
