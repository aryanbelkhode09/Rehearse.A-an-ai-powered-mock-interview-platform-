from __future__ import annotations

import re
from typing import Any

from app.services.llm.client import llm_client
from app.services.ml_scorer import ml_scorer
from app.services.rag_engine import rag_bank

INTERVIEWER_PERSONAS: dict[str, dict[str, Any]] = {
    "friendly_hr": {
        "id": "friendly_hr",
        "name": "The Friendly HR",
        "agent_name": "Maya",
        "tagline": "Supportive, encouraging and constructive.",
        "tone": "warm, encouraging, patient, and constructive",
        "accent": "from-emerald-500 to-teal-500",
        "badge": "Supportive",
        "sample_style": "Acknowledges effort first, then gently asks for one more specific detail.",
    },
    "strict_recruiter": {
        "id": "strict_recruiter",
        "name": "The Strict Recruiter",
        "agent_name": "Vikram",
        "tagline": "Challenges vague answers and expects specifics.",
        "tone": "direct, skeptical, brutally honest, and obsessed with concrete metrics",
        "accent": "from-rose-500 to-orange-500",
        "badge": "Brutally Honest",
        "sample_style": "Calls out vague claims immediately and pushes for exact numbers and proof.",
    },
    "senior_executive": {
        "id": "senior_executive",
        "name": "The Senior Executive",
        "agent_name": "Arthur",
        "tagline": "Tests business thinking and decision-making.",
        "tone": "strategic, calm, executive, focused on ROI, prioritization, and trade-offs",
        "accent": "from-slate-700 to-indigo-700",
        "badge": "Strategic",
        "sample_style": "Zooms out to customer impact, risk management, and why your choice beat alternatives.",
    },
    "startup_founder": {
        "id": "startup_founder",
        "name": "The Startup Founder",
        "agent_name": "Arjun",
        "tagline": "Tests creativity, adaptability and entrepreneurial thinking.",
        "tone": "fast-paced, energetic, pragmatic, focused on ownership, speed, and scrappiness",
        "accent": "from-violet-600 to-cyan-500",
        "badge": "High Ownership",
        "sample_style": "Asks how you'd ship it in half the time with zero budget and messy requirements.",
    },
}

# Map legacy default cleanly
def resolve_persona(mode: str | None) -> dict[str, Any]:
    if mode in INTERVIEWER_PERSONAS:
        return INTERVIEWER_PERSONAS[mode]
    if mode == "supportive":
        return INTERVIEWER_PERSONAS["friendly_hr"]
    if mode == "strict":
        return INTERVIEWER_PERSONAS["strict_recruiter"]
    return INTERVIEWER_PERSONAS["friendly_hr"]


FILLER_PATTERNS: list[str] = [
    "um",
    "uh",
    "er",
    "like",
    "basically",
    "actually",
    "literally",
    "you know",
    "sort of",
    "kind of",
    "i mean",
    "honestly",
]

CODING_PROMPTS: list[dict[str, Any]] = [
    {
        "id": "two-sum",
        "title": "Two Sum Indices",
        "difficulty": "Easy",
        "description": (
            "Given an integer array `nums` and an integer `target`, return the indices of the "
            "two numbers such that they add up to `target`. Assume exactly one solution exists."
        ),
        "examples": [
            {"input": "nums = [2, 7, 11, 15], target = 9", "output": "[0, 1]"},
            {"input": "nums = [3, 2, 4], target = 6", "output": "[1, 2]"},
        ],
        "starter_code": {
            "python": "",
            "javascript": "",
            "java": "",
            "cpp": "",
        },
        "test_cases": [
            {"input": "nums=[2,7,11,15], target=9", "expected": "[0, 1]"},
            {"input": "nums=[3,2,4], target=6", "expected": "[1, 2]"},
            {"input": "nums=[3,3], target=6", "expected": "[0, 1]"},
        ],
    },
    {
        "id": "valid-parentheses",
        "title": "Valid Parentheses",
        "difficulty": "Easy",
        "description": (
            "Given a string `s` containing only '(', ')', '{', '}', '[', and ']', "
            "determine if the input string is valid (brackets closed in the correct order)."
        ),
        "examples": [
            {"input": 's = "({[]})"', "output": "True"},
            {"input": 's = "(]"', "output": "False"},
        ],
        "starter_code": {
            "python": "",
            "javascript": "",
            "java": "",
            "cpp": "",
        },
        "test_cases": [
            {"input": 's="({[]})"', "expected": "true"},
            {"input": 's="()[]{}"', "expected": "true"},
            {"input": 's="(]"', "expected": "false"},
        ],
    },
]

