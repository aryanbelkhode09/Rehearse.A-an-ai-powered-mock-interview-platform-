from __future__ import annotations

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
from sqlalchemy import asc, delete, desc, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user
from app.core.database import get_db
from app.models.chat import ChatMessage
from app.models.user import User
from app.services.coach_bot import generate_coach_reply

router = APIRouter(prefix="/chat", tags=["ai-coach-chatbot"])


class ChatMessageIn(BaseModel):
    content: str = Field(min_length=1, max_length=2000)


def _serialize(msg: ChatMessage) -> dict:
    return {
        "id": msg.id,
        "role": msg.role,
        "content": msg.content,
        "suggested_actions": msg.suggested_actions or [],
        "created_at": msg.created_at.isoformat(),
    }


@router.get("/history")
async def get_chat_history(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    msgs = list(
        (
            await db.execute(
                select(ChatMessage)
                .where(ChatMessage.user_id == current_user.id)
                .order_by(asc(ChatMessage.created_at))
                .limit(60)
            )
        )
        .scalars()
        .all()
    )
    if not msgs:
        first_name = current_user.full_name.split()[0] if current_user.full_name else "there"
        greeting = ChatMessage(
            user_id=current_user.id,
            role="assistant",
            content=(
                f"Hey {first_name}! I'm your **Rehearse.A! AI Coach**. "
                "I can inspect your interview scores, flag resume ATS gaps, coach STAR answers, "
                "or build a quick study plan for today. What should we tackle first?"
            ),
            suggested_actions=[
                {"label": "Check my weak areas", "href": "/reports"},
                {"label": "Open Resume & JD", "href": "/resumes"},
                {"label": "Launch Mock Interview", "href": "/interviews"},
            ],
        )
        db.add(greeting)
        await db.commit()
        await db.refresh(greeting)
        msgs = [greeting]

    return {"messages": [_serialize(m) for m in msgs]}


@router.post("/message")
async def send_chat_message(
    payload: ChatMessageIn,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    recent_rows = list(
        (
            await db.execute(
                select(ChatMessage)
                .where(ChatMessage.user_id == current_user.id)
                .order_by(desc(ChatMessage.created_at))
                .limit(8)
            )
        )
        .scalars()
        .all()
    )
    recent_history = [
        {"role": m.role, "content": m.content} for m in reversed(recent_rows)
    ]

    user_msg = ChatMessage(
        user_id=current_user.id,
        role="user",
        content=payload.content.strip(),
        suggested_actions=[],
    )
    db.add(user_msg)
    await db.flush()

    reply_text, actions = await generate_coach_reply(
        db=db,
        user=current_user,
        user_message=payload.content.strip(),
        recent_history=recent_history,
    )
    bot_msg = ChatMessage(
        user_id=current_user.id,
        role="assistant",
        content=reply_text,
        suggested_actions=actions,
    )
    db.add(bot_msg)
    await db.commit()
    await db.refresh(user_msg)
    await db.refresh(bot_msg)

    return {
        "user_message": _serialize(user_msg),
        "assistant_message": _serialize(bot_msg),
    }


@router.delete("/history")
async def clear_chat_history(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    await db.execute(delete(ChatMessage).where(ChatMessage.user_id == current_user.id))
    await db.commit()
    return {"cleared": True}
