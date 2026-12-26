from __future__ import annotations

import json
from pathlib import Path

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.rag import (
    RagCodingProblem,
    RagHint,
    RagQuestion,
    RagRubric,
    RagSkill,
    RagSkillAlias,
)

DATA_PATH = Path(__file__).resolve().parent.parent / "data" / "knowledge_bank.json"


async def seed_knowledge_bank(db: AsyncSession) -> None:
    """Idempotently load the complete Rehearse.A! RAG Knowledge Bank into the database."""
    if not DATA_PATH.exists():
        return

    data = json.loads(DATA_PATH.read_text(encoding="utf-8"))

    # 1. Skills
    existing_skills = {
        s.external_id: s
        for s in (await db.execute(select(RagSkill))).scalars().all()
    }
    skill_name_by_ext: dict[int, str] = {}
    for item in data.get("skills", []):
        ext_id = int(item["id"])
        skill_name_by_ext[ext_id] = item["name"]
        if ext_id not in existing_skills:
            s = RagSkill(
                external_id=ext_id,
                name=item["name"],
                category=item.get("category") or "general",
            )
            db.add(s)
            existing_skills[ext_id] = s
    await db.flush()

    # 2. Aliases
    existing_aliases = {
        a.alias.lower()
        for a in (await db.execute(select(RagSkillAlias))).scalars().all()
    }
    for item in data.get("skill_aliases", []):
        alias = str(item["alias"]).strip().lower()
        if alias in existing_aliases:
            continue
        skill = existing_skills.get(int(item["skill_id"]))
        if skill:
            db.add(RagSkillAlias(skill_id=skill.id, alias=alias))
            existing_aliases.add(alias)
    await db.flush()

    # 3. Questions + Rubrics + Hints
    existing_q_codes = {
        q.code for q in (await db.execute(select(RagQuestion))).scalars().all()
    }
    for item in data.get("questions", []):
        code = item["code"]
        if code in existing_q_codes:
            continue
        skill_ext = item.get("skill_id")
        q = RagQuestion(
            code=code,
            interview_type=item["interview_type"],
            difficulty=item["difficulty"],
            category=item.get("category") or "General",
            skill_name=skill_name_by_ext.get(int(skill_ext)) if skill_ext else None,
            question_text=item["question_text"],
            is_active=True,
        )
        db.add(q)
        await db.flush()

        for pos, rub in enumerate(item.get("rubrics", []), start=1):
            db.add(
                RagRubric(
                    question_id=q.id,
                    position=pos,
                    point_text=rub["text"],
                    weight=float(rub.get("weight", 1.0)),
                    keywords=list(rub.get("keywords") or []),
                )
            )
        for level, hint_text in enumerate(item.get("hints", []), start=1):
            if level <= 3 and hint_text:
                db.add(RagHint(question_id=q.id, level=level, hint_text=hint_text))
        existing_q_codes.add(code)

    # 4. Coding Problems
    existing_c_codes = {
        c.code for c in (await db.execute(select(RagCodingProblem))).scalars().all()
    }
    for item in data.get("coding_problems", []):
        code = item["code"]
        if code in existing_c_codes:
            continue
        db.add(
            RagCodingProblem(
                code=code,
                title=item["title"],
                difficulty=item["difficulty"],
                topic=item.get("topic") or "general",
                description=item["description"],
                starter_code=item.get("starter_code") or "",
                test_cases=list(item.get("test_cases") or []),
            )
        )
        existing_c_codes.add(code)

    await db.commit()
