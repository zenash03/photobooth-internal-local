# Snap2Snap Cloud

B2B control plane for Snap2Snap photobooths: license keys for the desktop app ([`zenash03/photobooth-ps`](https://github.com/zenash03/photobooth-ps)), booth health, logs/notifications and Midtrans payments.

This repository is a **pnpm workspace monorepo**. Everything currently runs in the Next.js app (`apps/web`): pages for the dashboard and route handlers for the device API.

## Status

| Phase | Scope | State |
| --- | --- | --- |
| 1 | Login (admin / owner), owners, license keys (generate, lifetime or expiry date, on/off, reset PC binding), device activation + heartbeat, booth list | **Done** |
| 2 | Booth health history (24 h availability, prints left), offline detection, in-app notifications for offline/online and camera, printer, paper and disk problems | **Done** |
| 3 | Logs and events from the desktop app (14 days), notifications for failed capture/print, errors and crashes (repeats folded), today's sessions/photos/prints with failure rates | **Done** |
| 4 | Midtrans QRIS payments (owner's own account or central account), payment reports | Done |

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
Generate the server secrets and paste the printed `LICENSE_SIGNING_PRIVATE_KEY=...` and `SECRETS_KEY=...` lines into `apps/web/.env.local`:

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

## Payments

- Guests pay by QRIS. The booth asks this server for a QR code (`docs/device-api.md`, Payments); the server charges Midtrans (Core API, `/v2/charge`) with the owner's own server key or with our central key, depending on the owner's setting. The admin picks the mode on the owner page; owners enter their own key under **Settings**.
- Owners' server keys are stored encrypted (AES-256-GCM) with `SECRETS_KEY` and checked against Midtrans before saving.
- Midtrans notifications arrive at `POST /api/midtrans/notification`; each charge adds that URL with `X-Append-Notification` (from `PUBLIC_BASE_URL`), so owners don't configure it. The server never trusts the notification body: it asks Midtrans for the order's status with the right key and updates from that answer.
- **Payments** page: totals, paid revenue per day, per-owner summary with the amount to settle for central-account payments (before Midtrans fees), and a CSV export.
- Not tested against real Midtrans yet (no sandbox keys); tested against a local fake of the same endpoints. `MIDTRANS_API_BASE_URL` points the client elsewhere for such tests: never set it in production.

## Environment variables

Templates:

- `.env.example` — workspace-wide names
- `apps/web/.env.example` — web app: public URLs, `DATABASE_URL`, `LICENSE_SIGNING_PRIVATE_KEY`, `SECRETS_KEY`, Midtrans settings
- `packages/database/.env.example` — Prisma CLI: `DATABASE_URL`, seed admin

Copy an example file to `.env.local`. Do not commit secrets.

## Demo accounts

Set `SEED_DEMO=true` (in `packages/database/.env`, or `infrastructure/docker/.env` for Docker) and run the seed to get dummy data:

| Account | Role | Password |
| --- | --- | --- |
| `SEED_ADMIN_EMAIL` (e.g. `admin@example.com`) | Admin | `SEED_ADMIN_PASSWORD` |
| `admin2@demo.test` | Admin | `SEED_DEMO_PASSWORD` (default `demo-password-123`) |
| `owner@demo.test` | Owner of "Demo Foto Studio" (own Midtrans account) | `SEED_DEMO_PASSWORD` |
| `owner2@demo.test` | Owner of "Demo Event Booth" (central Midtrans account) | `SEED_DEMO_PASSWORD` |

Each owner gets two licenses (one lifetime, one expiring in 30 days). Their keys are printed once, when they are created
(`docker compose ... logs migrate`); the database keeps only hashes. The seed is safe to run again: existing rows are kept.
Do not enable `SEED_DEMO` on a real deployment.

## Docker

Runs Postgres, a one-shot `migrate` step (migrations + seed) and the web app. Needs Docker with Compose v2.

1. Create the settings file and fill in the passwords:

```bash
cp infrastructure/docker/.env.example infrastructure/docker/.env
```

2. Generate the two secrets into that file (only fills empty values, never overwrites):

```bash
node infrastructure/docker/gen-secrets.mjs
```

Without Node installed:

```bash
docker run --rm -v "$PWD/infrastructure/docker:/w" node:22-alpine node /w/gen-secrets.mjs /w/.env
```

3. Build and start:

```bash
docker compose -f infrastructure/docker/docker-compose.yml up -d --build
```

4. Open [http://localhost:3000](http://localhost:3000). With `SEED_DEMO=true`, the demo license keys are in:

```bash
docker compose -f infrastructure/docker/docker-compose.yml logs migrate
```

Useful commands:

```bash
docker compose -f infrastructure/docker/docker-compose.yml ps
```

```bash
docker compose -f infrastructure/docker/docker-compose.yml logs -f web
```

```bash
docker compose -f infrastructure/docker/docker-compose.yml down
```

`down` keeps the database (volume `snap2snap_db-data`); `down -v` deletes it. After pulling new code, run `up -d --build` again: the
`migrate` step applies new migrations before the web app starts.

Notes:

- Back up `infrastructure/docker/.env`. Losing `LICENSE_SIGNING_PRIVATE_KEY` makes booths re-verify (they recover on the next heartbeat); losing `SECRETS_KEY` means owners must re-enter their Midtrans keys.
- `COOKIE_SECURE=false` lets you sign in over plain `http://` (localhost or another PC on the LAN). On a real server put HTTPS in front (Caddy, Nginx, Cloudflare Tunnel), set `COOKIE_SECURE=true`, and set `PUBLIC_BASE_URL` to the https address so Midtrans can reach `/api/midtrans/notification`.
- The database port is not published. To open it with a local client, uncomment `ports` under `db` in `docker-compose.yml`.
- `GET /api/health` reports whether the app can reach the database; the web container's health check uses it.
- Images can also be built on their own: `docker build -f infrastructure/docker/Dockerfile.web .` (web) and `--target migrator` (migrations).
