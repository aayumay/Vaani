# Vaani Phase 20 QA Checklist

Engineering hardening pass. Status is honest — nothing here claims production
deployment. "Passed" means the check was actually run and verified.

## Validation Commands Run

| Check | Command | Result |
|-------|---------|--------|
| Backend TypeScript | `cd vaani-backend && npx tsc --noEmit` | Passed |
| Mobile TypeScript | `npx tsc --noEmit` | Passed |
| Backend Jest suite | `cd vaani-backend && npx jest --silent` | 198 passed |
| Docker Compose config | `docker compose config --quiet` | Passed |
| Demo boot | `NODE_ENV=development npm run dev` | Boots cleanly |
| Demo diagnostic | `GET /api/v1/demo/diagnostic` | `readyForDemo: true` |

## Security Fixes (Phase 20)

- [x] Refresh tokens are signature-verified before use (forgery blocked)
- [x] CORS honors `CORS_ORIGIN` (no silent wildcard)
- [x] Security headers added (`nosniff`, `X-Frame-Options`, etc.)
- [x] `/api/v1/demo/*` guarded as development-only
- [x] SSRF: redirects rejected (no redirect-to-internal bypass)
- [x] `/ready` no longer serializes the knowledge store into the response
- [x] `/health` no longer leaks raw database connection errors
- [x] `/health` reports actual AI provider (mock vs gemini)

## Reliability Fixes (Phase 20)

- [x] Frontend token refresh reads the correct backend response shape
- [x] Frontend retries the original request once after a successful refresh
- [x] Eligibility re-evaluation endpoint no longer returns fabricated scores
- [x] Duplicate/invalid `profiles` key removed from docker-compose.yml

## Phase 23 Final Productization

### Validation Commands Run

| Check | Command | Result |
|-------|---------|--------|
| Backend TypeScript | `cd vaani-backend && npx tsc --noEmit` | Passed |
| Mobile TypeScript | `npx tsc --noEmit` | Passed |
| Backend Jest (full) | `cd vaani-backend && npx jest --silent --forceExit` | 257 passed |
| Backend Security Suite | `npx jest --silent --forceExit src/__tests__/security*.test.ts src/__tests__/DemoSecurity.test.ts src/__tests__/privacyAudit.test.ts src/__tests__/productionConfig.test.ts` | 81 passed |
| Expo Web Export | `npx expo export --platform web` | "Exported: dist" (1.4MB) |
| Docker Compose Config | `docker compose config --quiet` | Passed |
| Live Manual Demo (A-F) | 6 curl scenarios | All passed |

### UX Improvements (Phase 23)
- [x] Home screen now has hero greeting, text-input composer, voice mic,
  capability card on first load, recent-messages preview, suggested
  prompts, and connection footer
- [x] Chat screen has text-input composer, EmptyChat placeholder with
  starter prompts, stable conversationId
- [x] `/apply/[id]` route added (was missing — NextBestActionService
  could navigate to a dead route before)
- [x] MockAIProvider handles "ab kya karna hai?" follow-ups using
  session-stored eligibility results
- [x] Accessibility: accessibilityRole / accessibilityLabel / Hint on
  composer, prompts, action chips, scheme/source cards, eligibility card,
  progress bar; accessibilityLiveRegion on processing banner

### Functional Improvements (Phase 23)
- [x] Conversation route persists `lastRecommendedSchemes` and
  `lastEligibilityResults` per session so follow-up turns reuse context
  instead of starting from scratch
- [x] Mobile chat + home composers send `history` (last 10 turns) so the
  server can reason about follow-ups like "ab kya karna hai?"
- [x] Multilingual mock branch detects "ab kya karna hai?" / "what next"
  / "आगे क्या" / "હવે શું" / "अब क्या" and returns a context-aware
  next step

### No Regressions
- [x] No architecture rewrite — only additive UX, new mock branches, and
  session-memory widening
- [x] All 16 backend test suites still pass (257/257)
- [x] All 5 security suites still pass (81/81)
- [x] No existing security controls weakened
- [x] /health still honestly reports `ai: mock` when no key is present

## Remaining External Blockers

- [ ] Docker image build — Docker daemon not running in this environment
- [ ] Real Gemini AI/OCR — requires `GEMINI_API_KEY`
- [ ] PostgreSQL/pgvector — requires external database
- [ ] S3/MinIO — requires external object storage
- [ ] Government data ingestion — requires legal/third-party agreements
