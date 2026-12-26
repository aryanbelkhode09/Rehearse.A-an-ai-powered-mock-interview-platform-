from __future__ import annotations

import re
from collections import defaultdict

from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy import asc, delete, desc, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user
from app.core.database import get_db
from app.models.interview import (
    InterviewMessage,
    InterviewRound,
    InterviewSession,
    ProctoringEvent,
    SoftSkillMetric,
)
from app.models.user import User
from app.schemas.interview_report import (
    InterviewMessageOut,
    InterviewReportOut,
    InterviewRoundReportOut,
    InterviewSessionListItem,
    ProctoringEventOut,
    SoftSkillMetricOut,
    SoftSkillWindowIn,
)
from app.services.pdf_generator import generate_scorecard_pdf

router = APIRouter(prefix="/interviews", tags=["interviews"])


def _safe_filename(name: str) -> str:
    return re.sub(r"[^A-Za-z0-9._-]+", "_", name).strip("_") or "scorecard"


def _build_actionable_tips(session: InterviewSession) -> list[str]:
    tips: list[str] = []
    axes = [
        ("Technical Knowledge", float(session.technical_score or 0)),
        ("Communication", float(session.communication_score or 0)),
        ("Clarity", float(session.clarity_score or 0)),
        ("Confidence", float(session.confidence_score or 0)),
    ]
    axes.sort(key=lambda x: x[1])
    lowest_axis, lowest_val = axes[0]
    tips.append(
        f"Top Priority — {lowest_axis} ({lowest_val:.1f}/100): dedicate 15 minutes daily to targeted drills before your next full mock."
    )
    soft = session.soft_skill_summary or {}
    if float(soft.get("eye_contact_avg", 80)) < 75:
        tips.append("Place your webcam at eye level and glance directly at the lens while delivering key answer headlines.")
    if float(soft.get("posture_avg", 80)) < 78:
        tips.append("Keep shoulders relaxed and squared to the screen to project calm executive presence.")
    if float(soft.get("gesture_avg", 75)) < 70:
        tips.append("Use natural, open hand gestures above chest height when enumerating key points.")
    if session.integrity_score < 100:
        tips.append("Close extra browser tabs and stay in fullscreen mode throughout the session to hit a 100% integrity score.")
    if len(tips) < 3:
        tips.append("Quantify project outcomes (latency %, users served, accuracy gains) during both HR and Managerial answers.")
    return tips


@router.get("/sessions", response_model=list[InterviewSessionListItem])
async def list_sessions(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(InterviewSession)
        .where(InterviewSession.user_id == current_user.id)
        .order_by(desc(InterviewSession.created_at))
        .limit(30)
    )
    return [InterviewSessionListItem.model_validate(s) for s in result.scalars().all()]


