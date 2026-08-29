# Vaani Backend Deployment Guide

This document describes the production deployment architecture and procedures for the Vaani backend service.

## Architecture Overview

```
┌─────────────────┐
│   Mobile App    │
└────────┬────────┘
         │ HTTPS
         ▼
┌─────────────────┐
│   Load Balancer │
│   (optional)    │
└────────┬────────┘
         │
         ▼
┌─────────────────────────────────────────────────────┐
│              Vaani Backend (Node.js)                 │
│  ┌──────────┐ ┌──────────┐ ┌────────────────────┐ │
│  │ Express  │ │ Health   │ │ Rate Limiter       │ │
│  │ API      │ │ Endpoint │ │                    │ │
│  └────┬─────┘ └──────────┘ └────────────────────┘ │
│       │                                            │
│  ┌────▼─────┐ ┌──────────┐ ┌────────────────────┐ │
│  │ AI Layer │ │ Audit    │ │ Observability       │ │
│  │ (Gemini) │ │ Service  │ │ Service            │ │
│  └──────────┘ └──────────┘ └────────────────────┘ │
└────────┬────────────────────────────────────────────┘
         │
    ┌────┴────┬─────────────┐
    │          │             │
    ▼          ▼             ▼
┌────────┐ ┌────────┐ ┌────────────────────┐
│Postgres│ │ pgvector│ │ Object Storage     │
│        │ │         │ │ (S3/Local)         │
└────────┘ └────────┘ └────────────────────┘
```

## Prerequisites

### Infrastructure Requirements

1. **Database Server**
   - PostgreSQL 15+ with pgvector extension
   - Minimum 2GB RAM
   - 20GB+ storage
   - Automated backups

2. **Object Storage**
   - S3-compatible storage (AWS S3, MinIO, etc.)
   - Or local filesystem with backups

3. **Runtime**
   - Node.js 18+
   - npm 9+
   - Linux (Ubuntu 20.04+ recommended)

## Environment Configuration

### 1. Clone and Install

```bash
git clone <vaani-repo>
cd vaani-backend
npm install --include=dev
```

### 2. Create Environment File

```bash
cp .env.example .env
nano .env  # Edit with production values
```

### 3. Required Environment Variables

| Variable | Description | Required |
|----------|-------------|----------|
| `NODE_ENV` | `production` | Yes |
| `DB_HOST` | PostgreSQL host | Yes (production) |
| `DB_PORT` | PostgreSQL port | Yes (production) |
| `DB_NAME` | Database name | Yes (production) |
| `DB_USER` | Database user | Yes (production) |
| `DB_PASSWORD` | Database password | Yes (production) |
| `DB_SSL` | Enable SSL | Yes (production) |
| `JWT_SECRET` | JWT signing secret (min 32 chars) | Yes (production) |
| `GEMINI_API_KEY` | Google AI API key | Recommended |
| `EMBEDDING_PROVIDER` | `gemini` or `mock` | Yes |
| `STORAGE_PROVIDER` | `s3` or `local` | Yes |
| `KNOWLEDGE_STORE` | `postgres` or `memory` | Yes (production) |
| `CORS_ORIGIN` | Allowed origins | Yes (production) |

### 4. Database Setup

#### Install PostgreSQL with pgvector

```bash
# Ubuntu 20.04+
sudo apt update
sudo apt install postgresql postgresql-contrib

# Enable pgvector
sudo apt install postgresql-15-pgvector

# Or via Docker
docker run -d \
  --name vaani-postgres \
  -e POSTGRES_DB=vaani \
  -e POSTGRES_USER=postgres \
  -e POSTGRES_PASSWORD=secure-password \
  -p 5432:5432 \
  -v pgdata:/var/lib/postgresql/data \
  pgvector/pgvector:pg15
```

#### Create Database

```bash
sudo -u postgres psql
CREATE DATABASE vaani;
\c vaani
CREATE EXTENSION IF NOT EXISTS vector;
\q
```

#### Configure User

```bash
sudo -u postgres psql
CREATE USER vaani_app WITH PASSWORD 'secure-password';
GRANT ALL PRIVILEGES ON DATABASE vaani TO vaani_app;
\c vaani
GRANT ALL ON SCHEMA public TO vaani_app;
\q
```

## Deployment Steps

### Option 1: Direct Deployment

