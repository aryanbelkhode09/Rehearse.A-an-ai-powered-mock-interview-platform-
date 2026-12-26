from __future__ import annotations

from datetime import datetime, timedelta, timezone

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.arena import ArenaChallenge
from app.models.career import JobListing

ARENA_CHALLENGES = [
    {
        "slug": "sliding-window-max-sum",
        "title": "Sliding Window Max Sum",
        "category": "timed_coding",
        "difficulty": "easy",
        "prompt_text": (
            "Given an array of integers `nums` and an integer `k`, return the maximum sum "
            "of any contiguous subarray of size `k`. Example: nums=[2,1,5,1,3,2], k=3 → 9."
        ),
        "starter_code": None,
        "test_cases": [
            {"input": "nums=[2,1,5,1,3,2], k=3", "expected": "9"},
            {"input": "nums=[2,3,4,1,5], k=2", "expected": "7"},
        ],
        "time_limit_sec": 300,
        "xp_reward": 50,
    },
    {
        "slug": "first-unique-char",
        "title": "First Non-Repeating Character",
        "category": "timed_coding",
        "difficulty": "medium",
        "prompt_text": (
            "Given a string `s`, return the index of the first non-repeating character, "
            "or -1 if none exists. Write your complete solution from scratch."
        ),
        "starter_code": None,
        "test_cases": [
            {"input": "s='leetcode'", "expected": "0"},
            {"input": "s='aabb'", "expected": "-1"},
        ],
        "time_limit_sec": 360,
        "xp_reward": 60,
    },
    {
        "slug": "debug-binary-search",
        "title": "Binary Search: Edge-Case Safe",
        "category": "debugging",
        "difficulty": "easy",
        "prompt_text": (
            "Implement binary search from scratch so it handles the last element, single-element arrays, "
            "and missing targets without infinite loops. Return the index of `target` (or -1)."
        ),
        "starter_code": None,
        "test_cases": [
            {"input": "nums=[1,3,5,7,9], target=7", "expected": "3"},
            {"input": "nums=[1,3,5,7,9], target=9", "expected": "4"},
        ],
        "time_limit_sec": 240,
        "xp_reward": 45,
    },
    {
        "slug": "debug-mutable-default",
        "title": "Python Safe Default List Pattern",
        "category": "debugging",
        "difficulty": "medium",
        "prompt_text": (
            "Write `add_item(item, bucket=None)` from scratch so each call without a bucket starts "
            "with a fresh empty list instead of leaking items across calls. Print `add_item('b')` after `add_item('a')`."
        ),
        "starter_code": None,
        "test_cases": [
            {"input": "add_item('a'); add_item('b')", "expected": "['b']"},
        ],
        "time_limit_sec": 180,
        "xp_reward": 40,
    },
    {
        "slug": "extempore-api-rate-limit",
        "title": "Extempore: Explain Rate Limiting to a PM",
        "category": "extempore",
        "difficulty": "medium",
        "prompt_text": (
            "You have 60 seconds. Explain what API rate limiting is, why it matters during a "
            "product launch spike, and one trade-off — without heavy jargon."
        ),
        "starter_code": None,
        "test_cases": None,
        "time_limit_sec": 60,
        "xp_reward": 40,
    },
    {
        "slug": "filler-project-intro",
        "title": "Zero-Filler Project Elevator Pitch",
        "category": "filler_elimination",
        "difficulty": "easy",
        "prompt_text": (
            "Deliver a 45-second pitch of your strongest college project with ZERO filler words "
            "(avoid 'um', 'uh', 'like', 'basically', 'actually', 'you know'). Pause silently instead!"
        ),
        "starter_code": None,
        "test_cases": None,
        "time_limit_sec": 60,
        "xp_reward": 45,
    },
]

