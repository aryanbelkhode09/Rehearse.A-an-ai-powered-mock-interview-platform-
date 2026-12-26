from __future__ import annotations

from datetime import date, datetime
from typing import Any

from pydantic import BaseModel, ConfigDict


class ScoreTrendPoint(BaseModel):
    session_id: str
    label: str
    date: str
    role_title: str
    overall: float
    technical: float
    communication: float
    clarity: float
    confidence: float


class RoundBreakdownPoint(BaseModel):
    round_type: str
    label: str
    average_score: float
    sessions_count: int


class WeakAreaItem(BaseModel):
    area: str
    score: float
    gap: float
    recommendation: str
    module_id: str | None = None


class BadgeItem(BaseModel):
    id: str
    code: str
    name: str
    description: str
    category: str
    icon: str
    earned: bool
    earned_at: datetime | None = None


class StreakDayItem(BaseModel):
    date: date
    active: bool
    xp_earned: int
    activities: list[str]


class AdaptiveModulePreview(BaseModel):
    id: str
    title: str
    weak_area_tag: str
    module_type: str
    estimated_min: int
    xp_reward: int
    status: str
    description: str


class RecentSessionItem(BaseModel):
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


class DashboardSummaryResponse(BaseModel):
    total_sessions: int
    average_score: float
    score_delta: float
    average_integrity: float
    xp_points: int
    level: int
    next_level_xp: int
    current_streak: int
    longest_streak: int
    modules_completed: int
    modules_total: int
    badges_earned: int
    badges_total: int
    score_trends: list[ScoreTrendPoint]
    round_breakdown: list[RoundBreakdownPoint]
    weak_areas: list[WeakAreaItem]
    recent_sessions: list[RecentSessionItem]
    adaptive_modules: list[AdaptiveModulePreview]
    badges: list[BadgeItem]
    streak_calendar: list[StreakDayItem]


class NotificationResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    title: str
    body: str
    category: str
    action_url: str | None = None
    is_read: bool
    created_at: datetime


class NotificationsListResponse(BaseModel):
    unread_count: int
    items: list[NotificationResponse]
