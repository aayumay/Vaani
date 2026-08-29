# Vaani — Native Windows Local Setup

This guide gets Vaani running on Windows using **only Node.js, native
PostgreSQL, and the local filesystem**. No containers of any kind are
used. The local workflow is:

```
Windows
  ├── Node.js 22
  │     └── Vaani Backend (http://localhost:3001)
  ├── Native PostgreSQL 16 + pgvector
  │     └── vaani database
  ├── Local filesystem storage
  │     └── vaani-backend\storage\documents\
  └── Expo (web or Expo Go on a phone)
        └── Vaani frontend
```

You should **not** need to understand containers, Linux, or Kubernetes
to run Vaani locally. The project is intentionally a plain Node.js
service that connects to a native PostgreSQL database.

> Looking for production deployment on a Linux server? See
> [`DEPLOYMENT.md`](./DEPLOYMENT.md).

---

## 1. Prerequisites

| Tool            | Version  | Why                                    |
| --------------- | -------- | -------------------------------------- |
| Windows         | 10 / 11  | 64-bit                                 |
| Node.js         | 22.x LTS | Runs the backend and Expo tooling      |
| npm             | 10.x     | Comes with Node.js                     |
| PostgreSQL      | 16.x     | Real database with pgvector            |
| Git             | latest   | Cloning the repo                       |
| PowerShell or cmd| built-in | Running the commands below             |

> No containers, WSL, Hyper-V, VirtualBox, or Linux is required.

Verify your tools:

```powershell
node --version     # v22.x
npm --version      # 10.x
git --version
psql --version     # PostgreSQL 16.x
```

---

## 2. Install PostgreSQL on Windows (with pgvector)

### 2.1 Install PostgreSQL

1. Download the **EDB PostgreSQL 16.x Windows installer** (64-bit) from
   <https://www.enterprisedb.com/downloads/postgres-postgresql-downloads>.
2. Run the installer. During the wizard:
   - Set the **port** to `5432` (default).
   - Set a **postgres superuser password** you will remember.
   - Keep the default components (PostgreSQL Server, pgAdmin, Command Line Tools).
3. Finish the installer. The PostgreSQL service starts automatically.

Verify the install:

```powershell
psql --version
```

You should see `psql (PostgreSQL) 16.x`.

### 2.2 Install pgvector

pgvector is the vector extension the Vaani knowledge store uses for
semantic search. It is a native Windows DLL that has to be dropped into
PostgreSQL's `lib` directory.

> pgvector publishes prebuilt **Linux/macOS** packages; the official
> Windows story is to either:
> 1. use a community build from <https://github.com/pgvector/pgvector/releases>
>    and copy the DLL into your PostgreSQL install, or
> 2. build from source with MSVC.
>
> This step is **manual** — the Vaani app does not install pgvector for
> you. If pgvector is not present, the backend falls back to in-memory
> storage and reports it honestly on `/health`.

**Steps (community build, manual):**

1. Go to <https://github.com/pgvector/pgvector/releases> and look for a
   Windows build matching PostgreSQL 16. If no Windows build is
   available for your exact minor version, download the source and
   build the DLL with the same MSVC version PostgreSQL 16 was built
   with (Visual Studio 2022, "Desktop development with C++").
2. Copy the resulting `vector.dll` into your PostgreSQL `lib`
   directory, typically:
   `C:\Program Files\PostgreSQL\16\lib\`
3. Restart the PostgreSQL service:
   ```powershell
   Restart-Service postgresql-x64-16
   ```

### 2.3 Verify pgvector is installed

Open a `psql` shell and run:

```sql
CREATE EXTENSION IF NOT EXISTS vector;
SELECT extname, extversion FROM pg_extension WHERE extname = 'vector';
```

You should see one row with `extname = vector` and a version like
`0.7.0`. If you get `could not open extension control file`, the
`vector.dll` is not in PostgreSQL's `lib` directory — go back to step
2.2.

---

## 3. Create the Vaani database and user

Open PowerShell and connect as the `postgres` superuser (use the
password you set during install):

```powershell
psql -U postgres -h localhost
```

Run these SQL commands in the `psql` shell:

```sql
-- Create the database
CREATE DATABASE vaani;

-- Create the application user (no superuser privileges)
CREATE USER vaani_app WITH ENCRYPTED PASSWORD 'vaani_local_password';

-- Grant the minimum permissions the app needs
GRANT CONNECT ON DATABASE vaani TO vaani_app;
GRANT USAGE ON SCHEMA public TO vaani_app;
GRANT CREATE ON SCHEMA public TO vaani_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO vaani_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES TO vaani_app;

