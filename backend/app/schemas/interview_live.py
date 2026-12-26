from __future__ import annotations

from datetime import datetime
from typing import Any

from pydantic import BaseModel, Field


class CreateInterviewSessionRequest(BaseModel):
    role_title: str = Field(min_length=2, max_length=200)
    interviewer_mode: str = Field(default="friendly_hr")
    resume_id: str | None = None
    jd_id: str | None = None


class CandidateMessageRequest(BaseModel):
    content: str = Field(min_length=1, max_length=4000)
    duration_ms: int | None = Field(default=None, ge=0)


class ProctoringEventRequest(BaseModel):
    event_type: str = Field(
        pattern="^(tab_switch|window_blur|fullscreen_exit|face_missing|multiple_faces|looking_away|screenshare_stopped)$"
    )
    severity: str = Field(default="warning", pattern="^(info|warning|critical)$")
    metadata: dict[str, Any] = Field(default_factory=dict)


class CodeExecuteRequest(BaseModel):
    round_id: str | None = None
    language: str = Field(default="python")
    source_code: str = Field(min_length=1, max_length=20000)
    test_cases: list[dict[str, Any]] | None = None


class CodeExecuteResponse(BaseModel):
    id: str | None = None
    language: str
    stdout: str
    stderr: str
    passed_tests: int
    total_tests: int
    runtime_ms: int
    status: str
    engine: str


class LiveRoundOut(BaseModel):
    id: str
    round_number: int
    round_type: str
    status: str
    round_score: float | None = None
    coding_prompt: dict[str, Any] | None = None
    messages: list[dict[str, Any]] = Field(default_factory=list)


class LiveSessionStateOut(BaseModel):
    id: str
    role_title: str
    interviewer_mode: str = "friendly_hr"
    persona: dict[str, Any] = Field(default_factory=dict)
    status: str
    current_round: int
    integrity_score: int
    started_at: datetime | None = None
    rounds: list[LiveRoundOut]
    proctoring_events: list[dict[str, Any]]
