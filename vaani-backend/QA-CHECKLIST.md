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

## Remaining External Blockers

- [ ] Docker image build — Docker daemon not running in this environment
- [ ] Real Gemini AI/OCR — requires `GEMINI_API_KEY`
- [ ] PostgreSQL/pgvector — requires external database
- [ ] S3/MinIO — requires external object storage
- [ ] Government data ingestion — requires legal/third-party agreements
