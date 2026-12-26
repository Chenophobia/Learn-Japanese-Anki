#!/bin/sh
# Put a released version live: pin its image and restart the container on it.
#   usage: put-live.sh <version> <commit>
# A release passes both. CI is often still building the image of a new version
# when this starts, so it waits up to 12 minutes for the image and then says why.
# The pinned tag lives in deploy/.env, which Compose reads for deploy/compose.yml,
# so every other command in the runbook keeps running the released version.
set -eu
version="${1:?usage: put-live.sh <version> <commit>}"
commit="${2:?usage: put-live.sh <version> <commit>}"
PATH="/usr/local/bin:/opt/homebrew/bin:$PATH"
cd "$(dirname "$0")"

image=ghcr.io/chenophobia/learn-japanese-anki
tag="sha-$(printf '%.7s' "$commit")"

docker version >/dev/null
before=$(docker inspect --format '{{.Config.Image}}' learn-japanese 2>/dev/null || echo none)

tries=0
until problem=$(docker pull -q "$image:$tag" 2>&1 >/dev/null); do
  tries=$((tries + 1))
  if [ "$tries" -ge 36 ]; then
    echo "no image $image:$tag after $tries tries: $problem" >&2
    exit 1
  fi
  sleep "${PULL_POLL_SECONDS:-20}"
done

echo "IMAGE_TAG=$tag" > .env
docker compose -f compose.yml up -d

# The registry keeps what a rollback needs. Here only the running image and the
# one it replaced stay, because the disk is small.
docker image ls --format '{{.Repository}}:{{.Tag}}' "$image" | while read -r one; do
  case "$one" in
    "$image:$tag" | "$before") ;;
    *) docker image rm "$one" >/dev/null 2>&1 || true ;;
  esac
done
docker image prune -f >/dev/null

echo "$version runs from $image:$tag"
