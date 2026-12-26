from __future__ import annotations

from collections import defaultdict
from datetime import date, timedelta

from fastapi import APIRouter, Depends
from sqlalchemy import desc, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user
from app.core.database import get_db
from app.models.gamification import (
    Badge,
    LearningModule,
    StreakLog,
    UserBadge,
    UserModuleProgress,
)
from app.models.interview import InterviewRound, InterviewSession
from app.models.user import User
from app.schemas.dashboard import (
    AdaptiveModulePreview,
    BadgeItem,
    DashboardSummaryResponse,
    RecentSessionItem,
    RoundBreakdownPoint,
    ScoreTrendPoint,
    StreakDayItem,
    WeakAreaItem,
)

router = APIRouter(prefix="/dashboard", tags=["dashboard"])

WEAK_AREA_RECOMMENDATIONS: dict[str, str] = {
    "Technical": "Practice timed DSA + system design prompts in Round 1 drills and review core time-complexity trade-offs.",
    "Communication": "Use the STAR framework (Situation, Task, Action, Result) to keep answers structured under 90 seconds.",
    "Clarity": "Reduce filler words ('um', 'like', 'basically') using Arena Hub's filler-word elimination sprint.",
    "Confidence": "Maintain steady eye contact with the camera lens and open with a clear headline summary before details.",
}

ROUND_LABELS: dict[str, str] = {
    "technical": "Tech Round",
    "hr": "HR Round",
    "managerial": "Managerial",
}


