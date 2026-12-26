from __future__ import annotations

from typing import Any

from sqlalchemy import desc, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.interview import InterviewSession
from app.models.resume import Resume
from app.models.user import User
from app.services.llm.client import llm_client
from app.services.rag_engine import rag_bank


async def _gather_student_context(db: AsyncSession, user: User) -> dict[str, Any]:
    latest_session = (
        await db.execute(
            select(InterviewSession)
            .where(
                InterviewSession.user_id == user.id,
                InterviewSession.status == "completed",
            )
            .order_by(desc(InterviewSession.created_at))
        )
    ).scalars().first()

    primary_resume = (
        await db.execute(
            select(Resume)
            .where(Resume.user_id == user.id)
            .order_by(desc(Resume.is_primary), desc(Resume.updated_at))
        )
    ).scalars().first()

    weak_area = None
    weak_score = None
    if latest_session:
        axes = [
            ("Technical", float(latest_session.technical_score or 0)),
            ("Communication", float(latest_session.communication_score or 0)),
            ("Clarity", float(latest_session.clarity_score or 0)),
            ("Confidence", float(latest_session.confidence_score or 0)),
        ]
        weak_area, weak_score = min(axes, key=lambda x: x[1])

    missing_kw = []
    if primary_resume and primary_resume.analysis_feedback:
        missing_kw = list(primary_resume.analysis_feedback.get("missing_keywords") or [])[:6]

    return {
        "name": user.full_name.split()[0] if user.full_name else "there",
        "target_role": user.target_role or "Software Engineer",
        "streak": user.current_streak,
        "xp": user.xp_points,
        "latest_session": latest_session,
        "weak_area": weak_area,
        "weak_score": weak_score,
        "primary_resume": primary_resume,
        "missing_keywords": missing_kw,
    }


def _heuristic_reply(user_text: str, ctx: dict[str, Any]) -> tuple[str, list[dict[str, str]]]:
    lower = user_text.lower()
    name = ctx["name"]
    role = ctx["target_role"]
    sess: InterviewSession | None = ctx["latest_session"]
    resume: Resume | None = ctx["primary_resume"]
    weak_area = ctx["weak_area"]
    weak_score = ctx["weak_score"]
    missing_kw: list[str] = ctx["missing_keywords"]

    if any(k in lower for k in ("weak", "improve", "score", "feedback", "report", "scorecard")):
        if sess:
            reply = (
                f"Based on your latest mock interview for **{sess.role_title}** "
                f"(Overall: **{sess.overall_score}/100**, Integrity: **{sess.integrity_score}%**):\n"
                f"• Technical: {sess.technical_score}  • Communication: {sess.communication_score}\n"
                f"• Clarity: {sess.clarity_score}  • Confidence: {sess.confidence_score}\n\n"
                f"Your biggest upside right now is **{weak_area}** ({weak_score:.1f}/100). "
                "Spend 10 minutes on a targeted micro-learning drill, then run another quick HR or Technical round!"
            )
            return reply, [
                {"label": "View Latest Scorecard", "href": f"/reports/{sess.id}"},
                {"label": "Open Adaptive Modules", "href": "/modules"},
            ]
        return (
            f"You haven't completed a mock interview yet, {name}! "
            "Launch your first 3-round session so I can analyze your Technical, Communication, Clarity, and Confidence scores.",
            [{"label": "Launch Mock Interview", "href": "/interviews"}],
        )

    if any(k in lower for k in ("resume", "ats", "cv", "keyword", "jd")):
        if resume:
            kw_line = (
                f"Missing JD keywords to weave in: **{', '.join(missing_kw)}**."
                if missing_kw
                else "No major JD keyword gaps detected — nice work!"
            )
            reply = (
                f"Your primary resume **\"{resume.title}\"** currently scores **{resume.ats_score or 0}/100** ATS.\n"
                f"{kw_line}\n\n"
                "Pro tip: start every project bullet with a strong action verb and quantify the outcome (latency %, users served, or test coverage)."
            )
            return reply, [
                {"label": "Open AI Resume Analyser", "href": f"/resumes/{resume.id}"},
                {"label": "Edit in Resume Builder", "href": "/resumes/builder"},
            ]
        return (
            "You haven't added a resume yet. Upload your PDF/DOCX or build an ATS-friendly single-column resume from scratch, and I'll tailor tips to your target JD!",
            [
                {"label": "Upload or Build Resume", "href": "/resumes"},
                {"label": "Open ATS Builder", "href": "/resumes/builder"},
            ],
        )

    if any(k in lower for k in ("star", "hr", "behavior", "behaviour", "intro", "tell me about yourself")):
        reply = (
            f"Here's a crisp **STAR blueprint** tailored for a **{role}** interview:\n"
            "• **S (Situation, 10s):** One sentence on the project/team context.\n"
            "• **T (Task, 10s):** What you personally owned.\n"
            "• **A (Action, 30s):** 2 concrete technical or collaboration decisions.\n"
            "• **R (Result, 15s):** Measurable metric (e.g., 'cut API latency by 34%').\n\n"
            "Tip: pause silently for 1 second instead of saying 'um' or 'basically'."
        )
        return reply, [
            {"label": "Try Zero-Filler Sprint", "href": "/arena"},
            {"label": "Start HR Mock Round", "href": "/interviews"},
        ]

    if any(k in lower for k in ("code", "dsa", "technical", "big-o", "algorithm", "system design", "round 2")):
        reply = (
            f"For the **Technical Round ({role})**, follow this 4-step rhythm:\n"
            "1. **Clarify constraints** (input size, empty/duplicate edge cases).\n"
            "2. **State brute force → optimal** approach and Big-O time/space aloud.\n"
            "3. **Code cleanly** inside the Monaco editor.\n"
            "4. **Dry-run** with a small test case before clicking Run Code.\n\n"
            "Want to warm up with a timed coding or debugging drill?"
        )
        return reply, [
            {"label": "Practice Arena Coding", "href": "/arena"},
            {"label": "Launch 3-Round Mock", "href": "/interviews"},
        ]

    if any(k in lower for k in ("job", "intern", "career", "apply", "role", "match")):
        reply = (
            f"Head to the **Career Hub** to see internships and 2026 grad roles ranked dynamically "
            "using **60% of your Resume skills + 40% of your Rehearse.A! interview scores**. "
            "Save roles you like and practice mock rounds directly for them!"
        )
        return reply, [{"label": "Open Career Hub", "href": "/career"}]

    if any(k in lower for k in ("today", "plan", "practice", "streak", "what should")):
        streak_line = (
            f"You're on a **{ctx['streak']}-day streak** ({ctx['xp']} XP) — keep it alive today!"
            if ctx["streak"] > 0
            else "Complete one quick drill today to start your daily streak!"
        )
        focus_line = f"1. Spend 7 min on a **{weak_area}** adaptive module.\n" if weak_area else "1. Upload or refine your resume in Resume & JD.\n"
        reply = (
            f"Here's a crisp 20-minute **Rehearse.A! study plan** for {name}:\n"
            f"{streak_line}\n\n"
            f"{focus_line}"
            "2. Complete 1 timed coding or filler-word challenge in the **Arena Hub**.\n"
            "3. Finish strong with a focused mock interview session!"
        )
        return reply, [
            {"label": "Adaptive Modules", "href": "/modules"},
            {"label": "Arena Hub", "href": "/arena"},
            {"label": "Mock Interviews", "href": "/interviews"},
        ]

    reply = (
        f"Hey {name}! I'm your **Rehearse.A! AI Coach** for **{role}** placements.\n"
        "Ask me to:\n"
        "• Review your **weak areas & latest scorecard**\n"
        "• Audit your **resume ATS score & missing keywords**\n"
        "• Draft **STAR behavioral answers** or **Technical DSA strategies**\n"
        "• Build a quick **daily practice plan** to protect your streak!"
    )
    return reply, [
        {"label": "View Dashboard", "href": "/dashboard"},
        {"label": "Resume & JD", "href": "/resumes"},
        {"label": "Arena Hub", "href": "/arena"},
    ]


