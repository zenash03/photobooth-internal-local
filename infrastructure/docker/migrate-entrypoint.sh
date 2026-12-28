#!/bin/sh
set -e

if [ -z "${DATABASE_URL:-}" ]; then
  echo "migrate: DATABASE_URL is not set." >&2
  exit 1
fi

if [ -z "${DIRECT_URL:-}" ]; then
  case "$DATABASE_URL" in
    *-pooler.*)
      echo "migrate: DIRECT_URL not set; Prisma will derive a direct Neon URL from the pooled DATABASE_URL."
      ;;
    *)
      echo "migrate: DIRECT_URL not set; migrations will use DATABASE_URL as-is."
      ;;
  esac
fi

echo "migrate: applying Prisma migrations..."
pnpm db:migrate:deploy

echo "migrate: running db seed..."
pnpm db:seed

echo "migrate: finished successfully."