ROUND_OPENERS: dict[str, list[str]] = {
    "hr": [
        "Tell me about yourself and highlight one project or internship you're most proud of as a {role} candidate.",
        "Tell me about a time you faced a tight deadline or conflict within a team project. How did you resolve it, and what was the outcome?",
        "Where do you see yourself growing in the first 12 months as a {role}, and what kind of team culture brings out your best work?",
    ],
    "technical": [
        "Before we jump into the Live Coding editor on the right, walk me through the architecture and biggest bottleneck of your best project for {role}.",
        "Take a look at the coding problem on your right: '{coding_title}'. First explain your approach and time complexity aloud, then code and run your solution.",
        "How would you design caching or database indexing so a popular API endpoint stays fast under 10x traffic spikes?",
    ],
    "managerial": [
        "Imagine your production release starts returning 5xx errors for 10% of users right before a big demo. Walk me through your first 10 minutes.",
        "If you had two equally urgent features requested by stakeholders and only one sprint of capacity, how would you decide what ships first?",
        "What are your compensation expectations as a fresher for {role}, and do you have any questions for me about the engineering team or roadmap?",
    ],
}


def analyze_utterance(text: str, duration_ms: int | None = None) -> dict[str, Any]:
    lower = text.lower()
    fillers: dict[str, int] = {}
    for phrase in FILLER_PATTERNS:
        hits = re.findall(rf"(?<![a-z0-9]){re.escape(phrase)}(?![a-z0-9])", lower)
        if hits:
            fillers[phrase] = len(hits)

    word_count = len(re.findall(r"\b\w+\b", text))
    if duration_ms and duration_ms > 500:
        minutes = duration_ms / 60000.0
        wpm = int(round(word_count / minutes))
    else:
        wpm = 132 if word_count >= 10 else 0

    return {
        "word_count": word_count,
        "filler_word_count": sum(fillers.values()),
        "filler_words": fillers,
        "speaking_wpm": min(240, max(60, wpm)) if wpm else None,
    }


def pick_coding_prompt(role_title: str) -> dict[str, Any]:
    if "front" in role_title.lower() or "ui" in role_title.lower():
        return CODING_PROMPTS[1]
    return CODING_PROMPTS[0]


def get_opening_question(
    round_type: str,
    role_title: str,
    coding_title: str = "",
    interviewer_mode: str = "friendly_hr",
) -> str:
    persona = resolve_persona(interviewer_mode)
    base = ROUND_OPENERS[round_type][0].format(role=role_title, coding_title=coding_title)
    if persona["id"] == "strict_recruiter":
        return f"I'm {persona['agent_name']} ({persona['name']}). Keep it direct and back every claim with specifics. {base}"
    if persona["id"] == "senior_executive":
        return f"Hello, I'm {persona['agent_name']} ({persona['name']}). Focus on trade-offs and business impact. {base}"
    if persona["id"] == "startup_founder":
        return f"Hey! {persona['agent_name']} here ({persona['name']}). I care about speed, creativity, and ownership. {base}"
    return f"Welcome to Rehearse.A! I'm {persona['agent_name']} ({persona['name']}). Relax and take your time. {base}"


def _persona_lead_in(persona_id: str, word_count: int, filler_count: int) -> str:
    if persona_id == "strict_recruiter":
        if filler_count >= 2:
            return f"Stop using fillers — I caught {filler_count} there. Tighten your wording and give me facts. "
        if word_count < 18:
            return "That was too vague — you didn't give specifics or numbers. Try to be concrete on this next one. "
        return "Good — concrete enough to follow. Let's push deeper. "
    if persona_id == "senior_executive":
        if word_count < 18:
            return "Fair headline, though I'd like to hear the business rationale and trade-offs. "
        return "Strong framing. Thinking like a leader now — "
    if persona_id == "startup_founder":
        if word_count < 18:
            return "Got the gist — now move faster and tell me what you actually shipped. "
        return "Love the bias for action! Quick follow-up: "
    # friendly_hr
    if word_count < 18:
        return "Thanks for sharing! A quick tip: adding one concrete example makes that even stronger. "
    return "Great story — I really appreciate the clarity. "


async def generate_interviewer_reply(
    round_type: str,
    role_title: str,
    candidate_text: str,
    candidate_turn_index: int,
    coding_title: str = "",
    resume_snippet: str = "",
    jd_snippet: str = "",
    interviewer_mode: str = "friendly_hr",
) -> dict[str, Any]:
    persona = resolve_persona(interviewer_mode)
    questions = ROUND_OPENERS[round_type]
    next_idx = min(candidate_turn_index, len(questions) - 1)
    suggest_advance = candidate_turn_index >= len(questions)
    stats = analyze_utterance(candidate_text)

    if suggest_advance:
        if round_type == "technical":
            fallback_reply = (
                f"That wraps up Round 1 (Technical) with {persona['agent_name']}. "
                "Click 'Next Round' whenever you're ready for Round 2 (HR Round)."
            )
        elif round_type == "hr":
            fallback_reply = (
                "We've completed Round 2 (HR) — click 'Next Round' to move into Round 3 (Final Managerial Round)."
            )
        else:
            fallback_reply = (
                "All three rounds are complete! Click 'Finish & Scorecard' to view your Weakness Detector, "
                "Interview Replay annotations, Answer Improvement Lab, and downloadable PDF."
            )
    else:
        q = questions[next_idx].format(role=role_title, coding_title=coding_title)
        lead = _persona_lead_in(persona["id"], stats["word_count"], stats["filler_word_count"])
        fallback_reply = lead + q

    fallback = {"reply": fallback_reply, "suggest_advance": suggest_advance}
    if not llm_client.has_live_provider:
        return fallback

    # RAG: Retrieve relevant questions & weighted rubric points matching resume/JD/answer
    rag_hits = rag_bank.retrieve_questions(
        query=f"{role_title} {resume_snippet[:200]} {jd_snippet[:200]} {candidate_text[:200]}",
        round_type=round_type,
        top_k=2,
    )
    rag_ref = ""
    if rag_hits:
        lines = []
        for h in rag_hits:
            pts = "; ".join(r["text"] for r in h.get("rubrics", [])[:3])
            lines.append(f"- [{h['code']}] {h['question_text']} (Rubric: {pts})")
        rag_ref = "\nRAG Question & Rubric Bank Reference:\n" + "\n".join(lines)

    prompt = f"""You are {persona['agent_name']} — {persona['name']} ({persona['tagline']}).
Your tone MUST be: {persona['tone']}.
Conducting the {round_type.upper()} round for a {role_title} placement candidate.
Respond in 2-3 concise spoken sentences suitable for TTS playback.
Acknowledge something specific from the candidate's answer (or challenge vague claims if Strict Recruiter) and ask the next follow-up.
If turn >= 3, wrap up the round and set suggest_advance to true.

Turn count: {candidate_turn_index}
Coding prompt: {coding_title}
Resume context: {resume_snippet[:450]}
JD context: {jd_snippet[:450]}
Candidate just said: {candidate_text[:1000]}{rag_ref}

Return ONLY JSON: {{"reply": string, "suggest_advance": boolean}}
"""
    result = await llm_client.generate_json(prompt, fallback)
    return {
        "reply": str(result.get("reply") or fallback_reply).strip(),
        "suggest_advance": bool(result.get("suggest_advance", suggest_advance)),
    }


