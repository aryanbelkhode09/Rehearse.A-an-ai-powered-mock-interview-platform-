from __future__ import annotations

from datetime import date, datetime, timedelta, timezone
from typing import Any

from urllib.parse import quote_plus

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import desc, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user
from app.core.database import get_db
from app.models.gamification import (
    Badge,
    LearningModule,
    Notification,
    StreakLog,
    UserBadge,
    UserModuleProgress,
)
from app.models.interview import InterviewSession
from app.models.user import User
from app.services.llm.client import llm_client

router = APIRouter(prefix="/modules", tags=["adaptive-modules"])

MODULE_PLAYBOOKS: dict[str, dict[str, Any]] = {
    "Clarity": {
        "title": "60-Second Crisp Answer Blueprint",
        "description": "Practice replacing filler words ('um', 'like', 'basically') with clean pauses and headline-first takeaways.",
        "module_type": "speaking_drill",
        "steps": [
            "Open every answer with a 1-sentence headline summary before adding details.",
            "Record a 45-second explanation of your best project — silently pause for 1 second whenever you feel an 'um' coming.",
            "Trim tangential backstory and finish with one quantified outcome (%, users, latency).",
        ],
    },
    "Communication": {
        "title": "High-Impact STAR Storytelling Drill",
        "description": "Structure HR and Managerial stories so interviewers grasp your ownership and measurable impact immediately.",
        "module_type": "concept_card",
        "steps": [
            "Situation (10s): State the team context and problem briefly.",
            "Task (10s): Clarify what YOU personally owned.",
            "Action (30s): Name 2 concrete technical or collaborative steps you took.",
            "Result (15s): Quantify what improved and mention one lesson learned.",
        ],
    },
    "Technical": {
        "title": "Narrate Complexity Before Coding",
        "description": "Build the habit of clarifying edge cases, brute force, and optimal Big-O trade-offs aloud in Round 2.",
        "module_type": "coding_drill",
        "steps": [
            "Restate input constraints and ask 2 clarifying questions (empty input, duplicates, scale).",
            "Outline the brute-force approach in 15 seconds, then jump to the optimal data structure.",
            "Dry-run your code on a small example and state final time/space complexity.",
        ],
    },
    "Confidence": {
        "title": "Strong Openings & Camera Presence",
        "description": "Boost vocal projection, eye-level framing, and calm pacing during tough follow-up questions.",
        "module_type": "speaking_drill",
        "steps": [
            "Position your webcam at eye level and keep shoulders relaxed and squared.",
            "Slow your speaking pace by ~10% during the opening sentence of each answer.",
            "When asked a question you don't know, reason aloud calmly instead of freezing.",
        ],
    },
}


