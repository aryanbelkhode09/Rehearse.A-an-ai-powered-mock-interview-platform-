from __future__ import annotations

from datetime import date, datetime, timedelta, timezone

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import hash_password
from app.models.gamification import (
    Badge,
    LearningModule,
    Notification,
    StreakLog,
    UserBadge,
    UserModuleProgress,
)
from app.models.interview import InterviewRound, InterviewSession
from app.models.user import User

STARTER_BADGES = [
    {
        "code": "first_interview",
        "name": "Stage Ready",
        "description": "Completed your very first Rehearse.A! mock interview session.",
        "category": "interview",
        "icon": "mic",
        "criteria": {"sessions_completed": 1},
    },
    {
        "code": "streak_3",
        "name": "Momentum Starter",
        "description": "Practiced for 3 consecutive days.",
        "category": "streak",
        "icon": "flame",
        "criteria": {"streak_days": 3},
    },
    {
        "code": "streak_5",
        "name": "5-Day Fire",
        "description": "Maintained a 5-day daily placement prep streak.",
        "category": "streak",
        "icon": "flame",
        "criteria": {"streak_days": 5},
    },
    {
        "code": "streak_14",
        "name": "Placement Iron",
        "description": "Kept practicing for 14 straight days without missing a beat.",
        "category": "streak",
        "icon": "shield",
        "criteria": {"streak_days": 14},
    },
    {
        "code": "module_master",
        "name": "Quick Study",
        "description": "Completed your first adaptive micro-learning module.",
        "category": "module",
        "icon": "book-open",
        "criteria": {"modules_completed": 1},
    },
    {
        "code": "tech_ace",
        "name": "Tech Ace",
        "description": "Scored 85+ in a Technical Round with live coding.",
        "category": "interview",
        "icon": "code-2",
        "criteria": {"technical_score": 85},
    },
    {
        "code": "proctor_clean",
        "name": "Integrity Champ",
        "description": "Finished an interview with a 100% clean proctoring score.",
        "category": "interview",
        "icon": "check-circle",
        "criteria": {"integrity_score": 100},
    },
    {
        "code": "arena_contender",
        "name": "Arena Contender",
        "description": "Completed 3 challenges inside the Arena Hub.",
        "category": "arena",
        "icon": "trophy",
        "criteria": {"arena_attempts": 3},
    },
]

GLOBAL_MODULES = [
    {
        "weak_area_tag": "Clarity",
        "title": "Eliminate Filler Words in 5 Minutes",
        "description": "Swap 'um', 'like', and 'basically' for crisp 1-second pauses that sound calm and authoritative.",
        "module_type": "speaking_drill",
        "estimated_min": 5,
        "xp_reward": 35,
    },
    {
        "weak_area_tag": "Communication",
        "title": "Mastering the STAR Story Arc",
        "description": "Structure behavioral HR answers with quantified impact in under 90 seconds.",
        "module_type": "concept_card",
        "estimated_min": 8,
        "xp_reward": 40,
    },
    {
        "weak_area_tag": "Technical",
        "title": "Big-O Trade-Offs Under Pressure",
        "description": "Practice narrating brute-force to optimal approaches out loud before writing code.",
        "module_type": "coding_drill",
        "estimated_min": 12,
        "xp_reward": 50,
    },
    {
        "weak_area_tag": "Confidence",
        "title": "Executive Openings & Eye Contact",
        "description": "Nail your first 20 seconds with steady camera framing and headline-first responses.",
        "module_type": "speaking_drill",
        "estimated_min": 6,
        "xp_reward": 30,
    },
]