def _compute_level(xp: int) -> tuple[int, int]:
    level = max(1, (xp // 250) + 1)
    next_level_xp = level * 250
    return level, next_level_xp


@router.get("/summary", response_model=DashboardSummaryResponse)
async def get_dashboard_summary(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    # Fetch completed/recent sessions
    sessions_res = await db.execute(
        select(InterviewSession)
        .where(InterviewSession.user_id == current_user.id)
        .order_by(desc(InterviewSession.created_at))
        .limit(20)
    )
    sessions = list(sessions_res.scalars().all())
    completed_sessions = [s for s in sessions if s.status == "completed" and s.overall_score is not None]
    completed_chrono = list(reversed(completed_sessions))

    total_sessions = len(completed_sessions)
    if total_sessions > 0:
        avg_score = round(sum(s.overall_score or 0 for s in completed_sessions) / total_sessions, 1)
        avg_integrity = round(sum(s.integrity_score for s in completed_sessions) / total_sessions, 1)
        if total_sessions >= 2:
            score_delta = round((completed_chrono[-1].overall_score or 0) - (completed_chrono[0].overall_score or 0), 1)
        else:
            score_delta = 0.0
    else:
        avg_score = 0.0
        avg_integrity = 100.0
        score_delta = 0.0

    # Score trends
    score_trends = [
        ScoreTrendPoint(
            session_id=s.id,
            label=f"S{idx + 1}",
            date=s.created_at.strftime("%b %d"),
            role_title=s.role_title,
            overall=round(s.overall_score or 0, 1),
            technical=round(s.technical_score or 0, 1),
            communication=round(s.communication_score or 0, 1),
            clarity=round(s.clarity_score or 0, 1),
            confidence=round(s.confidence_score or 0, 1),
        )
        for idx, s in enumerate(completed_chrono[-10:])
    ]

    # Round breakdown across all rounds owned by user
    round_breakdown: list[RoundBreakdownPoint] = []
    if sessions:
        session_ids = [s.id for s in sessions]
        rounds_res = await db.execute(
            select(InterviewRound).where(
                InterviewRound.session_id.in_(session_ids),
                InterviewRound.round_score.is_not(None),
            )
        )
        round_scores: dict[str, list[float]] = defaultdict(list)
        for r in rounds_res.scalars().all():
            round_scores[r.round_type].append(float(r.round_score or 0))
        for rt in ("technical", "hr", "managerial"):
            vals = round_scores.get(rt, [])
            round_breakdown.append(
                RoundBreakdownPoint(
                    round_type=rt,
                    label=ROUND_LABELS[rt],
                    average_score=round(sum(vals) / len(vals), 1) if vals else 0.0,
                    sessions_count=len(vals),
                )
            )
    else:
        for rt in ("technical", "hr", "managerial"):
            round_breakdown.append(
                RoundBreakdownPoint(round_type=rt, label=ROUND_LABELS[rt], average_score=0.0, sessions_count=0)
            )

    # Adaptive learning modules (user-specific + global starter modules)
    modules_res = await db.execute(
        select(LearningModule)
        .where(
            or_(
                LearningModule.user_id == current_user.id,
                LearningModule.user_id.is_(None),
            )
        )
        .order_by(desc(LearningModule.created_at))
    )
    all_modules = list(modules_res.scalars().all())

    progress_res = await db.execute(
        select(UserModuleProgress).where(UserModuleProgress.user_id == current_user.id)
    )
    progress_map = {p.module_id: p for p in progress_res.scalars().all()}

    adaptive_modules: list[AdaptiveModulePreview] = []
    modules_completed = 0
    tag_to_module_id: dict[str, str] = {}
    for m in all_modules:
        prog = progress_map.get(m.id)
        status = prog.status if prog else "not_started"
        if status == "completed":
            modules_completed += 1
        tag_to_module_id.setdefault(m.weak_area_tag.lower(), m.id)
        adaptive_modules.append(
            AdaptiveModulePreview(
                id=m.id,
                title=m.title,
                weak_area_tag=m.weak_area_tag,
                module_type=m.module_type,
                estimated_min=m.estimated_min,
                xp_reward=m.xp_reward,
                status=status,
                description=m.description,
            )
        )

    # Weak areas derived from completed sessions
    weak_areas: list[WeakAreaItem] = []
    if completed_sessions:
        axis_avgs = {
            "Technical": sum(s.technical_score or 0 for s in completed_sessions) / total_sessions,
            "Communication": sum(s.communication_score or 0 for s in completed_sessions) / total_sessions,
            "Clarity": sum(s.clarity_score or 0 for s in completed_sessions) / total_sessions,
            "Confidence": sum(s.confidence_score or 0 for s in completed_sessions) / total_sessions,
        }
        for area, score in sorted(axis_avgs.items(), key=lambda kv: kv[1]):
            rounded = round(score, 1)
            gap = round(max(0.0, 90.0 - rounded), 1)
            weak_areas.append(
                WeakAreaItem(
                    area=area,
                    score=rounded,
                    gap=gap,
                    recommendation=WEAK_AREA_RECOMMENDATIONS[area],
                    module_id=tag_to_module_id.get(area.lower()),
                )
            )
    else:
        for area in ("Technical", "Communication", "Clarity", "Confidence"):
            weak_areas.append(
                WeakAreaItem(
                    area=area,
                    score=0.0,
                    gap=0.0,
                    recommendation=f"Complete your first mock interview to unlock your {area.lower()} score and targeted tips.",
                    module_id=tag_to_module_id.get(area.lower()),
                )
            )

    # Badges
    badges_res = await db.execute(select(Badge).order_by(Badge.category, Badge.code))
    all_badges = list(badges_res.scalars().all())
    user_badges_res = await db.execute(
        select(UserBadge).where(UserBadge.user_id == current_user.id)
    )
    earned_map = {ub.badge_id: ub for ub in user_badges_res.scalars().all()}

    badge_items = [
        BadgeItem(
            id=b.id,
            code=b.code,
            name=b.name,
            description=b.description,
            category=b.category,
            icon=b.icon,
            earned=b.id in earned_map,
            earned_at=earned_map[b.id].earned_at if b.id in earned_map else None,
        )
        for b in all_badges
    ]

    # Streak calendar (last 14 days)
    today = date.today()
    start_day = today - timedelta(days=13)
    streak_res = await db.execute(
        select(StreakLog).where(
            StreakLog.user_id == current_user.id,
            StreakLog.activity_date >= start_day,
        )
    )
    day_logs: dict[date, list[StreakLog]] = defaultdict(list)
    for log in streak_res.scalars().all():
        day_logs[log.activity_date].append(log)

    streak_calendar = [
        StreakDayItem(
            date=start_day + timedelta(days=i),
            active=(start_day + timedelta(days=i)) in day_logs,
            xp_earned=sum(l.xp_earned for l in day_logs.get(start_day + timedelta(days=i), [])),
            activities=[l.activity_type for l in day_logs.get(start_day + timedelta(days=i), [])],
        )
        for i in range(14)
    ]

    recent_sessions = [
        RecentSessionItem(
            id=s.id,
            role_title=s.role_title,
            status=s.status,
            overall_score=s.overall_score,
            technical_score=s.technical_score,
            communication_score=s.communication_score,
            clarity_score=s.clarity_score,
            confidence_score=s.confidence_score,
            integrity_score=s.integrity_score,
            created_at=s.created_at,
        )
        for s in sessions[:6]
    ]

    level, next_level_xp = _compute_level(current_user.xp_points)

    return DashboardSummaryResponse(
        total_sessions=total_sessions,
        average_score=avg_score,
        score_delta=score_delta,
        average_integrity=avg_integrity,
        xp_points=current_user.xp_points,
        level=level,
        next_level_xp=next_level_xp,
        current_streak=current_user.current_streak,
        longest_streak=current_user.longest_streak,
        modules_completed=modules_completed,
        modules_total=len(all_modules),
        badges_earned=len(earned_map),
        badges_total=len(all_badges),
        score_trends=score_trends,
        round_breakdown=round_breakdown,
        weak_areas=weak_areas,
        recent_sessions=recent_sessions,
        adaptive_modules=adaptive_modules[:6],
        badges=badge_items,
        streak_calendar=streak_calendar,
    )
