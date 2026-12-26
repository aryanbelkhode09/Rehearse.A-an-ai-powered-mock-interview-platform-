from __future__ import annotations

from datetime import date, datetime

from sqlalchemy import Date, DateTime, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base
from app.models.common import new_uuid, utc_now


class User(Base):
    __tablename__ = "users"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True, nullable=False)
    password_hash: Mapped[str | None] = mapped_column(String(255), nullable=True)
    full_name: Mapped[str] = mapped_column(String(120), nullable=False)
    auth_provider: Mapped[str] = mapped_column(String(30), default="local", nullable=False)
    role: Mapped[str] = mapped_column(String(20), default="student", nullable=False)

    college: Mapped[str | None] = mapped_column(String(200), nullable=True)
    graduation_year: Mapped[int | None] = mapped_column(Integer, nullable=True)
    target_role: Mapped[str | None] = mapped_column(String(150), nullable=True)
    experience_level: Mapped[str] = mapped_column(String(40), default="fresher", nullable=False)
    avatar_url: Mapped[str | None] = mapped_column(Text, nullable=True)

    # Organization profile fields (used when role == "organization")
    org_name: Mapped[str | None] = mapped_column(String(200), nullable=True)
    org_website: Mapped[str | None] = mapped_column(String(300), nullable=True)
    org_location: Mapped[str | None] = mapped_column(String(150), nullable=True)
    org_description: Mapped[str | None] = mapped_column(Text, nullable=True)

    xp_points: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    current_streak: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    longest_streak: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    last_practice_date: Mapped[date | None] = mapped_column(Date, nullable=True)

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False
    )
