#!/bin/sh
# Regenerate lib/api-types.ts from the API code.
set -e
cd "$(dirname "$0")/.."
out=$(mktemp)
(cd ../api && uv run python -m app.export_openapi) > "$out"
npx openapi-typescript "$out" -o lib/api-types.ts
rm "$out"
