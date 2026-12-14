#!/bin/sh
# Nightly encrypted database backups.
#   (no argument)        check every hour and keep one backup per day
#   now                  make a backup at once
#   restore FILE [DB]    load a backup into DB (default: the live database; stop the app first)
set -eu
set -o pipefail

DIR=/backups
KEEP_DAYS=14
PASS="${BACKUP_PASSPHRASE:-}"

usable_passphrase() {
  [ "$PASS" != "change-me" ] && [ "${#PASS}" -ge 12 ]
}

# The passphrase goes to gpg on a file descriptor, so it never shows in the process list.
crypt() {
  gpg --batch --quiet --yes --pinentry-mode loopback --passphrase-fd 3 "$@" 3<<EOF
$PASS
EOF
}

backup() {
  file="$DIR/clinicbill-$(date +%F_%H%M%S).dump.gpg"
  if pg_dump --format=custom | crypt --symmetric --cipher-algo AES256 --output "$file.part"; then
    mv "$file.part" "$file"
    echo "Backup written: $file"
    # Old files go only after a new one is safe.
    find "$DIR" -name 'clinicbill-*.dump.gpg' -mtime +"$((KEEP_DAYS - 1))" -delete
  else
    rm -f "$file.part"
    echo "BACKUP FAILED" >&2
    return 1
  fi
}

if ! usable_passphrase; then
  echo "BACKUPS ARE OFF: set BACKUP_PASSPHRASE in .env to 12 or more characters, then run: docker compose up -d" >&2
  [ $# -eq 0 ] || exit 1
  exec sleep 2147483647
fi

case "${1:-}" in
  now) backup ;;
  restore)
    [ -f "${2:-}" ] || { echo "Usage: restore FILE [DATABASE]" >&2; exit 1; }
    crypt --decrypt "$2" | pg_restore --clean --if-exists --no-owner --exit-on-error --dbname "${3:-$PGDATABASE}"
    echo "Restored $2 into ${3:-$PGDATABASE}"
    ;;
  "")
    # On a new install, let the app create its tables first.
    sleep 60
    while true; do
      ls "$DIR"/clinicbill-"$(date +%F)"_*.dump.gpg >/dev/null 2>&1 || backup || true
      sleep 3600
    done
    ;;
  *) echo "Unknown command: $1" >&2; exit 1 ;;
esac
