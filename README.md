# YearLens — Honest Year-in-Review Analyst

A concise, evidence-grounded GenAI reflection assistant built for the PromptWars Warm-up Challenge.

## What Makes It Different
1. **Multi-Format Evidence Vault** — accepts journal notes (`.md`/`.txt`), calendar exports (`.ics`), expense/activity CSVs, project logs, and retros. Indexes every record (`[EV-01]`, `[EV-02]`, …) and detects missing months.
2. **Zero-Hallucination Evidence Verification** — runs on top of every GenAI tier (Gemini → Groq → Deterministic Engine). Every insight links to real evidence IDs, shows strength (`STRONG` / `MODERATE` / `THIN`), and **plainly admits when evidence is thin or missing**.
3. **Interactive Ask & Challenge/Reshape Flow** — ask questions like *"Which months drained me most, and why?"*, inspect cited evidence drawers, and push back on any conclusion to reshape it and regenerate your Year-Ahead Plan.
4. **Hard Server-Side Privacy Filter** — anything marked private (by toggle or keyword) is stripped *before* calling the story generator, audited for leaks, and exported cleanly via **jsPDF**.
5. **Community & Feedback Module** — independent Web3Forms dialog with all 7 query categories, Google user prefill, Guest manual entry, validation, and duplicate prevention.

## Stack
- **Frontend:** Angular 19, PrimeNG 19, PrimeIcons, jsPDF, Firebase Web SDK, warm-earth design system
- **Backend:** Java 21, Spring Boot 3.4.0, Spring Security, Caffeine Cache, custom `RateLimitFilter`, Springdoc Swagger UI
- **3-Tier GenAI Orchestrator:** Tier 1 Google Gemini → Tier 2 Groq LLM → Tier 3 Deterministic Math & Rule Engine
- **Database:** Supabase PostgreSQL (with automatic in-memory fallback when unconfigured)
- **Auth:** Google Sign-In (Firebase) & Guest Mode
- **Testing:** JUnit 5 / Mockito (backend), Jasmine (frontend)
- **Infra:** Docker, Render (`render.yaml`), GitHub Actions CI, `*/10` keep-alive workflow

## Local Setup

1. Copy `.env.example` to `.env` and fill in any keys you have (optional — the app runs immediately in Guest Mode with Tier 3 Deterministic Engine).
2. **Backend (Java 21 + Maven):**
   ```powershell
   mvn -f backend/pom.xml spring-boot:run
   ```
   Swagger UI: `http://localhost:8080/swagger-ui.html`
3. **Frontend (Angular 19):**
   ```powershell
   cd frontend
   npm install --legacy-peer-deps
   npm start
   ```
   App URL: `http://localhost:4200`

## Testing
```powershell
mvn -f backend/pom.xml test
cd frontend && npm test
```

## Render Deployment Configuration
Configured in `render.yaml`:
- **`yearlens-backend`** (Docker web service, port `8080`, health check `/api/v1/health`)
  - Required/optional env vars: `CORS_ALLOWED_ORIGINS`, `GEMINI_API_KEY`, `GEMINI_MODEL`, `GROQ_API_KEY`, `GROQ_MODEL`, `SUPABASE_DB_URL`, `SUPABASE_DB_USER`, `SUPABASE_DB_PASSWORD`, `FIREBASE_PROJECT_ID`, `FIREBASE_SERVICE_ACCOUNT_JSON`, `ALLOW_GUEST_MODE`, `RATE_LIMIT_REQUESTS_PER_MINUTE`.
- **`yearlens-frontend`** (Static site)
  - Build command: `cd frontend && npm ci && npm run build`
  - Publish path: `frontend/dist/yearlens-frontend/browser`
  - SPA rewrite rule: `/* -> /index.html`
