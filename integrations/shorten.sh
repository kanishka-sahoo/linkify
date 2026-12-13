#!/bin/bash
# @raycast.schemaVersion 1
# @raycast.title Shorten with Linkify
# @raycast.mode compact
# @raycast.packageName Linkify
# @raycast.argument1 { "type": "text", "placeholder": "URL" }
set -euo pipefail
: "${LINKIFY_INSTANCE:?Set your HTTPS origin}" "${LINKIFY_TOKEN:?Set a scoped links:write credential}"
[[ "$LINKIFY_INSTANCE" =~ ^https://[a-zA-Z0-9.-]+(:[0-9]+)?$ ]]
payload=$(jq -nc --arg url "$1" '{url:$url}')
code=$(printf 'Authorization: Bearer %s\n' "$LINKIFY_TOKEN" | curl -fsS -H @- -H 'content-type: application/json' --data "$payload" "$LINKIFY_INSTANCE/api/v1/links" | jq -er .code)
printf '%s/%s' "$LINKIFY_INSTANCE" "$code" | tee >(pbcopy)
