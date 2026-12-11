#!/usr/bin/env bash
# Re-creates vendor/ from pinned npm tarballs. Run from anywhere in Git Bash.
set -euo pipefail
cd "$(dirname "$0")/.."

TMP=.vendor-tmp
rm -rf "$TMP" vendor/three vendor/suncalc vendor/polygon-clipping
mkdir -p "$TMP" vendor/three vendor/suncalc vendor/polygon-clipping/robust-predicates

for spec in three@0.187.0 suncalc@2.1.4 polygon-clipping@0.15.7 splaytree@3.1.2 robust-predicates@3.0.2; do
  name="${spec%@*}"
  (cd "$TMP" && npm pack "$spec" --silent >/dev/null)
  mkdir -p "$TMP/$name"
  tar -xzf "$TMP/$name-${spec##*@}.tgz" -C "$TMP/$name"
done

cp "$TMP/three/package/build/three.module.js" "$TMP/three/package/build/three.core.js" "$TMP/three/package/LICENSE" vendor/three/
cp "$TMP/suncalc/package/index.js" vendor/suncalc/suncalc.js
cp "$TMP/suncalc/package/LICENSE" vendor/suncalc/LICENSE
# splaytree ships no license file; its MIT notice is the @license header in this file.
cp "$TMP/splaytree/package/dist/splay.esm.js" vendor/polygon-clipping/
cp "$TMP/robust-predicates/package/esm/orient2d.js" "$TMP/robust-predicates/package/esm/util.js" "$TMP/robust-predicates/package/LICENSE" vendor/polygon-clipping/robust-predicates/
# polygon-clipping's npm tarball has no license file.
curl -fsSL https://raw.githubusercontent.com/mfogel/polygon-clipping/v0.15.7/LICENSE.md -o vendor/polygon-clipping/LICENSE.md

sed -e "s#from 'splaytree'#from './splay.esm.js'#" \
    -e "s#from 'robust-predicates'#from './robust-predicates/orient2d.js'#" \
    "$TMP/polygon-clipping/package/dist/polygon-clipping.esm.js" \
    > vendor/polygon-clipping/polygon-clipping.esm.js

rm -rf "$TMP"
echo "vendor/ rebuilt"
