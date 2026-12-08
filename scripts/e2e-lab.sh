#!/usr/bin/env bash
# Run the Playwright e2e tests against the test site. Extra arguments go to `playwright test`.
# Credentials come from the environment (see README) or, when unset, from a CREDENTIALS.md in the test
# site's folder, kept outside this repo.
set -euo pipefail
cd "$(dirname "$0")/.."

lab="${LAB_DIR:-$(cd .. && pwd)/joomla54-lab}"
export LAB_DIR="$lab"
creds="$lab/CREDENTIALS.md"

if [[ -z "${GJSEDITOR_ADMIN_USER:-}" || -z "${GJSEDITOR_ADMIN_PASSWORD:-}" ]]; then
  [[ -f "$creds" ]] || { echo "set GJSEDITOR_ADMIN_USER and GJSEDITOR_ADMIN_PASSWORD, or provide $creds" >&2; exit 1; }
  line="$(sed -n 's/^- Super User: //p' "$creds")"
  export GJSEDITOR_ADMIN_USER="${line%% / *}"
  export GJSEDITOR_ADMIN_PASSWORD="${line#* / }"
fi
# The shared password of the per-group test accounts (manager, ...), for filtered-user tests.
if [[ -z "${GJSEDITOR_TEST_PASSWORD:-}" && -f "$creds" ]]; then
  export GJSEDITOR_TEST_PASSWORD="$(sed -n 's/^- Test accounts.*password[: ]*\([^ ):]*\).*/\1/p' "$creds" | sed 's/^`//; s/`$//')"
fi

# Mailpit's web API, if the test site's compose project has a mailpit service.
if [[ -z "${MAILPIT_URL:-}" ]]; then
  mailpit="$(cd "$lab" && docker compose port mailpit 8025 2>/dev/null || true)"
  export MAILPIT_URL="${mailpit:+http://$mailpit}"
fi

exec npx playwright test "$@"
