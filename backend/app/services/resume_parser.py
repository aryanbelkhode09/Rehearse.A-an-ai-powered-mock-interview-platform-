from __future__ import annotations

import io
import re
from typing import Any

from docx import Document
from pypdf import PdfReader

from app.services.llm.client import llm_client

TECH_SKILLS_LEXICON = [
    "python", "javascript", "typescript", "react", "next.js", "nextjs", "node.js", "nodejs",
    "fastapi", "django", "flask", "express", "java", "spring boot", "c++", "c#", "go", "rust",
    "sql", "postgresql", "mysql", "mongodb", "redis", "graphql", "rest api", "rest apis",
    "docker", "kubernetes", "aws", "gcp", "azure", "git", "github actions", "ci/cd", "linux",
    "html", "css", "tailwind", "tailwindcss", "redux", "prisma", "sqlalchemy",
    "data structures", "algorithms", "system design", "oop", "dbms", "os", "computer networks",
    "machine learning", "deep learning", "nlp", "tensorflow", "pytorch", "pandas", "numpy",
    "scikit-learn", "langchain", "openai", "gemini", "pytest", "jest", "playwright", "figma",
    "microservices", "kafka", "websockets", "webrtc", "agile", "scrum", "unit testing",
]

ACTION_VERBS = {
    "built", "designed", "engineered", "developed", "implemented", "led", "optimized",
    "reduced", "increased", "launched", "automated", "architected", "deployed", "improved",
    "created", "delivered", "scaled", "migrated", "refactored", "analyzed", "achieved",
}


def extract_text_from_upload(filename: str, content: bytes) -> str:
    lower = filename.lower()
    if lower.endswith(".pdf"):
        reader = PdfReader(io.BytesIO(content))
        parts = [(page.extract_text() or "").strip() for page in reader.pages]
        return "\n\n".join(p for p in parts if p)
    if lower.endswith(".docx"):
        doc = Document(io.BytesIO(content))
        parts = [p.text.strip() for p in doc.paragraphs if p.text.strip()]
        for table in doc.tables:
            for row in table.rows:
                cells = [c.text.strip() for c in row.cells if c.text.strip()]
                if cells:
                    parts.append(" | ".join(cells))
        return "\n".join(parts)
    if lower.endswith(".txt"):
        return content.decode("utf-8", errors="ignore")
    raise ValueError("Unsupported file type. Please upload a PDF, DOCX, or TXT resume.")


def extract_skills_from_text(text: str) -> list[str]:
    lower = text.lower()
    found: list[str] = []
    seen: set[str] = set()
    # 1. Primary: RAG Knowledge Bank canonical skills + 110 aliases
    try:
        from app.services.rag_engine import rag_bank

        for canonical in rag_bank.extract_canonical_skills(text):
            key = canonical.lower()
            if key not in seen:
                seen.add(key)
                found.append(canonical)
    except Exception:
        pass
    # 2. Supplementary lexicon for extra web/AI terms
    for skill in TECH_SKILLS_LEXICON:
        pattern = r"(?<![a-z0-9])" + re.escape(skill) + r"(?![a-z0-9])"
        if re.search(pattern, lower):
            canonical = skill.upper() if skill in {"sql", "aws", "gcp", "nlp", "oop", "dbms", "os", "html", "css", "ci/cd", "rest api", "rest apis"} else skill.title()
            canonical = canonical.replace("Next.Js", "Next.js").replace("Node.Js", "Node.js").replace("Javascript", "JavaScript").replace("Typescript", "TypeScript").replace("Postgresql", "PostgreSQL").replace("Mongodb", "MongoDB").replace("Graphql", "GraphQL").replace("Tailwindcss", "Tailwind CSS").replace("Fastapi", "FastAPI").replace("Sqlalchemy", "SQLAlchemy").replace("C++", "C++").replace("C#", "C#")
            key = canonical.lower()
            if key not in seen:
                seen.add(key)
                found.append(canonical)
    return found


def parse_jd_skills(raw_text: str) -> dict[str, Any]:
    skills = extract_skills_from_text(raw_text)
    required = skills[: min(8, len(skills))]
    preferred = skills[min(8, len(skills)) : 16]
    words = re.findall(r"\b[A-Za-z][A-Za-z0-9+#.-]{3,}\b", raw_text)
    stopwords = {
        "with", "that", "this", "from", "have", "will", "your", "team", "work", "role",
        "experience", "strong", "skills", "good", "about", "years", "knowledge", "ability",
        "looking", "candidate", "responsibilities", "requirements", "preferred", "using",
        "build", "developing", "design", "software", "engineer", "company", "benefits",
    }
    freq: dict[str, int] = {}
    for w in words:
        lw = w.lower()
        if lw not in stopwords:
            freq[lw] = freq.get(lw, 0) + 1
    top_keywords = [k for k, _ in sorted(freq.items(), key=lambda kv: kv[1], reverse=True)[:12]]
    return {
        "required": required,
        "preferred": preferred,
        "keywords": top_keywords,
    }


