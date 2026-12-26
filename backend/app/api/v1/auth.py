from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user
from app.core.database import get_db
from app.core.security import create_access_token, hash_password, verify_password
from app.models.gamification import Notification
from app.models.roadmap import CareerRoadmap
from app.models.user import User
from app.services.roadmap_engine import generate_dream_roadmap
from app.schemas.auth import (
    AuthTokenResponse,
    UserLoginRequest,
    UserProfileUpdateRequest,
    UserRegisterRequest,
    UserResponse,
)

router = APIRouter(prefix="/auth", tags=["auth"])


@router.post("/register", response_model=AuthTokenResponse, status_code=status.HTTP_201_CREATED)
async def register(payload: UserRegisterRequest, db: AsyncSession = Depends(get_db)):
    email = payload.email.lower().strip()
    existing = await db.execute(select(User).where(User.email == email))
    if existing.scalar_one_or_none():
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email already exists.",
        )

    role = payload.role.strip().lower() if payload.role else "student"
    if role not in ("student", "organization"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Role must be 'student' or 'organization'.",
        )

    user = User(
        email=email,
        password_hash=hash_password(payload.password),
        full_name=payload.full_name.strip(),
        role=role,
        college=payload.college.strip() if payload.college else None,
        graduation_year=payload.graduation_year if role == "student" else None,
        target_role=payload.target_role.strip() if (payload.target_role and role == "student") else (None if role == "organization" else "Software Engineer"),
        experience_level=payload.experience_level,
        org_name=(payload.org_name.strip() if payload.org_name else payload.full_name.strip()) if role == "organization" else None,
        org_website=payload.org_website.strip() if payload.org_website else None,
        org_location=payload.org_location.strip() if payload.org_location else None,
        org_description=payload.org_description.strip() if payload.org_description else None,
        xp_points=25 if role == "student" else 0,
        current_streak=0,
        longest_streak=0,
    )
    db.add(user)
    await db.flush()

    if role == "student":
        student_target_role = user.target_role or "Software Engineer"
        raw_level = (user.experience_level or "beginner").strip().lower()
        roadmap_level = (
            raw_level if raw_level in ("beginner", "intermediate", "advanced") else "beginner"
        )
        stages = await generate_dream_roadmap(
            dream_role=student_target_role,
            current_level=roadmap_level,
            duration_weeks=8,
            use_llm=False,
        )
        db.add(
            CareerRoadmap(
                user_id=user.id,
                dream_role=student_target_role,
                current_level=roadmap_level,
                duration_weeks=8,
                stages=stages,
                completed_task_ids=[],
            )
        )

    welcome_notification = Notification(
        user_id=user.id,
        title=(
            f"Your {user.target_role or 'Software Engineer'} Roadmap is Ready!"
            if role == "student"
            else "Welcome, Organization Partner!"
        ),
        body=(
            f"We generated a personalized 8-week Basic-to-Advanced roadmap for {user.target_role or 'Software Engineer'}. Check your milestones and start your first mock interview."
            if role == "student"
            else "Post your first vacancy to start receiving ranked student resumes matched by AI."
        ),
        category="streak" if role == "student" else "career",
        action_url="/roadmap" if role == "student" else "/org/vacancies",
    )
    db.add(welcome_notification)
    await db.commit()
    await db.refresh(user)

    token = create_access_token(user.id, {"email": user.email, "role": user.role})
    return AuthTokenResponse(access_token=token, user=UserResponse.model_validate(user))


@router.post("/login", response_model=AuthTokenResponse)
async def login(payload: UserLoginRequest, db: AsyncSession = Depends(get_db)):
    email = payload.email.lower().strip()
    result = await db.execute(select(User).where(User.email == email))
    user = result.scalar_one_or_none()
    if not user or not user.password_hash or not verify_password(payload.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
        )

    if payload.role:
        expected = payload.role.strip().lower()
        actual = (user.role or "student").lower()
        if expected in ("student", "organization") and expected != actual:
            label = "Organization" if actual == "organization" else "Student"
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"This account is registered as a {label}. Please switch to {label} sign in.",
            )

    token = create_access_token(user.id, {"email": user.email, "role": user.role})
    return AuthTokenResponse(access_token=token, user=UserResponse.model_validate(user))


@router.get("/me", response_model=UserResponse)
async def get_me(current_user: User = Depends(get_current_user)):
    return UserResponse.model_validate(current_user)


@router.patch("/me", response_model=UserResponse)
async def update_me(
    payload: UserProfileUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    update_data = payload.model_dump(exclude_unset=True)
    for field, value in update_data.items():
        if isinstance(value, str):
            value = value.strip()
            if field == "avatar_url" and value and not (
                value.startswith("data:image/")
                or value.startswith("http://")
                or value.startswith("https://")
                or (value.startswith("/avatars/") and ".." not in value)
            ):
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Invalid avatar image format.",
                )
        setattr(current_user, field, value)

    await db.commit()
    await db.refresh(current_user)
    return UserResponse.model_validate(current_user)
