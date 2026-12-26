from __future__ import annotations

from datetime import datetime
from typing import Any

from pydantic import BaseModel, ConfigDict, Field


class SoftSkillWindowIn(BaseModel):
    round_id: str | None = None
    window_start_sec: int = Field(ge=0)
    window_end_sec: int = Field(ge=0)
    eye_contact_pct: float = Field(ge=0, le=100)
    posture_score: float = Field(ge=0, le=100)
    gesture_score: float = Field(ge=0, le=100)
    face_detected_pct: float = Field(ge=0, le=100, default=100.0)
    head_pose_avg: dict[str, float] = Field(default_factory=dict)


class SoftSkillMetricOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    round_id: str
    window_start_sec: int
    window_end_sec: int
    eye_contact_pct: float
    posture_score: float
    gesture_score: float
    face_detected_pct: float
    head_pose_avg: dict[str, float]


class InterviewMessageOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    round_id: str
    sender: str
    content: str
    speaking_wpm: int | None = None
    filler_word_count: int
    filler_words: dict[str, int]
    duration_ms: int | None = None
    created_at: datetime


class ProctoringEventOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    session_id: str
    round_id: str | None = None
    event_type: str
    severity: str
    event_metadata: dict[str, Any]
    occurred_at: datetime


class InterviewRoundReportOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    round_number: int
    round_type: str
    status: str
    round_score: float | None = None
    subscores: dict[str, Any]
    feedback_summary: str | None = None
    strengths: list[str]
    improvements: list[str]
    duration_sec: int
    messages: list[InterviewMessageOut] = Field(default_factory=list)


class InterviewSessionListItem(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    role_title: str
    status: str
    overall_score: float | None = None
    technical_score: float | None = None
    communication_score: float | None = None
    clarity_score: float | None = None
    confidence_score: float | None = None
    integrity_score: int
    created_at: datetime


class InterviewReportOut(BaseModel):
    id: str
    role_title: str
    status: str
    overall_score: float | None = None
    technical_score: float | None = None
    communication_score: float | None = None
    clarity_score: float | None = None
    confidence_score: float | None = None
    integrity_score: int
    soft_skill_summary: dict[str, Any]
    created_at: datetime
    ended_at: datetime | None = None
    rounds: list[InterviewRoundReportOut]
    soft_skill_timeline: list[SoftSkillMetricOut]
    proctoring_events: list[ProctoringEventOut]
    actionable_tips: list[str]