def structured_resume_to_text(data: dict[str, Any]) -> str:
    lines: list[str] = []
    contact = data.get("contact") or {}
    for key in ("full_name", "email", "phone", "location", "linkedin", "github"):
        val = contact.get(key)
        if val:
            lines.append(str(val))
    if data.get("summary"):
        lines.append(f"\nSUMMARY\n{data['summary']}")
    for edu in data.get("education") or []:
        lines.append(
            f"EDUCATION: {edu.get('degree', '')} - {edu.get('institution', '')} ({edu.get('year', '')}) {edu.get('gpa', '')}"
        )
    for exp in data.get("experience") or []:
        lines.append(
            f"EXPERIENCE: {exp.get('role', '')} at {exp.get('company', '')} ({exp.get('duration', '')})"
        )
        for b in exp.get("bullets") or []:
            lines.append(f"- {b}")
    for proj in data.get("projects") or []:
        lines.append(f"PROJECT: {proj.get('name', '')} | {proj.get('tech_stack', '')}")
        if proj.get("description"):
            lines.append(str(proj["description"]))
        for b in proj.get("bullets") or []:
            lines.append(f"- {b}")
    skills = data.get("skills") or []
    if skills:
        lines.append("SKILLS: " + ", ".join(str(s) for s in skills))
    certs = data.get("certifications") or []
    if certs:
        lines.append("CERTIFICATIONS: " + ", ".join(str(c) for c in certs))
    return "\n".join(lines).strip()


def heuristic_parse_resume_to_structured(raw_text: str, title: str) -> dict[str, Any]:
    email_match = re.search(r"[\w.+-]+@[\w-]+\.[\w.-]+", raw_text)
    phone_match = re.search(r"(\+?\d[\d\s\-()]{8,16}\d)", raw_text)
    linkedin_match = re.search(r"(https?://(?:www\.)?linkedin\.com/[^\s]+|linkedin\.com/in/[^\s]+)", raw_text, re.I)
    github_match = re.search(r"(https?://(?:www\.)?github\.com/[^\s]+|github\.com/[^\s]+)", raw_text, re.I)
    first_line = next((l.strip() for l in raw_text.splitlines() if l.strip()), title)
    if len(first_line) > 60:
        first_line = title

    skills = extract_skills_from_text(raw_text)
    return {
        "contact": {
            "full_name": first_line,
            "email": email_match.group(0) if email_match else "",
            "phone": phone_match.group(0).strip() if phone_match else "",
            "location": "",
            "linkedin": linkedin_match.group(0) if linkedin_match else "",
            "github": github_match.group(0) if github_match else "",
        },
        "summary": " ".join(raw_text.split()[:35]) if raw_text.strip() else "",
        "education": [],
        "experience": [],
        "projects": [],
        "skills": skills,
        "certifications": [],
    }


