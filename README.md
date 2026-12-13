# Snap2Snap Cloud

Multi-tenant SaaS for remotely managing photobooth machines.

This repository is a **pnpm workspace monorepo**. Phase 1 currently delivers workspace setup and the Next.js web application. API, gateway, worker, auth, payments, licensing, and device communication are not implemented yet.

## Architecture

| Area | Technology |
| --- | --- |
| Frontend | Next.js 16.5, React, TypeScript, Tailwind CSS |
| UI (later) | shadcn/ui, Framer Motion |
| Database (later) | Neon PostgreSQL, Prisma |
| Auth (later) | Auth.js |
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
  database/     Prisma / data access (placeholder)
  contracts/    Shared types and DTOs (placeholder)
  auth/         Authentication helpers (placeholder)
  security/     Security utilities (placeholder)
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
pnpm typecheck
pnpm lint
```

## Environment variables

Templates:

- `.env.example` — workspace-wide names
- `apps/web/.env.example` — web app public URLs

Copy an example file to `.env.local`. Do not commit secrets.

## Docker

```bash
docker compose -f infrastructure/docker/docker-compose.yml build
docker compose -f infrastructure/docker/docker-compose.yml up
```

The web image uses Next.js `output: "standalone"`.