async def seed_database(db: AsyncSession) -> None:
    # 1. Badges (idempotent)
    existing_badges = {b.code: b for b in (await db.execute(select(Badge))).scalars().all()}
    for data in STARTER_BADGES:
        if data["code"] not in existing_badges:
            badge = Badge(**data)
            db.add(badge)
            existing_badges[data["code"]] = badge
    await db.flush()

    # 2. Global adaptive modules (idempotent)
    existing_global_modules = {
        m.title: m
        for m in (
            await db.execute(select(LearningModule).where(LearningModule.user_id.is_(None)))
        )
        .scalars()
        .all()
    }
    for data in GLOBAL_MODULES:
        if data["title"] not in existing_global_modules:
            module = LearningModule(user_id=None, content_payload={"steps": []}, **data)
            db.add(module)
            existing_global_modules[data["title"]] = module
    await db.flush()

    # 3. Demo student account (idempotent + migrate legacy email/password if present)
    demo_email = "demo@rehearse.a!"
    demo_user = (
        await db.execute(select(User).where(User.email == demo_email))
    ).scalar_one_or_none()
    if demo_user is None:
        legacy_user = (
            await db.execute(select(User).where(User.email == "demo@rehearse-a.dev"))
        ).scalar_one_or_none()
        if legacy_user is not None:
            legacy_user.email = demo_email
            legacy_user.password_hash = hash_password("demo@123")
            await db.commit()
            return
    if demo_user is not None:
        demo_user.password_hash = hash_password("demo@123")
        await db.commit()
        return

    today = date.today()
    now = datetime.now(timezone.utc)

    demo_user = User(
        email=demo_email,
        password_hash=hash_password("demo@123"),
        full_name="Aarav Sharma",
        college="VIT Vellore",
        graduation_year=2026,
        target_role="Full-Stack Software Engineer",
        experience_level="fresher",
        xp_points=680,
        current_streak=5,
        longest_streak=8,
        last_practice_date=today,
    )
    db.add(demo_user)
    await db.flush()

    # Seed 5 completed sessions showing clear progress across rounds
    session_specs = [
        {
            "days_ago": 10,
            "role": "Backend Engineer Intern",
            "tech": 61.0,
            "comm": 65.0,
            "clarity": 58.0,
            "conf": 62.0,
            "integrity": 92,
            "rounds": {"hr": 66.0, "technical": 59.0, "managerial": 60.0},
        },
        {
            "days_ago": 7,
            "role": "SDE-1 (Campus Drive)",
            "tech": 68.0,
            "comm": 70.0,
            "clarity": 64.0,
            "conf": 67.0,
            "integrity": 95,
            "rounds": {"hr": 71.0, "technical": 66.0, "managerial": 65.0},
        },
        {
            "days_ago": 4,
            "role": "Full-Stack Developer",
            "tech": 74.0,
            "comm": 76.0,
            "clarity": 69.0,
            "conf": 73.0,
            "integrity": 98,
            "rounds": {"hr": 78.0, "technical": 73.0, "managerial": 70.0},
        },
        {
            "days_ago": 2,
            "role": "Product Software Engineer",
            "tech": 79.0,
            "comm": 81.0,
            "clarity": 72.0,
            "conf": 77.0,
            "integrity": 100,
            "rounds": {"hr": 82.0, "technical": 78.0, "managerial": 76.0},
        },
        {
            "days_ago": 1,
            "role": "Full-Stack Software Engineer",
            "tech": 86.0,
            "comm": 84.0,
            "clarity": 75.0,
            "conf": 82.0,
            "integrity": 100,
            "rounds": {"hr": 85.0, "technical": 87.0, "managerial": 81.0},
        },
    ]

    last_session_id = None
    for spec in session_specs:
        overall = round((spec["tech"] + spec["comm"] + spec["clarity"] + spec["conf"]) / 4.0, 1)
        created = now - timedelta(days=spec["days_ago"])
        sess = InterviewSession(
            user_id=demo_user.id,
            role_title=spec["role"],
            status="completed",
            current_round=3,
            overall_score=overall,
            technical_score=spec["tech"],
            communication_score=spec["comm"],
            clarity_score=spec["clarity"],
            confidence_score=spec["conf"],
            integrity_score=spec["integrity"],
            soft_skill_summary={
                "eye_contact_avg": 78.5,
                "posture_avg": 82.0,
                "gesture_avg": 74.0,
                "summary": "Steady camera presence with balanced gesturing. Pause briefly before technical deep-dives to reduce filler words.",
            },
            started_at=created,
            ended_at=created + timedelta(minutes=34),
            created_at=created,
        )
        db.add(sess)
        await db.flush()
        last_session_id = sess.id

        for num, rtype in ((1, "hr"), (2, "technical"), (3, "managerial")):
            db.add(
                InterviewRound(
                    session_id=sess.id,
                    round_number=num,
                    round_type=rtype,
                    status="completed",
                    round_score=spec["rounds"][rtype],
                    subscores={
                        "technical": spec["tech"],
                        "communication": spec["comm"],
                        "clarity": spec["clarity"],
                        "confidence": spec["conf"],
                    },
                    duration_sec=680,
                    started_at=created + timedelta(minutes=(num - 1) * 11),
                    ended_at=created + timedelta(minutes=num * 11),
                )
            )

    # Mark 1 module completed
    star_mod = existing_global_modules.get("Mastering the STAR Story Arc")
    if star_mod:
        db.add(
            UserModuleProgress(
                user_id=demo_user.id,
                module_id=star_mod.id,
                status="completed",
                score=92,
                completed_at=now - timedelta(days=2),
            )
        )

    # Add 1 personalized adaptive module referencing latest session
    personal_mod = LearningModule(
        user_id=demo_user.id,
        source_session_id=last_session_id,
        weak_area_tag="Clarity",
        title="Concise System Design Explanations",
        description="Auto-generated from your last Managerial Round: structure trade-offs in 3 crisp bullets before diving deep.",
        module_type="speaking_drill",
        estimated_min=7,
        xp_reward=45,
        content_payload={"focus": "clarity", "target_filler_max": 2},
    )
    db.add(personal_mod)

    # Award 4 starter badges to demo user
    for code in ("first_interview", "streak_3", "streak_5", "module_master", "tech_ace", "proctor_clean"):
        b = existing_badges.get(code)
        if b:
            db.add(UserBadge(user_id=demo_user.id, badge_id=b.id, earned_at=now - timedelta(days=1)))

    # Streak logs (5-day active streak + earlier activity)
    active_offsets = [0, 1, 2, 3, 4, 7, 10, 12]
    activity_cycle = ["interview", "module", "arena", "resume"]
    for idx, days_ago in enumerate(active_offsets):
        db.add(
            StreakLog(
                user_id=demo_user.id,
                activity_date=today - timedelta(days=days_ago),
                activity_type=activity_cycle[idx % len(activity_cycle)],
                xp_earned=40 + (idx % 3) * 15,
            )
        )

    # Notifications
    db.add_all(
        [
            Notification(
                user_id=demo_user.id,
                title="5-Day Streak Unlocked!",
                body="You earned the '5-Day Fire' badge. Complete one 5-minute drill today to reach a 6-day streak.",
                category="streak",
                action_url="/dashboard",
                is_read=False,
                created_at=now - timedelta(minutes=25),
            ),
            Notification(
                user_id=demo_user.id,
                title="New Adaptive Module Ready",
                body="Based on your last Managerial Round, we generated 'Concise System Design Explanations' to sharpen Clarity.",
                category="module",
                action_url="/modules",
                is_read=False,
                created_at=now - timedelta(hours=3),
            ),
            Notification(
                user_id=demo_user.id,
                title="Scorecard Jump: +20.5 Points",
                body="Your overall readiness rose from 61.5 to 81.8 across your last 5 mock interviews. Great momentum!",
                category="report",
                action_url="/dashboard",
                is_read=False,
                created_at=now - timedelta(hours=18),
            ),
            Notification(
                user_id=demo_user.id,
                title="Badge Earned: Integrity Champ",
                body="You finished your last session with a 100% clean proctoring score.",
                category="badge",
                action_url="/dashboard",
                is_read=True,
                created_at=now - timedelta(days=1),
            ),
        ]
    )

    await db.commit()
