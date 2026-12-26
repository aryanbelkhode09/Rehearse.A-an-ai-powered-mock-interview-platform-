# Rehearse.A!

**AI-Powered Voice Mock Interview & Placement Preparation Platform**

Rehearse.A! is a full-stack web application that helps final-year college students prepare for technical and campus placement interviews. It combines real-time voice-to-voice 3-round mock interviews, in-browser computer vision for soft-skill coaching and proctoring, a RAG + scikit-learn answer-scoring pipeline, ATS resume analysis, adaptive learning modules, gamified practice drills, and a privacy-first organization hiring portal.

> **Repository naming:** UI branding uses **Rehearse.A!**; the package/repo folder uses `rehearse-a` for CLI/npm compatibility.

![Next.js](https://img.shields.io/badge/Next.js-15-000000?logo=next.js)
![React](https://img.shields.io/badge/React-19-149ECA?logo=react)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript)
![FastAPI](https://img.shields.io/badge/FastAPI-0.115+-009688?logo=fastapi)
![Python](https://img.shields.io/badge/Python-3.11+-3776AB?logo=python)
![scikit-learn](https://img.shields.io/badge/scikit--learn-ML%20Scorer-F7931E?logo=scikit-learn)
![MediaPipe](https://img.shields.io/badge/MediaPipe-Tasks%20Vision-0097A7)
![Tailwind CSS](https://img.shields.io/badge/Tailwind%20CSS-4-06B6D4?logo=tailwindcss)

---

## Key Features

### 1. Multi-Round Voice-to-Voice Mock Interview Engine
- **Structured 3-Round Flow:**
  1. **Technical Round** — Voice-to-voice questions, narrated coding problem prompt, **5 / 8 / 10 min countdown timer** (by difficulty) with spoken 2-minute reminder, and an integrated **blank Monaco Live Coding editor** (zero auto-filled code).
  2. **HR Round** — Behavioral storytelling (STAR), culture fit, and communication evaluation.
  3. **Managerial Round** — System design, outage handling, trade-offs, and career goals.
- **4 Interactive 3D AI Interviewer Personas:** *Maya (Friendly HR)*, *Vikram (Strict Recruiter)*, *Arthur (Senior Executive)*, and *Arjun (Startup Founder)* — each with distinct **Microsoft Edge Neural voices (`edge-tts`)**, browser `speechSynthesis` fallback, and hands-free turn-taking.
- **Escalating Warning & Anger System:** 3-warning proctoring policy (`tab_switch`, `fullscreen_exit`, `window_blur`, `looking_away`, `face_missing`, `multiple_faces`, `screenshare_stopped`). Each warning shifts the interviewer's visual mood (*Stern → Angry → Furious Red*) and voice prosody (`rate`, `pitch`, `volume`), auto-submitting the session on warning `3/3`.

### 2. Privacy-First In-Browser Vision (Soft-Skill Bot & Proctoring)
Powered by **MediaPipe Tasks Vision (`@mediapipe/tasks-vision`)** running 100% locally in the browser — **raw video never leaves the candidate's device**:
- **Eye Contact & Gaze (`FaceLandmarker` — 478 landmarks):** Dual-eye iris tracking, head pose (`yaw`, `pitch`, `roll`), Eye Aspect Ratio (EAR) blink filtering, missing-face & multiple-face detection.
- **Body Posture (`PoseLandmarker` — 33 landmarks):** Visibility-checked shoulder tilt, scale-invariant forward slouch ratio, and horizontal frame centering.
- **Hand Gestures (`HandLandmarker` — 21 landmarks × 2 hands):** Palm-normalized motion velocity classifying `steady`, `expressive`, `fidgeting`, and `face_touch`.
- **Live Landmark Overlays:** Standalone **Soft-Skill Bot** on `/reports` draws real-time mirrored iris rings, shoulder/spine guides, and hand skeletons alongside EMA-smoothed gauges.

### 3. Scorecards, Interview Replay, Answer Improvement Lab & PDF Reports
- **4-Axis Evaluation Scorecard:** Scores on *Technical Knowledge*, *Communication*, *Clarity*, and *Confidence*, plus proctoring integrity and soft-skill timelines.
- **Interview Replay Player:** Replays completed sessions synchronized with the scorecard using distinct AI/candidate voices, speed controls (`0.9x` / `1x` / `1.25x`), and **private local `.webm` video playback** (stored in browser **IndexedDB** for new sessions).
- **Voice-Only Answer Improvement Lab:** Compares each original answer against an improved version (preserving real facts) and an exemplar template, with **voice-only retry recording & scoring**.
- **Downloadable Branded PDFs (`ReportLab`):** Auto-generated **Rehearse.A!** scorecards featuring score breakdowns, soft-skill summaries, proctoring logs, and full formatted **Q&A transcripts** (with WPM and filler-word counts).
- **Full Session Management:** Delete any mock interview scorecard cleanly (cascades DB records and clears local IndexedDB recordings).

### 4. Resume Builder, Career Roadmap & Adaptive Modules
- **ATS Resume Builder & Analyser:** Build structured resumes from scratch (with ReportLab PDF export) or upload **PDF / DOCX** files for JD-targeted keyword matching and improvement suggestions.
- **15-Track Career Roadmap:** Auto-generates a personalized 4-stage (*Basic → Interview Ready*) roadmap on student registration based on `target_role`, plus a dropdown of 15 tech tracks (Full-Stack, Backend Python, Frontend React, Java Spring Boot, Data/AI-ML, Data Analyst, DevOps/Cloud, Cybersecurity, Mobile, Embedded/IoT, QA/SDET, Product Management, UI/UX, Web3, Data Engineering) with embedded mock interview CTAs.
- **Adaptive Micro-Learning Modules:** Detects a student's lowest scorecard axis and pairs guided checklists with curated, embeddable YouTube lessons (inline modal player + XP & streak rewards).
- **Arena Hub:** Timed coding drills, debugging challenges, extempore prompts, and filler-word elimination sprints.

### 5. Career Hub & Organization Hiring Portal (Privacy-by-Design)
- **Career Hub:** Ranks internships and full-time roles using a hybrid match score (**60% Resume Skills + 40% Interview Readiness**).
- **Apply Now on Portal:** Routes to the organization's exact external ATS/careers URL when provided, or opens a **dedicated built-in role application portal (`/career/[jobId]/portal`)** with resume selection and submission receipt.
- **Organization Portal (`/org/*`):** Dual-role signup/login (`Student` vs `Organization`), vacancy posting CRUD, applicant pipeline management, and 4 Recharts hiring analytics charts. **Privacy boundary:** organizations see **only** the applicant's resume and match score — never private mock interview transcripts, videos, or proctoring logs.

### 6. AI Coach Chatbot & Analytics Dashboard
- Context-aware **AI Coach** (Groq **`openai/gpt-oss-120b`** with Gemini fallback and RAG grounding).
- Student Dashboard with score trends, round breakdown (`Tech Round → HR Round → Managerial`), weak-area priorities, daily streaks, badges, XP, and notification center.

---

## System Architecture

```mermaid
flowchart LR
    U["Student / Organization Browser"] --> FE["Next.js 15 + React 19 + Tailwind CSS 4"]
    FE --> MP["MediaPipe Tasks Vision (Local WASM)"]
    FE --> IDB["IndexedDB (Local Video Recordings)"]
    FE -->|"REST / JWT + Audio"| BE["FastAPI Async Backend"]
    BE --> DB[("SQLite (dev) / PostgreSQL (prod)")]
    BE --> RAG["RAG Knowledge Bank (TF-IDF + Alias Matcher)"]
    BE --> ML["scikit-learn GradientBoosting Scorer"]
    BE --> LLM["Gemini 3.5 Flash-Lite / Groq GPT-OSS-120B"]
    BE --> TTS["edge-tts Neural Voices (MP3 Cache)"]
    BE --> PDF["ReportLab PDF Engine"]
```

---

## RAG Knowledge Bank & ML Answer Scorer

- **Seeded Domain Bank:** `49` canonical skills, `110` skill aliases, `39` structured questions, `149` weighted rubrics, `42` hints, and `5` coding problems (`backend/app/data/knowledge_bank.json`).
- **Trained Regression Model (`backend/scripts/train_ml_model.py`):**
  - Trained on **`1,170` rubric-grounded calibration samples** (`930` train / `240` test) using **`GroupShuffleSplit` 80/20 by `question_id`** (zero question leakage across splits).
  - `13` engineered linguistic, rubric-coverage, STAR, metric, filler-word, and skill features.

| Algorithm | MAE ↓ | RMSE ↓ | R² ↑ |
|---|---:|---:|---:|
| Ridge Regression | 4.520 | 5.771 | 0.9630 |
| Random Forest | 3.613 | 5.662 | 0.9644 |
| **Gradient Boosting (selected)** | **3.454** | **4.964** | **0.9726** |

> *Metrics are evaluated on the rubric-grounded calibration set and can be retrained as real candidate transcripts accumulate.*

---

## Tech Stack

| Layer | Technologies |
|---|---|
| **Frontend** | Next.js 15 (App Router, Turbopack), React 19, TypeScript 5, Tailwind CSS 4, Recharts, Monaco Editor, Lucide Icons |
| **Voice & Vision** | Web Speech API (`en-IN` STT), `edge-tts` neural TTS (with browser `speechSynthesis` fallback), MediaPipe Tasks Vision (`FaceLandmarker`, `PoseLandmarker`, `HandLandmarker`), `MediaRecorder` + IndexedDB |
| **Backend** | FastAPI, SQLAlchemy 2.0 (async), Pydantic v2, Alembic, Bcrypt, PyJWT, HTTPX, ReportLab, `pypdf`, `python-docx` |
| **AI & ML** | Gemini API (`gemini-3.5-flash-lite`), Groq API (`openai/gpt-oss-120b`), `scikit-learn`, NumPy, Joblib, custom TF-IDF RAG engine |
| **Database** | SQLite (`aiosqlite`) for zero-config local dev; PostgreSQL 16 (`docker-compose.yml`) for production |

---

## Project Structure

```text
rehearse-a/
├── backend/
│   ├── app/
│   │   ├── api/v1/          # Auth, Dashboard, Resumes, Interviews, TTS, Modules, Arena, Career, Org, Roadmap, RAG, Chat
│   │   ├── core/            # Config, async DB engine, JWT security
│   │   ├── data/            # Seeded RAG knowledge bank JSON
│   │   ├── ml_artifacts/    # Trained joblib model & metrics.json
│   │   ├── models/          # SQLAlchemy 2.0 ORM models
│   │   ├── schemas/         # Pydantic v2 request/response schemas
│   │   ├── seed/            # Idempotent demo data seeders
│   │   └── services/        # LLM client, RAG engine, ML scorer, TTS, PDF generator, roadmap, resume parser
│   ├── scripts/             # train_ml_model.py
│   ├── tests/               # Pytest async integration tests
│   └── requirements.txt
├── frontend/
│   ├── public/              # Intro video & 3D avatar assets
│   └── src/
│       ├── app/             # Landing, Auth, Student workspace, Org portal
│       ├── components/      # Interview, Reports, Soft-Skill Bot, Dashboard charts, Layout, Chat, UI
│       ├── context/         # AuthContext
│       ├── hooks/           # useVoiceAgent, useProctoring, useVisionProctor
│       ├── lib/             # API client, visionScoring, IndexedDB recording store
│       └── types/           # Shared TypeScript interfaces
├── docker-compose.yml       # Optional local PostgreSQL 16
├── .env.example             # Environment variable template
└── README.md
```

---

## Quick Start (Local Development)

### Prerequisites
- **Python 3.11+**
- **Node.js 20+** and **npm**
- **Chrome or Edge** (recommended for Web Speech API voice-to-voice interviews & MediaPipe GPU acceleration)

### 1. Backend Setup
```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
copy ..\.env.example .env
uvicorn app.main:app --reload --port 8000
```
- API Docs (Swagger): `http://localhost:8000/docs`
- SQLite (`rehearse_a.db`) auto-initializes and seeds demo data on startup.
- Optional API keys in `backend/.env`:
  - `GEMINI_API_KEY` — enables live interview intelligence, resume analysis, and adaptive module/roadmap generation (falls back gracefully to built-in logic if unset).
  - `GROQ_API_KEY` — powers the fast AI Coach chatbot.

### 2. Frontend Setup
```powershell
cd frontend
npm install
npm run dev
```
Open **`http://localhost:3000`**.

> **Note:** If the parent directory path contains `!` on Windows, keep Next.js running with `--turbopack` (already configured in `package.json`).

### 3. Demo Accounts (Seeded Automatically)
| Role | Email | Password |
|---|---|---|
| **Student** | `demo@rehearse.a!` | `demo@123` |
| **Organization** (*Acme Tech Labs*) | `hr@acme-tech.dev` | `demo@123` |

---

## Running Checks & Tests
```powershell
# Backend tests
cd backend
.\.venv\Scripts\python.exe -m pytest -q

# Frontend TypeScript check
cd frontend
npx tsc --noEmit
```

---

## Privacy & Security Notes
- **Local-only video:** Webcam analysis (`MediaPipe`) and session `.webm` recordings (`IndexedDB`) stay exclusively in the browser.
- **Organization boundary:** Partner organizations only receive the candidate's selected resume and role match score — never private interview audio, video, transcripts, or proctoring logs.
- **Environment secrets:** `.env`, `.env.local`, `*.db`, `uploads/`, `.venv/`, and `node_modules/` are excluded via `.gitignore`. **Never commit API keys.**

---

## License
Built as a full-stack placement preparation & portfolio project. Add your preferred license (`MIT`, `Apache-2.0`, etc.) before publishing publicly.