MODULE_YOUTUBE_VIDEOS: dict[str, list[dict[str, str]]] = {
    "Clarity": [
        {
            "video_id": "AXug0tXxbI0",
            "title": "How to Avoid Filler Words When You Speak",
            "channel": "Andrew Huberman",
            "reason": "Replaces 'um', 'uh', and 'like' with calm, deliberate pauses.",
            "url": "https://www.youtube.com/watch?v=AXug0tXxbI0",
            "embed_url": "https://www.youtube-nocookie.com/embed/AXug0tXxbI0?rel=0",
        },
        {
            "video_id": "Vbfg1N2Jirw",
            "title": "How to Get Rid of Filler Words",
            "channel": "Alexander Lyon Communication Coach",
            "reason": "Practical daily drills to slow pacing and sharpen clarity.",
            "url": "https://www.youtube.com/watch?v=Vbfg1N2Jirw",
            "embed_url": "https://www.youtube-nocookie.com/embed/Vbfg1N2Jirw?rel=0",
        },
        {
            "video_id": "5m-C5mwpmxU",
            "title": "The 3-2-1 Speaking Trick That Forces You To Stop Rambling!",
            "channel": "Vinh Giang",
            "reason": "Learn headline-first framing so answers stay crisp under pressure.",
            "url": "https://www.youtube.com/watch?v=5m-C5mwpmxU",
            "embed_url": "https://www.youtube-nocookie.com/embed/5m-C5mwpmxU?rel=0",
        },
    ],
    "Communication": [
        {
            "video_id": "gZ2354BH0a0",
            "title": "Don't Use STAR in Your Next Interview (Do This Instead)!",
            "channel": "Jeff Su",
            "reason": "Upgrade robotic STAR answers with the punchy CARL framework.",
            "url": "https://www.youtube.com/watch?v=gZ2354BH0a0",
            "embed_url": "https://www.youtube-nocookie.com/embed/gZ2354BH0a0?rel=0",
        },
        {
            "video_id": "ZSSID5mp93o",
            "title": "Answering Behavioral Interview Questions Using the STAR Method",
            "channel": "Self Made Millennial",
            "reason": "Build a versatile 5-story toolbox for HR & Managerial rounds.",
            "url": "https://www.youtube.com/watch?v=ZSSID5mp93o",
            "embed_url": "https://www.youtube-nocookie.com/embed/ZSSID5mp93o?rel=0",
        },
        {
            "video_id": "IV30jAw7dxA",
            "title": "How to Answer Behavioral Interview Questions Sample Answers",
            "channel": "Self Made Millennial",
            "reason": "Word-for-word frameworks for conflict, failure, and leadership.",
            "url": "https://www.youtube.com/watch?v=IV30jAw7dxA",
            "embed_url": "https://www.youtube-nocookie.com/embed/IV30jAw7dxA?rel=0",
        },
    ],
    "Technical": [
        {
            "video_id": "SVvr3ZjtjI8",
            "title": "How I Got Good at Coding Interviews",
            "channel": "NeetCode",
            "reason": "Master pattern-based problem solving instead of rote memorization.",
            "url": "https://www.youtube.com/watch?v=SVvr3ZjtjI8",
            "embed_url": "https://www.youtube-nocookie.com/embed/SVvr3ZjtjI8?rel=0",
        },
        {
            "video_id": "KLlXCFG5TnA",
            "title": "Two Sum - Leetcode 1 - HashMap - Python",
            "channel": "NeetCode",
            "reason": "Clear brute-force to optimal Big-O walkthrough for Round 2.",
            "url": "https://www.youtube.com/watch?v=KLlXCFG5TnA",
            "embed_url": "https://www.youtube-nocookie.com/embed/KLlXCFG5TnA?rel=0",
        },
        {
            "video_id": "lX4CrbXMsNQ",
            "title": "10+ Key Memory & Storage Systems: Crash Course System Design #5",
            "channel": "ByteByteGo",
            "reason": "Explain caching, indexing, and scaling trade-offs clearly aloud.",
            "url": "https://www.youtube.com/watch?v=lX4CrbXMsNQ",
            "embed_url": "https://www.youtube-nocookie.com/embed/lX4CrbXMsNQ?rel=0",
        },
    ],
    "Confidence": [
        {
            "video_id": "t3ILREyQRh4",
            "title": "Body Language Tips For YOUR Interview - CONFIDENT Body Language In Interview (6 TIPS)",
            "channel": "Professor Heather Austin",
            "reason": "Improve posture, eye contact, and calm hand gestures on camera.",
            "url": "https://www.youtube.com/watch?v=t3ILREyQRh4",
            "embed_url": "https://www.youtube-nocookie.com/embed/t3ILREyQRh4?rel=0",
        },
        {
            "video_id": "Go4GVvcS02Y",
            "title": "8 BODY LANGUAGE TECHNIQUES FOR INTERVIEWS! (Job Interview Technique Masterclass!)",
            "channel": "CareerVidz",
            "reason": "Slow your speaking pace and project steady vocal authority.",
            "url": "https://www.youtube.com/watch?v=Go4GVvcS02Y",
            "embed_url": "https://www.youtube-nocookie.com/embed/Go4GVvcS02Y?rel=0",
        },
        {
            "video_id": "jQfVn2zakKQ",
            "title": "How to be Confident in Interviews",
            "channel": "Linda Raynier",
            "reason": "Practical mindset shifts to handle tough follow-ups calmly.",
            "url": "https://www.youtube.com/watch?v=jQfVn2zakKQ",
            "embed_url": "https://www.youtube-nocookie.com/embed/jQfVn2zakKQ?rel=0",
        },
    ],
}