async def generate_coach_reply(
    db: AsyncSession,
    user: User,
    user_message: str,
    recent_history: list[dict[str, str]],
) -> tuple[str, list[dict[str, str]]]:
    ctx = await _gather_student_context(db, user)
    fallback_text, actions = _heuristic_reply(user_message, ctx)

    if not llm_client.has_groq_provider and not llm_client.has_live_provider:
        return fallback_text, actions

    sess = ctx["latest_session"]
    resume = ctx["primary_resume"]
    rag_context = rag_bank.retrieve_coach_context(user_message, top_k=2)
    rag_block = (
        f"\n\nRelevant Rehearse.A! Question & Rubric Bank References:\n{rag_context}"
        if rag_context
        else ""
    )
    system_prompt = f"""You are the friendly, sharp **Rehearse.A! AI Placement Coach** helping a final-year college student prepare for placement interviews.
Keep answers concise (4-7 sentences max), actionable, and formatted with simple bullet points when helpful.

Student Snapshot:
- Name: {ctx['name']}
- Target Role: {ctx['target_role']}
- Streak: {ctx['streak']} days | XP: {ctx['xp']}
- Latest Interview Score: {f"{sess.overall_score}/100 (Tech {sess.technical_score}, Comm {sess.communication_score}, Clarity {sess.clarity_score}, Conf {sess.confidence_score})" if sess else "None yet"}
- Weakest Area: {ctx['weak_area'] or "Not yet assessed"}
- Primary Resume ATS Score: {f"{resume.ats_score}/100 (Missing: {', '.join(ctx['missing_keywords'])})" if resume else "None uploaded"}{rag_block}"""

    # Primary: Groq API (ultra-fast chat responses)
    if llm_client.has_groq_provider:
        messages: list[dict[str, str]] = [{"role": "system", "content": system_prompt}]
        for m in recent_history[-8:]:
            role = "assistant" if m.get("role") == "assistant" else "user"
            content = (m.get("content") or "").strip()
            if content:
                messages.append({"role": role, "content": content[:800]})
        if not messages or messages[-1]["role"] != "user" or messages[-1]["content"] != user_message.strip():
            messages.append({"role": "user", "content": user_message.strip()})

        groq_reply = await llm_client.generate_groq_chat(messages, fallback_text)
        if groq_reply:
            return groq_reply, actions

    # Fallback: Gemini if Groq is unavailable
    if llm_client.has_live_provider:
        history_str = "\n".join(f"{m['role'].upper()}: {m['content'][:300]}" for m in recent_history[-6:])
        prompt = f"{system_prompt}\n\nRecent chat:\n{history_str}\n\nUser message: {user_message}\n"
        reply = await llm_client.generate_text(prompt, fallback_text)
        return reply, actions

    return fallback_text, actions
