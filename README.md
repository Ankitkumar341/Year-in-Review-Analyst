# YearLens — Honest, Evidence-Grounded Year-in-Review Analyst

> **Turn a messy year into honest, evidence-backed reflection — zero fluff, zero hallucinations, 100% privacy-guarded.**

Built for **Google for Developers × PromptWars**, **YearLens** transforms whatever a person or team brings — journal notes (`.md`/`.txt`), calendar exports (`.ics`), expense or activity CSVs (`.csv`), project logs, and retrospectives — into cited patterns, turning points, blind spots, an interactive Q&A + challenge loop, a realistic year-ahead plan, a privacy-audited shareable story, PDF export, and a **12-language natural neural MP3 Voice Brief**.

---

## Why YearLens Stands Out

| Capability | Typical Submissions | **YearLens** |
|---|---|---|
| Grounding | Generic bullet lists from raw prompt | **Zero-hallucination evidence verifier** on every AI tier; invalid citations stripped automatically |
| Honesty | Always pretends to be certain | **`STRONG / MODERATE / THIN` badges** + plain admissions when data is sparse or months are missing |
| User Control | Read-only output | **Challenge → Reshape → Plan Regeneration** loop (`Reshaped by you` badge + updated Q1–Q4 roadmap) |
| Privacy | Hides sensitive text with CSS | **Hard server-side Privacy Firewall** strips locked items & keywords *before* LLM calls + post-generation leak audit |
| Voice Accessibility | Robotic browser TTS or none | **Server-side natural neural MP3 Voice Brief** across **12 languages** with native-script LLM rewriting & Caffeine caching |
| UX Craft | Static dark dashboard | **Light & Dark modes**, **ngxui-inspired ambient grid background**, **Fuzzy Text** hero animation, **Bilingual EN / हिन्दी UI** |

---

## Architecture

```mermaid
flowchart LR
    U["User (Browser / Mobile)"] --> FE["Angular 19 Frontend<br/>Light/Dark · EN/HI · Fuzzy Text"]
    FE -->|"Bearer Token / Guest Mode"| SEC["Spring Security + FirebaseAuthFilter<br/>+ Caffeine RateLimitFilter"]
    SEC --> API["Spring Boot 3.4.0 REST API<br/>(Swagger / OpenAPI)"]
    API --> PARSE["EvidenceParserService<br/>(.md, .txt, .ics, .csv)"]
    API --> PRIV["PrivacyGuardService<br/>(Server-Side Strip & Audit)"]
    API --> ORCH["3-Tier GenAI Orchestrator"]
    ORCH --> T1["Tier 1: Gemini<br/>gemini-3.5-flash-lite"]
    T1 -->|Failover| T2["Tier 2: Groq<br/>openai/gpt-oss-120b"]
    T2 -->|Failover| T3["Tier 3: Deterministic<br/>Math & Rule Engine"]
    API --> TTS["TtsService (MP3)<br/>12 Languages + Caffeine Cache"]
    API --> DB["Supabase PostgreSQL<br/>(RLS Enabled) + In-Memory Cache"]
```

---

## Tech Stack
- **Frontend:** Angular 19, PrimeNG 19, PrimeIcons, jsPDF, Firebase Auth Web SDK, Jasmine tests
- **Backend:** Java 21, Spring Boot 3.4.0, Spring Security, Caffeine Cache, custom `RateLimitFilter`, Springdoc Swagger UI, JUnit 5 + Mockito
- **GenAI Orchestrator:** Tier 1 Google Gemini (`gemini-3.5-flash-lite`) → Tier 2 Groq (`openai/gpt-oss-120b`) → Tier 3 Deterministic Math & Rule Engine
- **Data & Auth:** Supabase PostgreSQL (REST + JDBC with RLS schema), Firebase Google Sign-In + Guest Mode
- **Community & Feedback:** Independent Web3Forms module (7 categories, prefill for Google users, manual entry for Guests, validation, duplicate-submit protection)
- **Infra:** Docker (multi-stage Java 21 build), Render (`render.yaml`), Vercel (`vercel.json`), GitHub Actions CI, `*/10` keep-alive schedule

---

## Key Endpoints (Swagger UI: `/swagger-ui.html`)
- `GET /api/v1/health` — service health check
- `GET /api/v1/ai-status` — live 3-tier AI, Supabase, and auth readiness
- `POST /api/v1/parse` — multi-format parser returning indexed `[EV-XX]` evidence
- `POST /api/v1/analyze` — 3-tier analysis with zero-hallucination evidence verification
- `POST /api/v1/ask` — cited natural-language Q&A with thin-evidence honesty
- `POST /api/v1/challenge` — reshape any insight and regenerate the year-ahead plan
- `POST /api/v1/story` — privacy-filtered shareable story + leak audit result
- `POST /api/v1/brief` — native-script spoken audio script rewrite (12 languages)
- `GET /api/v1/tts?lang={code}&text={text}` — cached natural `audio/mpeg` MP3 stream

---

## Local Development

```powershell
# 1. Configure environment (copy template and add your keys)
Copy-Item .env.example .env

# 2. Backend (Java 21 + Maven) — http://localhost:8080/swagger-ui.html
mvn -f backend/pom.xml spring-boot:run

# 3. Frontend (Angular 19) — http://localhost:4200
cd frontend
npm install --legacy-peer-deps
npm start
```

### Run Automated Tests
```powershell
# Backend (JUnit 5 + Mockito)
mvn -f backend/pom.xml test

# Frontend (Jasmine)
cd frontend && npm test
```

---

## Deployment Configuration

### Backend (Render — Docker via [render.yaml](render.yaml))
- **Runtime:** Docker (`Dockerfile`), port `8080`, health check `/api/v1/health`
- **Environment variables:**
  - `GEMINI_API_KEY`, `GEMINI_MODEL` (`gemini-3.5-flash-lite`)
  - `GROQ_API_KEY`, `GROQ_MODEL` (`openai/gpt-oss-120b`)
  - `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`
  - `CORS_ALLOWED_ORIGINS` (your deployed frontend URL, no trailing `/`)
  - `ALLOW_GUEST_MODE` (`true`), `RATE_LIMIT_REQUESTS_PER_MINUTE` (`60`)
  - Optional: `FIREBASE_PROJECT_ID`, `FIREBASE_SERVICE_ACCOUNT_JSON`
- Run [backend/src/main/resources/supabase_schema.sql](backend/src/main/resources/supabase_schema.sql) once in the Supabase SQL Editor to create the RLS-protected `public.year_reviews` table.

### Frontend (Vercel via [vercel.json](vercel.json))
- **Install:** `npm install --legacy-peer-deps` (`frontend/.npmrc` enforces this automatically)
- **Build:** `npm run build`
- **Output:** `dist/yearlens-frontend/browser`
- **Rewrites:** `/(.*) -> /index.html`
- Set `apiBaseUrl` in `frontend/src/environments/environment.ts` to your Render backend URL (`https://<backend>.onrender.com/api/v1`) and add your Vercel domain to **Firebase Authorized Domains**.

---

## Security Highlights
- Zero secrets hardcoded or exposed in frontend bundles.
- `.env`, `ENV.txt`, and service-account files excluded via `.gitignore`.
- Server-side `PrivacyGuardService` strips private items *prior* to LLM calls.
- Caffeine-backed sliding-window `RateLimitFilter` returns `429` with `X-RateLimit-*` headers.
- RLS enabled on `public.year_reviews` with direct `anon`/`authenticated` access revoked.