-- (Optional) Allow the app user to create the pgvector extension
ALTER USER vaani_app WITH SUPERUSER;
```

> Granting `SUPERUSER` is the easiest way to let the Vaani migration
> create the `vector` extension. You can revoke it after
> `init-db.sql` has run; the app user only needs CREATE on the
> `vaani` schema afterwards.

Connect to the new database and run the schema:

```powershell
psql -U postgres -h localhost -d vaani -c "CREATE EXTENSION IF NOT EXISTS vector;"
psql -U postgres -h localhost -d vaani -f "C:\path\to\vaani\vaani-backend\init-db.sql"
```

Verify the schema:

```powershell
psql -U vaani_app -h localhost -d vaani -c "\dt vaani.*"
```

You should see the application tables (`users`, `user_context`,
`sessions`, `documents`, `conversations`, `messages`, `schemes`,
`applications`, `knowledge_documents`, `knowledge_chunks`, `embeddings`,
`audit_log`, `ingestion_jobs`).

---

## 4. Configure environment variables

1. Open a terminal in the backend directory:
   ```powershell
   cd vaani-backend
   ```
2. Copy the local template:
   ```powershell
   copy .env.local.example .env
   ```
3. Edit `.env` and update:
   - `DB_PASSWORD` — match the password you set in step 3.
   - `JWT_SECRET` and `JWT_REFRESH_SECRET` — replace with random
     64-byte hex values:
     ```powershell
     node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"
     ```
   - `GEMINI_API_KEY` — leave **empty** to run with the bundled
     `MockAIProvider`. The `/health` endpoint will honestly report
     `ai: mock`.
   - `CORS_ORIGIN` — already lists the Expo dev server ports
     (`8081`, `19006`, `3001`). Add yours if you use a different port.

The local template uses `STORAGE_PROVIDER=local` and stores documents
under `./storage` (i.e. `vaani-backend\storage\documents\`) — no MinIO
or S3 needed.

---

## 5. Install dependencies and start the backend

```powershell
cd vaani-backend
npm install
npm run dev
```

You should see something like:

```
📁 Local storage initialized at: ...\vaani-backend\storage\documents
✅ PostgreSQL connected: localhost:5432/vaani
🤖 Embedding provider: text-embedding-004 (768 dims)

 ╔═══════════════════════════════════════════════════════════════════════╗
 ║   🎙️  VAANI BACKEND SERVICE                                           ║
 ║   Native Windows development                                          ║
 ║   Server running on: http://localhost:3001                           ║
 ║   Database: PostgreSQL connected                                     ║
 ║   AI:        Mock (set GEMINI_API_KEY to use Gemini)                  ║
 ║   OCR:       mock                                                     ║
 ║   Storage:   ./storage                                                ║
 ╚═══════════════════════════════════════════════════════════════════════╝
```

If PostgreSQL is not running, you will see:

```
Database: In-memory fallback
```

The application still works fully — it just keeps data in memory
instead of the database.

---

## 6. Verify the health endpoints

In a separate terminal:

```powershell
curl http://localhost:3001/health
curl http://localhost:3001/ready
curl http://localhost:3001/metrics
```

The `/health` response should look like:

```json
{
  "status": "healthy",
  "database": { "connected": true, "latencyMs": 2, "version": "..." },
  "providers": { "ai": "mock", "ocr": "mock", "embedding": "text-embedding-004", "storage": "local" },
  "schemes": 6
}
```

Or with the npm script:

```powershell
npm run health
```

---

## 7. Start the frontend (Expo)

```powershell
cd ..            # back to the project root
npm install
npx expo start --web
```

The Expo CLI will open a browser at `http://localhost:8081`. The
frontend reads its backend URL from `EXPO_PUBLIC_API_BASE_URL`. The
default in the project `.env.example` is `http://localhost:3001`,
which is correct for browser testing.

---

## 8. Physical-phone testing (Expo Go)

`localhost` on a phone is **not** your laptop. You have three safe
options:

### 8.1 Use Expo's tunnel mode (no config needed)

```powershell
npx expo start --tunnel
```

Expo prints a URL like `exp://u.expo.dev/...` that the Expo Go app on
your phone can open. The Expo CLI proxies backend traffic to your
laptop, so `localhost:3001` still works.

### 8.2 Use your laptop's LAN IP

Find your IP:

```powershell
ipconfig
```

Look for `IPv4 Address. . . . . . . . . . . : 192.168.x.y` under
your active Wi-Fi or Ethernet adapter.

Tell Expo to use it (do **not** hardcode this in source — set it in
your local env):

```powershell
$env:EXPO_PUBLIC_API_BASE_URL = "http://192.168.x.y:3001"
npx expo start
```

Make sure Windows Firewall allows inbound TCP 3001 (you will get a
prompt the first time — click "Allow").

