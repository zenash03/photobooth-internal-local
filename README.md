# MemoriAbadi Cloud

Multi-tenant SaaS for remotely managing photobooth machines.

This repository is a **pnpm workspace monorepo**. The Next.js web app (`apps/web`) currently does everything: the website, the device API the photobox desktop app calls, and the Midtrans webhook. `api`, `gateway` and `worker` are still placeholders.

## What it does

- **Landing page and sign-in.** Public self-serve sign-up and org creation are disabled. Accounts and the primary MemoriAbadi organization are provisioned by staff (`pnpm org:bootstrap` / `pnpm org:provision`). A user can belong to several businesses as Owner, Admin, Operator or Viewer.
- **Licenses.** A business requests license keys; the MemoriAbadi team (platform admins) generates them: lifetime or until a date, can turn them on/off (the booth stops within a minute) and move them to another PC. Keys are shown once and stored only as hashes.
- **Dashboard** per business: revenue today/this month, prints today, photoboxes online, 30-day revenue chart, most used frames, recent alerts.
- **Live monitoring** wall: camera, printer, paper, connection of every photobox. Offline after 3 minutes without a heartbeat.
- **Frames**: businesses upload their own frame designs (a transparent PNG; the editor finds the photo holes and you adjust the boxes) tag them with categories such as "Christmas" or "Wedding" (to group and filter them here and in the booth) and choose which photoboxes show them; Snap2Snap staff publish frames for every business or chosen ones. Booths download them automatically while their license is active.
- **Frame designer** (Frames → "Design a frame"): make a frame on the website instead of uploading a PNG, like a simple Canva. Choose the print type (strip, two strips, postcard) and the collage (how many photos and where), start from one of 30+ templates grouped by occasion (wedding, birthday, Christmas, Lebaran, Chinese New Year, New Year, Halloween, 17 Agustus, baby, school & reunion, graduation, party, company event…; some are made only for the 4×6 postcard), which fit any collage, change its words and colours in "Make it yours", or save your own design as a template (staff templates are offered to every business); then add text, icons, shapes and your own pictures (PNG without background, JPG, WebP), set the background colour or picture, and adjust pictures (brightness, contrast, saturation, blur, black & white). It has undo/redo, a layers panel, drafts saved in the cloud (autosave), "Download PNG" at print size, and "Use as frame", which opens the normal frame form with the design already filled in. Fonts are OFL (in `apps/web/public/designer-fonts`), icons are Lucide (ISC).
- **Booth look** (Owners and Admins): give the photobox screens your own look. A short first-time setup (pick one of 16 ready looks, add your logo and main colours, write your words) and an editor with a live preview of the booth screens (start, choose frame, countdown, thank you): colours (with a readability check and "Fix contrast"), headline and text fonts (13 free OFL fonts in `apps/web/public/booth-fonts`), corners, logo, start picture and the guest-facing words. One look is the business default; a photobox can get another look (e.g. a wedding booth). Booths download the look with their frames and switch to it between guests; it also works offline.
- **Frame schedule**: a frame can have a first and a last day (WIB, both days included). Outside those days booths don't show it; booths pick the change up within about 5 minutes.
- **Events** (Owners and Admins, menu "Events"): for a wedding, party or company event, choose a start and end time (WIB), the photoboxes (all or some), the event's frames in order and, if you like, a booth look. While it runs, those photoboxes show only the event's frames and its look; afterwards they go back to normal on their own. Frames used in an event are "event only" for that business (they don't show outside events) until they are taken out of the event or the event is deleted. If two events overlap on a photobox, the one that started last wins. The desktop app needs no change: the website decides which frames and look each booth gets.
- **Photobox pages** (click any photobox): Overview, Monitoring (24h availability, paper chart, health history), Revenue, Prints & frames (sheets per day, most used frames, failed prints) and Logs.
- **Notifications** in the website for offline booths, camera/printer/paper/disk problems, failed captures and prints, and app errors.
- **Revenue** from Midtrans QRIS payments, per photobox and per day, with CSV export. Each business uses its own Midtrans account (key entered in Settings) or the central MemoriAbadi account.
- **New partners.** People ask for an account with the form on the home page (`/#partner`). The team sees them under `/admin/leads` and gets an email (needs `RESEND_API_KEY` and `MAIL_FROM`; sent to `PARTNER_LEADS_EMAIL`, or every platform admin). Approving creates the business, the owner's invitation link and, if wanted, a trial license for one booth, with a ready WhatsApp message. The link and key are shown once. Public registration stays off.
- **Platform admin** (`/admin`): every business, open license requests, platform-wide revenue.

How the desktop app talks to the website: [`docs/device-api.md`](docs/device-api.md).

## Architecture

| Area | Technology |
| --- | --- |
| Frontend | Next.js 16.5, React, TypeScript, Tailwind CSS |
| UI (later) | shadcn/ui, Framer Motion |
| Database | Neon PostgreSQL, Prisma 7 |
| Auth | Auth.js (JWT sessions, Prisma adapter, Argon2id) |
| Storage | S3-compatible (`packages/storage`; MinIO local, R2/S3 production) |
| Cache / queues (later) | Redis, BullMQ |
| Device gateway (later) | Dedicated Node.js WebSocket process |
| Payments | Midtrans Core API (QRIS) |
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
  contracts/    Device API request/response schemas (zod), shared with the desktop app
  auth/         Registration and credentials verification
  security/     Argon2id passwords, license keys, signed leases, secret encryption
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
pnpm install                        # also generates the Prisma client
cp .env.example .env.local          # then fill DATABASE_URL and AUTH_SECRET
pnpm --filter @memori-abadi/web keygen # prints LICENSE_SIGNING_PRIVATE_KEY and SECRETS_KEY for .env.local
pnpm db:migrate
pnpm db:seed                        # first platform admin (SEED_ADMIN_*); demo needs SEED_DEMO=true and ALLOW_DEMO_SEED=true
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000).

