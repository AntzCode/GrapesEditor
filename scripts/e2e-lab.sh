#!/usr/bin/env bash
# Run the Playwright e2e tests against the lab site, with the Super User credentials from the lab's
# CREDENTIALS.md (kept outside this repo). Extra arguments go to `playwright test`.
set -euo pipefail
cd "$(dirname "$0")/.."

lab="${LAB_DIR:-$(cd .. && pwd)/joomla54-lab}"
creds="$lab/CREDENTIALS.md"
[[ -f "$creds" ]] || { echo "no $creds (set LAB_DIR)" >&2; exit 1; }

line="$(sed -n 's/^- Super User: //p' "$creds")"
export LAB_DIR="$lab"
export GJSBUILDER_ADMIN_USER="${line%% / *}"
export GJSBUILDER_ADMIN_PASSWORD="${line#* / }"
# The shared password of the per-group test accounts (author, editor, ...), for filtered-user tests.
export GJSBUILDER_TEST_PASSWORD="$(sed -n 's/^- Test accounts.*password[: ]*\([^ ):]*\).*/\1/p' "$creds" | sed 's/^`//; s/`$//')"

# Mailpit's web API, wherever lpcp bound the lab's private ports (empty when the lab has no Mailpit).
mailpit="$(cd "$lab" && docker compose port mailpit 8025 2>/dev/null || true)"
export MAILPIT_URL="${mailpit:+http://$mailpit}"

exec npx playwright test "$@"
