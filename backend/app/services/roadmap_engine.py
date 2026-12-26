from __future__ import annotations

from typing import Any

from app.services.llm.client import llm_client

ROLE_TEMPLATES: dict[str, dict[str, Any]] = {
    "Full-Stack Software Engineer": {
        "foundations": ["HTML5, semantic CSS & responsive layouts", "Modern JavaScript (ES6+, async/await, closures)", "TypeScript fundamentals & generics", "Git branching, PR reviews & CLI basics"],
        "applied": ["React + Next.js App Router & state management", "REST API design with FastAPI or Node.js", "PostgreSQL schema design, indexing & joins", "Build & deploy a full-stack project with auth"],
        "advanced": ["System Design basics (caching, Redis, pagination)", "Docker containerization & CI/CD pipelines", "DSA: Arrays, HashMaps, Trees, Graphs, DP", "Testing with Pytest & Playwright"],
    },
    "Backend Python Engineer": {
        "foundations": ["Python core, OOP, decorators & generators", "HTTP, REST principles & status codes", "SQL fundamentals & relational modeling", "Linux shell & Git workflows"],
        "applied": ["FastAPI async APIs, Pydantic & SQLAlchemy 2.0", "Authentication (JWT, OAuth2, RBAC)", "Redis caching & background task queues", "Ship a documented API with Swagger + Docker"],
        "advanced": ["Database query optimization & transactions", "Rate limiting, idempotency & observability", "DSA: Two Pointers, Sliding Window, Heaps, Graphs", "Microservices vs modular monolith trade-offs"],
    },
    "Frontend React Engineer": {
        "foundations": ["Semantic HTML, Flexbox, Grid & Accessibility (WCAG)", "JavaScript DOM, event loop & promises", "TypeScript strict typing for UI props", "Browser DevTools & performance profiling"],
        "applied": ["React hooks, memoization & custom hooks", "Next.js SSR/SSG, routing & data fetching", "Tailwind CSS design systems & component reuse", "Ship a polished portfolio + interactive dashboard"],
        "advanced": ["Core Web Vitals (LCP, CLS, INP) optimization", "Client-side state & caching (TanStack Query/Zustand)", "DSA: Strings, Trees, DOM recursion, HashMaps", "End-to-end testing with Playwright & Vitest"],
    },
    "Java Spring Boot Developer": {
        "foundations": ["Core Java (OOP, Collections, Streams, Exceptions)", "JVM memory model, multithreading & concurrency", "SQL joins, indexing & JDBC fundamentals", "Git, Maven/Gradle build tools"],
        "applied": ["Spring Boot REST APIs & dependency injection", "Spring Data JPA, Hibernate & migrations", "Spring Security, JWT & role-based access", "Build a microservice with Swagger & Docker"],
        "advanced": ["Kafka/RabbitMQ async messaging patterns", "Caching, resilience4j circuit breakers & actuator", "DSA: Arrays, Trees, Graphs, Dynamic Programming", "System Design & transaction isolation levels"],
    },
    "Data / AI-ML Engineer": {
        "foundations": ["Python, NumPy, Pandas & data wrangling", "Probability, linear algebra & statistics basics", "SQL window functions & analytics queries", "Git & reproducible notebook workflows"],
        "applied": ["Supervised ML with scikit-learn & feature engineering", "PyTorch / NLP & transformer fundamentals", "Prompt engineering, RAG & LLM evaluation", "Deploy an ML model behind a FastAPI service"],
        "advanced": ["MLOps: experiment tracking, drift & monitoring", "Data pipelines, chunking & vector search indexing", "DSA: Arrays, HashMaps, Priority Queues, Graphs", "Model latency vs accuracy trade-offs"],
    },
    "Data Analyst (SQL & BI)": {
        "foundations": ["Excel / Spreadsheets (Pivot Tables, XLOOKUP, Macros)", "SQL fundamentals (JOINs, GROUP BY, CTEs)", "Descriptive statistics, KPIs & hypothesis testing", "Business problem framing & storytelling"],
        "applied": ["SQL window functions & cohort retention queries", "Python (Pandas, Matplotlib/Seaborn) EDA", "Interactive dashboards in Power BI or Tableau", "Publish 2 end-to-end business analytics case studies"],
        "advanced": ["A/B testing design, p-values & lift analysis", "Data modeling (Star Schema, Snowflake Schema)", "Automated ETL reporting pipelines", "Executive slide decks & stakeholder communication"],
    },
    "DevOps / Cloud Engineer": {
        "foundations": ["Linux administration, networking & DNS", "Bash/Python scripting automation", "Git workflows & SSH/TLS security basics", "Cloud core concepts (IAM, VPC, Storage)"],
        "applied": ["Docker multi-stage builds & Compose", "CI/CD pipelines (GitHub Actions)", "Infrastructure as Code with Terraform", "Deploy a monitored web app on AWS/GCP"],
        "advanced": ["Kubernetes pods, services & autoscaling", "Prometheus/Grafana observability & SLOs", "Incident response, rollbacks & chaos testing", "Cost optimization & zero-downtime deploys"],
    },
    "Cybersecurity Analyst": {
        "foundations": ["Computer networking (TCP/IP, DNS, HTTP/S, OSI)", "Linux security, permissions & CLI forensics", "Cryptography basics (TLS, hashing, asymmetric keys)", "Core security principles (CIA triad, OWASP Top 10)"],
        "applied": ["Vulnerability scanning & Wireshark packet analysis", "Web app security testing (XSS, SQLi, CSRF, Auth)", "SIEM monitoring, log triage & incident playbooks", "Complete TryHackMe / PortSwigger hands-on labs"],
        "advanced": ["Cloud IAM hardening & container security", "Threat modeling & MITRE ATT&CK mapping", "SOAR automation with Python scripts", "SOC reporting & root-cause postmortems"],
    },
    "Mobile App Developer (Android / Flutter)": {
        "foundations": ["Dart / Kotlin core syntax & OOP patterns", "UI layouts, navigation & responsive design", "REST API integration & JSON serialization", "Git, emulator debugging & state basics"],
        "applied": ["Flutter Widgets / Jetpack Compose state management", "Local persistence (SQLite/Drift/Room) & offline sync", "Push notifications, auth & Firebase integration", "Build & package a real mobile app project"],
        "advanced": ["Animations, performance profiling & 60fps tuning", "Deep linking, permissions & app security", "DSA: Arrays, Trees, Maps & mobile caching", "Unit/widget testing & Play Store release pipeline"],
    },
    "Embedded Systems & IoT Engineer": {
        "foundations": ["C / C++ pointers, structs & memory management", "Digital electronics, GPIO, ADC & PWM basics", "Communication protocols (UART, SPI, I2C)", "Git, datasheets & logic analyzer debugging"],
        "applied": ["Microcontroller programming (STM32 / ESP32 / Arduino)", "Interrupts, timers & RTOS task scheduling", "MQTT / BLE telemetry to cloud dashboards", "Build a sensor-to-cloud IoT capstone prototype"],
        "advanced": ["Low-power optimization & watchdog reliability", "Bootloaders, OTA firmware updates & security", "Hardware-in-the-loop automated testing", "System trade-offs: latency, power & BOM cost"],
    },
    "QA / SDET Automation Engineer": {
        "foundations": ["Software testing lifecycle, test plans & bug triage", "Python or JavaScript programming fundamentals", "HTTP APIs, Postman & SQL validation queries", "Git branching & CI basics"],
        "applied": ["Unit & API testing with Pytest / Jest / REST Assured", "Browser automation with Playwright or Selenium", "Test data management, fixtures & mocking", "Build a full end-to-end automated regression suite"],
        "advanced": ["CI/CD parallel test pipelines & flaky-test control", "Load & performance testing (k6 / JMeter)", "Contract testing & shift-left quality gates", "Defect root-cause analytics & release sign-off"],
    },
    "Product Manager (Tech)": {
        "foundations": ["Product lifecycle, user personas & JTBD framework", "Market research, competitive analysis & PRDs", "Core product metrics (DAU, retention, funnels, NPS)", "Wireframing & basic UX intuition (Figma)"],
        "applied": ["SQL analytics for cohort & funnel queries", "Prioritization frameworks (RICE, MoSCoW, Kano)", "Roadmap planning & agile sprint collaboration", "Write 2 mock PRDs + product teardown decks"],
        "advanced": ["Product strategy, pricing & GTM launch plans", "Experimentation & A/B test metric guardrails", "Technical fluency (APIs, databases, AI trade-offs)", "Executive storytelling & stakeholder alignment"],
    },
    "UI/UX Product Designer": {
        "foundations": ["Visual hierarchy, typography, spacing & color theory", "User research, interviews & empathy mapping", "Information architecture & user flow diagrams", "Figma frames, auto-layout & component basics"],
        "applied": ["Interactive prototyping & micro-interactions", "Design systems, tokens & accessibility (WCAG AA)", "Usability testing & iterative feedback loops", "Ship 2 case studies with before/after outcomes"],
        "advanced": ["Responsive web & mobile platform patterns", "Product analytics integration & conversion UX", "Developer handoff specs & design QA", "Cross-functional design critiques & portfolio defense"],
    },
    "Blockchain / Web3 Developer": {
        "foundations": ["Cryptographic hashing, signatures & consensus", "JavaScript/TypeScript & modern web basics", "Ethereum architecture, gas & EVM fundamentals", "Git & local devnet CLI workflows"],
        "applied": ["Smart contracts with Solidity & Hardhat/Foundry", "ERC-20 / ERC-721 standards & unit testing", "Frontend wallet integration (ethers.js / wagmi)", "Deploy & verify a full-stack dApp on testnet"],
        "advanced": ["Smart contract security audits & reentrancy fixes", "Gas optimization & upgradeable proxy patterns", "Indexing with The Graph & Layer-2 scaling", "Protocol tokenomics & decentralized architecture"],
    },
    "Database & Data Engineer": {
        "foundations": ["SQL mastery (CTEs, window functions, optimization)", "Python scripting & file formats (CSV, JSON, Parquet)", "Relational modeling & normalization", "Linux shell, Git & Docker basics"],
        "applied": ["ETL/ELT pipelines with Airflow & dbt", "Cloud data warehousing (BigQuery / Snowflake / Redshift)", "Distributed processing basics with Apache Spark", "Build an end-to-end streaming or batch pipeline"],
        "advanced": ["Data quality checks, lineage & schema evolution", "Partitioning, clustering & cost optimization", "Kafka / CDC real-time ingestion architecture", "Pipeline SLAs, monitoring & backfill design"],
    },
}


