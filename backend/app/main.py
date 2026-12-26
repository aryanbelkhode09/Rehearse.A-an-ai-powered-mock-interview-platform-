from __future__ import annotations

from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.v1 import (
    arena,
    auth,
    career,
    chat,
    code_exec,
    dashboard,
    interviews,
    interviews_intel,
    interviews_live,
    jds,
    modules,
    notifications,
    org,
    rag,
    resumes,
    roadmap,
    tts,
    ws_interview,
)
from app.core.config import get_settings
from app.core.database import AsyncSessionLocal, init_db
from app.seed.seed_data import seed_database
from app.seed.seed_knowledge_bank import seed_knowledge_bank
from app.seed.seed_org import seed_org_data
from app.seed.seed_phase2_4 import seed_phase2_and_4_data
from app.seed.seed_phase5 import seed_phase5_data


@asynccontextmanager
async def lifespan(_app: FastAPI):
    await init_db()
    async with AsyncSessionLocal() as session:
        await seed_database(session)
        await seed_phase2_and_4_data(session)
        await seed_phase5_data(session)
        await seed_org_data(session)
        await seed_knowledge_bank(session)
    yield


def create_app() -> FastAPI:
    settings = get_settings()
    app = FastAPI(
        title="Rehearse.A! API",
        description="Backend API for Rehearse.A! — AI-powered Voice Mock Interview Agent",
        version="0.1.0",
        lifespan=lifespan,
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origin_list,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    @app.get("/health", tags=["health"])
    async def health_check():
        return {"status": "ok", "app": settings.app_name, "phases_ready": [1, 2, 3, 4, 5]}

    api_prefix = "/api/v1"
    app.include_router(auth.router, prefix=api_prefix)
    app.include_router(dashboard.router, prefix=api_prefix)
    app.include_router(notifications.router, prefix=api_prefix)
    app.include_router(jds.router, prefix=api_prefix)
    app.include_router(resumes.router, prefix=api_prefix)
    app.include_router(interviews.router, prefix=api_prefix)
    app.include_router(interviews_intel.router, prefix=api_prefix)
    app.include_router(interviews_live.router, prefix=api_prefix)
    app.include_router(code_exec.router, prefix=api_prefix)
    app.include_router(modules.router, prefix=api_prefix)
    app.include_router(arena.router, prefix=api_prefix)
    app.include_router(career.router, prefix=api_prefix)
    app.include_router(org.router, prefix=api_prefix)
    app.include_router(rag.router, prefix=api_prefix)
    app.include_router(roadmap.router, prefix=api_prefix)
    app.include_router(chat.router, prefix=api_prefix)
    app.include_router(tts.router, prefix=api_prefix)
    app.include_router(ws_interview.router)

    return app


app = create_app()
