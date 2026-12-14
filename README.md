# Snap2Snap Cloud

Multi-tenant SaaS for remotely managing photobooth machines.

This repository is a **pnpm workspace monorepo**. Phase 1 currently delivers workspace setup, the Next.js web application, Neon/Prisma, and Auth.js authentication. API, gateway, worker, payments, licensing, and device communication are not implemented yet.

## Architecture

| Area | Technology |
| --- | --- |
| Frontend | Next.js 16.5, React, TypeScript, Tailwind CSS |
| UI (later) | shadcn/ui, Framer Motion |
| Database | Neon PostgreSQL, Prisma 7 |
| Auth | Auth.js (JWT sessions, Prisma adapter, Argon2id) |
| Storage (later) | MinIO |
| Cache / queues (later) | Redis, BullMQ |
| Device gateway (later) | Dedicated Node.js WebSocket process |
| Payments (later) | Midtrans |
| Deployment | Docker |

## Repository layout

```
apps/
  web/          Next.js control-plane UI
  api/          HTTP API (placeholder)
  gateway/      Device WebSocket gateway (placeholder)
  worker/       Background jobs (placeholder)
packages/
  database/     Prisma schema, migrations, Neon client
  contracts/    Shared types and DTOs (placeholder)
  auth/         Registration and credentials verification
  security/     Argon2id password hashing
  storage/      Object storage client (placeholder)
  shared/       Shared TypeScript config and common constants
infrastructure/
  docker/       Dockerfiles and Compose
  monitoring/   Observability assets (placeholder)
  deployment/   Deploy manifests (placeholder)
```

Responsibilities stay separated: `web` renders the UI, `api` owns HTTP, `gateway` owns device sockets, `worker` owns queues.

## Prerequisites

- Node.js 22+
- pnpm 9.15.4 (`packageManager` in the root `package.json`)

## Local development

```bash
pnpm install
cp apps/web/.env.example apps/web/.env.local
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000).

```bash
pnpm db:generate
pnpm db:migrate
pnpm db:ping
pnpm test
pnpm typecheck
pnpm lint
```

Sign-in: [http://localhost:3000/login](http://localhost:3000/login).  
Dashboard (authenticated): [http://localhost:3000/dashboard](http://localhost:3000/dashboard).

## Environment variables

Templates:

- `.env.example` — workspace-wide names, including Neon `DATABASE_URL` / `DIRECT_URL` and Auth.js `AUTH_SECRET`, `AUTH_URL`, `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET`
- `apps/web/.env.example` — web app public URLs

Email verification is **not** sent. `User.emailVerified` exists for later mail delivery. Production should require verified email once a mailer is in place.

Login rate limiting is **not** implemented. Redis is not installed yet; do not treat in-process counters as production protection.

Google OAuth callback URL: `http://localhost:3000/api/auth/callback/google`.

Copy an example file to `.env.local`. Do not commit secrets.

## Docker

```bash
docker compose -f infrastructure/docker/docker-compose.yml build
docker compose -f infrastructure/docker/docker-compose.yml up
```

The web image uses Next.js `output: "standalone"`.
