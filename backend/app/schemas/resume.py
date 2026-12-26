from __future__ import annotations

from datetime import datetime
from typing import Any

from pydantic import BaseModel, ConfigDict, Field


class JobDescriptionCreate(BaseModel):
    title: str = Field(min_length=2, max_length=200)
    company: str | None = Field(default=None, max_length=150)
    raw_text: str = Field(min_length=20)
    difficulty: str = Field(default="medium", max_length=30)


class JobDescriptionResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    title: str
    company: str | None = None
    raw_text: str
    parsed_skills: dict[str, Any]
    difficulty: str
    created_at: datetime


class ResumeBuilderPayload(BaseModel):
    title: str = Field(min_length=2, max_length=200)
    structured_data: dict[str, Any]
    target_jd_id: str | None = None
    is_primary: bool = False


class ResumeUpdatePayload(BaseModel):
    title: str | None = Field(default=None, min_length=2, max_length=200)
    structured_data: dict[str, Any] | None = None
    raw_text: str | None = None
    target_jd_id: str | None = None
    is_primary: bool | None = None


class ResumeAnalyzeRequest(BaseModel):
    jd_id: str | None = None
    jd_text: str | None = None


class ResumeResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    title: str
    source_type: str
    file_url: str | None = None
    raw_text: str
    structured_data: dict[str, Any]
    target_jd_id: str | None = None
    ats_score: int | None = None
    analysis_feedback: dict[str, Any]
    is_primary: bool
    created_at: datetime
    updated_at: datetime
