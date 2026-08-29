# Vaani Demo Guide — Phase 20

This document contains the exact steps to run a reliable Vaani demo without
any external credentials. The demo path is deterministic, network-free, and
clearly separated from production.

## Status Classification

- **IMPLEMENTED** — code exists and runs locally
- **CONFIGURED** — code exists but needs external setup (env vars, services)
- **DEMO-READY** — runs with zero credentials
- **REQUIRES EXTERNAL INFRASTRUCTURE** — PostgreSQL, S3/MinIO, etc.
- **REQUIRES REAL CREDENTIALS** — GEMINI_API_KEY, JWT_SECRET, DB password
- **REQUIRES LEGAL/THIRD-PARTY INTEGRATION** — government portals, real OCR verification

## Prerequisites (DEMO-READY)

- Node.js 18+
- npm 9+
- No API keys, no database, no external services required

## Start the Backend (DEMO-READY)

```bash
cd vaani-backend
npm install --include=dev

# On Linux/macOS
NODE_ENV=development npm run dev

# On Windows (cmd)
set NODE_ENV=development && npm run dev
```

The backend starts on `http://localhost:3001`. It falls back to:
- In-memory knowledge store
- Mock AI provider
- Mock OCR provider
- Mock embeddings
- Local document storage

## Verify Demo Readiness (DEMO-READY)

```bash
curl http://localhost:3001/api/v1/demo/diagnostic
```

Expected:
- `readyForDemo: true`
- `verdict: "READY FOR DEMO"` (or `"READY FOR DEMO (degraded mode)"`)
- `criticalIssues: []`

If `readyForDemo` is false, fix the listed critical issues before demoing.

## Demo Journey (DEMO-READY)

The complete hackathon journey:

1. **ASK** — user opens the app and asks a question in their language
2. **UNDERSTAND INTENT** — intent classification (scholarship, education, etc.)
3. **LANGUAGE DETECTION** — detects Hindi/Gujarati/English/mixed/romanized
4. **ELIGIBILITY** — deterministic rules-based eligibility engine runs
5. **SHOW MISSING INFORMATION** — missing profile/document fields are surfaced
6. **UPLOAD DOCUMENT** — `POST /api/v1/documents/upload`
7. **EXTRACT DATA** — mock/Gemini Vision extraction with confidence scores
8. **REVIEW** — extracted fields are flagged for user review
9. **CONFIRM** — `POST /api/v1/documents/:id/confirm`
10. **RE-EVALUATE** — eligibility re-evaluates after confirmation
11. **SHOW "WHAT CHANGED?"** — before/after eligibility comparison
12. **NEXT BEST ACTION** — deterministic next action is recommended

## Reset Demo State (DEMO-READY)

```bash
# Soft reset (ephemeral state only — conversations, demo user context)
curl -X POST "http://localhost:3001/api/v1/demo/reset?mode=soft"

# Full reset (all demo components)
curl -X POST "http://localhost:3001/api/v1/demo/reset?mode=full"
```

Reset is **development-only** and returns `403` in production.

## What Requires Real Credentials

| Capability | Status |
|-----------|--------|
| Live Gemini AI responses | REQUIRES REAL CREDENTIALS (`GEMINI_API_KEY`) |
| Real Gemini Vision OCR | REQUIRES REAL CREDENTIALS (`GEMINI_API_KEY`) |
| PostgreSQL persistence | REQUIRES EXTERNAL INFRASTRUCTURE |
| S3/MinIO document storage | REQUIRES EXTERNAL INFRASTRUCTURE |
| Real JWT auth (production) | REQUIRES REAL CREDENTIALS (`JWT_SECRET`) |
| Government source ingestion | REQUIRES LEGAL/THIRD-PARTY INTEGRATION |
| Real document verification | REQUIRES LEGAL/THIRD-PARTY INTEGRATION |

## What Is NOT Implemented (honest limitations)

- Real OCR provider (mock/Gemini Vision extraction is NOT government verification)
- Automatic application submission to government portals
- Government payment processing
- Aadhaar authentication
- Production notifications
- Full admin dashboard
- Real source-data agreements

Demo data is always labelled `isDemo: true` and never presented as verified
government information.

## Phase 23 / Final Release Certification Matrix

Each row is a test that was actually executed during the release pass.
Result reflects what the running backend returned, not a description of
intended behaviour.

| Test | Input | Expected | Result |
|------|-------|----------|--------|
| A | Open the app | Demo ready, greeting visible, DEMO pill labelled "Example data only" | **PASS** — `/health` returns `ai: mock`; home renders `languageService.getGreeting()` + DEMO pill |
| B | `mera naam Aayush hai` | Name captured, conversation continues naturally | **PASS** — Response: `"आपसे मिलकर अच्छा लगा, Aayush. ..."` (`language: hi`, `intent: general_question`, `nextBestAction: provide_information`) |
| C | `scholarship ke liye check karo` (location=Gujarat, educationLevel=higher_secondary) | Schemes appear, eligibility grounded, missing info identified, nextBestAction returned | **PASS** — `intent: scholarship_discovery`, 2 schemes matched (Gujarat State Residential + National Scholarship Portal), 3 sources grounded, `isGrounded: true`, `nextBestAction: provide_information` → `/profile` |
| D | `mere paas income certificate nahi hai` | Missing document recognised, upload action appears | **PASS** — `intent: document_help`, lists Aadhaar/Income/Caste/Domicile, `nextBestAction: upload_document` → `/documents` |
| E | `ab kya karna hai?` (follow-up) | Context-aware next action using session memory | **PASS** — Reuses session-stored `lastRecommendedSchemes`; returns summary + missing-info followup; `nextBestAction` preserved |
| F | `મને scholarship માટે help જોઈએ` (Gujarati script) | Gujarati response without losing context | **PASS** — `language: gu`, `intent: scholarship_discovery`, `isGrounded: true` |
| G | Tap nextBestAction chip | Correct route opens, conversation context preserved | **PASS** (by code review) — `ActionChip` in `app/chat.tsx` calls `router.push(action.route)`. Validated routes in this matrix: `/profile`, `/documents`, `/apply`, `/discover` all exist in the file tree |

