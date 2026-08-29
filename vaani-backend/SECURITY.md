# Vaani Security Documentation - Phase 18

## Overview

This document describes the security measures implemented in the Vaani backend.

## Authentication

### JWT Tokens
- Short-lived access tokens (30 minutes default)
- Refresh tokens with longer expiry (7 days default)
- Token revocation support
- Automatic token refresh
- **Refresh tokens are signature-verified before use** — a forged refresh token cannot mint new access tokens

### Development vs Production
- Development mode uses simplified authentication
- Production requires valid JWT tokens
- Admin role verification in production

## Authorization

### Resource Ownership
All document, conversation, and application access verifies ownership:
- User A cannot access User B's resources (IDOR prevention)
- Admin endpoints require admin role
- Development mode allows bypass for testing

### Protected Endpoints
| Endpoint | Protection |
|----------|------------|
| `/api/v1/admin/*` | Admin role required (production) |
| `/api/v1/documents/*` | Authentication + ownership |
| `/api/v1/context/*` | Authentication |
| `/api/v1/conversation` | Authentication |
| `/api/v1/eligibility` | Authentication |
| `/api/v1/demo/*` | Development-only (403 in production) |

## Data Protection

### Sensitive Fields
The following fields are NEVER logged or exposed:
- Aadhaar numbers (only hashes stored)
- Phone numbers
- Email addresses (in responses)
- Passwords
- JWT tokens
- API keys

### Document Security
- File type validation (MIME + extension)
- File size limits (10MB max)
- Malicious filename detection
- Path traversal prevention
- Checksum verification

### Upload Flow
```
Upload → Validate MIME → Check Size → Store → Extract → User Review → Confirm
```

Extracted values are NEVER automatically trusted:
- Extraction confidence tracked
- User confirmation required
- Conflicts surfaced for resolution

## API Security

### Rate Limiting
| Endpoint | Limit |
|----------|-------|
| `/api/v1/auth/*` | 10/min |
| `/api/v1/conversation` | 20/min |
| `/api/v1/documents/upload` | 5/min |
| `/api/v1/knowledge` | 100/min |
| Others | 100/min |

### Request Limits
- Body size: 50MB max (configurable via `BODY_LIMIT`)
- Timeout: 30 seconds (AI requests)
- CORS: Configurable origin validation (never wildcard in production)

### Security Headers
- `X-Content-Type-Options: nosniff`
- `X-Frame-Options: DENY`
- `Referrer-Policy: no-referrer`
- `X-Permitted-Cross-Domain-Policies: none`

## SSRF Protection

Knowledge ingestion validates URLs:
- Only allows HTTPS (except localhost)
- Validates domain patterns
- Checks against private IP ranges
- Requires explicit allowlisting
- **Redirects are rejected** (a trusted URL cannot bounce to a private address)

## Audit Trail

Security events logged:
- Authentication attempts
- Authorization failures
- Document operations
- Context modifications
- Admin actions

Never logged:
- Document contents
- Extracted values
- Passwords
- JWT tokens

## Environment Configuration

### Required for Production
```
NODE_ENV=production
DB_HOST, DB_NAME, DB_USER, DB_PASSWORD
JWT_SECRET (min 32 chars)
GEMINI_API_KEY
CORS_ORIGIN (specific domain)
```

### NEVER in Code
- Credentials in source
- Credentials in logs
- Credentials in responses
- Hardcoded API keys

## Known External Blockers

1. **Real OCR Provider**: Gemini Vision is used for extraction, but this is NOT government verification
2. **Government Sources**: No official data agreements in place
3. **Real Document Verification**: No government API integration

## Reporting Security Issues

Contact: [security contact]

## Security Checklist

- [ ] NODE_ENV=production
- [ ] JWT_SECRET changed
- [ ] Database SSL enabled
- [ ] CORS set to specific origin
- [ ] Rate limiting enabled
- [ ] No secrets in code
- [ ] No secrets in logs
- [ ] Admin endpoints protected
- [ ] IDOR protections active
- [ ] Audit logging enabled
