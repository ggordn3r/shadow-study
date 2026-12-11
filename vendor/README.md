# Vendored libraries

Everything here is loaded as an ES module with no build step and no import map.
Regenerate with `bash tools/vendor.sh` (downloads pinned npm tarballs).

| Package | Version | License | Files taken | Destination |
|---|---|---|---|---|
| three | 0.187.0 | MIT | `build/three.module.js`, `build/three.core.js`, `LICENSE` | `vendor/three/` |
| suncalc | 2.1.4 | BSD-2-Clause | `index.js` (renamed `suncalc.js`), `LICENSE` | `vendor/suncalc/` |
| polygon-clipping | 0.15.7 | MIT | `dist/polygon-clipping.esm.js` (import-rewritten); `LICENSE.md` downloaded from the v0.15.7 tag on GitHub | `vendor/polygon-clipping/` |
| splaytree | 3.1.2 | MIT | `dist/splay.esm.js` | `vendor/polygon-clipping/` |
| robust-predicates | 3.0.2 | Unlicense | `esm/orient2d.js`, `esm/util.js`, `LICENSE` | `vendor/polygon-clipping/robust-predicates/` |

Notes:

- `three.module.js` imports `./three.core.js`, so both files are required.
- The polygon-clipping npm tarball ships no license file, so `LICENSE.md` is fetched from the GitHub tag.
- The splaytree tarball ships no license file. Its MIT notice is the `@license MIT` header at the top of `splay.esm.js` (author Alexander Milevski). That file also carries an Apache-2.0 tslib notice (Copyright Microsoft Corporation) in its header.
- SunCalc 2.x reports `altitude` and `azimuth` in degrees, azimuth clockwise from north.

## Import rewrite

`polygon-clipping.esm.js` originally has two bare imports. They are rewritten so the file loads in browsers and Node without an import map:

```
sed -e "s#from 'splaytree'#from './splay.esm.js'#" \
    -e "s#from 'robust-predicates'#from './robust-predicates/orient2d.js'#"
```
