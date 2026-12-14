# Snap2Snap Cloud

B2B control plane for Snap2Snap photobooths: license keys for the desktop app ([`zenash03/photobooth-ps`](https://github.com/zenash03/photobooth-ps)), booth health, logs/notifications and Midtrans payments.

This repository is a **pnpm workspace monorepo**. Everything currently runs in the Next.js app (`apps/web`): pages for the dashboard and route handlers for the device API.

## Status

| Phase | Scope | State |
| --- | --- | --- |
| 1 | Login (admin / owner), owners, license keys (generate, lifetime or expiry date, on/off, reset PC binding), device activation + heartbeat, booth list | **Done** |
| 2 | Booth health history (24 h availability, prints left), offline detection, in-app notifications for offline/online and camera, printer, paper and disk problems | **Done** |
| 3 | Logs and events from the desktop app (14 days), notifications for failed capture/print, errors and crashes (repeats folded), today's sessions/photos/prints with failure rates | **Done** |
| 4 | Midtrans QRIS payments (owner's own account or central account), payment reports | Next |

Users: **Admin** (our team, sees everything) and **Owner** (a B2B customer, sees only their own booths and licenses).
Desktop app integration: [docs/device-api.md](docs/device-api.md).

## Architecture

| Area | Technology |
| --- | --- |
| Frontend | Next.js 16.5, React, TypeScript, Tailwind CSS |
| UI (later) | shadcn/ui, Framer Motion |
| Database | PostgreSQL (Neon in production), Prisma 7 |
| Auth | Email + password, database sessions (httpOnly cookie) |
| Licensing | Random keys (only SHA-256 stored), Ed25519-signed offline leases |
| Storage (later) | MinIO |
| Cache / queues (later) | Redis, BullMQ |
| Device gateway (later) | Dedicated Node.js WebSocket process |
| Payments (phase 4) | Midtrans |
| Deployment | Docker |

## Repository layout

```
apps/
  web/          Next.js dashboard + device API (app/api/device/v1)
  api/          HTTP API (placeholder)
  gateway/      Device WebSocket gateway (placeholder)
  worker/       Background jobs (placeholder)
packages/
  database/     Prisma schema, migrations, seed, client
  contracts/    Device API request/response types and validation (zod)
  auth/         Authentication helpers (placeholder)
  security/     License keys, password hashing, lease signing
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

You need a PostgreSQL database (local or a Neon dev branch).

```bash
pnpm install
```

```bash
cp packages/database/.env.example packages/database/.env
cp apps/web/.env.example apps/web/.env.local
```

Set `DATABASE_URL` in both files, and set the first admin's email/password in `packages/database/.env`.
Generate the license signing key and paste the printed `LICENSE_SIGNING_PRIVATE_KEY=...` line into `apps/web/.env.local`:

```bash
pnpm --filter @snap2snap/web license:keygen
```

Create the tables and the first admin:

```bash
pnpm db:migrate
```

```bash
pnpm db:seed
```

```bash
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000) and sign in with the seeded admin.

Keep the signing private key secret and stable: changing it invalidates every lease the booths hold (they recover on their next heartbeat).

```bash
pnpm typecheck
pnpm lint
pnpm --filter @snap2snap/web test
```

## Monitoring

- A booth counts as **offline** after 3 minutes without a heartbeat. A sweep runs every 60 s inside the Next.js server (`apps/web/instrumentation.ts`); it is idempotent, so several instances are fine. On serverless hosting set `INTERNAL_SCHEDULER=off` and call `POST /api/cron/sweep` every minute with `Authorization: Bearer $CRON_SECRET` (`?prune=1` once an hour).
- Health history is stored every 5 minutes per booth (and whenever camera/printer state changes) and kept 30 days; device logs 14 days; notifications 90 days.
- Notification rules live in `apps/web/lib/server/monitoring/rules.ts` (health: paper low at 20 prints, disk low under 5 GB) and `log-rules.ts` (failed capture/print, errors; repeats within 10 minutes are folded).

## Environment variables

Templates:

- `.env.example` — workspace-wide names
- `apps/web/.env.example` — web app: public URLs, `DATABASE_URL`, `LICENSE_SIGNING_PRIVATE_KEY`
- `packages/database/.env.example` — Prisma CLI: `DATABASE_URL`, seed admin

Copy an example file to `.env.local`. Do not commit secrets.

## Docker

```bash
docker compose -f infrastructure/docker/docker-compose.yml build
docker compose -f infrastructure/docker/docker-compose.yml up
```

The web image uses Next.js `output: "standalone"`. Pass `DATABASE_URL` and `LICENSE_SIGNING_PRIVATE_KEY` at runtime and run `pnpm db:deploy` against the database before starting a new version.
