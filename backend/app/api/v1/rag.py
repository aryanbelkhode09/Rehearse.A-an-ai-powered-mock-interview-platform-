from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field

from app.api.deps import get_current_user
from app.models.user import User
from app.services.ml_scorer import ml_scorer
from app.services.rag_engine import rag_bank

router = APIRouter(prefix="/rag", tags=["rag-and-ml"])


class EvaluateAnswerRequest(BaseModel):
    question: str = Field(..., min_length=1, max_length=1000, description="Question code (e.g., T001) or free text")
    answer_text: str = Field(..., min_length=1, max_length=5000)
    interview_type: str | None = Field(default=None, max_length=30)


class ExtractSkillsRequest(BaseModel):
    text: str = Field(..., min_length=1, max_length=15000)


@router.get("/stats")
async def get_rag_and_ml_stats():
    """Return RAG Knowledge Bank counts and trained scikit-learn model metrics."""
    return {
        "knowledge_bank": rag_bank.stats(),
        "ml_model": ml_scorer.get_metadata(),
    }


@router.get("/questions")
async def list_knowledge_questions(
    interview_type: str | None = Query(default=None),
    difficulty: str | None = Query(default=None),
    q: str | None = Query(default=None),
):
    """Browse or TF-IDF-search the smart question & rubric bank."""
    items = rag_bank.list_questions(interview_type=interview_type, difficulty=difficulty, search=q)
    return {"count": len(items), "questions": items}


@router.get("/hints/{code}")
async def get_question_hints(code: str):
    """Return progressive Level 1-3 hints for a question code (e.g., B001, T001, H001)."""
    hints = rag_bank.get_hints(code.upper().strip())
    if not hints and code.upper().strip() not in rag_bank.question_by_code:
        raise HTTPException(status_code=404, detail=f"Question '{code}' not found in knowledge bank.")
    return {"code": code.upper().strip(), "hints": hints}


@router.post("/skills/extract")
async def extract_skills_with_aliases(payload: ExtractSkillsRequest):
    """Extract canonical skills using all 49 skills + 110 aliases."""
    skills = rag_bank.extract_canonical_skills(payload.text)
    return {"count": len(skills), "skills": skills}


@router.post("/evaluate")
async def evaluate_answer_with_ml_and_rag(
    payload: EvaluateAnswerRequest,
    _current_user: User = Depends(get_current_user),
):
    """Score a candidate answer using the RAG Rubric Bank + trained scikit-learn ML model."""
    return ml_scorer.predict(
        question=payload.question,
        answer_text=payload.answer_text,
        interview_type=payload.interview_type,
    )
