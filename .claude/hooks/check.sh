#!/bin/bash
# Stop hook: when source files have changed since the last passing run, typecheck and lint.
# Exit 2 sends the output back to Claude and keeps the turn open; exit 0 lets it end.
INPUT=$(cat)

# Never loop: if this hook has already sent Claude back once this turn, let it stop.
if echo "$INPUT" | grep -Eq '"stop_hook_active"[[:space:]]*:[[:space:]]*true'; then
  exit 0
fi

cd "${CLAUDE_PROJECT_DIR:-.}" || exit 0

# Nothing to check when apps/ and packages/ match the last commit.
if [ -z "$(git status --porcelain -- apps packages 2>/dev/null)" ]; then
  exit 0
fi

# Fingerprint tracked changes plus the contents of new files, so an unchanged tree is not rechecked.
STATE=$( { git diff HEAD -- apps packages
           git ls-files -o --exclude-standard -z -- apps packages | xargs -0 cat 2>/dev/null
         } | git hash-object --stdin )
CACHE="node_modules/.cache/stridecheck-last-check"
if [ -f "$CACHE" ] && [ "$(cat "$CACHE")" = "$STATE" ]; then
  exit 0
fi

if OUTPUT=$( { pnpm -s typecheck && pnpm -s lint; } 2>&1 ); then
  mkdir -p "$(dirname "$CACHE")" && echo "$STATE" > "$CACHE"
  exit 0
fi

{
  echo "pnpm typecheck or pnpm lint failed. Fix the errors below before finishing."
  echo "$OUTPUT" | tail -n 60
} >&2
exit 2