def evaluate_round_scores(
    round_type: str,
    candidate_messages: list[dict[str, Any]],
    has_passing_code: bool = False,
) -> dict[str, Any]:
    if not candidate_messages:
        return {
            "round_score": 62.0,
            "subscores": {"technical": 60.0, "communication": 64.0, "clarity": 62.0, "confidence": 62.0},
            "feedback_summary": f"Completed {round_type.title()} round briefly. Share more detailed STAR examples next session.",
            "strengths": ["Attempted the round cleanly"],
            "improvements": ["Provide fuller spoken responses (45–90 seconds each)"],
        }

    total_words = sum(len(m["content"].split()) for m in candidate_messages)
    avg_words = total_words / len(candidate_messages)
    total_fillers = sum(int(m.get("filler_word_count", 0)) for m in candidate_messages)

    depth_bonus = min(18.0, avg_words * 0.45)
    filler_penalty = min(18.0, total_fillers * 2.5)
    code_bonus = 10.0 if (round_type == "technical" and has_passing_code) else 0.0

    # Blend trained scikit-learn ML Answer Scorer + RAG Rubric coverage!
    combined_answer = " ".join(m["content"] for m in candidate_messages)
    rag_eval = ml_scorer.predict(
        question=combined_answer[:300] or round_type,
        answer_text=combined_answer,
        interview_type="behavioral" if round_type == "managerial" else round_type,
    )
    ml_scores = rag_eval["scores"]

    heur_tech = min(96.0, max(52.0, 66.0 + depth_bonus * 0.9 + code_bonus))
    heur_comm = min(96.0, max(55.0, 68.0 + depth_bonus - filler_penalty * 0.4))
    heur_clar = min(96.0, max(50.0, 72.0 + depth_bonus * 0.5 - filler_penalty))
    heur_conf = min(96.0, max(54.0, 67.0 + depth_bonus * 0.7 - filler_penalty * 0.3))

    technical = min(96.0, max(45.0, round(0.55 * heur_tech + 0.45 * ml_scores["accuracy"] + code_bonus * 0.4, 1)))
    communication = min(96.0, max(45.0, round(0.55 * heur_comm + 0.45 * ml_scores["communication"], 1)))
    clarity = min(96.0, max(45.0, round(0.55 * heur_clar + 0.45 * ml_scores["clarity"], 1)))
    confidence = min(96.0, max(45.0, round(0.55 * heur_conf + 0.45 * ml_scores["relevance"], 1)))

    round_score = round((technical + communication + clarity + confidence) / 4.0, 1)

    strengths = ["Engaged thoughtfully with follow-up prompts"]
    if avg_words >= 20:
        strengths.append("Provided well-developed explanations with solid depth")
    if total_fillers <= 1:
        strengths.append("Minimal filler words — calm, crisp vocal delivery")
    if round_type == "technical" and has_passing_code:
        strengths.append("Successfully passed Live Coding test cases in Technical Round")

    improvements = []
    if total_fillers >= 2:
        improvements.append(f"Reduce filler words ({total_fillers} detected) by using short silent pauses")
    if avg_words < 22:
        improvements.append("Add measurable metrics and concrete context to each answer")
    if round_type == "technical" and not has_passing_code:
        improvements.append("Run and verify your Technical Round code against all sample edge cases")
    if not improvements:
        improvements.append("Continue sharpening concise headline-first openings")

    return {
        "round_score": round_score,
        "subscores": {
            "technical": technical,
            "communication": communication,
            "clarity": clarity,
            "confidence": confidence,
        },
        "feedback_summary": (
            f"{round_type.title()} round scored {round_score}/100 across {len(candidate_messages)} candidate response(s) "
            f"with {total_fillers} filler word(s) detected."
        ),
        "strengths": strengths,
        "improvements": improvements,
    }


def _clean_fillers(text: str) -> str:
    cleaned = text
    for phrase in FILLER_PATTERNS:
        cleaned = re.sub(
            rf"(?<![a-z0-9]){re.escape(phrase)}(?![a-z0-9])[,\s]*",
            "",
            cleaned,
            flags=re.IGNORECASE,
        )
    cleaned = re.sub(r"\s{2,}", " ", cleaned).strip()
    if cleaned:
        cleaned = cleaned[0].upper() + cleaned[1:]
        if cleaned[-1] not in ".!?":
            cleaned += "."
    return cleaned


