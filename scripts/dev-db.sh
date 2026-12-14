#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
DATA="$ROOT/.data/pg"
LOG="$ROOT/.data/pg.log"
PORT=54329

mkdir -p "$ROOT/.data"

if [ ! -d "$DATA" ]; then
  initdb -D "$DATA" --auth=trust --username=omino --no-instructions >/dev/null
fi

if ! pg_ctl -D "$DATA" status >/dev/null 2>&1; then
  pg_ctl -D "$DATA" -o "-p $PORT -k $ROOT/.data" -l "$LOG" start >/dev/null
fi

for i in $(seq 1 30); do
  if pg_isready -h 127.0.0.1 -p "$PORT" >/dev/null 2>&1; then
    break
  fi
  sleep 0.3
done

createdb -h 127.0.0.1 -p "$PORT" -U omino omino >/dev/null 2>&1 || true
echo "Postgres ready on 127.0.0.1:$PORT"
