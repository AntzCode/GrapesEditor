#!/usr/bin/env bash
# Install the built package into the lab Joomla site (an lpcp docker project) with Joomla's CLI.
#   LAB_DIR   the lab project folder (default: ../joomla54-lab next to this repo)
set -euo pipefail
cd "$(dirname "$0")/.."

lab="${LAB_DIR:-$(cd .. && pwd)/joomla54-lab}"
pkg="$(ls -t dist/pkg_gjsbuilder-*.zip | head -1)"

[[ -f "$lab/compose.yaml" ]] || { echo "no lab project at $lab (set LAB_DIR)" >&2; exit 1; }

mkdir -p "$lab/tmp-install"
cp "$pkg" "$lab/tmp-install/"
trap 'rm -rf "$lab/tmp-install"' EXIT

(cd "$lab" && docker compose exec -T -u www-data -w /var/www/html/public web \
  php cli/joomla.php extension:install --path="/var/www/html/tmp-install/$(basename "$pkg")")
