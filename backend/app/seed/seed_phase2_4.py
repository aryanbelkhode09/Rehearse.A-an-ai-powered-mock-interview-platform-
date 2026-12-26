from __future__ import annotations

from datetime import timedelta

from sqlalchemy import asc, desc, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.interview import (
    InterviewMessage,
    InterviewRound,
    InterviewSession,
    ProctoringEvent,
    SoftSkillMetric,
)
from app.models.resume import JobDescription, Resume
from app.models.user import User
from app.services.resume_parser import (
    analyze_resume_against_jd,
    parse_jd_skills,
    structured_resume_to_text,
)


async def seed_phase2_and_4_data(db: AsyncSession) -> None:
    demo_user = (
        await db.execute(select(User).where(User.email == "demo@rehearse.a!"))
    ).scalar_one_or_none()
    if not demo_user:
        return

    # 1. Sample JD (idempotent)
    existing_jd = (
        await db.execute(
            select(JobDescription).where(JobDescription.user_id == demo_user.id)
        )
    ).scalars().first()
    if not existing_jd:
        jd_text = (
            "We are hiring a final-year Full-Stack Software Engineer (Fresher / 2026 Batch) "
            "to build scalable web products. Required skills: TypeScript, React, Next.js, "
            "Python, FastAPI, PostgreSQL, REST APIs, Docker, Git, and strong Data Structures "
            "& Algorithms. Preferred: Redis, AWS, CI/CD, WebSockets, System Design, and Pytest."
        )
        existing_jd = JobDescription(
            user_id=demo_user.id,
            title="Full-Stack Software Engineer",
            company="NovaCloud Systems",
            raw_text=jd_text,
            parsed_skills=parse_jd_skills(jd_text),
            difficulty="medium",
        )
        db.add(existing_jd)
        await db.flush()

    # 2. Sample Resume (idempotent)
    existing_resume = (
        await db.execute(select(Resume).where(Resume.user_id == demo_user.id))
    ).scalars().first()
    if not existing_resume:
        structured = {
            "contact": {
                "full_name": "Aarav Sharma",
                "email": "demo@rehearse.a!",
                "phone": "+91 98765 43210",
                "location": "Vellore, India",
                "linkedin": "linkedin.com/in/aarav-sharma-dev",
                "github": "github.com/aarav-builds",
            },
            "summary": (
                "Final-year Computer Science student focused on building reliable full-stack "
                "web applications with React, TypeScript, Python, and PostgreSQL."
            ),
            "education": [
                {
                    "degree": "B.Tech in Computer Science & Engineering",
                    "institution": "VIT Vellore",
                    "year": "2026",
                    "gpa": "8.92 CGPA",
                }
            ],
            "experience": [
                {
                    "role": "Software Engineering Intern",
                    "company": "FinPulse Labs",
                    "duration": "May 2025 – Jul 2025",
                    "bullets": [
                        "Built a real-time analytics dashboard in React and FastAPI used by 1,200+ active beta users.",
                        "Reduced API p95 latency by 34% by adding PostgreSQL composite indexes and query pagination.",
                    ],
                }
            ],
            "projects": [
                {
                    "name": "CampusConnect Placement Portal",
                    "tech_stack": "Next.js, TypeScript, Python, PostgreSQL",
                    "description": "End-to-end interview scheduling and resume tracking platform for college students.",
                    "bullets": [
                        "Implemented JWT authentication and automated email reminders, cutting missed slots by 42%.",
                    ],
                }
            ],
            "skills": [
                "Python",
                "JavaScript",
                "TypeScript",
                "React",
                "Next.js",
                "FastAPI",
                "PostgreSQL",
                "REST APIs",
                "Git",
                "Data Structures",
                "Algorithms",
            ],
            "certifications": ["AWS Cloud Practitioner Essentials (2025)"],
        }
        raw_text = structured_resume_to_text(structured)
        analysis = await analyze_resume_against_jd(raw_text, existing_jd.raw_text)
        db.add(
            Resume(
                user_id=demo_user.id,
                title="Campus SDE Resume v2",
                source_type="builder",
                raw_text=raw_text,
                structured_data=structured,
                target_jd_id=existing_jd.id,
                ats_score=int(analysis.get("ats_score", 78)),
                analysis_feedback=analysis,
                is_primary=True,
            )
        )

    # 3. Enrich latest demo session with transcripts, feedback, soft-skill timeline, and proctoring logs
    sessions = list(
        (
            await db.execute(
                select(InterviewSession)
                .where(InterviewSession.user_id == demo_user.id)
                .order_by(desc(InterviewSession.created_at))
            )
        )
        .scalars()
        .all()
    )

    sample_round_copy = {
        "hr": {
            "feedback_summary": "Warm, articulate storytelling grounded in real internship impact. Tighten closing statements slightly to avoid trailing off.",
            "strengths": ["Clear STAR structure", "Quantified internship result (34% latency drop)", "Strong culture fit energy"],
            "improvements": ["Cut filler words ('basically', 'like') in transitions", "Lead with the headline outcome first"],
            "messages": [
                ("interviewer", "Welcome to Rehearse.A! Tell me about a project or internship challenge where you had to deliver under a tight deadline.", 0, {}),
                ("candidate", "During my internship at FinPulse Labs, I had three weeks to ship a live analytics dashboard. Basically, our initial API queries were slow, so I profiled PostgreSQL, added composite indexes, and cut p95 latency by 34% before demo day.", 138, {"basically": 1}),
                ("interviewer", "Great result. How did you handle disagreements or prioritization trade-offs with your mentor during that sprint?", 0, {}),
                ("candidate", "Like, I wrote a quick one-page comparison of shipping real-time polling versus WebSockets. We agreed on polling for v1 to stay on schedule and planned WebSockets for v2.", 142, {"like": 1}),
            ],
        },
        "technical": {
            "feedback_summary": "Solid algorithmic intuition and clean Python code structure. Walk through edge cases before typing for an even stronger signal.",
            "strengths": ["Correct O(n) hash-map solution", "Clear explanation of space/time trade-offs", "Strong SQL indexing knowledge"],
            "improvements": ["State edge cases (empty array, duplicates) explicitly upfront", "Summarize test cases after coding"],
            "messages": [
                ("interviewer", "Let's dive into Round 2. How would you design an efficient API rate limiter, and what data structure would you choose?", 0, {}),
                ("candidate", "I would start with a sliding window counter backed by Redis sorted sets or a token bucket per user key. For single-node prototypes an in-memory map works, and Redis scales cleanly horizontally.", 134, {}),
                ("interviewer", "Nice! Walk me through the time complexity of your Live Coding submission for finding the longest substring without repeating characters.", 0, {}),
                ("candidate", "Using two pointers and a dictionary storing each character's last seen index, each character is visited at most twice, giving O(n) time and O(min(n, k)) space.", 129, {}),
            ],
        },
        "managerial": {
            "feedback_summary": "Mature product thinking and honest career goals. Quantify monitoring and rollback metrics when discussing system reliability.",
            "strengths": ["Thoughtful prioritization", "Clear 2-year engineering growth roadmap", "Balanced ownership mindset"],
            "improvements": ["Mention observability (SLOs, alerts) in system design answers", "Keep salary/expectation phrasing concise"],
            "messages": [
                ("interviewer", "Suppose your production deployment spikes error rates to 8% right before a campus demo. What do you do in the first 10 minutes?", 0, {}),
                ("candidate", "First I would trigger an immediate rollback to the last healthy release so users aren't impacted. Next I'd check logs and recent diffs in a staging branch, write a regression test, and only redeploy after verifying metrics.", 136, {}),
            ],
        },
    }

    for s_idx, sess in enumerate(sessions[:5]):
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
        for r in rounds:
            copy = sample_round_copy.get(r.round_type)
            if copy:
                if not r.feedback_summary:
                    r.feedback_summary = copy["feedback_summary"]
                if not r.strengths:
                    r.strengths = copy["strengths"]
                if not r.improvements:
                    r.improvements = copy["improvements"]

                existing_msg = (
                    await db.execute(
                        select(InterviewMessage).where(InterviewMessage.round_id == r.id)
                    )
                ).scalars().first()
                if not existing_msg:
                    base_time = r.started_at or sess.created_at
                    for m_idx, (sender, text, wpm, fillers) in enumerate(copy["messages"]):
                        db.add(
                            InterviewMessage(
                                round_id=r.id,
                                sender=sender,
                                content=text,
                                speaking_wpm=wpm or None,
                                filler_word_count=sum(fillers.values()),
                                filler_words=fillers,
                                duration_ms=11000 if sender == "candidate" else 6000,
                                created_at=base_time + timedelta(seconds=m_idx * 45),
                            )
                        )

            existing_sm = (
                await db.execute(
                    select(SoftSkillMetric).where(SoftSkillMetric.round_id == r.id)
                )
            ).scalars().first()
            if not existing_sm:
                base_eye = 72.0 + (r.round_number * 2.5)
                base_pos = 78.0 + (r.round_number * 1.8)
                base_ges = 68.0 + (r.round_number * 2.2)
                for w in range(4):
                    db.add(
                        SoftSkillMetric(
                            round_id=r.id,
                            window_start_sec=w * 60,
                            window_end_sec=(w + 1) * 60,
                            eye_contact_pct=round(min(96.0, base_eye + (w % 3) * 3.5), 1),
                            posture_score=round(min(96.0, base_pos + ((w + 1) % 3) * 2.8), 1),
                            gesture_score=round(min(95.0, base_ges + (w % 2) * 5.0), 1),
                            face_detected_pct=99.0 if w != 2 else 95.5,
                            head_pose_avg={"yaw": 2.1, "pitch": -1.4, "roll": 0.6},
                        )
                    )

        # Add one sample proctoring warning on older session with integrity < 100
        if sess.integrity_score < 100:
            existing_ev = (
                await db.execute(
                    select(ProctoringEvent).where(ProctoringEvent.session_id == sess.id)
                )
            ).scalars().first()
            if not existing_ev and rounds:
                db.add(
                    ProctoringEvent(
                        session_id=sess.id,
                        round_id=rounds[0].id,
                        event_type="tab_switch",
                        severity="warning",
                        event_metadata={"duration_sec": 4, "note": "Browser tab lost visibility"},
                        occurred_at=(sess.created_at + timedelta(minutes=6)),
                    )
                )

    await db.commit()