SEED_JOBS = [
    {
        "external_id": "seed-novacloud-sde",
        "title": "Full-Stack Software Engineer (2026 Grad)",
        "company": "NovaCloud Systems",
        "location": "Bengaluru, India",
        "work_mode": "hybrid",
        "job_type": "full_time",
        "required_skills": ["TypeScript", "React", "Next.js", "Python", "FastAPI", "PostgreSQL", "Docker", "Git"],
        "description": "Build customer-facing SaaS dashboards and scalable FastAPI services with our core product engineering team.",
        "apply_url": None,
    },
    {
        "external_id": "seed-finpulse-intern",
        "title": "Backend Engineering Intern (Python)",
        "company": "FinPulse Labs",
        "location": "Remote",
        "work_mode": "remote",
        "job_type": "internship",
        "required_skills": ["Python", "FastAPI", "PostgreSQL", "REST APIs", "Redis", "Git", "SQL"],
        "description": "Work on high-throughput fintech APIs, query optimization, and automated test suites.",
        "apply_url": None,
    },
    {
        "external_id": "seed-pixelcraft-fe",
        "title": "Frontend Developer — Campus Drive",
        "company": "PixelCraft Studio",
        "location": "Hyderabad, India",
        "work_mode": "hybrid",
        "job_type": "full_time",
        "required_skills": ["JavaScript", "TypeScript", "React", "Next.js", "HTML", "CSS", "Tailwind CSS", "Git"],
        "description": "Craft responsive, accessible React and Next.js interfaces for enterprise design systems.",
        "apply_url": None,
    },
    {
        "external_id": "seed-datanest-ml",
        "title": "Applied AI / ML Intern",
        "company": "DataNest AI",
        "location": "Pune, India",
        "work_mode": "hybrid",
        "job_type": "internship",
        "required_skills": ["Python", "Machine Learning", "Pandas", "NumPy", "NLP", "REST APIs", "SQL"],
        "description": "Prototype LLM evaluation pipelines, prompt experiments, and lightweight inference APIs.",
        "apply_url": None,
    },
    {
        "external_id": "seed-scaleops-devops",
        "title": "Cloud & DevOps Trainee",
        "company": "ScaleOps India",
        "location": "Noida, India",
        "work_mode": "onsite",
        "job_type": "full_time",
        "required_skills": ["Docker", "Kubernetes", "AWS", "Linux", "CI/CD", "Python", "Git"],
        "description": "Automate deployment workflows, observability dashboards, and container orchestration on AWS.",
        "apply_url": None,
    },
    {
        "external_id": "seed-bytebridge-sde",
        "title": "Software Development Engineer I",
        "company": "ByteBridge Tech",
        "location": "Remote",
        "work_mode": "remote",
        "job_type": "full_time",
        "required_skills": ["Data Structures", "Algorithms", "Python", "JavaScript", "React", "SQL", "System Design", "Git"],
        "description": "Own end-to-end features across web apps, backend APIs, and distributed caching layers.",
        "apply_url": None,
    },
    {
        "external_id": "seed-verve-intern",
        "title": "Product Engineering Intern",
        "company": "Verve Analytics",
        "location": "Mumbai, India",
        "work_mode": "hybrid",
        "job_type": "internship",
        "required_skills": ["React", "TypeScript", "Python", "PostgreSQL", "REST APIs", "Tailwind CSS"],
        "description": "Collaborate directly with designers and founders to ship analytics features every week.",
        "apply_url": None,
    },
    {
        "external_id": "seed-orbit-qa",
        "title": "SDET / QA Automation Intern",
        "company": "Orbit Systems",
        "location": "Chennai, India",
        "work_mode": "hybrid",
        "job_type": "internship",
        "required_skills": ["Python", "JavaScript", "Pytest", "Playwright", "CI/CD", "Git", "REST APIs"],
        "description": "Build reliable end-to-end Playwright and API regression test suites for cloud releases.",
        "apply_url": None,
    },
]


async def seed_phase5_data(db: AsyncSession) -> None:
    # Arena Challenges (idempotent + ensure no auto-filled starter code on existing rows)
    existing_map = {
        c.slug: c for c in (await db.execute(select(ArenaChallenge))).scalars().all()
    }
    for ch in ARENA_CHALLENGES:
        existing = existing_map.get(ch["slug"])
        if not existing:
            db.add(ArenaChallenge(**ch))
        elif existing.starter_code is not None:
            existing.starter_code = None
            existing.title = ch["title"]
            existing.prompt_text = ch["prompt_text"]

    # Job Listings (idempotent)
    now = datetime.now(timezone.utc)
    existing_ext = {
        j.external_id for j in (await db.execute(select(JobListing))).scalars().all()
    }
    for idx, job in enumerate(SEED_JOBS):
        if job["external_id"] not in existing_ext:
            db.add(JobListing(**job, source="seed", posted_at=now - timedelta(days=idx)))

    await db.commit()
