#!/bin/sh
set -e
if [ -z "$AUTH_SECRET" ] || [ "$AUTH_SECRET" = "change-me" ]; then
  echo "Set AUTH_SECRET in .env to a long random value (see .env.example)." >&2
  exit 1
fi
npx prisma migrate deploy
exec npx next start -p 3003
