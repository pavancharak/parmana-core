#!/usr/bin/env bash
#
# Local test database without Docker (.env.test.example, option A).
#
# Makes the same database that `docker compose up -d postgres` makes, on the
# host, using a PostgreSQL 16 install on this machine. It is idempotent: each
# step is skipped when it is already done, so it is safe to run again.
#
#   1. initdb into PARMANA_PG_DATA, once, with the superuser role `parmana`.
#   2. start the server on PARMANA_NATIVE_PORT, when nothing listens there.
#   3. create the database `parmana`, when it is missing.
#   4. apply the migrations with docker/local/migrate.sh (each once).
#
# Defaults match .env.test.example: port 55432, user parmana, password
# parmana-local. The password is for a local test database only. Change it
# with PARMANA_NATIVE_PASSWORD, and then change .env.test to match.
#
# Needs the PostgreSQL 16 server tools (initdb, pg_ctl, psql). They are found on
# PATH, or under /usr/lib/postgresql/16/bin on Debian and Ubuntu.
#
# PostgreSQL refuses to run as root. When this script runs as root, the server
# runs as PARMANA_PG_OS_USER (default: postgres) through runuser.
#
# Exit 0 when the database is ready, 1 when not.

set -euo pipefail

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

PORT="${PARMANA_NATIVE_PORT:-55432}"
PASSWORD="${PARMANA_NATIVE_PASSWORD:-parmana-local}"
if [ "$(id -u)" -eq 0 ]; then
  DEFAULT_DATA=/var/lib/parmana-pg
else
  DEFAULT_DATA="$HOME/.local/share/parmana-pg"
fi
DATA="${PARMANA_PG_DATA:-$DEFAULT_DATA}"
SOCKET_DIR="${PARMANA_PG_SOCKET_DIR:-/tmp/parmana-pg-$PORT}"
LOG="$DATA/server.log"

# The OS user that owns the server process. Empty when not root.
OS_USER=""
if [ "$(id -u)" -eq 0 ]; then
  OS_USER="${PARMANA_PG_OS_USER:-postgres}"
  if ! id "$OS_USER" >/dev/null 2>&1; then
    echo "local-postgres: user $OS_USER does not exist. Set PARMANA_PG_OS_USER to an unprivileged user." >&2
    exit 1
  fi
fi

# Runs a server-side command as the server's OS user (or as this user).
as_server() {
  if [ -n "$OS_USER" ]; then
    runuser -u "$OS_USER" -- "$@"
  else
    "$@"
  fi
}

find_bin() {
  local name="$1"
  if command -v "$name" >/dev/null 2>&1; then
    command -v "$name"
    return 0
  fi
  local candidate
  for candidate in /usr/lib/postgresql/16/bin/"$name" /usr/lib/postgresql/*/bin/"$name"; do
    if [ -x "$candidate" ]; then
      echo "$candidate"
      return 0
    fi
  done
  echo "local-postgres: $name not found. Install PostgreSQL 16 server tools." >&2
  return 1
}

INITDB="$(find_bin initdb)"
PG_CTL="$(find_bin pg_ctl)"
PSQL="$(find_bin psql)"

listening() {
  (echo > "/dev/tcp/127.0.0.1/$PORT") >/dev/null 2>&1
}

# 1. Create the cluster once.
if [ ! -f "$DATA/PG_VERSION" ]; then
  echo "local-postgres: creating cluster in $DATA"
  pwfile="$(mktemp)"
  trap 'rm -f "$pwfile"' EXIT
  printf '%s' "$PASSWORD" > "$pwfile"
  mkdir -p "$(dirname "$DATA")"
  if [ -n "$OS_USER" ]; then
    chown "$OS_USER" "$pwfile" "$(dirname "$DATA")"
  fi
  as_server "$INITDB" -D "$DATA" -U parmana --pwfile="$pwfile" \
    --auth-local=trust --auth-host=scram-sha-256 >/dev/null
  rm -f "$pwfile"
  trap - EXIT
fi

# 2. Start the server when nothing listens on the port.
if listening; then
  echo "local-postgres: something already listens on 127.0.0.1:$PORT"
else
  echo "local-postgres: starting server on 127.0.0.1:$PORT"
  mkdir -p "$SOCKET_DIR"
  if [ -n "$OS_USER" ]; then
    chown "$OS_USER" "$SOCKET_DIR"
  fi
  as_server "$PG_CTL" -D "$DATA" -l "$LOG" -w -t 60 \
    -o "-p $PORT -k $SOCKET_DIR -h 127.0.0.1" start >/dev/null
fi

export PGHOST=127.0.0.1
export PGPORT="$PORT"
export PGUSER=parmana
export PGPASSWORD="$PASSWORD"

# 3. Create the database once.
if [ "$("$PSQL" -d postgres -tAc "SELECT 1 FROM pg_database WHERE datname = 'parmana'")" != "1" ]; then
  echo "local-postgres: creating database parmana"
  "$PSQL" -d postgres -v ON_ERROR_STOP=1 -q -c "CREATE DATABASE parmana OWNER parmana"
fi

# 4. Apply the migrations. migrate.sh records each one and skips those done.
echo "local-postgres: applying migrations"
PGDATABASE=parmana \
  MIGRATIONS_DIR="$root/supabase/migrations" \
  ROLES_FILE="$root/docker/local/postgres-roles.sql" \
  bash "$root/docker/local/migrate.sh" >/dev/null

echo "local-postgres: ready at 127.0.0.1:$PORT"
