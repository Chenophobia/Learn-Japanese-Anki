#!/bin/sh
set -eu

: "${PORT:?PORT is required}"
HOST="${HOST:-127.0.0.1}"
DATA_DIR="${PREVIEW_DATA_DIR:-$HOME/.achentic/learn-japanese-anki/preview-data}"

case "$DATA_DIR" in
  "$HOME/Hosted"*|*/data|*/data/) echo "preview: refusing data dir $DATA_DIR" >&2; exit 1 ;;
esac

rm -rf "$DATA_DIR"
mkdir -p "$DATA_DIR"

if [ -n "${PREVIEW_SOURCE_DB:-}" ]; then
  sqlite3 "file:$PREVIEW_SOURCE_DB?immutable=1" ".backup '$DATA_DIR/app.db'"
  echo "preview: copied $PREVIEW_SOURCE_DB into $DATA_DIR"
else
  echo "preview: starting on a fresh database in $DATA_DIR"
fi

npm ci --no-audit --no-fund
npm run build

echo "preview: ${PREVIEW_TICKET:-?} on ${PREVIEW_BRANCH:-?} at http://$HOST:$PORT"
NODE_ENV=production HOST="$HOST" PORT="$PORT" DATA_DIR="$DATA_DIR" \
  exec node --experimental-strip-types src/server/main.ts