```bash
# Build
npm run build

# Start (production)
NODE_ENV=production npm start

# Or with PM2
npm install -g pm2
pm2 start dist/index.js --name vaani-backend
pm2 save
pm2 startup
```

### Option 2: Docker Deployment

Create `Dockerfile`:

```dockerfile
FROM node:18-alpine

WORKDIR /app
COPY package*.json ./
RUN npm ci --include=dev
COPY . .
RUN npm run build

FROM node:18-alpine
WORKDIR /app
COPY --from=0 /app/dist ./dist
COPY --from=0 /app/node_modules ./node_modules
COPY --from=0 /app/package*.json ./

EXPOSE 3001
CMD ["node", "dist/index.js"]
```

Build and run:

```bash
docker build -t vaani-backend:latest .
docker run -d \
  --name vaani-backend \
  -p 3001:3001 \
  -e NODE_ENV=production \
  -e DB_HOST=your-db-host \
  -e DB_PASSWORD=your-password \
  -e JWT_SECRET=your-secret \
  vaani-backend:latest
```

### Option 3: Kubernetes Deployment

See `k8s/` directory for Kubernetes manifests.

## Database Migrations

Migrations run automatically on startup when `KNOWLEDGE_STORE=postgres`.

To run manually:

```bash
npm run migrate
```

To rollback:

```bash
npm run migrate:rollback
```

## Health Checks

### Liveness Check

```bash
curl http://localhost:3001/health
```

Response:
```json
{
  "status": "healthy",
  "timestamp": "2024-01-01T00:00:00.000Z",
  "uptime": 3600,
  "version": "1.0.0",
  "environment": "production"
}
```

### Readiness Check

```bash
curl http://localhost:3001/ready
```

Response:
```json
{
  "status": "ready",
  "timestamp": "2024-01-01T00:00:00.000Z",
  "dependencies": {
    "database": { "status": "ready", "latencyMs": 5 },
    "vector": { "status": "ready" },
    "storage": { "status": "ready" },
    "ai": { "status": "ready" },
    "embedding": { "status": "ready" }
  },
  "metrics": {
    "memoryUsageMb": 128,
    "requestRate": 10,
    "errorRate": 0
  }
}
```

## Monitoring

### Metrics Endpoint

```bash
curl http://localhost:3001/metrics
```

### Logs

All logs are structured JSON:

```json
{"level":"info","component":"HTTP","method":"GET","endpoint":"/api/v1/health","status":200,"durationMs":5}
```

### Audit Events

Security-sensitive operations are logged to the audit trail:

- Authentication events
- Document uploads
- Context changes
- Eligibility evaluations
- Admin actions

## Backup and Recovery

### Database Backup

```bash
# Daily backup script
pg_dump -h $DB_HOST -U vaani_app -d vaani | gzip > backup_$(date +%Y%m%d).sql.gz
```

### Restore

```bash
gunzip < backup_20240101.sql.gz | psql -h $DB_HOST -U vaani_app -d vaani
```

### Backup Schedule

- Daily full backups
- Retain 30 days
- Test restore quarterly

## Security Checklist

- [ ] `NODE_ENV=production`
- [ ] `JWT_SECRET` set to secure value (32+ chars)
- [ ] `DB_SSL=true`
- [ ] CORS configured for specific origins
- [ ] Rate limiting enabled
- [ ] Structured logging enabled
- [ ] No secrets in code
- [ ] No sensitive data in logs
- [ ] Database user has minimal privileges
- [ ] HTTPS configured (load balancer or reverse proxy)
- [ ] Regular security updates applied

## Troubleshooting

### Database Connection Issues

```bash
# Test connection
psql -h $DB_HOST -U vaani_app -d vaani -c "SELECT 1"
```

### Common Issues

1. **pgvector extension missing**
   ```sql
   CREATE EXTENSION vector;
   ```

2. **Connection timeout**
   - Increase `DB_CONNECTION_TIMEOUT`
   - Check firewall rules

3. **SSL certificate error**
   - Set `DB_SSL=true`
   - Or configure CA certificate

### Debug Mode

Enable debug logging in development:

```bash
DEBUG_LOGGING=true npm run dev
```

## Support

For deployment issues, check:
1. Health endpoint: `/health` and `/ready`
2. Logs for error messages
3. Database connectivity
4. Environment variable configuration
