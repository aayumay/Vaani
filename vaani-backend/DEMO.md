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