def _persona_critique(persona_id: str, mistakes: list[str], score: int) -> str:
    if persona_id == "strict_recruiter":
        if mistakes:
            return f"Brutally honest take: this scored {score}/100. {mistakes[0]} Next time, drop the fluff and prove your point with a number."
        return f"Direct verdict: solid {score}/100. Specific, crisp, and defensible under follow-up."
    if persona_id == "senior_executive":
        if mistakes:
            return f"Executive lens ({score}/100): good intent, but tie your action back to business impact and why it beat alternatives."
        return f"Executive lens ({score}/100): clear prioritization and strong strategic ownership."
    if persona_id == "startup_founder":
        if mistakes:
            return f"Founder lens ({score}/100): tighten it down! Highlight how you moved fast, adapted, and owned the outcome end to end."
        return f"Founder lens ({score}/100): punchy, resourceful, and high-ownership."
    # friendly_hr
    if mistakes:
        return f"Encouraging note ({score}/100): you're on the right track! Polishing one detail — {mistakes[0].lower()} — will lift this answer sharply."
    return f"Great answer ({score}/100)! Warm, structured, and easy for any interviewer to remember."


def build_answer_improvement_item(
    question: str,
    original_answer: str,
    round_type: str,
    round_number: int,
    timestamp_sec: int,
    evaluator_mode: str = "friendly_hr",
    wpm: int | None = None,
) -> dict[str, Any]:
    stats = analyze_utterance(original_answer)
    fillers: dict[str, int] = stats["filler_words"]
    word_count = stats["word_count"]
    has_metric = bool(re.search(r"\b\d+(?:\.\d+)?%|\b\d+\+?\s*(?:users|ms|x|requests|students|teams|hours|days|weeks|sprints)\b", original_answer, re.I))
    has_result_word = bool(re.search(r"\b(reduced|improved|increased|cut|shipped|delivered|saved|achieved|solved|result|outcome|launched)\b", original_answer, re.I))

    mistakes: list[str] = []
    annotations: list[dict[str, str]] = []
    ts_label = f"{timestamp_sec // 60:02d}:{timestamp_sec % 60:02d}"

    if fillers:
        top_filler, count = max(fillers.items(), key=lambda kv: kv[1])
        mistakes.append(f'Used filler phrase "{top_filler}" {count}x (total {stats["filler_word_count"]} fillers).')
        annotations.append({
            "timestamp": ts_label,
            "severity": "warning",
            "note": f'You used the phrase "{top_filler}" {count} time{"s" if count > 1 else ""}.',
        })
    if word_count < 22:
        mistakes.append("Answer is too brief — expand with context, action taken, and outcome.")
        annotations.append({
            "timestamp": ts_label,
            "severity": "warning",
            "note": "Answer ended abruptly before covering context and outcome.",
        })
    if not has_metric:
        mistakes.append("Missing a measurable metric (e.g., %, users, latency, time saved).")
        annotations.append({
            "timestamp": ts_label,
            "severity": "high",
            "note": "No measurable result or number — recruiters often probe vague claims.",
        })
    if not has_result_word:
        mistakes.append("You didn't clearly explain the final result of your action.")
        annotations.append({
            "timestamp": ts_label,
            "severity": "high",
            "note": "You didn't explain the result of your action.",
        })
    if wpm and wpm > 165:
        mistakes.append(f"Speaking pace was fast ({wpm} WPM) — aim for 125–150 WPM.")
        annotations.append({
            "timestamp": ts_label,
            "severity": "warning",
            "note": f"Speaking pace hit {wpm} WPM — slow down slightly for clarity.",
        })

    if not annotations:
        annotations.append({
            "timestamp": ts_label,
            "severity": "positive",
            "note": "Strong, structured example with clear measurable impact.",
        })

    orig_score = max(35, min(95, 86 - len(mistakes) * 11))
    improved_core = _clean_fillers(original_answer)
    if not has_result_word:
        improved_answer = (
            f"To answer directly: {improved_core} "
            "I measured the outcome against our goal and documented the key lesson for the next iteration."
        )
    else:
        improved_answer = f"To answer directly: {improved_core}"

    if round_type == "technical":
        excellent_answer = (
            "Example template (adapt with your real numbers): \"In my project, the core bottleneck was [specific issue]. "
            "I evaluated [Option A] vs. [Option B], implemented [chosen solution] for [trade-off reason], "
            "and verified the gain using [real metric/benchmark] — cutting [latency/errors] while keeping code maintainable.\""
        )
    elif round_type == "managerial":
        excellent_answer = (
            "Example template (adapt with your real numbers): \"My first priority is protecting users: I'd [contain/rollback] immediately, "
            "communicate clearly with stakeholders, isolate the root cause with logs and recent diffs, "
            "and add a permanent regression guard so the issue cannot recur.\""
        )
    else:
        excellent_answer = (
            "Example template (adapt with your real numbers): \"During [project/internship], our team faced [constraint]. "
            "I took ownership of [specific task], implemented [2 concrete actions], "
            "which led to [your real measurable result], and taught me [key takeaway].\""
        )

    return {
        "round_number": round_number,
        "round_type": round_type,
        "timestamp": ts_label,
        "timestamp_sec": timestamp_sec,
        "question": question,
        "original_answer": original_answer,
        "original_score": orig_score,
        "potential_score": min(96, max(orig_score + 12, 88)),
        "filler_words": fillers,
        "mistakes": mistakes,
        "annotations": annotations,
        "improved_answer": improved_answer,
        "excellent_answer": excellent_answer,
        "evaluator_note": _persona_critique(evaluator_mode, mistakes, orig_score),
    }