def _resolve_youtube_videos(weak_area: str, payload: dict[str, Any] | None = None) -> list[dict[str, str]]:
    custom = (payload or {}).get("youtube_videos")
    # Upgrade legacy saved search-only entries to verified playable videos automatically
    if isinstance(custom, list) and custom and any(isinstance(v, dict) and v.get("video_id") for v in custom):
        return custom
    return MODULE_YOUTUBE_VIDEOS.get(weak_area, MODULE_YOUTUBE_VIDEOS["Clarity"])


def _build_youtube_search_video(topic: str, weak_area: str) -> dict[str, str]:
    clean = topic.strip()[:100]
    return {
        "title": clean,
        "channel": "YouTube Search",
        "reason": f"Targeted video lesson for your {weak_area} focus area.",
        "url": f"https://www.youtube.com/results?search_query={quote_plus(clean)}",
    }


class CompleteModuleRequest(BaseModel):
    score: int = 100


@router.get("")
async def list_modules(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    modules = list(
        (
            await db.execute(
                select(LearningModule)
                .where(
                    or_(
                        LearningModule.user_id == current_user.id,
                        LearningModule.user_id.is_(None),
                    )
                )
                .order_by(desc(LearningModule.created_at))
            )
        )
        .scalars()
        .all()
    )
    prog_rows = (
        await db.execute(
            select(UserModuleProgress).where(UserModuleProgress.user_id == current_user.id)
        )
    ).scalars().all()
    prog_map = {p.module_id: p for p in prog_rows}

    result = []
    for m in modules:
        p = prog_map.get(m.id)
        playbook = MODULE_PLAYBOOKS.get(m.weak_area_tag, MODULE_PLAYBOOKS["Clarity"])
        steps = (m.content_payload or {}).get("steps") or playbook["steps"]
        youtube_videos = _resolve_youtube_videos(m.weak_area_tag, m.content_payload)
        result.append(
            {
                "id": m.id,
                "title": m.title,
                "description": m.description,
                "weak_area_tag": m.weak_area_tag,
                "module_type": m.module_type,
                "estimated_min": m.estimated_min,
                "xp_reward": m.xp_reward,
                "is_personalized": m.user_id is not None,
                "steps": steps,
                "youtube_videos": youtube_videos,
                "status": p.status if p else "not_started",
                "score": p.score if p else None,
                "completed_at": p.completed_at.isoformat() if p and p.completed_at else None,
            }
        )
    return result


@router.post("/generate", status_code=201)
async def generate_adaptive_module(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    latest = (
        await db.execute(
            select(InterviewSession)
            .where(
                InterviewSession.user_id == current_user.id,
                InterviewSession.status == "completed",
            )
            .order_by(desc(InterviewSession.created_at))
        )
    ).scalars().first()

    if latest:
        axes = [
            ("Technical", float(latest.technical_score or 70)),
            ("Communication", float(latest.communication_score or 70)),
            ("Clarity", float(latest.clarity_score or 70)),
            ("Confidence", float(latest.confidence_score or 70)),
        ]
        weak_area, weak_score = min(axes, key=lambda kv: kv[1])
        source_session_id = latest.id
    else:
        weak_area, weak_score = "Clarity", 0.0
        source_session_id = None

    playbook = MODULE_PLAYBOOKS[weak_area]
    fallback = {
        "title": f"{playbook['title']} ({current_user.target_role or 'Placement'})",
        "description": (
            f"Targeted for your weakest axis ({weak_area}: {weak_score:.1f}/100). "
            + playbook["description"]
            if latest
            else playbook["description"]
        ),
        "steps": playbook["steps"],
    }

    ai_data = fallback
    if llm_client.has_live_provider:
        prompt = f"""Create one concise placement-prep micro-learning module for a student targeting {current_user.target_role or 'Software Engineer'}.
Weak area: {weak_area} (recent score: {weak_score}/100).
Return ONLY JSON: {{"title": string, "description": string, "steps": [3 short actionable step strings], "youtube_search_topic": string}}
"""
        ai_data = await llm_client.generate_json(prompt, fallback)

    youtube_videos = list(MODULE_YOUTUBE_VIDEOS.get(weak_area, MODULE_YOUTUBE_VIDEOS["Clarity"]))
    custom_topic = str(ai_data.get("youtube_search_topic") or "").strip()
    if custom_topic:
        youtube_videos.insert(0, _build_youtube_search_video(custom_topic, weak_area))
        youtube_videos = youtube_videos[:4]

    module = LearningModule(
        user_id=current_user.id,
        source_session_id=source_session_id,
        weak_area_tag=weak_area,
        title=str(ai_data.get("title") or fallback["title"])[:190],
        description=str(ai_data.get("description") or fallback["description"]),
        module_type=playbook["module_type"],
        content_payload={
            "steps": ai_data.get("steps") or playbook["steps"],
            "youtube_videos": youtube_videos,
        },
        estimated_min=7,
        xp_reward=45,
    )
    db.add(module)
    await db.flush()

    db.add(
        Notification(
            user_id=current_user.id,
            title=f"New {weak_area} Module Generated",
            body=f"Complete '{module.title}' (+{module.xp_reward} XP) to strengthen your weakest interview area.",
            category="module",
            action_url="/modules",
        )
    )
    await db.commit()
    await db.refresh(module)

    return {
        "id": module.id,
        "title": module.title,
        "description": module.description,
        "weak_area_tag": module.weak_area_tag,
        "module_type": module.module_type,
        "estimated_min": module.estimated_min,
        "xp_reward": module.xp_reward,
        "is_personalized": True,
        "steps": (module.content_payload or {}).get("steps", []),
        "youtube_videos": (module.content_payload or {}).get("youtube_videos", youtube_videos),
        "status": "not_started",
    }


@router.post("/{module_id}/complete")
async def complete_module(
    module_id: str,
    payload: CompleteModuleRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    module = (
        await db.execute(select(LearningModule).where(LearningModule.id == module_id))
    ).scalar_one_or_none()
    if not module or (module.user_id is not None and module.user_id != current_user.id):
        raise HTTPException(status_code=404, detail="Module not found")

    prog = (
        await db.execute(
            select(UserModuleProgress).where(
                UserModuleProgress.user_id == current_user.id,
                UserModuleProgress.module_id == module.id,
            )
        )
    ).scalar_one_or_none()

    already_done = prog is not None and prog.status == "completed"
    now = datetime.now(timezone.utc)
    if prog is None:
        prog = UserModuleProgress(
            user_id=current_user.id,
            module_id=module.id,
            status="completed",
            score=max(0, min(100, payload.score)),
            completed_at=now,
        )
        db.add(prog)
    else:
        prog.status = "completed"
        prog.score = max(0, min(100, payload.score))
        prog.completed_at = now

    xp_earned = 0
    if not already_done:
        xp_earned = module.xp_reward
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
                    StreakLog.activity_type == "module",
                )
            )
        ).scalar_one_or_none()
        if not exists_log:
            db.add(
                StreakLog(
                    user_id=current_user.id,
                    activity_date=today,
                    activity_type="module",
                    xp_earned=xp_earned,
                )
            )

        # Badge check: module_master
        badge = (await db.execute(select(Badge).where(Badge.code == "module_master"))).scalar_one_or_none()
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

    await db.commit()
    return {
        "module_id": module.id,
        "status": "completed",
        "xp_earned": xp_earned,
        "total_xp": current_user.xp_points,
        "current_streak": current_user.current_streak,
    }
