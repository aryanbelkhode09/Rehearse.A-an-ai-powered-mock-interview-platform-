from __future__ import annotations

from collections import defaultdict
from datetime import date, timedelta

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy import desc, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user
from app.core.database import get_db
from app.models.arena import ArenaAttempt, ArenaChallenge
from app.models.gamification import Badge, Notification, StreakLog, UserBadge
from app.models.user import User
from app.services.code_runner import execute_code_safely
from app.services.interview_engine import analyze_utterance

router = APIRouter(prefix="/arena", tags=["arena-hub"])


class ArenaAttemptRequest(BaseModel):
    language: str = "python"
    source_code: str | None = None
    transcript: str | None = None
    duration_sec: int = Field(default=30, ge=0, le=3600)


@router.get("/challenges")
async def list_challenges(
    category: str | None = Query(default=None),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    stmt = select(ArenaChallenge)
    if category and category != "all":
        stmt = stmt.where(ArenaChallenge.category == category)
    challenges = list((await db.execute(stmt)).scalars().all())

    attempts = (
        await db.execute(
            select(ArenaAttempt).where(ArenaAttempt.user_id == current_user.id)
        )
    ).scalars().all()
    best_by_cid: dict[str, int] = defaultdict(int)
    count_by_cid: dict[str, int] = defaultdict(int)
    for a in attempts:
        count_by_cid[a.challenge_id] += 1
        best_by_cid[a.challenge_id] = max(best_by_cid[a.challenge_id], a.score)

    return [
        {
            "id": c.id,
            "slug": c.slug,
            "title": c.title,
            "category": c.category,
            "difficulty": c.difficulty,
            "prompt_text": c.prompt_text,
            "starter_code": c.starter_code,
            "test_cases": c.test_cases or [],
            "time_limit_sec": c.time_limit_sec,
            "xp_reward": c.xp_reward,
            "attempts_count": count_by_cid[c.id],
            "best_score": best_by_cid[c.id] if count_by_cid[c.id] else None,
        }
        for c in challenges
    ]


@router.get("/challenges/{challenge_id}")
async def get_challenge(
    challenge_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    c = (
        await db.execute(select(ArenaChallenge).where(ArenaChallenge.id == challenge_id))
    ).scalar_one_or_none()
    if not c:
        raise HTTPException(status_code=404, detail="Challenge not found")

    attempts = (
        await db.execute(
            select(ArenaAttempt)
            .where(
                ArenaAttempt.challenge_id == c.id,
                ArenaAttempt.user_id == current_user.id,
            )
            .order_by(desc(ArenaAttempt.created_at))
            .limit(5)
        )
    ).scalars().all()

    return {
        "id": c.id,
        "slug": c.slug,
        "title": c.title,
        "category": c.category,
        "difficulty": c.difficulty,
        "prompt_text": c.prompt_text,
        "starter_code": c.starter_code,
        "test_cases": c.test_cases or [],
        "time_limit_sec": c.time_limit_sec,
        "xp_reward": c.xp_reward,
        "recent_attempts": [
            {
                "id": a.id,
                "score": a.score,
                "filler_count": a.filler_count,
                "duration_sec": a.duration_sec,
                "xp_earned": a.xp_earned,
                "feedback": a.feedback,
                "created_at": a.created_at.isoformat(),
            }
            for a in attempts
        ],
    }


@router.post("/challenges/{challenge_id}/attempt", status_code=201)
async def submit_attempt(
    challenge_id: str,
    payload: ArenaAttemptRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    c = (
        await db.execute(select(ArenaChallenge).where(ArenaChallenge.id == challenge_id))
    ).scalar_one_or_none()
    if not c:
        raise HTTPException(status_code=404, detail="Challenge not found")

    is_coding = c.category in {"timed_coding", "debugging"}
    filler_count = None
    if is_coding:
        if not payload.source_code or not payload.source_code.strip():
            raise HTTPException(status_code=400, detail="Please enter your code solution.")
        exec_res = await execute_code_safely(
            language=payload.language,
            source_code=payload.source_code,
            test_cases=c.test_cases,
        )
        ratio = exec_res["passed_tests"] / max(1, exec_res["total_tests"])
        score = int(round(ratio * 100))
        feedback = {
            "summary": (
                "All test checks passed — great speed and clean logic!"
                if exec_res["status"] == "accepted"
                else "Some checks didn't pass yet. Review the output below and retry."
            ),
            "stdout": exec_res["stdout"],
            "stderr": exec_res["stderr"],
            "passed_tests": exec_res["passed_tests"],
            "total_tests": exec_res["total_tests"],
            "engine": exec_res["engine"],
        }
    else:
        text = (payload.transcript or "").strip()
        if not text:
            raise HTTPException(status_code=400, detail="Please speak or type your response.")
        stats = analyze_utterance(text, payload.duration_sec * 1000 if payload.duration_sec else None)
        filler_count = stats["filler_word_count"]
        word_bonus = min(30, stats["word_count"] * 1.2)
        filler_penalty = filler_count * 12 if c.category == "filler_elimination" else filler_count * 6
        score = int(max(25, min(100, round(68 + word_bonus - filler_penalty))))
        feedback = {
            "summary": (
                f"Flawless delivery! {stats['word_count']} words with zero filler words detected."
                if filler_count == 0
                else f"Delivered {stats['word_count']} words with {filler_count} filler word(s). Swap fillers for a 1-second silent pause!"
            ),
            "word_count": stats["word_count"],
            "speaking_wpm": stats["speaking_wpm"],
            "filler_words": stats["filler_words"],
        }

    xp_earned = max(10, int(round(c.xp_reward * max(0.4, score / 100.0))))
    attempt = ArenaAttempt(
        user_id=current_user.id,
        challenge_id=c.id,
        score=score,
        transcript=payload.transcript,
        filler_count=filler_count,
        duration_sec=payload.duration_sec,
        xp_earned=xp_earned,
        feedback=feedback,
    )
    db.add(attempt)

    # Update XP + streak + arena_contender badge
    current_user.xp_points += xp_earned
    today = date.today()
    if current_user.last_practice_date != today:
        if current_user.last_practice_date == today - timedelta(days=1):
            current_user.current_streak += 1
        else:
            current_user.current_streak = 1
        current_user.longest_streak = max(current_user.longest_streak, current_user.current_streak)
        current_user.last_practice_date = today

    exists_log = (
        await db.execute(
            select(StreakLog).where(
                StreakLog.user_id == current_user.id,
                StreakLog.activity_date == today,
                StreakLog.activity_type == "arena",
            )
        )
    ).scalar_one_or_none()
    if not exists_log:
        db.add(
            StreakLog(
                user_id=current_user.id,
                activity_date=today,
                activity_type="arena",
                xp_earned=xp_earned,
            )
        )

    await db.flush()
    total_attempts = len(
        (
            await db.execute(select(ArenaAttempt.id).where(ArenaAttempt.user_id == current_user.id))
        )
        .scalars()
        .all()
    )
    if total_attempts >= 3:
        badge = (await db.execute(select(Badge).where(Badge.code == "arena_contender"))).scalar_one_or_none()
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
                db.add(
                    Notification(
                        user_id=current_user.id,
                        title="Badge Unlocked: Arena Contender!",
                        body="You completed 3 challenges inside the Arena Hub.",
                        category="badge",
                        action_url="/arena",
                    )
                )

    await db.commit()
    await db.refresh(attempt)
    return {
        "id": attempt.id,
        "score": attempt.score,
        "filler_count": attempt.filler_count,
        "duration_sec": attempt.duration_sec,
        "xp_earned": attempt.xp_earned,
        "feedback": attempt.feedback,
        "total_xp": current_user.xp_points,
    }
