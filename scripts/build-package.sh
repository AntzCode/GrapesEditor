#!/usr/bin/env bash
# Zip each extension and the package installer into dist/. Run `npm run build` first (or `npm run package`).
set -euo pipefail
cd "$(dirname "$0")/.."

version="$(sed -n 's:.*<version>\(.*\)</version>.*:\1:p' extensions/pkg_trellis/pkg_trellis.xml | head -1)"
out="dist"
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT

if [[ ! -f extensions/plg_editors_trellis/media/js/trellis-editor.js ]]; then
  echo "editor bundle missing: run npm run build" >&2
  exit 1
fi

rm -rf "$out"
mkdir -p "$out" "$work/pkg"

for ext in com_trellis plg_editors_trellis plg_content_trellis; do
  (cd "extensions/$ext" && zip -qr -X "$work/pkg/$ext.zip" . -x '*.map')
done

cp extensions/pkg_trellis/pkg_trellis.xml extensions/pkg_trellis/script.php "$work/pkg/"
cp -r extensions/pkg_trellis/language "$work/pkg/"
cp LICENSE "$work/pkg/"
(cd "$work/pkg" && zip -qr -X "$OLDPWD/$out/pkg_trellis-$version.zip" .)

echo "$out/pkg_trellis-$version.zip"