@router.get("/sessions/{session_id}/report", response_model=InterviewReportOut)
async def get_session_report(
    session_id: str,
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
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Interview session not found")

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
    round_ids = [r.id for r in rounds]

    messages_by_round: dict[str, list[InterviewMessageOut]] = defaultdict(list)
    soft_timeline: list[SoftSkillMetricOut] = []
    if round_ids:
        msgs = (
            await db.execute(
                select(InterviewMessage)
                .where(InterviewMessage.round_id.in_(round_ids))
                .order_by(asc(InterviewMessage.created_at))
            )
        ).scalars().all()
        for m in msgs:
            messages_by_round[m.round_id].append(InterviewMessageOut.model_validate(m))

        metrics = (
            await db.execute(
                select(SoftSkillMetric)
                .where(SoftSkillMetric.round_id.in_(round_ids))
                .order_by(asc(SoftSkillMetric.window_start_sec))
            )
        ).scalars().all()
        soft_timeline = [SoftSkillMetricOut.model_validate(sm) for sm in metrics]

    events = (
        await db.execute(
            select(ProctoringEvent)
            .where(ProctoringEvent.session_id == sess.id)
            .order_by(asc(ProctoringEvent.occurred_at))
        )
    ).scalars().all()

    return InterviewReportOut(
        id=sess.id,
        role_title=sess.role_title,
        status=sess.status,
        overall_score=sess.overall_score,
        technical_score=sess.technical_score,
        communication_score=sess.communication_score,
        clarity_score=sess.clarity_score,
        confidence_score=sess.confidence_score,
        integrity_score=sess.integrity_score,
        soft_skill_summary=sess.soft_skill_summary,
        created_at=sess.created_at,
        ended_at=sess.ended_at,
        rounds=[
            InterviewRoundReportOut(
                id=r.id,
                round_number=r.round_number,
                round_type=r.round_type,
                status=r.status,
                round_score=r.round_score,
                subscores=r.subscores,
                feedback_summary=r.feedback_summary,
                strengths=r.strengths or [],
                improvements=r.improvements or [],
                duration_sec=r.duration_sec,
                messages=messages_by_round[r.id],
            )
            for r in rounds
        ],
        soft_skill_timeline=soft_timeline,
        proctoring_events=[ProctoringEventOut.model_validate(e) for e in events],
        actionable_tips=_build_actionable_tips(sess),
    )


@router.post("/sessions/{session_id}/soft-skills", response_model=SoftSkillMetricOut, status_code=201)
async def record_soft_skill_window(
    session_id: str,
    payload: SoftSkillWindowIn,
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
        raise HTTPException(status_code=404, detail="Session not found")

    target_round_id = payload.round_id
    if not target_round_id:
        first_round = (
            await db.execute(
                select(InterviewRound)
                .where(InterviewRound.session_id == sess.id)
                .order_by(asc(InterviewRound.round_number))
            )
        ).scalars().first()
        if not first_round:
            raise HTTPException(status_code=400, detail="Session has no rounds")
        target_round_id = first_round.id

    metric = SoftSkillMetric(
        round_id=target_round_id,
        window_start_sec=payload.window_start_sec,
        window_end_sec=payload.window_end_sec,
        eye_contact_pct=payload.eye_contact_pct,
        posture_score=payload.posture_score,
        gesture_score=payload.gesture_score,
        face_detected_pct=payload.face_detected_pct,
        head_pose_avg=payload.head_pose_avg,
    )
    db.add(metric)
    await db.flush()

    # Recompute rolling average summary on session
    round_ids = list(
        (
            await db.execute(
                select(InterviewRound.id).where(InterviewRound.session_id == sess.id)
            )
        )
        .scalars()
        .all()
    )
    all_metrics = list(
        (
            await db.execute(
                select(SoftSkillMetric).where(SoftSkillMetric.round_id.in_(round_ids))
            )
        )
        .scalars()
        .all()
    )
    if all_metrics:
        eye_avg = round(sum(m.eye_contact_pct for m in all_metrics) / len(all_metrics), 1)
        pos_avg = round(sum(m.posture_score for m in all_metrics) / len(all_metrics), 1)
        ges_avg = round(sum(m.gesture_score for m in all_metrics) / len(all_metrics), 1)
        sess.soft_skill_summary = {
            "eye_contact_avg": eye_avg,
            "posture_avg": pos_avg,
            "gesture_avg": ges_avg,
            "windows_analyzed": len(all_metrics),
            "summary": (
                f"Eye contact averaged {eye_avg}%, posture {pos_avg}%, and hand gestures {ges_avg}%. "
                + (
                    "Strong non-verbal presence!"
                    if min(eye_avg, pos_avg, ges_avg) >= 75
                    else "Focus on keeping the camera at eye level and shoulders relaxed."
                )
            ),
        }

    await db.commit()
    await db.refresh(metric)
    return SoftSkillMetricOut.model_validate(metric)


@router.get("/sessions/{session_id}/report/pdf")
async def download_scorecard_pdf(
    session_id: str,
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
        raise HTTPException(status_code=404, detail="Session not found")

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
    round_ids = [r.id for r in rounds]

    messages_by_round: dict[str, list[dict]] = defaultdict(list)
    if round_ids:
        msgs = (
            await db.execute(
                select(InterviewMessage)
                .where(InterviewMessage.round_id.in_(round_ids))
                .order_by(asc(InterviewMessage.created_at))
            )
        ).scalars().all()
        for m in msgs:
            messages_by_round[m.round_id].append(
                {
                    "sender": m.sender,
                    "content": m.content,
                    "speaking_wpm": m.speaking_wpm,
                    "filler_word_count": m.filler_word_count,
                }
            )

    events = (
        await db.execute(
            select(ProctoringEvent)
            .where(ProctoringEvent.session_id == sess.id)
            .order_by(asc(ProctoringEvent.occurred_at))
        )
    ).scalars().all()

    pdf_bytes = generate_scorecard_pdf(
        candidate_name=current_user.full_name,
        candidate_email=current_user.email,
        session_data={
            "role_title": sess.role_title,
            "overall_score": sess.overall_score,
            "technical_score": sess.technical_score,
            "communication_score": sess.communication_score,
            "clarity_score": sess.clarity_score,
            "confidence_score": sess.confidence_score,
            "integrity_score": sess.integrity_score,
            "soft_skill_summary": sess.soft_skill_summary,
            "created_at": sess.created_at.isoformat(),
        },
        rounds=[
            {
                "id": r.id,
                "round_number": r.round_number,
                "round_type": r.round_type,
                "round_score": r.round_score,
                "feedback_summary": r.feedback_summary,
                "strengths": r.strengths or [],
                "improvements": r.improvements or [],
            }
            for r in rounds
        ],
        messages_by_round=messages_by_round,
        proctoring_events=[
            {
                "event_type": e.event_type,
                "severity": e.severity,
                "occurred_at": e.occurred_at.isoformat(),
            }
            for e in events
        ],
    )
    fname = _safe_filename(f"RehearseA_Scorecard_{sess.role_title}") + ".pdf"
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{fname}"'},
    )


@router.delete("/sessions/{session_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_interview_session(
    session_id: str,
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
        raise HTTPException(status_code=404, detail="Session not found")

    round_ids = list(
        (
            await db.execute(
                select(InterviewRound.id).where(InterviewRound.session_id == sess.id)
            )
        )
        .scalars()
        .all()
    )
    if round_ids:
        await db.execute(delete(InterviewMessage).where(InterviewMessage.round_id.in_(round_ids)))
        await db.execute(delete(SoftSkillMetric).where(SoftSkillMetric.round_id.in_(round_ids)))
    await db.execute(delete(ProctoringEvent).where(ProctoringEvent.session_id == sess.id))
    await db.execute(delete(InterviewRound).where(InterviewRound.session_id == sess.id))
    await db.delete(sess)
    await db.commit()
