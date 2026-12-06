#!/usr/bin/env bash
# P4: uninstall the package from the lab and report anything left behind, then reinstall and put the lab's
# Trellis data back. Exits 1 if anything is left over.
#   LAB_DIR   the lab project folder (default: ../joomla54-lab next to this repo)
set -euo pipefail
cd "$(dirname "$0")/.."

lab="${LAB_DIR:-$(cd .. && pwd)/joomla54-lab}"
[[ -f "$lab/compose.yaml" ]] || { echo "no lab project at $lab (set LAB_DIR)" >&2; exit 1; }

q() { (cd "$lab" && docker compose exec -T db mysql -uapp -papp app -N -B -e "$1" 2>/dev/null); }
cli() { (cd "$lab" && docker compose exec -T -u www-data -w /var/www/html/public web php cli/joomla.php "$@"); }

backup="$(mktemp -d)/trellis-data.sql"
tables="$(q "SHOW TABLES LIKE 'jos\\_trellis\\_%'" | tr '\n' ' ')"
if [[ -n "$tables" ]]; then
  # shellcheck disable=SC2086
  (cd "$lab" && docker compose exec -T db mysqldump -uapp -papp --no-create-info --skip-triggers app $tables 2>/dev/null) > "$backup"
  echo "backed up $(wc -l < "$backup") lines of Trellis data to $backup"
fi

editor="$(sed -n "s/.*public \$editor = '\([a-z0-9_]*\)';.*/\1/p" "$lab/public/configuration.php")"
pkg_id="$(q "SELECT extension_id FROM jos_extensions WHERE type = 'package' AND element = 'pkg_trellis'")"
[[ -n "$pkg_id" ]] || { echo "pkg_trellis is not installed" >&2; exit 1; }
cli extension:remove "$pkg_id" -n

left=0
report() { if [[ -n "$2" ]]; then echo "LEFT: $1: $2"; left=1; fi; }

report "tables" "$(q "SHOW TABLES LIKE 'jos\\_trellis%'" | tr '\n' ' ')"
report "extensions" "$(q "SELECT CONCAT(type, ':', folder, ':', element) FROM jos_extensions WHERE element IN ('pkg_trellis', 'com_trellis') OR (element = 'trellis' AND type = 'plugin')" | tr '\n' ' ')"
report "assets" "$(q "SELECT name FROM jos_assets WHERE name LIKE 'com\\_trellis%'" | tr '\n' ' ')"
report "admin menu" "$(q "SELECT id FROM jos_menu WHERE link LIKE '%option=com\\_trellis%'" | tr '\n' ' ')"
report "schemas" "$(q "SELECT s.extension_id FROM jos_schemas s LEFT JOIN jos_extensions e USING (extension_id) WHERE e.extension_id IS NULL" | tr '\n' ' ')"
report "update sites" "$(q "SELECT update_site_id FROM jos_update_sites_extensions x LEFT JOIN jos_extensions e USING (extension_id) WHERE e.extension_id IS NULL" | tr '\n' ' ')"
report "action logs config" "$(q "SELECT type_alias FROM jos_action_log_config WHERE type_alias LIKE 'com\\_trellis%'" | tr '\n' ' ')"
report "files (outside images/, which is site content)" "$(cd "$lab/public" && find . -path ./images -prune -o -path ./administrator/cache -prune -o -path ./tmp -prune -o \( -iname '*trellis*' \) -print 2>/dev/null | tr '\n' ' ')"
report "users with the Trellis editor" "$(q "SELECT username FROM jos_users WHERE JSON_VALID(params) AND JSON_UNQUOTE(JSON_EXTRACT(params, '$.editor')) = 'trellis'" | tr '\n' ' ')"
grep -qF "\$editor = 'trellis'" "$lab/public/configuration.php" && report "global default editor" "trellis"

echo "reinstalling"
./scripts/deploy-lab.sh >/dev/null
# Uninstalling resets the default editor (that's checked above); the lab goes back to what it had.
if [[ "$editor" == trellis ]]; then
  chmod 644 "$lab/public/configuration.php"
  sed -i "s/public \$editor = '[a-z0-9_]*';/public \$editor = 'trellis';/" "$lab/public/configuration.php"
  chmod 444 "$lab/public/configuration.php"
fi
if [[ -s "$backup" ]]; then
  (cd "$lab" && docker compose exec -T db mysql -uapp -papp app 2>/dev/null) < "$backup"
  echo "restored the lab's Trellis data"
fi

if (( left )); then
  echo "uninstall left the items above" >&2
  exit 1
fi
echo "uninstall left nothing behind"