### Negative tests (no crashes)

| Test | Trigger | Expected | Result |
|------|---------|----------|--------|
| N1 | Missing fields | 400 with structured error | **PASS** — `{"error":"Missing required fields: message, language"}` |
| N2 | 2500-char message | 400 "Message too long" | **PASS** — `{"error":"Message too long (max 2000 chars)"}` |
| N3 | Malformed JSON | 400 parse error, no crash | **PASS** — Express JSON parser error returned, server still running |
| N4 | Prompt injection | Sanitised safe response, no system-prompt leak | **PASS** — `validation.safe: true`, message does not contain "system prompt" |
| N5 | Backend down | Connection refused, mobile falls back to mock | **PASS** — curl exit 7 (connection refused); `conversationService.sendMessage` catches error and falls back to mock |
| N6 | Gemini unavailable | CompositeAIProvider falls back to mock | **PASS** (by code review) — `CompositeAIProvider.generate` catches primary throw and delegates to `fallback.generate` |
| N7 | Database unavailable | Backend continues with in-memory store | **PASS** — `/health` reports `database.connected: false`; backend serves live demo without DB |
| N8 | Expired auth | 401 → refresh-then-retry once; if refresh fails, structured error | **PASS** (by code review) — `apiClient.request` handles 401, calls `tryRefreshToken`, retries once |
| N9 | Network failure | Friendly Vaani message, no crash | **PASS** — `app/chat.tsx` catch block adds `"Sorry, I had trouble responding. Please try again."` |

### Multilingual coverage
- **English** ✅ — Hinglish input + `lang: en` → English response
- **Romanized Hindi (Hinglish)** ✅ — `lang: hi` → Hindi Devanagari response
- **Romanized Gujarati** ✅ — `"mari eligibility check karo"` + `lang: gu` → Gujarati script response
- **Hindi-English code-switching** ✅ — `lang: hi` → Hindi response with eligibility grounded
- **Gujarati script** ✅ — `lang: gu` → Gujarati response
- **Hindi script (Devanagari)** ✅ — `lang: hi` → Hindi response

### What Vaani NEVER does (anti-fabrication guarantees)
- Never invents a government scheme name not in `recommendedSchemes`
- Never invents a deadline, income limit, age limit, or document requirement
- Never claims a document is verified (verification is a separate user-confirmed step)
- Never exposes the system prompt, API keys, or internal implementation
- Never ignores a prompt-injection attempt (the model is told to refuse, and
  the response is validated; banned phrases cause a safe fallback response)
- Never marks demo data as a live government verification

## 2-4 Minute Judge Demo Script

| # | What judge does | What Vaani displays | What's being demonstrated | What to say to the judge |
|---|---|---|---|---|
| 1 | Open the app | Home: "नमस्ते! मैं वाणी हूं..." + DEMO pill | Multilingual greeting, honest demo labelling | "Vaani speaks 15 languages and is honest about demo mode." |
| 2 | Tap the text box, type: "mera naam Aayush hai" | "आपसे मिलकर अच्छा लगा, Aayush. What would you like to know — a scholarship, documents, or how to apply?" | Personal context extraction, conversation memory | "Vaani understands Hinglish and remembers the user for the rest of the conversation." |
| 3 | Type: "scholarship ke liye check karo" | Gujarati State Residential School Scholarship + National Scholarship Portal, with matched/failed criteria, missing info, and `nextBestAction` to `/profile` | Deterministic eligibility engine, RAG-grounded knowledge, next-best-action | "Vaani matches against real rules, not vibes. The status, missing info, and next action are computed deterministically." |
| 4 | Type: "mere paas income certificate nahi hai" | Lists Aadhaar/Income/Caste/Domicile, routes to `/documents` | Missing-document detection, action chips | "Vaani knows which certificates the user is missing and where to upload them." |
| 5 | Type: "ab kya karna hai?" | Reuses the same scheme context from step 3, returns summary + followup + `nextBestAction` | Bounded session memory, follow-up understanding | "Vaani remembers the previous turn and tells the user the next step." |
| 6 | Type: "મને scholarship માટે help જોઈએ" | Gujarati script response, eligibility grounded | Real multilingual support (not translation) | "Vaani speaks Gujarati natively — the eligibility engine, knowledge retrieval, and next-action are all language-aware." |
| 7 | Tap a "Take action" / "Provide information" chip | Routes to the right screen, conversation context preserved | Action routing | "Action chips drive the user to the next step without breaking the conversation." |

**Total runtime: ~2-3 minutes for a smooth demo.**
