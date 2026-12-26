from __future__ import annotations

from collections import defaultdict
from datetime import date, datetime, timedelta, timezone
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import asc, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user
from app.core.database import get_db
from app.models.arena import CodeSubmission
from app.models.gamification import (
    Badge,
    LearningModule,
    Notification,
    StreakLog,
    UserBadge,
)
from app.models.interview import (
    InterviewMessage,
    InterviewRound,
    InterviewSession,
    ProctoringEvent,
    SoftSkillMetric,
)
from app.models.resume import JobDescription, Resume
from app.models.user import User
from app.schemas.interview_live import (
    CandidateMessageRequest,
    CreateInterviewSessionRequest,
    LiveRoundOut,
    LiveSessionStateOut,
    ProctoringEventRequest,
)
from app.services.interview_engine import (
    analyze_utterance,
    evaluate_round_scores,
    generate_interviewer_reply,
    get_opening_question,
    pick_coding_prompt,
    resolve_persona,
)

router = APIRouter(prefix="/interviews", tags=["interviews-live"])

SEVERITY_PENALTY = {
    "info": 0,
    "warning": 5,
    "critical": 12,
}


async def _serialize_live_session(db: AsyncSession, sess: InterviewSession) -> LiveSessionStateOut:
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
    msgs_by_round: dict[str, list[dict[str, Any]]] = defaultdict(list)
    if round_ids:
        msgs = (
            await db.execute(
                select(InterviewMessage)
                .where(InterviewMessage.round_id.in_(round_ids))
                .order_by(asc(InterviewMessage.created_at))
            )
        ).scalars().all()
        for m in msgs:
            msgs_by_round[m.round_id].append(
                {
                    "id": m.id,
                    "round_id": m.round_id,
                    "sender": m.sender,
                    "content": m.content,
                    "speaking_wpm": m.speaking_wpm,
                    "filler_word_count": m.filler_word_count,
                    "filler_words": m.filler_words,
                    "created_at": m.created_at.isoformat(),
                }
            )

    events = (
        await db.execute(
            select(ProctoringEvent)
            .where(ProctoringEvent.session_id == sess.id)
            .order_by(asc(ProctoringEvent.occurred_at))
        )
    ).scalars().all()

    return LiveSessionStateOut(
        id=sess.id,
        role_title=sess.role_title,
        interviewer_mode=sess.interviewer_mode,
        persona=resolve_persona(sess.interviewer_mode),
        status=sess.status,
        current_round=sess.current_round,
        integrity_score=sess.integrity_score,
        started_at=sess.started_at,
        rounds=[
            LiveRoundOut(
                id=r.id,
                round_number=r.round_number,
                round_type=r.round_type,
                status=r.status,
                round_score=r.round_score,
                coding_prompt=r.coding_prompt,
                messages=msgs_by_round[r.id],
            )
            for r in rounds
        ],
        proctoring_events=[
            {
                "id": e.id,
                "event_type": e.event_type,
                "severity": e.severity,
                "metadata": e.event_metadata,
                "occurred_at": e.occurred_at.isoformat(),
            }
            for e in events
        ],
    )


async def _get_owned_session(db: AsyncSession, session_id: str, user_id: str) -> InterviewSession:
    sess = (
        await db.execute(
            select(InterviewSession).where(
                InterviewSession.id == session_id,
                InterviewSession.user_id == user_id,
            )
        )
    ).scalar_one_or_none()
    if not sess:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Interview session not found")
    return sess


