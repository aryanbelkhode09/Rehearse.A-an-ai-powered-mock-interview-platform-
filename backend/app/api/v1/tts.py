from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.responses import Response
from pydantic import BaseModel, Field

from app.api.deps import get_current_user
from app.models.user import User
from app.services.tts_service import list_persona_voices, synthesize_speech

router = APIRouter(prefix="/tts", tags=["tts"])


class TtsSpeakRequest(BaseModel):
    text: str = Field(..., min_length=1, max_length=2500)
    persona_id: str | None = Field(default="friendly_hr", max_length=64)
    anger_level: int = Field(default=0, ge=0, le=3)


@router.get("/voices")
async def get_tts_voices():
    """Return available persona-to-neural-voice mappings for Rehearse.A!"""
    return list_persona_voices()


@router.post("/speak")
async def speak_text(
    payload: TtsSpeakRequest,
    _current_user: User = Depends(get_current_user),
):
    """Synthesize spoken interviewer audio (MP3) using edge-tts.

    If edge-tts is unavailable or unreachable, responds with 503 so the client
    seamlessly falls back to browser speechSynthesis.
    """
    try:
        audio_bytes, voice_name = await synthesize_speech(
            text=payload.text,
            persona_id=payload.persona_id,
            anger_level=payload.anger_level,
        )
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(exc),
        ) from exc
    except RuntimeError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(exc),
        ) from exc

    return Response(
        content=audio_bytes,
        media_type="audio/mpeg",
        headers={
            "Cache-Control": "private, max-age=3600",
            "X-TTS-Engine": "edge-tts",
            "X-TTS-Voice": voice_name,
        },
    )