### 8.3 Use the project's .env file

Create `.env` in the project root (next to `package.json`):

```
EXPO_PUBLIC_API_BASE_URL=http://192.168.x.y:3001
EXPO_PUBLIC_MOCK_AI=false
```

> Never commit this `.env` — it is already in `.gitignore`.

---

## 9. Smoke test the API end-to-end

With the backend running:

```powershell
# 1. Health
curl http://localhost:3001/health

# 2. List schemes (no auth required)
curl http://localhost:3001/api/v1/schemes

# 3. List knowledge (no auth required)
curl http://localhost:3001/api/v1/knowledge

# 4. Have a multilingual conversation
curl -X POST http://localhost:3001/api/v1/conversation `
  -H "Content-Type: application/json" `
  -d '{\"message\":\"Hello\",\"language\":\"en\"}'

# 5. Login (creates a demo session token)
curl -X POST http://localhost:3001/api/v1/auth/login `
  -H "Content-Type: application/json" `
  -d '{\"email\":\"demo@vaani.local\",\"password\":\"demo1234\"}'
```

For full coverage, run the existing test suite:

```powershell
cd vaani-backend
npm test
```

You should see `Tests: 257 passed, 257 total`.

---

## 10. Troubleshooting

| Symptom                                                      | Likely cause                                        | Fix                                                                                              |
| ------------------------------------------------------------ | --------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| `Database: In-memory fallback` on startup                    | PostgreSQL not running or wrong credentials         | Start the service: `Start-Service postgresql-x64-16`. Check `DB_*` values in `.env`.             |
| `❌ Configuration errors: DB_PASSWORD must be changed`        | You left the default password in `.env`             | Replace `DB_PASSWORD` with the password you set when creating `vaani_app`.                       |
| `psql: error: connection to server ... Connection refused`   | PostgreSQL service is stopped                      | `Start-Service postgresql-x64-16`                                                                |
| `relation "vaani.knowledge_chunks" does not exist`            | You didn't run `init-db.sql`                        | `psql -U vaani_app -h localhost -d vaani -f ..\vaani-backend\init-db.sql`                        |
| `extension "vector" is not available`                        | `vector.dll` is not installed                       | Repeat step 2.2 above.                                                                            |
| Browser CORS error on Expo web                               | Origin not in `CORS_ORIGIN`                         | Add it to `.env` and restart the backend.                                                        |
| Phone can't reach backend on `localhost:3001`                | `localhost` resolves to the phone                   | Use `--tunnel` mode or set `EXPO_PUBLIC_API_BASE_URL` to your laptop's LAN IP.                   |
| `/health` says `ai: mock` but I want Gemini                  | `GEMINI_API_KEY` is empty                           | Get a key at <https://aistudio.google.com/app/apikey> and add it to `.env`.                      |
| `EADDRINUSE :::3001` on startup                              | Another process is using port 3001                  | Find it: `netstat -ano \| findstr :3001`, then `Stop-Process -Id <pid> -Force`.                  |
| Jest tests fail on Windows line endings                      | Mixed CRLF/LF in source files                      | Run `git config core.autocrlf true` and re-checkout.                                             |

---

## 11. Switching from in-memory to PostgreSQL

By default this guide uses the in-memory knowledge store so you can get
running with **just Node.js and a clone of the repo**. When you are
ready to use the real PostgreSQL database:

1. Install PostgreSQL 16 and the pgvector extension (see § 2).
2. Create the `vaani` database, the `vaani_app` user, and run
   `init-db.sql` (see § 3).
3. In `vaani-backend\.env`:
   ```env
   KNOWLEDGE_STORE=postgres
   DB_HOST=localhost
   DB_PORT=5432
   DB_NAME=vaani
   DB_USER=vaani_app
   DB_PASSWORD=<the password you set in step 2>
   ```
4. Restart the backend. On startup, the banner will change from
   `Database: In-memory fallback` to `Database: PostgreSQL connected`.

The application is unchanged. The `InMemoryKnowledgeStore` and the
`PostgreSQLKnowledgeStore` are interchangeable, and the active one is
selected by the `KNOWLEDGE_STORE` env var.

---

## 12. What this guide does not cover

- Production deployment behind a domain and TLS certificate — see
  [`DEPLOYMENT.md`](./DEPLOYMENT.md).
- Setting up AWS S3 or a remote S3-compatible service — the local
  Windows path uses `LocalStorageProvider` and stores files under
  `vaani-backend\storage\documents\`. The S3 provider
  (`S3StorageProvider.ts`) is still in the codebase and can be enabled
  by setting `STORAGE_PROVIDER=s3` plus the `S3_*` environment
  variables when you are ready to deploy.
- Mobile app store submission — out of scope for the backend setup.
