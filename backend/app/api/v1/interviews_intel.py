from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy import asc, desc, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user
from app.core.database import get_db
from app.models.interview import (
    InterviewMessage,
    InterviewRound,
    InterviewSession,
    ProctoringEvent,
)
from app.models.user import User
from app.services.interview_engine import (
    INTERVIEWER_PERSONAS,
    build_answer_improvement_item,
    compute_weakness_detector_profile,
    resolve_persona,
)

router = APIRouter(prefix="/interviews", tags=["interviews-intelligence"])


class LabRetryRequest(BaseModel):
    question: str = Field(min_length=2, max_length=1500)
    revised_answer: str = Field(min_length=2, max_length=4000)
    round_type: str = "hr"
    evaluator_mode: str = "friendly_hr"


@router.get("/personas")
async def list_interviewer_personas():
    return {"personas": list(INTERVIEWER_PERSONAS.values())}


@router.get("/weakness-profile")
async def get_weakness_profile(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    sessions = list(
        (
            await db.execute(
                select(InterviewSession)
                .where(
                    InterviewSession.user_id == current_user.id,
                    InterviewSession.status == "completed",
                )
                .order_by(desc(InterviewSession.created_at))
                .limit(15)
            )
        )
        .scalars()
        .all()
    )
    session_ids = [s.id for s in sessions]
    cand_messages: list[InterviewMessage] = []
    if session_ids:
        round_ids = list(
            (
                await db.execute(
                    select(InterviewRound.id).where(InterviewRound.session_id.in_(session_ids))
                )
            )
            .scalars()
            .all()
        )
        if round_ids:
            cand_messages = list(
                (
                    await db.execute(
                        select(InterviewMessage).where(
                            InterviewMessage.round_id.in_(round_ids),
                            InterviewMessage.sender == "candidate",
                        )
                    )
                )
                .scalars()
                .all()
            )
    return compute_weakness_detector_profile(sessions, cand_messages)


@router.get("/sessions/{session_id}/improvement-lab")
async def get_improvement_lab(
    session_id: str,
    evaluator_mode: str | None = Query(default=None),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    sess = (
        await db.execute(
            select(InterviewSession).where(
                InterviewSession.id == session_id,
                InterviewSession.user_id == current_user.id,
            )
        )
    ).scalar_one_or_none()
    if not sess:
        raise HTTPException(status_code=404, detail="Interview session not found")

    persona = resolve_persona(evaluator_mode or sess.interviewer_mode)
    rounds = list(
        (
            await db.execute(
                select(InterviewRound)
                .where(InterviewRound.session_id == sess.id)
                .order_by(asc(InterviewRound.round_number))
            )
        )
        .scalars()
        .all()
    )

    items = []
    replay_annotations = []
    cursor_sec = 0
    for r in rounds:
        msgs = list(
            (
                await db.execute(
                    select(InterviewMessage)
                    .where(InterviewMessage.round_id == r.id)
                    .order_by(asc(InterviewMessage.created_at))
                )
            )
            .scalars()
            .all()
        )
        last_question = f"Tell me about your experience for the {sess.role_title} ({r.round_type.upper()} round)."
        for m in msgs:
            if m.sender == "interviewer":
                last_question = m.content
                cursor_sec += 18
            elif m.sender == "candidate":
                cursor_sec += max(20, int((m.duration_ms or 28000) / 1000))
                lab_item = build_answer_improvement_item(
                    question=last_question,
                    original_answer=m.content,
                    round_type=r.round_type,
                    round_number=r.round_number,
                    timestamp_sec=cursor_sec,
                    evaluator_mode=persona["id"],
                    wpm=m.speaking_wpm,
                )
                items.append(lab_item)
                replay_annotations.extend(lab_item["annotations"])

    events = (
        await db.execute(
            select(ProctoringEvent)
            .where(ProctoringEvent.session_id == sess.id)
            .order_by(asc(ProctoringEvent.occurred_at))
        )
    ).scalars().all()
    for idx, ev in enumerate(events):
        ts_sec = (idx + 1) * 75
        replay_annotations.append({
            "timestamp": f"{ts_sec // 60:02d}:{ts_sec % 60:02d}",
            "severity": "high",
            "note": f"Proctoring alert: {ev.event_type.replace('_', ' ')} detected.",
        })

    replay_annotations.sort(key=lambda a: a["timestamp"])
    avg_orig = round(sum(i["original_score"] for i in items) / len(items), 1) if items else 0
    avg_pot = round(sum(i["potential_score"] for i in items) / len(items), 1) if items else 0

    return {
        "session_id": sess.id,
        "role_title": sess.role_title,
        "session_interviewer_mode": sess.interviewer_mode,
        "evaluator_persona": persona,
        "available_personas": list(INTERVIEWER_PERSONAS.values()),
        "summary": {
            "answers_reviewed": len(items),
            "total_mistakes": sum(len(i["mistakes"]) for i in items),
            "avg_original_score": avg_orig,
            "avg_potential_score": avg_pot,
        },
        "replay_annotations": replay_annotations,
        "items": items,
    }


@router.post("/sessions/{session_id}/improvement-lab/retry")
async def retry_lab_answer(
    session_id: str,
    payload: LabRetryRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    sess = (
        await db.execute(
            select(InterviewSession).where(
                InterviewSession.id == session_id,
                InterviewSession.user_id == current_user.id,
            )
        )
    ).scalar_one_or_none()
    if not sess:
        raise HTTPException(status_code=404, detail="Interview session not found")

    persona = resolve_persona(payload.evaluator_mode)
    result = build_answer_improvement_item(
        question=payload.question,
        original_answer=payload.revised_answer,
        round_type=payload.round_type,
        round_number=1,
        timestamp_sec=0,
        evaluator_mode=persona["id"],
    )
    return {
        "score": result["original_score"],
        "mistakes": result["mistakes"],
        "evaluator_note": result["evaluator_note"],
        "improved_answer": result["improved_answer"],
    }