def compute_weakness_detector_profile(
    sessions: list[Any],
    all_candidate_messages: list[Any],
) -> dict[str, Any]:
    if not sessions:
        return {
            "sessions_analyzed": 0,
            "clarity_score": 0,
            "confidence_score": 0,
            "structure_score": 0,
            "priority_area": "Answer structure",
            "recurring_patterns": [
                "Complete your first mock interview to unlock cross-session weakness detection."
            ],
            "recommended_exercise": "Launch a friendly 3-round mock interview with Maya (Friendly HR).",
            "action_url": "/interviews",
        }

    n = len(sessions)
    clarity = round(sum(float(s.clarity_score or 0) for s in sessions) / n)
    confidence = round(sum(float(s.confidence_score or 0) for s in sessions) / n)
    # Derive answer structure from communication + message depth/result signals
    base_comm = sum(float(s.communication_score or 0) for s in sessions) / n
    total_fillers = sum(int(m.filler_word_count or 0) for m in all_candidate_messages)
    short_msgs = sum(1 for m in all_candidate_messages if len(str(m.content).split()) < 22)
    no_metric_msgs = sum(
        1
        for m in all_candidate_messages
        if not re.search(r"\d+%|\d+\s*(users|ms|x|students|days|weeks)", str(m.content), re.I)
    )
    msg_count = max(1, len(all_candidate_messages))
    structure = max(35, min(95, round(base_comm - (no_metric_msgs / msg_count) * 20)))

    patterns: list[str] = []
    if total_fillers >= 2:
        patterns.append(f"You use filler words frequently ({total_fillers} detected across recent sessions).")
    if all_candidate_messages and (no_metric_msgs / msg_count) >= 0.45:
        patterns.append("Your answers often lack measurable examples or concrete numbers.")
    if all_candidate_messages and (short_msgs / msg_count) >= 0.4:
        patterns.append("Some responses end too early before explaining the final result.")
    if clarity < 78:
        patterns.append("You can tighten phrasing to get to the headline point faster.")
    if confidence < 78:
        patterns.append("Maintain steadier openings and eye contact under follow-up questions.")
    if not patterns:
        patterns.append("Strong consistency across sessions — try raising difficulty with The Strict Recruiter!")

    metrics = [
        ("Answer clarity", clarity, "Practice the Zero-Filler Sprint inside Practice Arena.", "/arena"),
        ("Confidence", confidence, "Try a mock round with The Startup Founder to sharpen quick composure.", "/interviews"),
        ("Answer structure", structure, "Practice three STAR method questions today inside Adaptive Modules.", "/modules"),
    ]
    priority_area, _val, rec_exercise, action_url = min(metrics, key=lambda x: x[1])

    return {
        "sessions_analyzed": n,
        "clarity_score": clarity,
        "confidence_score": confidence,
        "structure_score": structure,
        "priority_area": priority_area,
        "recurring_patterns": patterns[:4],
        "recommended_exercise": rec_exercise,
        "action_url": action_url,
    }
