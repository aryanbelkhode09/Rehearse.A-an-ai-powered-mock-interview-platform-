from __future__ import annotations

from collections.abc import AsyncGenerator

from sqlalchemy.ext.asyncio import (
    AsyncEngine,
    AsyncSession,
    async_sessionmaker,
    create_async_engine,
)
from sqlalchemy.orm import DeclarativeBase

from app.core.config import get_settings


class Base(DeclarativeBase):
    pass


def _build_engine() -> AsyncEngine:
    settings = get_settings()
    connect_args = {}
    if settings.database_url.startswith("sqlite"):
        connect_args = {"check_same_thread": False}
    return create_async_engine(
        settings.database_url,
        echo=False,
        future=True,
        connect_args=connect_args,
    )


engine = _build_engine()
AsyncSessionLocal = async_sessionmaker(
    bind=engine,
    class_=AsyncSession,
    expire_on_commit=False,
    autoflush=False,
)


async def get_db() -> AsyncGenerator[AsyncSession, None]:
    async with AsyncSessionLocal() as session:
        try:
            yield session
        finally:
            await session.close()


async def init_db() -> None:
    from sqlalchemy import text
    from app import models  # noqa: F401 — ensure all models are registered

    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
        settings = get_settings()
        if settings.database_url.startswith("sqlite"):
            cols_res = await conn.execute(text("PRAGMA table_info(interview_sessions)"))
            cols = {row[1] for row in cols_res.fetchall()}
            if "interviewer_mode" not in cols:
                await conn.execute(
                    text(
                        "ALTER TABLE interview_sessions "
                        "ADD COLUMN interviewer_mode VARCHAR(30) NOT NULL DEFAULT 'friendly_hr'"
                    )
                )

            user_cols_res = await conn.execute(text("PRAGMA table_info(users)"))
            user_cols = {row[1] for row in user_cols_res.fetchall()}
            for col_name, col_ddl in (
                ("role", "VARCHAR(20) NOT NULL DEFAULT 'student'"),
                ("org_name", "VARCHAR(200)"),
                ("org_website", "VARCHAR(300)"),
                ("org_location", "VARCHAR(150)"),
                ("org_description", "TEXT"),
            ):
                if col_name not in user_cols:
                    await conn.execute(
                        text(f"ALTER TABLE users ADD COLUMN {col_name} {col_ddl}")
                    )

            job_cols_res = await conn.execute(text("PRAGMA table_info(job_listings)"))
            job_cols = {row[1] for row in job_cols_res.fetchall()}
            for col_name, col_ddl in (
                ("posted_by_org_id", "VARCHAR(36)"),
                ("status", "VARCHAR(20) NOT NULL DEFAULT 'open'"),
            ):
                if col_name not in job_cols:
                    await conn.execute(
                        text(f"ALTER TABLE job_listings ADD COLUMN {col_name} {col_ddl}")
                    )