def _heuristic_analyze(resume_text: str, jd_text: str | None) -> dict[str, Any]:
    resume_skills = extract_skills_from_text(resume_text)
    resume_skills_lower = {s.lower() for s in resume_skills}

    word_count = len(resume_text.split())
    has_email = bool(re.search(r"[\w.+-]+@[\w-]+\.[\w.-]+", resume_text))
    has_phone = bool(re.search(r"\d{8,}", re.sub(r"[\s\-()]", "", resume_text)))
    metric_hits = re.findall(r"\b\d+(?:\.\d+)?%|\b\d+\+?\s*(?:users|ms|x|requests|k|m|hours|days|projects)\b|\$\d+", resume_text, re.I)
    bullet_lines = [l.strip() for l in resume_text.splitlines() if l.strip().startswith(("-", "•", "*"))]
    strong_verbs = sum(
        1 for v in ACTION_VERBS if re.search(rf"\b{v}\b", resume_text, re.I)
    )

    matched_keywords: list[str] = []
    missing_keywords: list[str] = []
    jd_skills: list[str] = []

    if jd_text and jd_text.strip():
        jd_skills = extract_skills_from_text(jd_text)
        for sk in jd_skills:
            if sk.lower() in resume_skills_lower or sk.lower() in resume_text.lower():
                matched_keywords.append(sk)
            else:
                missing_keywords.append(sk)
        keyword_ratio = (len(matched_keywords) / len(jd_skills)) if jd_skills else 0.75
    else:
        matched_keywords = resume_skills[:10]
        keyword_ratio = min(1.0, len(resume_skills) / 8.0)

    # Calculate ATS score (0-100)
    score = 0
    score += int(keyword_ratio * 42)
    score += 12 if has_email else 0
    score += 8 if has_phone else 0
    score += min(14, len(metric_hits) * 4)
    score += min(12, strong_verbs * 2)
    score += 12 if 180 <= word_count <= 950 else (6 if word_count >= 90 else 3)
    ats_score = max(18, min(98, score))

    formatting_fixes: list[str] = []
    if not has_email or not has_phone:
        formatting_fixes.append("Add both a professional email address and phone number in your top contact header.")
    if word_count < 180:
        formatting_fixes.append("Your resume reads thin — add 2–3 quantified bullets under your top projects and internships.")
    elif word_count > 950:
        formatting_fixes.append("Trim descriptions to fit cleanly on 1 page (ideal for final-year student placement drives).")
    if len(bullet_lines) < 3:
        formatting_fixes.append("Use concise bullet points starting with strong action verbs instead of long paragraphs.")
    if "github" not in resume_text.lower():
        formatting_fixes.append("Include your GitHub or portfolio link so technical reviewers can verify live projects.")
    if not formatting_fixes:
        formatting_fixes.append("Great single-column structure! Keep section headers standard (Education, Experience, Projects, Skills).")

    impact_suggestions: list[dict[str, str]] = []
    if len(metric_hits) < 3:
        impact_suggestions.append({
            "before": "Built a full-stack web application using React and FastAPI.",
            "after": "Engineered a React + FastAPI web app serving 500+ test users, cutting API latency by 38% via indexed PostgreSQL queries.",
        })
        impact_suggestions.append({
            "before": "Worked on improving database queries and fixing bugs.",
            "after": "Optimized 12 slow SQL queries and resolved 18 production bugs, raising test coverage from 54% to 88%.",
        })
    else:
        impact_suggestions.append({
            "before": "Led the college coding club project team.",
            "after": "Led a 4-student engineering team to ship 3 hackathon demos on schedule, earning 1st place among 60+ teams.",
        })

    summary = (
        f"Strong ATS baseline ({ats_score}/100) with {len(matched_keywords)} matched skills"
        + (f" and {len(missing_keywords)} missing JD keywords to weave into projects." if missing_keywords else ".")
        if ats_score >= 70
        else f"Needs targeted polish ({ats_score}/100). Focus on adding missing JD keywords, quantified impact metrics, and crisp action-verb bullets."
    )

    return {
        "ats_score": ats_score,
        "summary": summary,
        "matched_keywords": matched_keywords,
        "missing_keywords": missing_keywords,
        "formatting_fixes": formatting_fixes,
        "impact_suggestions": impact_suggestions,
        "metrics_detected": len(metric_hits),
        "action_verbs_detected": strong_verbs,
        "word_count": word_count,
        "ai_provider": "heuristic",
    }


async def analyze_resume_against_jd(resume_text: str, jd_text: str | None) -> dict[str, Any]:
    fallback = _heuristic_analyze(resume_text, jd_text)
    if not llm_client.has_live_provider:
        return fallback

    prompt = f"""You are Rehearse.A!'s ATS Resume Analyser for college placement students.
Analyze this resume against the target Job Description (if provided).
Return ONLY valid JSON with keys:
- ats_score (integer 0-100)
- summary (string, 1-2 sentences)
- matched_keywords (array of strings)
- missing_keywords (array of strings)
- formatting_fixes (array of 3-5 concise strings)
- impact_suggestions (array of objects with "before" and "after" string keys showing quantified rewrites)

RESUME:
{resume_text[:5000]}

JOB DESCRIPTION:
{(jd_text or "General Software Engineer fresher placement role")[:3000]}
"""
    result = await llm_client.generate_json(prompt, fallback)
    result.setdefault("metrics_detected", fallback["metrics_detected"])
    result.setdefault("action_verbs_detected", fallback["action_verbs_detected"])
    result.setdefault("word_count", fallback["word_count"])
    result["ai_provider"] = "gemini" if result is not fallback else "heuristic"
    return result
