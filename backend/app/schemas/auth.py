from __future__ import annotations

from datetime import date, datetime

from pydantic import BaseModel, ConfigDict, EmailStr, Field


class UserRegisterRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=6, max_length=128)
    full_name: str = Field(min_length=2, max_length=120)
    role: str = Field(default="student", max_length=20)
    college: str | None = Field(default=None, max_length=200)
    graduation_year: int | None = Field(default=2026, ge=2020, le=2035)
    target_role: str | None = Field(default="Software Engineer", max_length=150)
    experience_level: str = Field(default="fresher", max_length=40)
    org_name: str | None = Field(default=None, max_length=200)
    org_website: str | None = Field(default=None, max_length=300)
    org_location: str | None = Field(default=None, max_length=150)
    org_description: str | None = Field(default=None, max_length=2000)


class UserLoginRequest(BaseModel):
    email: str = Field(min_length=3, max_length=255)
    password: str = Field(min_length=1, max_length=128)
    role: str | None = Field(default=None, max_length=20)


class UserProfileUpdateRequest(BaseModel):
    full_name: str | None = Field(default=None, min_length=2, max_length=120)
    college: str | None = Field(default=None, max_length=200)
    graduation_year: int | None = Field(default=None, ge=2020, le=2035)
    target_role: str | None = Field(default=None, max_length=150)
    experience_level: str | None = Field(default=None, max_length=40)
    avatar_url: str | None = Field(default=None, max_length=600000)
    org_name: str | None = Field(default=None, max_length=200)
    org_website: str | None = Field(default=None, max_length=300)
    org_location: str | None = Field(default=None, max_length=150)
    org_description: str | None = Field(default=None, max_length=2000)


class UserResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    email: str
    full_name: str
    auth_provider: str
    role: str = "student"
    college: str | None = None
    graduation_year: int | None = None
    target_role: str | None = None
    experience_level: str
    avatar_url: str | None = None
    org_name: str | None = None
    org_website: str | None = None
    org_location: str | None = None
    org_description: str | None = None
    xp_points: int
    current_streak: int
    longest_streak: int
    last_practice_date: date | None = None
    created_at: datetime


class AuthTokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserResponse
