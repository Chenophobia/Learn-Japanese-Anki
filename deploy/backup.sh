#!/bin/sh
# Copy the database before a release, with the app stopped for a few seconds.
#   usage: backup.sh <version>
# A release runs it first and stops when it fails. sqlite3 makes the copy, because
# it also copes with a write that the stop cut off. Copies go to backups/, next to
# data/, and the newest five stay.
set -eu
version="${1:?usage: backup.sh <version>}"
PATH="/usr/local/bin:/opt/homebrew/bin:$PATH"
cd "$(dirname "$0")/.."

umask 077
mkdir -p backups
trap 'docker compose -f deploy/compose.yml start app' EXIT
docker compose -f deploy/compose.yml stop app
copy="backups/app-$(date +%Y%m%d-%H%M%S)-before-$version.db"
sqlite3 -bail "file:data/app.db?mode=rw" ".backup '$copy'" || { rm -f "$copy"; exit 1; }

ls -t backups/app-*.db | tail -n +6 | while read -r old; do
  rm -f "$old"
done
