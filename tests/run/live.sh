#!/bin/bash
# tests/run/live.sh name [WIDTHxHEIGHT]: one check on the live site, after a push. One at a time, half a minute apart: every check
# loads the whole app, and many at once look like an attack to Vercel, which then puts a checkpoint in front of every visitor.
set -u; H=$(cd "$(dirname "$0")" && pwd); T=${TMPDIR:-/tmp}/mw-tests; L=$T/live-last; mkdir -p "$T"
mkdir "$T/live-lock" 2>/dev/null || { echo "another live check is running"; exit 1; }; trap 'rmdir "$T/live-lock"' EXIT
n=$(( $(date +%s) - $(cat "$L" 2>/dev/null || echo 0) )); [ $n -ge 30 ] || sleep $((30 - n)); date +%s > "$L"
if curl -sI https://movie-writer.vercel.app/privacy | grep -qi '^x-vercel-mitigated'; then echo "Vercel is asking visitors to wait: stop, and try again in 15 minutes"; exit 1; fi
z=${2:-1440x900}; "$T/view" https://movie-writer.vercel.app/ "$H/$1.js" "$T/live-$1.png" ${z/x/ } > "$T/live-$1.txt" 2>&1; date +%s > "$L"
grep -v '^ok' "$T/live-$1.txt" | cut -c1-300; echo "$1: $(grep -c '^ok' "$T/live-$1.txt") ok"; ! grep -qE '^FAIL|^ERR|TIMEOUT' "$T/live-$1.txt" && grep -q '^ok' "$T/live-$1.txt"