@router.post("/sessions", response_model=LiveSessionStateOut, status_code=status.HTTP_201_CREATED)
async def create_session(
    payload: CreateInterviewSessionRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    now = datetime.now(timezone.utc)
    persona = resolve_persona(payload.interviewer_mode)
    sess = InterviewSession(
        user_id=current_user.id,
        resume_id=payload.resume_id or None,
        jd_id=payload.jd_id or None,
        role_title=payload.role_title.strip(),
        interviewer_mode=persona["id"],
        status="in_progress",
        current_round=1,
        integrity_score=100,
        started_at=now,
    )
    db.add(sess)
    await db.flush()

    coding_prompt = pick_coding_prompt(sess.role_title)

    r1 = InterviewRound(
        session_id=sess.id,
        round_number=1,
        round_type="technical",
        status="active",
        started_at=now,
        coding_prompt=coding_prompt,
    )
    r2 = InterviewRound(
        session_id=sess.id,
        round_number=2,
        round_type="hr",
        status="pending",
    )
    r3 = InterviewRound(
        session_id=sess.id,
        round_number=3,
        round_type="managerial",
        status="pending",
    )
    db.add_all([r1, r2, r3])
    await db.flush()

    opening = get_opening_question(
        "technical",
        sess.role_title,
        coding_title=coding_prompt.get("title", ""),
        interviewer_mode=sess.interviewer_mode,
    )
    db.add(
        InterviewMessage(
            round_id=r1.id,
            sender="interviewer",
            content=opening,
        )
    )
    await db.commit()
    await db.refresh(sess)
    return await _serialize_live_session(db, sess)


@router.get("/sessions/{session_id}", response_model=LiveSessionStateOut)
async def get_live_session(
    session_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    sess = await _get_owned_session(db, session_id, current_user.id)
    return await _serialize_live_session(db, sess)


@router.post("/sessions/{session_id}/message")
async def post_candidate_message(
    session_id: str,
    payload: CandidateMessageRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    sess = await _get_owned_session(db, session_id, current_user.id)
    active_round = (
        await db.execute(
            select(InterviewRound).where(
                InterviewRound.session_id == sess.id,
                InterviewRound.round_number == sess.current_round,
            )
        )
    ).scalar_one_or_none()
    if not active_round:
        raise HTTPException(status_code=400, detail="No active round found")

    speech_stats = analyze_utterance(payload.content, payload.duration_ms)
    cand_msg = InterviewMessage(
        round_id=active_round.id,
        sender="candidate",
        content=payload.content.strip(),
        speaking_wpm=speech_stats["speaking_wpm"],
        filler_word_count=speech_stats["filler_word_count"],
        filler_words=speech_stats["filler_words"],
        duration_ms=payload.duration_ms,
    )
    db.add(cand_msg)
    await db.flush()

    # Count candidate turns in this round
    cand_turns = list(
        (
            await db.execute(
                select(InterviewMessage).where(
                    InterviewMessage.round_id == active_round.id,
                    InterviewMessage.sender == "candidate",
                )
            )
        )
        .scalars()
        .all()
    )

    resume_snippet = ""
    if sess.resume_id:
        r = (await db.execute(select(Resume).where(Resume.id == sess.resume_id))).scalar_one_or_none()
        if r:
            resume_snippet = r.raw_text[:500]
    jd_snippet = ""
    if sess.jd_id:
        j = (await db.execute(select(JobDescription).where(JobDescription.id == sess.jd_id))).scalar_one_or_none()
        if j:
            jd_snippet = j.raw_text[:500]

    coding_title = (active_round.coding_prompt or {}).get("title", "")
    ai_turn = await generate_interviewer_reply(
        round_type=active_round.round_type,
        role_title=sess.role_title,
        candidate_text=payload.content,
        candidate_turn_index=len(cand_turns),
        coding_title=coding_title,
        resume_snippet=resume_snippet,
        jd_snippet=jd_snippet,
        interviewer_mode=sess.interviewer_mode,
    )

    bot_msg = InterviewMessage(
        round_id=active_round.id,
        sender="interviewer",
        content=ai_turn["reply"],
    )
    db.add(bot_msg)
    await db.commit()
    await db.refresh(cand_msg)
    await db.refresh(bot_msg)

    return {
        "candidate_message": {
            "id": cand_msg.id,
            "sender": cand_msg.sender,
            "content": cand_msg.content,
            "speaking_wpm": cand_msg.speaking_wpm,
            "filler_word_count": cand_msg.filler_word_count,
            "filler_words": cand_msg.filler_words,
            "created_at": cand_msg.created_at.isoformat(),
        },
        "interviewer_message": {
            "id": bot_msg.id,
            "sender": bot_msg.sender,
            "content": bot_msg.content,
            "created_at": bot_msg.created_at.isoformat(),
        },
        "suggest_advance": ai_turn["suggest_advance"],
    }


@router.post("/sessions/{session_id}/advance-round", response_model=LiveSessionStateOut)
async def advance_round(
    session_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    sess = await _get_owned_session(db, session_id, current_user.id)
    now = datetime.now(timezone.utc)

    current_round = (
        await db.execute(
            select(InterviewRound).where(
                InterviewRound.session_id == sess.id,
                InterviewRound.round_number == sess.current_round,
            )
        )
    ).scalar_one_or_none()
    if not current_round:
        raise HTTPException(status_code=400, detail="Current round missing")

    # Score current round
    cand_msgs = list(
        (
            await db.execute(
                select(InterviewMessage).where(
                    InterviewMessage.round_id == current_round.id,
                    InterviewMessage.sender == "candidate",
                )
            )
        )
        .scalars()
        .all()
    )
    has_pass = False
    if current_round.round_type == "technical":
        accepted = (
            await db.execute(
                select(CodeSubmission).where(
                    CodeSubmission.round_id == current_round.id,
                    CodeSubmission.status == "accepted",
                )
            )
        ).scalars().first()
        has_pass = accepted is not None

    eval_data = evaluate_round_scores(
        current_round.round_type,
        [{"content": m.content, "filler_word_count": m.filler_word_count} for m in cand_msgs],
        has_passing_code=has_pass,
    )
    current_round.status = "completed"
    current_round.ended_at = now
    current_round.round_score = eval_data["round_score"]
    current_round.subscores = eval_data["subscores"]
    current_round.feedback_summary = eval_data["feedback_summary"]
    current_round.strengths = eval_data["strengths"]
    current_round.improvements = eval_data["improvements"]
    if current_round.started_at:
        current_round.duration_sec = int(max(10, (now - current_round.started_at.replace(tzinfo=timezone.utc)).total_seconds()))

    if sess.current_round < 3:
        sess.current_round += 1
        next_round = (
            await db.execute(
                select(InterviewRound).where(
                    InterviewRound.session_id == sess.id,
                    InterviewRound.round_number == sess.current_round,
                )
            )
        ).scalar_one_or_none()
        if next_round:
            next_round.status = "active"
            next_round.started_at = now
            coding_title = (next_round.coding_prompt or {}).get("title", "")
            db.add(
                InterviewMessage(
                    round_id=next_round.id,
                    sender="interviewer",
                    content=get_opening_question(
                        next_round.round_type,
                        sess.role_title,
                        coding_title,
                        interviewer_mode=sess.interviewer_mode,
                    ),
                )
            )

    await db.commit()
    await db.refresh(sess)
    return await _serialize_live_session(db, sess)


@router.post("/sessions/{session_id}/proctoring")
async def log_proctoring_event(
    session_id: str,
    payload: ProctoringEventRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    sess = await _get_owned_session(db, session_id, current_user.id)
    active_round = (
        await db.execute(
            select(InterviewRound).where(
                InterviewRound.session_id == sess.id,
                InterviewRound.round_number == sess.current_round,
            )
        )
    ).scalar_one_or_none()

    ev = ProctoringEvent(
        session_id=sess.id,
        round_id=active_round.id if active_round else None,
        event_type=payload.event_type,
        severity=payload.severity,
        event_metadata=payload.metadata,
    )
    db.add(ev)

    penalty = SEVERITY_PENALTY.get(payload.severity, 5)
    sess.integrity_score = max(0, sess.integrity_score - penalty)
    await db.commit()
    await db.refresh(ev)

    return {
        "id": ev.id,
        "event_type": ev.event_type,
        "severity": ev.severity,
        "integrity_score": sess.integrity_score,
        "warning_message": (
            f"Proctoring alert: {ev.event_type.replace('_', ' ')} detected. "
            f"Integrity score updated to {sess.integrity_score}%."
        ),
    }


@router.post("/sessions/{session_id}/complete")
async def complete_session(
    session_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    sess = await _get_owned_session(db, session_id, current_user.id)
    now = datetime.now(timezone.utc)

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

    tech_scores, comm_scores, clarity_scores, conf_scores = [], [], [], []
    for r in rounds:
        if r.status != "completed" or r.round_score is None:
            cand_msgs = list(
                (
                    await db.execute(
                        select(InterviewMessage).where(
                            InterviewMessage.round_id == r.id,
                            InterviewMessage.sender == "candidate",
                        )
                    )
                )
                .scalars()
                .all()
            )
            has_pass = False
            if r.round_type == "technical":
                accepted = (
                    await db.execute(
                        select(CodeSubmission).where(
                            CodeSubmission.round_id == r.id,
                            CodeSubmission.status == "accepted",
                        )
                    )
                ).scalars().first()
                has_pass = accepted is not None
            ev = evaluate_round_scores(
                r.round_type,
                [{"content": m.content, "filler_word_count": m.filler_word_count} for m in cand_msgs],
                has_passing_code=has_pass,
            )
            r.status = "completed"
            r.ended_at = now
            r.round_score = ev["round_score"]
            r.subscores = ev["subscores"]
            r.feedback_summary = ev["feedback_summary"]
            r.strengths = ev["strengths"]
            r.improvements = ev["improvements"]

        sub = r.subscores or {}
        tech_scores.append(float(sub.get("technical", r.round_score or 70)))
        comm_scores.append(float(sub.get("communication", r.round_score or 70)))
        clarity_scores.append(float(sub.get("clarity", r.round_score or 70)))
        conf_scores.append(float(sub.get("confidence", r.round_score or 70)))

    sess.technical_score = round(sum(tech_scores) / max(1, len(tech_scores)), 1)
    sess.communication_score = round(sum(comm_scores) / max(1, len(comm_scores)), 1)
    sess.clarity_score = round(sum(clarity_scores) / max(1, len(clarity_scores)), 1)
    sess.confidence_score = round(sum(conf_scores) / max(1, len(conf_scores)), 1)
    sess.overall_score = round(
        (sess.technical_score + sess.communication_score + sess.clarity_score + sess.confidence_score) / 4.0,
        1,
    )
    sess.status = "completed"
    sess.ended_at = now

    # Ensure soft-skill summary exists even if webcam wasn't logged
    round_ids = [r.id for r in rounds]
    sm_rows = list(
        (
            await db.execute(select(SoftSkillMetric).where(SoftSkillMetric.round_id.in_(round_ids)))
        )
        .scalars()
        .all()
    )
    if sm_rows:
        eye_avg = round(sum(m.eye_contact_pct for m in sm_rows) / len(sm_rows), 1)
        pos_avg = round(sum(m.posture_score for m in sm_rows) / len(sm_rows), 1)
        ges_avg = round(sum(m.gesture_score for m in sm_rows) / len(sm_rows), 1)
        sess.soft_skill_summary = {
            "eye_contact_avg": eye_avg,
            "posture_avg": pos_avg,
            "gesture_avg": ges_avg,
            "summary": f"Averaged {eye_avg}% eye contact, {pos_avg}% posture alignment, and {ges_avg}% hand gestures across {len(sm_rows)} sampled windows.",
        }
    elif not sess.soft_skill_summary:
        sess.soft_skill_summary = {
            "eye_contact_avg": 76.0,
            "posture_avg": 80.0,
            "gesture_avg": 72.0,
            "summary": "Baseline non-verbal estimate recorded. Keep your webcam active throughout the interview for live window tracking.",
        }

    # Update XP + daily streak + badge + adaptive module + notification
    today = date.today()
    xp_gain = 80
    current_user.xp_points += xp_gain
    if current_user.last_practice_date != today:
        if current_user.last_practice_date == today - timedelta(days=1):
            current_user.current_streak += 1
        else:
            current_user.current_streak = 1
        current_user.longest_streak = max(current_user.longest_streak, current_user.current_streak)
        current_user.last_practice_date = today

    existing_log = (
        await db.execute(
            select(StreakLog).where(
                StreakLog.user_id == current_user.id,
                StreakLog.activity_date == today,
                StreakLog.activity_type == "interview",
            )
        )
    ).scalar_one_or_none()
    if not existing_log:
        db.add(
            StreakLog(
                user_id=current_user.id,
                activity_date=today,
                activity_type="interview",
                xp_earned=xp_gain,
            )
        )

    # Award 'first_interview' & 'proctor_clean' badges if not earned
    for code, cond in (
        ("first_interview", True),
        ("proctor_clean", sess.integrity_score == 100),
        ("tech_ace", (sess.technical_score or 0) >= 85),
    ):
        if not cond:
            continue
        badge = (await db.execute(select(Badge).where(Badge.code == code))).scalar_one_or_none()
        if badge:
            has_b = (
                await db.execute(
                    select(UserBadge).where(
                        UserBadge.user_id == current_user.id,
                        UserBadge.badge_id == badge.id,
                    )
                )
            ).scalar_one_or_none()
            if not has_b:
                db.add(UserBadge(user_id=current_user.id, badge_id=badge.id))

    # Auto-generate adaptive module targeting lowest axis
    lowest_axis = min(
        [
            ("Technical", sess.technical_score),
            ("Communication", sess.communication_score),
            ("Clarity", sess.clarity_score),
            ("Confidence", sess.confidence_score),
        ],
        key=lambda x: x[1],
    )[0]
    db.add(
        LearningModule(
            user_id=current_user.id,
            source_session_id=sess.id,
            weak_area_tag=lowest_axis,
            title=f"Boost {lowest_axis}: {sess.role_title} Drill",
            description=f"Auto-generated from your {sess.role_title} mock interview to raise your {lowest_axis.lower()} score above 85.",
            module_type="speaking_drill" if lowest_axis != "Technical" else "coding_drill",
            estimated_min=8,
            xp_reward=40,
            content_payload={"focus": lowest_axis.lower()},
        )
    )

    db.add(
        Notification(
            user_id=current_user.id,
            title=f"Scorecard Ready: {sess.overall_score}/100",
            body=f"Your {sess.role_title} 3-round mock interview earned +{xp_gain} XP. Review your full scorecard and download the PDF!",
            category="report",
            action_url=f"/reports/{sess.id}",
        )
    )

    await db.commit()
    return {
        "session_id": sess.id,
        "overall_score": sess.overall_score,
        "xp_earned": xp_gain,
        "report_url": f"/reports/{sess.id}",
    }
