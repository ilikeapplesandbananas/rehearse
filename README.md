# rehearse.

**AI Voice Mock Interview Coach tailored to real company interview loops, CV deep dives, vocal delivery telemetry, and company-specific grading rubrics.**

Live GitHub Pages Demo: **[https://ilikeapplesandbananas.github.io/rehearse/](https://ilikeapplesandbananas.github.io/rehearse/)**

---

## What rehearse. Does

Unlike generic question banks, **rehearse.** connects four synchronized stages so every mock session reflects how specific engineering, data, cybersecurity, product, and consulting teams actually hire and score candidates:

1. **Universal CV Parser & Opportunity Auto-Detection**
   - Extracts candidate experience, education, skills, academic distinctions, certifications, and shipped projects from **PDF, DOCX, TXT, or image CVs** using structural ATS section segmentation paired with **Gemini Computer Vision** (`pypdfium2` page rendering + `gemini-3.1-flash-lite`).
   - Automatically detects any target company, role, and seniority track (`vac_work`, `intern_grad`, `junior`, `mid_senior`) mentioned in the CV summary/objective, or infers the strongest-fit target role from skills and projects when no company is specified.

2. **Company & Role Interview Intelligence (South African & Global Tech)**
   - Maps **13 interview archetypes**, **74 company overrides**, and **25 tech roles** (including **Vacation Work / Vac Work**, **Graduate Programmes**, **Software Engineering**, **Data & BI**, **AI / LLM Engineering**, **Cybersecurity / SOC / Penetration Testing**, **Industrial Automation & Intralogistics**, **Technical Project Management**, **Product Management**, **Business Analysis**, and **QA / SDET**).
   - Includes researched loops, coding/LeetCode patterns, and grading rubrics for **Gendac, iStore (Core Group), Electrum, KION Group / Dematic, Orange Cyberdefense (SensePost), Performanta, Mobius Consulting, ShopriteX, Derivco, Allan Gray, BBD, Entelect, Boxfusion, KRS, Deloitte InfinityX, Visa (VCA & Product), Vodacom, MTN, Takealot, Discovery, Capitec, Standard Bank, Investec, Luno, Yoco, Cape Union Mart, Bluespec Holdings, Railway Safety Regulator (RSR)** alongside **Stripe, Amazon / AWS, Google, Meta, Microsoft, Apple, OpenAI, Anthropic, CrowdStrike, Palo Alto Networks, Databricks, Snowflake**, and more.
   - Dynamically generates **researched Job Descriptions**, **seniority-calibrated interview rounds** (adjusting Vacation Work and Graduate interviews separately from experienced loops), and **What we'll explore** pillars whenever Company or Target Role changes.

3. **Tailored Question & Real Coding / LeetCode Generation**
   - Generates 5 to 8 probing interview questions grounded in the candidate's actual CV projects, real company-tagged **LeetCode / algorithm walkthroughs** (e.g., Hash Maps, Two Pointers, Sliding Window, BFS 2D Grid Routing, LRU Cache, Interval Merging), and behavioral / case loops.

4. **Voice Capture, Verbatim Transcription & Delivery Telemetry**
   - Records spoken responses in the browser via **MediaRecorder API** and transcribes verbatim audio with word timestamps via **Gemini Audio (`gemini-3.5-transcribe`)**, **Deepgram Nova**, **OpenAI Whisper**, **Groq Whisper**, or **Web Speech API**.
   - Computes objective vocal signals in Python (`services/delivery_metrics.py`):
     - **Speaking Rate (WPM)** (detects rushed delivery `>175 WPM` or slow recall `<100 WPM`)
     - **Filler Word Density / min** (`um`, `uh`, contextual `like`, `basically`, `you know`)
     - **Awkward Pauses (`>= 2.5s`)** from word-level timestamps
     - **Hedging Phrase Detection** (`I think maybe`, `I'm not really sure`, `I guess`, `if that makes sense`)

5. **Company-Specific & Role-Specific Answer Grading + Study Plan**
   - Grades answers strictly using **that target company's real evaluation rubric and expected answer structure** (e.g. Electrum thinking-out-loud discipline, Amazon `I` + STAR metrics, Stripe idempotency & financial precision, Orange Cyberdefense manual recon & remediation methodology, KION/Dematic 2D grid routing & hardware safety, Visa/Deloitte MECE/CIRCLES structuring).
   - Outputs calibrated sub-scores (`Communication`, `Technical Depth`, `Structure`, `Confidence`, `Overall`), two concrete diagnostic gaps, a tailored rewrite formula, a strong sample rewrite grounded in the candidate's CV, and targeted study resources saved to the persistent **Study Plan**.

---

## System Architecture

```mermaid
flowchart LR
    CV["CV Upload (PDF/DOCX/IMG)"] --> Parser["ATS Segmenter + Gemini Vision"]
    Company["Company + Role Research"] --> Intel["13 Archetypes / 74 Companies / 25 Roles"]
    Parser --> Session["Session Generator (Gemini + LeetCode/CV Loops)"]
    Intel --> Session
    Session --> Voice["Browser MediaRecorder + TTS"]
    Voice --> STT["Verbatim STT (Gemini Audio / Deepgram / Whisper)"]
    STT --> Telemetry["Delivery Metrics (WPM, Fillers/min, Pauses >=2.5s)"]
    Telemetry --> Grader["Company-Rubric LLM Grader (Strict JSON)"]
    Grader --> Review["Answer Review + Study Plan (SQLite / Supabase)"]
```

---

## Tech Stack

| Layer | Technology |
| --- | --- |
| **Frontend** | Next.js 16 (App Router, Turbopack), React 19, TypeScript, Tailwind CSS v4 |
| **Backend** | Python 3, FastAPI, Pydantic v2, Uvicorn, PyMuPDF/pypdf/pdfplumber, `pypdfium2`, Pillow |
| **LLM & Vision** | Google Gemini (`gemini-3.1-flash-lite` cascade), optional Anthropic Claude & OpenAI GPT-4o |
| **Speech-to-Text (STT)** | Gemini Multimodal Audio (`gemini-3.5-transcribe`), Deepgram Nova, OpenAI/Groq Whisper, Web Speech API |
| **Text-to-Speech (TTS)** | Browser Web Speech Synthesis, optional ElevenLabs / OpenAI TTS |
| **Database** | SQLite (`backend/rehearse.db`) for zero-config local runs + PostgreSQL/Supabase migration in `supabase/001_initial_schema.sql` |

---

## Local Development Quickstart

### 1. Backend (FastAPI on port `8008`)

```bash
cd backend
python -m venv .venv
# Windows PowerShell:
.\.venv\Scripts\Activate.ps1
# macOS/Linux:
# source .venv/bin/activate

pip install -r requirements.txt
cp .env.example .env
# Add your GEMINI_API_KEY (and optional DEEPGRAM_API_KEY / TAVILY_API_KEY) inside backend/.env

uvicorn main:app --host 127.0.0.1 --port 8008 --reload
```

Verify the backend health endpoint and automated pipeline tests:

```bash
cd backend
.\.venv\Scripts\python.exe test_pipeline.py
```

### 2. Frontend (Next.js on port `3000`)

```bash
cd frontend
npm install
cp .env.example .env.local
npm run dev
```

Open **`http://localhost:3000`** in your browser.

---

## GitHub Pages & Per-User Private Workspace Database

When visiting the deployed website ([https://ilikeapplesandbananas.github.io/rehearse/](https://ilikeapplesandbananas.github.io/rehearse/)), every user starts with a clean, private workspace to upload **their own** CV and practice their own target roles:

- **Browser-Side Universal CV Parsing (`pdfjs-dist` + `mammoth`)**: Extracts text directly in the browser from PDF, DOCX, TXT, or pasted CV text (`frontend/src/lib/client-cv-parser.ts`), detecting each user's skills, projects, target company/role, and seniority level.
- **Private IndexedDB Persistence (`frontend/src/lib/user-db.ts`)**: Stores each visitor's own uploaded CV, interview sessions, answer evaluations, and study plan inside their browser's IndexedDB (`rehearse_user_db`), with one-click `"Remove"` and `"Clear my data"` controls.
- **Optional Supabase Cloud Database & Auth (`frontend/src/lib/supabase-client.ts`)**: Visitors or self-hosters can connect a Supabase project (`supabase/001_initial_schema.sql` with PostgreSQL Row-Level Security) in **Help & resources** to sign in and sync their CVs, sessions, and study plans across devices.
- **Optional Browser-to-Gemini Key**: Users can enter their own `GEMINI_API_KEY` inside **Help & resources** to enable live Gemini question generation, evaluation, and image CV reading directly from the static website.

---

## Security Architecture

- **SQL Injection Prevention**: Every SQLite query uses parameterized placeholders (`?`) and identifier validation (`[A-Za-z0-9_-]{1,80}`); cloud PostgreSQL persistence enforces strict `check` constraints and Row-Level Security (`auth.uid() = user_id`) across all user tables and private storage buckets (`supabase/001_initial_schema.sql`).
- **Secure File Ingestion**: Backend (`backend/services/security.py`) and browser (`frontend/src/lib/client-cv-parser.ts`) enforce strict extension allowlists, binary magic-byte inspection (`%PDF-`, DOCX ZIP signatures, PNG/JPEG/WEBP headers), DOCX zip-bomb entry/uncompressed-size bounds, PDF page caps, filename sanitization, and 10 MB CV / 15 MB audio streaming limits.
- **API Key Isolation**: Server secrets remain inside ignored `.env` files (`REHEARSE_ENV=production` disables OpenAPI docs and locks down `/api/settings/keys` unless a matching `X-Admin-Token` is presented). All Gemini REST calls pass API keys via `x-goog-api-key` headers rather than URL query parameters, browser BYOK keys stay in tab `sessionStorage` only, and privileged Supabase `service_role` keys are blocked in the browser UI.
- **XSS, CSP & Abuse Controls**: Strict `Content-Security-Policy` (`object-src 'none'`, `worker-src 'self' blob:`), external URL `http`/`https` scheme sanitization on study links, security response headers (`X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`), sliding-window per-IP rate limiting, and `<untrusted_*>` prompt isolation tags against prompt injection.

