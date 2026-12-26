from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user
from app.core.database import get_db
from app.models.arena import CodeSubmission
from app.models.interview import InterviewRound
from app.models.user import User
from app.schemas.interview_live import CodeExecuteRequest, CodeExecuteResponse
from app.services.code_runner import execute_code_safely

router = APIRouter(prefix="/code", tags=["code-execution"])


@router.post("/execute", response_model=CodeExecuteResponse)
async def execute_code(
    payload: CodeExecuteRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    test_cases = payload.test_cases
    if payload.round_id and not test_cases:
        round_row = (
            await db.execute(
                select(InterviewRound).where(InterviewRound.id == payload.round_id)
            )
        ).scalar_one_or_none()
        if round_row and round_row.coding_prompt:
            test_cases = round_row.coding_prompt.get("test_cases")

    result = await execute_code_safely(
        language=payload.language,
        source_code=payload.source_code,
        test_cases=test_cases,
    )

    sub = CodeSubmission(
        user_id=current_user.id,
        round_id=payload.round_id,
        language=payload.language.lower(),
        source_code=payload.source_code,
        stdout=result["stdout"],
        stderr=result["stderr"],
        passed_tests=result["passed_tests"],
        total_tests=result["total_tests"],
        runtime_ms=result["runtime_ms"],
        status=result["status"],
    )
    db.add(sub)
    await db.commit()
    await db.refresh(sub)

    return CodeExecuteResponse(
        id=sub.id,
        language=sub.language,
        stdout=sub.stdout,
        stderr=sub.stderr,
        passed_tests=sub.passed_tests,
        total_tests=sub.total_tests,
        runtime_ms=sub.runtime_ms or 0,
        status=sub.status,
        engine=result["engine"],
    )