def _match_template_key(dream_role: str) -> str:
    q = dream_role.lower()
    exact = next(
        (k for k in ROLE_TEMPLATES if k.lower() in q or q in k.lower()),
        None,
    )
    if exact:
        return exact
    if any(w in q for w in ("java", "spring")):
        return "Java Spring Boot Developer"
    if any(w in q for w in ("analyst", "power bi", "tableau", "bi ")):
        return "Data Analyst (SQL & BI)"
    if any(w in q for w in ("data engineer", "etl", "airflow", "dbt", "spark", "warehouse")):
        return "Database & Data Engineer"
    if any(w in q for w in ("security", "cyber", "soc", "pentest")):
        return "Cybersecurity Analyst"
    if any(w in q for w in ("mobile", "android", "flutter", "ios", "kotlin", "swift")):
        return "Mobile App Developer (Android / Flutter)"
    if any(w in q for w in ("embedded", "iot", "firmware", "microcontroller", "esp32", "stm32")):
        return "Embedded Systems & IoT Engineer"
    if any(w in q for w in ("qa", "sdet", "testing", "automation test", "selenium", "playwright")):
        return "QA / SDET Automation Engineer"
    if any(w in q for w in ("product manager", "pm ", "product management")):
        return "Product Manager (Tech)"
    if any(w in q for w in ("ui/ux", "ux", "designer", "figma")):
        return "UI/UX Product Designer"
    if any(w in q for w in ("blockchain", "web3", "solidity", "smart contract")):
        return "Blockchain / Web3 Developer"
    if any(w in q for w in ("data", "ai", "ml", "machine learning", "analytics", "nlp", "scientist")):
        return "Data / AI-ML Engineer"
    if any(w in q for w in ("devops", "cloud", "sre", "platform", "infra", "kubernetes", "aws")):
        return "DevOps / Cloud Engineer"
    if any(w in q for w in ("frontend", "front-end", "react", "next", "ui", "angular", "vue")):
        return "Frontend React Engineer"
    if any(w in q for w in ("backend", "back-end", "python", "django", "fastapi", "node", "go", "api")):
        return "Backend Python Engineer"
    return "Full-Stack Software Engineer"


