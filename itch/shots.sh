#!/usr/bin/env bash
# Regenerates itch/screenshot-*.png and itch/cover.png from the running dev server (npm run dev on :5173).
# Pass `shots` or `art` to do only one half; BASE=http://host:port/ to point at another server.
set -euo pipefail
cd "$(dirname "$0")"
node shots.mjs "$@"
