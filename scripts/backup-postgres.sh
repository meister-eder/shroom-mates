#!/usr/bin/env bash
# Backs up both databases and the uploads volume. Runs via cron on the server:
#   0 3 * * * /opt/shroom-mates/scripts/backup-postgres.sh >> /var/log/shroom-backup.log 2>&1
#
# Keeps 7 days. Old backups are only removed after every new one was verified,
# so a failing backup never eats the good ones. Exit code != 0 on any failure.
# The files contain customer data: readable by the owner only. They live on the
# same disk as the database, so copy them off the server as well (DEPLOYMENT.md).

set -euo pipefail
umask 077

# Outside /opt/shroom-mates: the deploy syncs that folder with rsync --delete.
BACKUP_DIR="${BACKUP_DIR:-/var/backups/shroom-mates}"
CONTAINER_NAME="${CONTAINER_NAME:-shroom-mates-postgres-1}"
MEDUSA_CONTAINER="${MEDUSA_CONTAINER:-shroom-mates-medusa-1}"
POSTGRES_USER="${POSTGRES_USER:-medusa}"
POSTGRES_DB="${POSTGRES_DB:-shroom-mates}"
# Analytics database (Umami) lives on the same postgres service
UMAMI_DB="${UMAMI_DB:-umami}"
RETENTION_DAYS=7

TIMESTAMP=$(date +%Y%m%d_%H%M%S)
mkdir -p "$BACKUP_DIR"
trap 'rm -f "$BACKUP_DIR"/*.partial' EXIT

log() { echo "[$(date)] $*"; }

# save <file> <command...>: gzip the output, verify it, then move it into place
save() {
	local target="$BACKUP_DIR/$1"
	shift
	"$@" | gzip >"$target.partial"
	gzip -t "$target.partial"
	mv "$target.partial" "$target"
	log "Backup written to $target ($(du -h "$target" | cut -f1))"
}

dump() { docker exec "$CONTAINER_NAME" pg_dump -U "$POSTGRES_USER" -d "$1" --clean --if-exists; }

save "pg_dump_${POSTGRES_DB}_${TIMESTAMP}.sql.gz" dump "$POSTGRES_DB"

umami_exists=$(docker exec "$CONTAINER_NAME" psql -U "$POSTGRES_USER" -d postgres -tAc \
	"SELECT 1 FROM pg_database WHERE datname='${UMAMI_DB}'")
if [ "$umami_exists" = "1" ]; then
	save "pg_dump_${UMAMI_DB}_${TIMESTAMP}.sql.gz" dump "$UMAMI_DB"
else
	log "Database ${UMAMI_DB} not found, skipping."
fi

# Product images uploaded in the admin
save "uploads_${TIMESTAMP}.tar.gz" docker exec "$MEDUSA_CONTAINER" tar -cf - -C /app/static .

find "$BACKUP_DIR" \( -name "pg_dump_*.sql.gz" -o -name "uploads_*.tar.gz" \) \
	-mtime +"$RETENTION_DAYS" -delete
log "Done. Backups older than ${RETENTION_DAYS} days removed."
