#!/usr/bin/env bash
# P4: uninstall the package from the lab and report anything left behind, then reinstall and put the lab's
# Grapes Builder data back. Exits 1 if anything is left over.
#   --keep-data  uninstall with com_gjsbuilder' "Keep Data on Uninstall" on: the tables must stay, and the
#                reinstall must find the same rows
#   LAB_DIR      the lab project folder (default: ../joomla54-lab next to this repo)
set -euo pipefail
cd "$(dirname "$0")/.."

lab="${LAB_DIR:-$(cd .. && pwd)/joomla54-lab}"
[[ -f "$lab/compose.yaml" ]] || { echo "no lab project at $lab (set LAB_DIR)" >&2; exit 1; }

keep=""
[[ "${1:-}" == --keep-data ]] && keep=1

q() { (cd "$lab" && docker compose exec -T db mysql -uapp -papp app -N -B -e "$1" 2>/dev/null); }
cli() { (cd "$lab" && docker compose exec -T -u www-data -w /var/www/html/public web php cli/joomla.php "$@"); }

backup="$(mktemp -d)/gjsbuilder-data.sql"
tables="$(q "SHOW TABLES LIKE 'jos\\_gjsbuilder\\_%'" | tr '\n' ' ')"
if [[ -n "$tables" ]]; then
  # shellcheck disable=SC2086
  (cd "$lab" && docker compose exec -T db mysqldump -uapp -papp --no-create-info --skip-triggers app $tables 2>/dev/null) > "$backup"
  echo "backed up $(wc -l < "$backup") lines of Grapes Builder data to $backup"
fi

editor="$(sed -n "s/.*public \$editor = '\([a-z0-9_]*\)';.*/\1/p" "$lab/public/configuration.php")"
counts() { q "SELECT (SELECT COUNT(*) FROM jos_gjsbuilder_forms), (SELECT COUNT(*) FROM jos_gjsbuilder_submissions), (SELECT COUNT(*) FROM jos_gjsbuilder_documents)"; }
setkeep() { q "UPDATE jos_extensions SET params = JSON_SET(IF(JSON_VALID(params) AND params <> '', params, '{}'), '$.keep_data', '$1') WHERE element = 'com_gjsbuilder'"; }
if [[ -n "$keep" ]]; then
  before="$(counts)"
  setkeep 1
fi

pkg_id="$(q "SELECT extension_id FROM jos_extensions WHERE type = 'package' AND element = 'pkg_gjsbuilder'")"
[[ -n "$pkg_id" ]] || { echo "pkg_gjsbuilder is not installed" >&2; exit 1; }
cli extension:remove "$pkg_id" -n

left=0
report() { if [[ -n "$2" ]]; then echo "LEFT: $1: $2"; left=1; fi; }

if [[ -n "$keep" ]]; then
  [[ "$(q "SHOW TABLES LIKE 'jos\\_gjsbuilder%'" | wc -l)" == 5 ]] || report "kept tables" "missing"
else
  report "tables" "$(q "SHOW TABLES LIKE 'jos\\_gjsbuilder%'" | tr '\n' ' ')"
fi
report "extensions" "$(q "SELECT CONCAT(type, ':', folder, ':', element) FROM jos_extensions WHERE element IN ('pkg_gjsbuilder', 'com_gjsbuilder') OR (element = 'gjsbuilder' AND type = 'plugin')" | tr '\n' ' ')"
report "assets" "$(q "SELECT name FROM jos_assets WHERE name LIKE 'com\\_gjsbuilder%'" | tr '\n' ' ')"
report "admin menu" "$(q "SELECT id FROM jos_menu WHERE link LIKE '%option=com\\_gjsbuilder%'" | tr '\n' ' ')"
report "schemas" "$(q "SELECT s.extension_id FROM jos_schemas s LEFT JOIN jos_extensions e USING (extension_id) WHERE e.extension_id IS NULL" | tr '\n' ' ')"
report "update sites" "$(q "SELECT update_site_id FROM jos_update_sites_extensions x LEFT JOIN jos_extensions e USING (extension_id) WHERE e.extension_id IS NULL" | tr '\n' ' ')"
report "action logs config" "$(q "SELECT type_alias FROM jos_action_log_config WHERE type_alias LIKE 'com\\_gjsbuilder%'" | tr '\n' ' ')"
report "files (outside images/, which is site content)" "$(cd "$lab/public" && find . -path ./images -prune -o -path ./administrator/cache -prune -o -path ./tmp -prune -o \( -iname '*gjsbuilder*' \) -print 2>/dev/null | tr '\n' ' ')"
report "users with the Grapes Builder editor" "$(q "SELECT username FROM jos_users WHERE JSON_VALID(params) AND JSON_UNQUOTE(JSON_EXTRACT(params, '$.editor')) = 'gjsbuilder'" | tr '\n' ' ')"
grep -qF "\$editor = 'gjsbuilder'" "$lab/public/configuration.php" && report "global default editor" "gjsbuilder"

echo "reinstalling"
./scripts/deploy-lab.sh >/dev/null
# Uninstalling resets the default editor (that's checked above); the lab goes back to what it had.
if [[ "$editor" == gjsbuilder ]]; then
  chmod 644 "$lab/public/configuration.php"
  sed -i "s/public \$editor = '[a-z0-9_]*';/public \$editor = 'gjsbuilder';/" "$lab/public/configuration.php"
  chmod 444 "$lab/public/configuration.php"
fi
if [[ -n "$keep" ]]; then
  after="$(counts)"
  [[ "$after" == "$before" ]] && echo "kept data found again after reinstalling: $after" || report "kept data" "before $before, after $after"
  setkeep 0
elif [[ -s "$backup" ]]; then
  (cd "$lab" && docker compose exec -T db mysql -uapp -papp app 2>/dev/null) < "$backup"
  echo "restored the lab's Grapes Builder data"
fi

if (( left )); then
  echo "uninstall left the items above" >&2
  exit 1
fi
echo "uninstall left nothing behind"
