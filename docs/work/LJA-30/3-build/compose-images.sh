#!/bin/sh
# Run from the repository root. Prints, for every Compose command on the pages, what
# `config --images` resolves to in a scratch copy of the deploy setup.
repo=$(pwd)
scratch="${TMPDIR:?}/lja30-deploy/learn-japanese"
rm -rf "$scratch"
mkdir -p "$scratch/data"
cp -R deploy docker-compose.yml Dockerfile "$scratch/"
cp .env.example "$scratch/.env"

for page in README.md CHANGELOG.md docs/*.md docs/how-to/*.md docs/reference/*.md docs/explanation/*.md; do
  awk '/\\$/ { sub(/\\$/, ""); line = line $0; next } { print NR ":" line $0; line = "" }' "$page" |
    grep 'docker compose' |
    while IFS= read -r numbered; do
      number=${numbered%%:*}
      command=$(printf '%s\n' "${numbered#*:}" | grep -o 'docker compose[^`]*' | head -1 | tr -s ' ')
      file=$(printf '%s\n' "$command" | awk '$3 == "-f" { print $4 }')
      image=$(cd "$scratch" && docker compose ${file:+-f "$file"} config --images 2>&1 </dev/null |
        sed 's#ghcr.io/[^/]*/#ghcr.io/<account>/#')
      printf '%s:%s\n  %s\n  -> %s\n' "$page" "$number" "$command" "$image"
    done
done
rm -rf "${TMPDIR:?}/lja30-deploy"
cd "$repo" || exit