If you see `Can't resolve './generated/prisma/client'`, run `pnpm db:generate` (the generated client is not in git). Run it again after pulling schema changes; Prisma 7's `migrate` no longer does it for you.

`DATABASE_URL` can be Neon or any other Postgres URL. Docker and `next start` use the `pg` driver over Neon’s **pooled** URL; optional `DATABASE_DRIVER=neon` forces Neon's WebSocket driver (for serverless hosts).

### Demo accounts

With `SEED_DEMO=true`, `pnpm db:seed` creates made-up businesses, photoboxes and 30 days of payments, prints (with frames), failures and health data. All demo accounts use `SEED_DEMO_PASSWORD` (default `demo-password-123`):

| Email | What you see |
|---|---|
| `staff@demo.test` | Platform admin: all businesses, license requests, issue keys, turn licenses on/off |
| `owner@demo.test` | Owner of "Demo Foto Studio" (3 photoboxes, own Midtrans account, 1 open license request) |
| `crew@demo.test` | Operator at "Demo Foto Studio" (no Settings) |
| `owner2@demo.test` | Owner of "Demo Event Booth" (2 photoboxes, central Midtrans account) |
| `newowner@demo.test` | Signed up, no business yet (onboarding) |

The demo photoboxes don't send real heartbeats, so they turn offline after 3 minutes. Run `pnpm demo:live` next to `pnpm dev` to keep them online (one stays offline on purpose). Never enable `SEED_DEMO` on a production database.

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
- `infrastructure/docker/.env.example` — everything the Docker stack needs

License and payment settings (`LICENSE_SIGNING_PRIVATE_KEY`, `SECRETS_KEY`, `MIDTRANS_*`, `PUBLIC_BASE_URL`, `INTERNAL_SCHEDULER`, `CRON_SECRET`) are described in `.env.example`. Back up `LICENSE_SIGNING_PRIVATE_KEY` and `SECRETS_KEY`: changing the first invalidates booths' offline leases, losing the second means businesses must re-enter their Midtrans keys.

Email verification is **not** sent. `User.emailVerified` exists for later mail delivery. Production should require verified email once a mailer is in place.

Rate limiting (login, device activate, payments; softer limits on heartbeat/logs/Midtrans webhook) uses Redis via `REDIS_URL`. In production, required buckets fail closed if Redis is unavailable. Local/dev may use `RATE_LIMIT_MODE=memory` (not production-safe). Set `RATE_LIMIT_MODE=off` only for emergencies.

Google OAuth callback URL: `http://localhost:3000/api/auth/callback/google`.

Copy an example file to `.env.local`. Do not commit secrets.

## Docker

Runs Postgres, Redis (rate limiting), a one-shot migrate + seed step, and the website. From the repo root:

For local `pnpm dev` only (Neon DB already set, need Redis for `REDIS_URL=redis://localhost:6379`):

```bash
docker compose -f infrastructure/docker/docker-compose.redis.yml up -d
```

Optional private object storage (guest photos; `packages/storage`). Not required until photo delivery is enabled:

```bash
docker compose -f infrastructure/docker/docker-compose.minio.yml up -d
```

Then set `MINIO_*` (or `STORAGE_*`) as in `.env.example`. Create/use a **private** bucket (`memori-abadi` by default). Console: http://localhost:9001.

```bash
cp infrastructure/docker/.env.example infrastructure/docker/.env
```

```bash
node infrastructure/docker/gen-secrets.mjs
```

Without Node installed, generate the secrets with Docker instead:

```bash
docker run --rm -v "$PWD/infrastructure/docker:/w" node:22-alpine node /w/gen-secrets.mjs /w/.env
```

```bash
docker compose -f infrastructure/docker/docker-compose.yml up -d --build
```

Open [http://localhost:3000](http://localhost:3000). Change the passwords in `infrastructure/docker/.env` first (database password: letters and digits only) and set `SEED_DEMO=false` for real use. `gen-secrets.mjs` never overwrites existing secrets; back up that `.env`.

- The website only starts after migrations succeeded; after pulling new code, the same `up -d --build` migrates first.
- Data survives `down`; `down -v` deletes it.
- For a real server, put HTTPS in front and set `AUTH_URL` and `PUBLIC_BASE_URL` to the https address.

The web image uses Next.js `output: "standalone"`.

### Dokploy

Use a **Docker Compose** service (not Nixpacks/Heroku). Point Compose Path at the repo-root file:

```text
docker-compose.dokploy.yml
```

That file keeps `build.context: .` so Dokploy’s `--project-directory` does not break nested paths. Database is **Neon** (`DATABASE_URL` pooled, `DIRECT_URL` direct — see root `.env.example`). In Dokploy: Domain → service `web`, port `3000`; paste env there (auth/secrets/seeds; not `POSTGRES_PASSWORD`). Production: `SEED_DEMO=false`, `ALLOW_DEMO_SEED=false`, `AUTH_URL` / `PUBLIC_BASE_URL` = your https URL. Redis is in the compose; rate limiting needs it.