async def generate_dream_roadmap(
    dream_role: str,
    current_level: str = "beginner",
    duration_weeks: int = 8,
    use_llm: bool = True,
) -> list[dict[str, Any]]:
    matched_key = _match_template_key(dream_role)
    tpl = ROLE_TEMPLATES.get(matched_key, ROLE_TEMPLATES["Full-Stack Software Engineer"])
    w1 = max(1, duration_weeks // 4)
    w2 = max(w1 + 1, duration_weeks // 2)
    w3 = max(w2 + 1, (duration_weeks * 3) // 4)

    fallback_stages: list[dict[str, Any]] = [
        {
            "id": "stage-1",
            "stage_number": 1,
            "level": "Basic",
            "title": "Stage 1 — Foundations & Core CS",
            "weeks": f"Weeks 1–{w1}",
            "goal": f"Build rock-solid fundamentals needed for {dream_role} interviews.",
            "recommended_persona": "friendly_hr",
            "tasks": [
                {"id": f"s1-t{i+1}", "title": t, "kind": "study", "xp": 25}
                for i, t in enumerate(tpl["foundations"])
            ],
            "mock_cta": {
                "label": "Warm-Up Mock (Friendly HR)",
                "role_title": dream_role,
                "interviewer_mode": "friendly_hr",
            },
        },
        {
            "id": "stage-2",
            "stage_number": 2,
            "level": "Intermediate",
            "title": "Stage 2 — Applied Stack & Portfolio Project",
            "weeks": f"Weeks {w1 + 1}–{w2}",
            "goal": f"Ship hands-on {dream_role} projects and complete guided course labs.",
            "recommended_persona": "startup_founder",
            "tasks": [
                {"id": f"s2-t{i+1}", "title": t, "kind": "project", "xp": 35}
                for i, t in enumerate(tpl["applied"])
            ] + [
                {"id": "s2-course", "title": f"Complete a guided mini-project / case study module for {dream_role}", "kind": "course", "xp": 30}
            ],
            "mock_cta": {
                "label": "Ownership Mock (Startup Founder)",
                "role_title": dream_role,
                "interviewer_mode": "startup_founder",
            },
        },
        {
            "id": "stage-3",
            "stage_number": 3,
            "level": "Advanced",
            "title": "Stage 3 — Depth, System Design & Timed DSA",
            "weeks": f"Weeks {w2 + 1}–{w3}",
            "goal": "Master trade-offs, production reliability, and fast coding communication.",
            "recommended_persona": "senior_executive",
            "tasks": [
                {"id": f"s3-t{i+1}", "title": t, "kind": "advanced", "xp": 40}
                for i, t in enumerate(tpl["advanced"])
            ] + [
                {"id": "s3-arena", "title": "Complete 2 timed coding & debugging drills in Arena", "kind": "arena", "xp": 35}
            ],
            "mock_cta": {
                "label": "Strategy Mock (Senior Executive)",
                "role_title": dream_role,
                "interviewer_mode": "senior_executive",
            },
        },
        {
            "id": "stage-4",
            "stage_number": 4,
            "level": "Interview Ready",
            "title": "Stage 4 — Full Mock Interviews & Offer Sprint",
            "weeks": f"Weeks {w3 + 1}–{duration_weeks}",
            "goal": "Rehearse under real pressure, review Answer Improvement Lab, and apply!",
            "recommended_persona": "strict_recruiter",
            "tasks": [
                {"id": "s4-mock-1", "title": f"Complete a full 3-round {dream_role} mock interview", "kind": "interview", "xp": 60},
                {"id": "s4-lab", "title": "Fix your top 3 mistakes inside Answer Improvement Lab", "kind": "lab", "xp": 40},
                {"id": "s4-strict", "title": "Pass a Brutally Honest Strict Recruiter mock (75+ score)", "kind": "interview", "xp": 75},
                {"id": "s4-apply", "title": "Shortlist & apply to top-matched roles in Career Hub", "kind": "career", "xp": 30},
            ],
            "mock_cta": {
                "label": "Final Boss Mock (Strict Recruiter)",
                "role_title": dream_role,
                "interviewer_mode": "strict_recruiter",
            },
        },
    ]

    if not use_llm or not llm_client.has_live_provider:
        return fallback_stages

    prompt = f"""Create a 4-stage Basic-to-Advanced career roadmap for a student aiming for: {dream_role}.
Current level: {current_level}. Duration: {duration_weeks} weeks.
Return ONLY JSON: {{"stages": [4 objects with id, stage_number (1-4), level, title, weeks, goal, recommended_persona (friendly_hr|startup_founder|senior_executive|strict_recruiter), tasks (array of 4 objects with id, title, kind, xp), mock_cta (object with label, role_title, interviewer_mode)]}}
"""
    res = await llm_client.generate_json(prompt, {"stages": fallback_stages})
    stages = res.get("stages")
    if isinstance(stages, list) and len(stages) >= 3:
        return stages
    return fallback_stages
