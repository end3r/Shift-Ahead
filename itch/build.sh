#!/usr/bin/env bash
# Builds the HTML5 version for itch.io into itch/build/ and zips it as itch/shift-ahead-web.zip (index.html at the zip root).
# --base=./ makes every asset URL relative, because itch.io serves the game from a subfolder of its CDN.
set -euo pipefail
cd "$(dirname "$0")/.."
OUT=itch/build
ZIP=itch/shift-ahead-web.zip

rm -rf "$OUT" "$ZIP"
npx vite build --base=./ --outDir "$OUT" --emptyOutDir --logLevel warn
cp LICENSE THIRD_PARTY_NOTICES.md "$OUT/"
(cd "$OUT" && zip -qr -X "../$(basename "$ZIP")" . -x '*.DS_Store')

# Sanity checks against itch.io's HTML5 rules: index.html at the root, relative paths, <= 1000 files, <= 500 MB.
listing=$(unzip -Z1 "$ZIP")
grep -qx 'index.html' <<<"$listing" || { echo 'ERROR: index.html is not at the zip root'; exit 1; }
if grep -Eq '(src|href)="/' "$OUT/index.html"; then echo 'ERROR: absolute asset paths in index.html'; exit 1; fi
files=$(grep -vc '/$' <<<"$listing")
[ "$files" -le 1000 ] || { echo "ERROR: $files files (itch.io allows 1000)"; exit 1; }
echo "Built $ZIP: $files files, $(du -sh "$OUT" | cut -f1) unpacked, $(du -h "$ZIP" | cut -f1) zipped"
