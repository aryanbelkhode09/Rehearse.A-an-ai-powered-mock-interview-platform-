from __future__ import annotations

from datetime import datetime
from typing import Any

from sqlalchemy import DateTime, Float, ForeignKey, Index, Integer, JSON, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base
from app.models.common import new_uuid, utc_now


class InterviewSession(Base):
    __tablename__ = "interview_sessions"
    __table_args__ = (
        Index("ix_interview_sessions_user_created", "user_id", "created_at"),
    )

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    user_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    resume_id: Mapped[str | None] = mapped_column(
        String(36), ForeignKey("resumes.id", ondelete="SET NULL"), nullable=True
    )
    jd_id: Mapped[str | None] = mapped_column(
        String(36), ForeignKey("job_descriptions.id", ondelete="SET NULL"), nullable=True
    )
    role_title: Mapped[str] = mapped_column(String(200), nullable=False)
    interviewer_mode: Mapped[str] = mapped_column(String(30), default="friendly_hr", nullable=False)
    status: Mapped[str] = mapped_column(String(30), default="setup", nullable=False)
    current_round: Mapped[int] = mapped_column(Integer, default=1, nullable=False)

    overall_score: Mapped[float | None] = mapped_column(Float, nullable=True)
    technical_score: Mapped[float | None] = mapped_column(Float, nullable=True)
    communication_score: Mapped[float | None] = mapped_column(Float, nullable=True)
    clarity_score: Mapped[float | None] = mapped_column(Float, nullable=True)
    confidence_score: Mapped[float | None] = mapped_column(Float, nullable=True)
    integrity_score: Mapped[int] = mapped_column(Integer, default=100, nullable=False)
    soft_skill_summary: Mapped[dict[str, Any]] = mapped_column(JSON, default=dict, nullable=False)
    pdf_report_url: Mapped[str | None] = mapped_column(String(500), nullable=True)

    started_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    ended_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, nullable=False
    )


class InterviewRound(Base):
    __tablename__ = "interview_rounds"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    session_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("interview_sessions.id", ondelete="CASCADE"), index=True, nullable=False
    )
    round_number: Mapped[int] = mapped_column(Integer, nullable=False)
    round_type: Mapped[str] = mapped_column(String(30), nullable=False)  # hr | technical | managerial
    status: Mapped[str] = mapped_column(String(30), default="pending", nullable=False)
    round_score: Mapped[float | None] = mapped_column(Float, nullable=True)
    subscores: Mapped[dict[str, Any]] = mapped_column(JSON, default=dict, nullable=False)
    coding_prompt: Mapped[dict[str, Any] | None] = mapped_column(JSON, nullable=True)
    feedback_summary: Mapped[str | None] = mapped_column(Text, nullable=True)
    strengths: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)
    improvements: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)
    duration_sec: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    started_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    ended_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class InterviewMessage(Base):
    __tablename__ = "interview_messages"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    round_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("interview_rounds.id", ondelete="CASCADE"), index=True, nullable=False
    )
    sender: Mapped[str] = mapped_column(String(20), nullable=False)  # interviewer | candidate | system
    content: Mapped[str] = mapped_column(Text, nullable=False)
    speaking_wpm: Mapped[int | None] = mapped_column(Integer, nullable=True)
    filler_word_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    filler_words: Mapped[dict[str, int]] = mapped_column(JSON, default=dict, nullable=False)
    duration_ms: Mapped[int | None] = mapped_column(Integer, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, nullable=False
    )


class ProctoringEvent(Base):
    __tablename__ = "proctoring_events"
    __table_args__ = (
        Index("ix_proctoring_session_occurred", "session_id", "occurred_at"),
    )

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    session_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("interview_sessions.id", ondelete="CASCADE"), nullable=False
    )
    round_id: Mapped[str | None] = mapped_column(
        String(36), ForeignKey("interview_rounds.id", ondelete="SET NULL"), nullable=True
    )
    event_type: Mapped[str] = mapped_column(String(50), nullable=False)
    severity: Mapped[str] = mapped_column(String(20), default="warning", nullable=False)
    event_metadata: Mapped[dict[str, Any]] = mapped_column("metadata", JSON, default=dict, nullable=False)
    occurred_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, nullable=False
    )


class SoftSkillMetric(Base):
    __tablename__ = "soft_skill_metrics"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    round_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("interview_rounds.id", ondelete="CASCADE"), index=True, nullable=False
    )
    window_start_sec: Mapped[int] = mapped_column(Integer, nullable=False)
    window_end_sec: Mapped[int] = mapped_column(Integer, nullable=False)
    eye_contact_pct: Mapped[float] = mapped_column(Float, nullable=False)
    posture_score: Mapped[float] = mapped_column(Float, nullable=False)
    gesture_score: Mapped[float] = mapped_column(Float, nullable=False)
    face_detected_pct: Mapped[float] = mapped_column(Float, nullable=False)
    head_pose_avg: Mapped[dict[str, float]] = mapped_column(JSON, default=dict, nullable=False)
