# Height Setback Shadow Simulator Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A static two-page GitHub Pages site where policymakers can see what a height setback rule costs in floor area, homes, and land cost per home, against the shadow it prevents.

**Architecture:** Pure ES-module model code in `js/model/` (site → rules → massing → sun → shadow → house → metrics → scenario) that runs unchanged in the browser and in Node. Thin DOM layers (`js/ui/`, `js/view/scene.js`) render one `ScenarioResult` object. A separate Python environment cross-checks the sun and geometry against pvlib and shapely; it is never deployed.

**Tech Stack:** Plain JavaScript ES modules, no build step. Vendored libraries: three.js 0.187.0, SunCalc 2.1.4, polygon-clipping 0.15.7. Tests: Node 22's built-in `node --test`. Verification: Python 3.12 with pvlib, shapely, numpy, and pandas in conda.

**Spec:** `docs/superpowers/specs/2026-12-11-shadow-setback-simulator-design.md` (approved 2026-12-11). Section numbers below (§7.3 etc.) refer to it.

## Global Constraints

- No build step and no runtime network: every library is loaded from `vendor/` as an ES module. No CDN.
- Pinned versions: three 0.187.0, suncalc 2.1.4, polygon-clipping 0.15.7 (with splaytree 3.1.2 and robust-predicates 3.0.2). Each license ships beside its files.
- **SunCalc 2.x convention:** `getPosition` returns degrees. `altitude` is apparent (refraction-corrected), and `azimuth` is clockwise from north (0 = N, 90 = E, 180 = S, 270 = W). It is not v1's radians-from-south.
- **World frame:** x = east, y = north, z = up, in feet, with the lot centered on the origin.
- **Local frame:** the same, but the street (front) edge is on −y. Edge names: `front` (−y), `rear` (+y), `left` (−x), `right` (+x). The street side turns local into world by a counterclockwise rotation: `{ S: 0, E: 90, N: 180, W: 270 }` degrees.
- Everything in `js/model/` is pure: no DOM, no `window`, and it runs under Node 22.
- Tests: `node --test "tests/*.test.js"`, with no npm dependencies. `package.json` has `"type": "module"`.
  - The test blocks below leave out import lines. Each test file imports `test` from `node:test`, `assert` from `node:assert/strict`, the helpers it uses from `./helpers.js`, and the modules whose names appear in it.
- Year 2026. Days are winter solstice (Dec 21, the default), spring equinox (Mar 20), and summer solstice (Jun 21).
- Display rounding (§8.2):
  - floor area and shadow: nearest 100 sq ft
  - FAR: 1 decimal
  - dollars: nearest $100
  - percentages: whole numbers
  - deltas: use "−" (U+2212) for negative and "+" for positive; −0 displays as "0%"
- Copy is plain language with labeled units (ft, sq ft, $).
- `methodology.html` loads no vendor library and no 3D. Both pages share `css/style.css` and a slim header with the site title and two links, **Simulator** and **Methodology**.
- Methodology anchors, shared by both pages:
  - Sections: `what-it-does`, `rules`, `stepping`, `assumptions`, `sun-and-shadow`, `outputs`, `limitations`, `verification`, `sources`, `repository`.
  - Assumption rows: `assumption-<kebab-key>` (see `ASSUMPTIONS` in Task 9).
- Every commit message ends with the line `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. The commit steps below pass it as a second `-m`.
- **Never create the GitHub repository or turn on Pages without asking the user first** (§11, Task 15).

## Review Focus

1. **Hand-edited or stale share links.** Examples: `?h=abc`, `city=chicago`, or an `fp` larger than the lot allows. Each field falls back or clamps on its own, and the page always renders. *Test: Task 9 `garbage query falls back per field`.*
2. **No workable building.** This happens when the footprint is below the minimum floor plate, or a big yard on a small lot leaves under 2,000 sq ft. The result has zero floors: outputs show "—", the headline says no workable building fits, and nothing shows NaN or Infinity. *Tests: Task 4 `zero floors when the footprint is below the minimum plate`, Task 8 `no-building headline`, Task 10 `no workable building stays finite`.*
3. **Time outside the new window.** Changing the day or city can leave the chosen time outside the new sun window. The time then snaps to the nearest edge on the 15-minute grid, and the slider and the readout agree. *Test: Task 10 `time outside the window clamps to its edge`.*
4. **Very low sun** (Seattle in winter, at the window edges, with a 400 ft building). Shadows run thousands of feet, yet every area stays finite and no in-window sample gets skipped. *Tests: Task 5 `every window sample is above 2 degrees`, Task 10 `Seattle winter 400 ft stays finite`.*
5. **A rule that never bites.** This covers the "None" preset and a "Starts at" at or above the building's height. The headline says so plainly, the trade-off line is omitted, and deltas read "0%", not "−0%". *Test: Task 8 `headline when nothing changes`.*

## File Map

| File | Responsibility |
|---|---|
| `package.json`, `.gitignore`, `.claude/launch.json` | Node ESM and test script, ignores, local preview server |
| `tools/vendor.sh`, `vendor/**` | Reproducible vendoring of the three libraries with licenses |
| `js/model/site.js` | Lot and building rectangles, street rotation, house placement |
| `js/model/rules.js` | Presets with citations, the slanted plane math, affected edges |
| `js/model/massing.js` | Inputs → built floors, stepping modes, viability, step-backs |
| `js/model/cities.js` | City table |
| `js/model/sun.js` | SunCalc wrapper: time zones, sun window, positions, cached samples, clock labels |
| `js/model/shadow.js` | Convex hulls, ground shadow union, off-site area, polygon area |
| `js/model/house.js` | Roof grid, shaded points, minutes in shadow |
| `js/model/metrics.js` | GFA, homes, FAR, land cost per home, deltas, formatting, headline |
| `js/model/state.js` | Default state, ranges, options, the assumption list, normalizing, change rules |
| `js/model/scenario.js` | `computeDay` / `computeMoment`: state → one `ScenarioResult` |
| `js/ui/urlstate.js` | State ↔ query string |
| `js/ui/controls.js`, `js/ui/outputs.js` | Sidebar and output DOM |
| `js/view/scene.js` | three.js isometric scene |
| `js/main.js` | Wiring, caching, debounced URL updates |
| `index.html`, `methodology.html`, `css/style.css` | Pages and shared styles |
| `tests/*.test.js`, `tests/helpers.js` | Unit tests |
| `tools/verify/*` | Python cross-check |

The spec's §9 tree lists fewer model files. `site.js`, `house.js`, `state.js`, and `scenario.js` are split out so each file has one job.

---

### Task 1: Repository, vendored libraries, test harness

**Files:**
- Create: `package.json`, `.gitignore`, `tools/vendor.sh`, `vendor/README.md`, `tests/helpers.js`, `tests/vendor.test.js`
- Create (by running the script): `vendor/three/{three.module.js,three.core.js,LICENSE}`, `vendor/suncalc/{suncalc.js,LICENSE}`, `vendor/polygon-clipping/{polygon-clipping.esm.js,splay.esm.js,LICENSE.md}`, `vendor/polygon-clipping/robust-predicates/{orient2d.js,util.js,LICENSE}`

**Interfaces:**
- Produces: `vendor/polygon-clipping/polygon-clipping.esm.js` (default export with `union`, `difference`, `intersection`), `vendor/suncalc/suncalc.js` (named exports `getPosition`, `getTimes`), and `vendor/three/three.module.js`.
- Produces: `tests/helpers.js` with these exports:
  - `near(actual, expected, tol = 1e-6)`
  - `nearPt(a, b, tol = 1e-9)`
  - `strip(html)`, which removes tags

- [ ] **Step 1: Set up the repo.** Run `git init -b main`.
  - Write `package.json`: `{"name":"shadow-study","private":true,"type":"module","scripts":{"test":"node --test \"tests/*.test.js\""}}`.
  - Write `.gitignore` with `node_modules/`, `tools/verify/cases.json`, `__pycache__/`, and `.vendor-tmp/`.

- [ ] **Step 2: Write `tools/vendor.sh`.** It runs in Git Bash and does the following:
  - `npm pack` `three@0.187.0`, `suncalc@2.1.4`, `polygon-clipping@0.15.7`, `splaytree@3.1.2`, and `robust-predicates@3.0.2` into `.vendor-tmp/`, then extracts them.
  - Copies these files:
    - `three/build/three.module.js`, `three.core.js`, and `LICENSE` to `vendor/three/`
    - `suncalc/index.js` to `vendor/suncalc/suncalc.js`, plus `LICENSE`
    - `splaytree/dist/splay.esm.js` to `vendor/polygon-clipping/`. It has no license file; its MIT header is in the file.
    - `robust-predicates/esm/orient2d.js`, `util.js`, and `LICENSE` to `vendor/polygon-clipping/robust-predicates/`
  - Downloads polygon-clipping's license, `https://raw.githubusercontent.com/mfogel/polygon-clipping/v0.15.7/LICENSE.md`, to `vendor/polygon-clipping/LICENSE.md`. The npm tarball has none.
  - Rewrites the two bare imports in `polygon-clipping/dist/polygon-clipping.esm.js`, so it loads in browsers and Node with no import map:

    ```bash
    sed -e "s#from 'splaytree'#from './splay.esm.js'#" \
        -e "s#from 'robust-predicates'#from './robust-predicates/orient2d.js'#" \
        .vendor-tmp/polygon-clipping/package/dist/polygon-clipping.esm.js \
        > vendor/polygon-clipping/polygon-clipping.esm.js
    ```

  - Deletes `.vendor-tmp/`.

  Write `vendor/README.md` listing each package, its version, license, the files taken, and the import rewrite.

- [ ] **Step 3: Write the failing test** in `tests/vendor.test.js`:

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { near } from './helpers.js';
import polygonClipping from '../vendor/polygon-clipping/polygon-clipping.esm.js';
import * as SunCalc from '../vendor/suncalc/suncalc.js';

const sq = (x, y, s) => [[[x, y], [x + s, y], [x + s, y + s], [x, y + s], [x, y]]];

test('polygon-clipping unions two overlapping squares', () => {
  assert.deepEqual(polygonClipping.union(sq(0, 0, 10), sq(5, 5, 10)),
    [[[[0, 0], [10, 0], [10, 5], [15, 5], [15, 15], [5, 15], [5, 10], [0, 10], [0, 0]]]]);
});

test('SunCalc 2 reports degrees with azimuth clockwise from north', () => {
  // Honolulu, 2:00 pm HST on 2026-12-21
  const p = SunCalc.getPosition(new Date('2026-12-22T00:00:00Z'), 21.3069, -157.8583);
  near(p.altitude, 40.17, 0.01);
  near(p.azimuth, 207.42, 0.01);
});

test('three.js loads as a module', async () => {
  const THREE = await import('../vendor/three/three.module.js');
  assert.equal(THREE.REVISION, '187');
});
```

- [ ] **Step 4: Run** `npm test`. Expected: FAIL, because the vendor files and helpers are missing.
- [ ] **Step 5: Run** `bash tools/vendor.sh` and write `tests/helpers.js`.
- [ ] **Step 6: Run** `npm test`. Expected: 3 pass.
- [ ] **Step 7: Commit** the spec, this plan, and the scaffold:

```bash
git add -A && git commit -m "chore: scaffold repo, vendor three/suncalc/polygon-clipping, test harness" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 2: Site geometry (`js/model/site.js`)

**Files:** Create `js/model/site.js`. Test `tests/site.test.js`.

**Interfaces:**
- Produces:
  - `LOT_SHAPES = { square: 1, wide: 1.5, long: 2/3 }` (r = lot width along the street ÷ depth)
  - `STREET_ROTATION = { S: 0, E: 90, N: 180, W: 270 }`
  - `HOUSE = { width: 30, depth: 40, height: 22 }`
  - `lotDims(lotArea, lotShape) → { width, depth }`
  - `maxFootprint(lotArea, lotShape, yard) → number`: `max(0, W−2y) · max(0, D−2y)`
  - `buildingRect(lotArea, lotShape, yard, footprint) → { width, depth, e }`: centered. The footprint is clamped to `[0, maxFootprint]`.
  - `toWorld([x, y], streetSide) → [x, y]`: counterclockwise rotation by `STREET_ROTATION[side]`. Use exact matrices for the four quarter turns (S `[x, y]`, E `[−y, x]`, N `[−x, −y]`, W `[y, −x]`), not trig, so turned geometry stays exact.
  - `housePlacement(lotDepth, houseDistance) → { xmin, xmax, ymin, ymax }` (local)

- [ ] **Step 1: Write the failing tests** in `tests/site.test.js`:

```js
test('square 10,000 sq ft lot is 100 x 100 with a 6,400 sq ft max footprint', () => {
  const d = lotDims(10000, 'square'); near(d.width, 100); near(d.depth, 100);
  near(maxFootprint(10000, 'square', 10), 6400);
});
test('wide 3:2 lot runs along the street', () => {
  const d = lotDims(10000, 'wide'); near(d.width, 122.474, 1e-3); near(d.depth, 81.650, 1e-3);
  near(maxFootprint(10000, 'wide', 10), 6317.5, 0.1);
});
test('long 3:2 is wide turned 90 degrees', () => {
  const w = lotDims(10000, 'wide'), l = lotDims(10000, 'long');
  near(l.width, w.depth); near(l.depth, w.width);
  near(maxFootprint(10000, 'long', 10), maxFootprint(10000, 'wide', 10));
});
test('smallest lot still clears 2,000 sq ft at the default yard', () => {
  near(maxFootprint(5000, 'wide', 10), 2513, 1);
});
test('max footprint never goes negative', () => {
  assert.equal(maxFootprint(5000, 'wide', 40), 0);
});
test('building at the max footprint has no extra gap', () => {
  const r = buildingRect(10000, 'square', 10, 6400); near(r.width, 80); near(r.depth, 80); near(r.e, 0);
});
test('smaller footprint shrinks evenly from all four sides', () => {
  const r = buildingRect(10000, 'square', 10, 3600); near(r.e, 10); near(r.width, 60); near(r.depth, 60);
  const w = buildingRect(10000, 'wide', 10, 4000);
  near(w.width * w.depth, 4000);
  const lot = lotDims(10000, 'wide');
  near((lot.width - w.width) / 2, (lot.depth - w.depth) / 2);
});
test('footprint above the max is clamped', () => {
  const r = buildingRect(10000, 'square', 10, 9999); near(r.width * r.depth, 6400);
});
test('street side turns local south to that compass side', () => {
  assert.deepEqual(STREET_ROTATION, { S: 0, E: 90, N: 180, W: 270 });
  nearPt(toWorld([0, -1], 'S'), [0, -1]); nearPt(toWorld([0, -1], 'E'), [1, 0]);
  nearPt(toWorld([0, -1], 'N'), [0, 1]); nearPt(toWorld([0, -1], 'W'), [-1, 0]);
});
test('house sits behind the lot, centered, its near wall 15 ft past the rear line', () => {
  assert.deepEqual(housePlacement(100, 15), { xmin: -15, xmax: 15, ymin: 65, ymax: 105 });
  assert.deepEqual(HOUSE, { width: 30, depth: 40, height: 22 });
});
```

- [ ] **Step 2: Run** `node --test tests/site.test.js`. Expected: FAIL (module not found).
- [ ] **Step 3: Implement** `js/model/site.js` with the signatures above.
  - Width = √(A·r) and depth = √(A/r).
  - The even-shrink gap, where W × D is the buildable area and F the clamped footprint, is `e = ((W + D) − √((W − D)² + 4F)) / 4`.
- [ ] **Step 4: Run** `node --test tests/site.test.js`. Expected: PASS.
- [ ] **Step 5: Commit:** `git add js/model/site.js tests/site.test.js && git commit -m "feat(model): site geometry" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"`

---

### Task 3: Setback rules (`js/model/rules.js`)

**Files:** Create `js/model/rules.js`. Test `tests/rules.test.js`.

**Interfaces:**
- Produces: `Rule = { type: 'slanted-plane', startsAt, stepsPer, appliesTo: 'sides-rear' | 'all' }`.
- Produces: `PRESETS`, keyed by id. Each entry is `{ id, label, districts, rule: Rule | null, citation, url }`:
  - `'honolulu-apartment'`:
    - label `'Honolulu apartment'`, districts `'A-2, A-3, AMX-2, AMX-3'`
    - rule `{ type: 'slanted-plane', startsAt: 40, stepsPer: 10, appliesTo: 'sides-rear' }`
    - citation `'LUO §21-3.80-1(c)(2), §21-3.90-1(c)(2); Fig. 21-3.3'`
    - url `https://codelibrary.amlegal.com/codes/honolulu/latest/honolulu/0-0-0-19614`
  - `'waikiki'`:
    - label `'Waikīkī'`, districts `'Apartment and resort mixed-use precincts'`
    - the same rule with `appliesTo: 'all'`
    - citation `'LUO §21-9.80-5(c)(2), §21-9.80-6(c)(2); Fig. 21-9.2'`
    - url `https://codelibrary.amlegal.com/codes/honolulu/latest/honolulu/0-0-0-22132#JD_21-9.80-5`
  - `'none'`: label `'None'`, rule `null`, citation `null`
- Produces these functions:
  - `topSetback(rule, H) → number`: D = ⌈(H − H₀)/N⌉ when H > H₀, else 0. Subtract 1e-9 before taking the ceiling.
  - `setbackAt(rule, H, z) → number`: `D·(z − H₀)/(H − H₀)` for z > H₀, else 0.
  - `affectedEdges(rule) → Set<'front'|'rear'|'left'|'right'>`
  - `presetMatching({ startsAt, stepsPer, appliesTo }) → id | null`
  - `ruleFromState(state) → Rule | null`: null when `state.preset === 'none'`

- [ ] **Step 1: Write the failing tests:**

```js
const hnl = PRESETS['honolulu-apartment'].rule;
test('presets match the Honolulu code', () => {
  assert.deepEqual(hnl, { type: 'slanted-plane', startsAt: 40, stepsPer: 10, appliesTo: 'sides-rear' });
  assert.equal(PRESETS.waikiki.rule.appliesTo, 'all');
  assert.equal(PRESETS.none.rule, null);
  assert.match(PRESETS['honolulu-apartment'].citation, /21-3\.90-1\(c\)\(2\)/);
  assert.match(PRESETS.waikiki.citation, /21-9\.80-5\(c\)\(2\)/);
});
test('top setback rounds up "or portion thereof"', () => {
  assert.equal(topSetback(hnl, 120), 8); assert.equal(topSetback(hnl, 40), 0); assert.equal(topSetback(hnl, 30), 0);
  assert.equal(topSetback({ ...hnl, stepsPer: 15 }, 120), 6);
  assert.equal(topSetback({ ...hnl, startsAt: 45 }, 120), 8);
});
test('plane runs from (0, H0) to (D, H)', () => {
  near(setbackAt(hnl, 120, 50), 1); near(setbackAt(hnl, 120, 120), 8); assert.equal(setbackAt(hnl, 120, 40), 0);
  near(setbackAt({ ...hnl, stepsPer: 15 }, 120, 50), 0.75);
  near(setbackAt({ ...hnl, startsAt: 45 }, 120, 50), 8 * 5 / 75);
});
test('affected edges', () => {
  assert.deepEqual([...affectedEdges(hnl)].sort(), ['left', 'rear', 'right']);
  assert.deepEqual([...affectedEdges(PRESETS.waikiki.rule)].sort(), ['front', 'left', 'rear', 'right']);
});
test('preset matching', () => {
  assert.equal(presetMatching({ startsAt: 40, stepsPer: 10, appliesTo: 'all' }), 'waikiki');
  assert.equal(presetMatching({ startsAt: 45, stepsPer: 10, appliesTo: 'all' }), null);
});
```

- [ ] **Step 2: Run** `node --test tests/rules.test.js`. Expected: FAIL.
- [ ] **Step 3: Implement** `js/model/rules.js` with the signatures above.
- [ ] **Step 4: Run** the same command. Expected: PASS.
- [ ] **Step 5: Commit:** `git add js/model/rules.js tests/rules.test.js && git commit -m "feat(model): setback rule presets and plane math" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"`

---

### Task 4: Massing (`js/model/massing.js`)

**Files:** Create `js/model/massing.js`. Test `tests/massing.test.js`.

**Interfaces:**
- Consumes: from site.js, `lotDims` and `buildingRect`. From rules.js, `topSetback`, `setbackAt`, and `affectedEdges`.
- Produces: `buildMassing(input) → Massing`.
  - `input = { lotArea, lotShape, yard, footprint, height, floorHeight, minPlate, rule: Rule | null, stepping: 'every-floor' | 'every-3' | 'single' }`
  - `Massing = { lot: { width, depth }, base: { width, depth, e }, requestedFloors, builtFloors, builtHeight, topSetback, floors: Floor[], droppedFloors: Floor[], gfa, stepBacks }`
  - `Floor = { index, z0, z1, setback, rect: { xmin, xmax, ymin, ymax }, area }`, in the local frame

**Algorithm** (§7.3; not fully determined by the signature):
- `requestedFloors = Math.floor(height / floorHeight + 1e-9)`.
- For `n` from `requestedFloors` down to 0, lay out `n` floors at `H = n·floorHeight`:
  - Floor `i` spans `[i·f, (i+1)·f]`. Its raw setback is `sᵢ = setbackAt(rule, H, (i+1)·f)`, or 0 when the rule is null.
  - **every-3:** affected floors (those with `(i+1)·f > H₀`) form blocks of 3, starting at the first affected floor. Each floor uses its block's largest `sᵢ`.
  - **single:** each affected floor uses `topSetback(rule, H)`.
  - Per affected edge, the gap is `(lot.width − base.width)/2` for left and right, and `(lot.depth − base.depth)/2` for front and rear. Inset = `max(0, yard + s − gap)`.
  - The rect is the base rect pulled in by its insets. If a dimension goes negative, collapse it to its midline, so area ≥ 0.
- Keep the first `n` at which every floor's area ≥ `minPlate`. `topSetback` is computed at that `n`'s height.
- `droppedFloors` are floors `n..requestedFloors−1`, laid out under the **requested** height's plane.
- `stepBacks` = the number of built floors `i ≥ 1` whose rect differs from floor `i−1`'s rect. This counts physical step-backs, so a setback the gap absorbs isn't counted; with gap = yard it equals the spec's "distinct nonzero setbacks".

- [ ] **Step 1: Write the failing tests:**

```js
const hnl = PRESETS['honolulu-apartment'].rule;
const base = { lotArea: 10000, lotShape: 'square', yard: 10, footprint: 6400, height: 120,
               floorHeight: 10, minPlate: 1500, rule: hnl, stepping: 'every-floor' };

test('default scenario, every floor: 68,568 sq ft', () => {
  const m = buildMassing(base);
  assert.deepEqual(m.floors.map(f => f.area),
    [6400, 6400, 6400, 6400, 6162, 5928, 5698, 5472, 5250, 5032, 4818, 4608]);
  assert.equal(m.gfa, 68568); assert.equal(m.builtFloors, 12); assert.equal(m.topSetback, 8);
  assert.equal(m.stepBacks, 8);
  assert.deepEqual(m.floors[11].rect, { xmin: -32, xmax: 32, ymin: -40, ymax: 32 }); // front untouched
});
test('every 3 floors: 67,006 sq ft', () => {
  const m = buildMassing({ ...base, stepping: 'every-3' });
  assert.equal(m.gfa, 67006); assert.equal(m.stepBacks, 3);
});
test('single step: 62,464 sq ft', () => {
  const m = buildMassing({ ...base, stepping: 'single' });
  assert.equal(m.gfa, 62464); assert.equal(m.stepBacks, 1);
});
test('baseline box: 76,800 sq ft', () => {
  const m = buildMassing({ ...base, rule: null });
  assert.equal(m.gfa, 76800); assert.equal(m.stepBacks, 0); assert.equal(m.topSetback, 0);
});
test('Waikiki steps back on all four sides: 66,096 sq ft', () => {
  assert.equal(buildMassing({ ...base, rule: PRESETS.waikiki.rule }).gfa, 66096);
});
test('"or portion thereof" when H - H0 is not a multiple of N', () => {
  const a = buildMassing({ ...base, rule: { ...hnl, stepsPer: 15 } });
  assert.equal(a.topSetback, 6); near(a.gfa, 70549.5);
  near(buildMassing({ ...base, rule: { ...hnl, startsAt: 45 } }).gfa, 68994.8444, 1e-3);
});
test('the gap absorbs a shallow setback', () => {
  const m = buildMassing({ ...base, footprint: 3600 });
  assert.equal(m.gfa, 43200); assert.equal(m.stepBacks, 0);
});
test('top floors too small to build are dropped', () => {
  const m = buildMassing({ ...base, lotArea: 5000, height: 400 });
  assert.equal(m.requestedFloors, 40); assert.equal(m.builtFloors, 11); assert.equal(m.builtHeight, 110);
  assert.equal(m.droppedFloors.length, 29); assert.equal(m.topSetback, 7);
  near(m.gfa, 24307.605, 1e-3);
  assert.ok(m.floors.every(f => f.area >= 1500));
});
test('the plane is recomputed for the shorter height', () => {
  // Keeping the 400 ft plane would wrongly allow 15 floors.
  const m = buildMassing({ ...base, lotArea: 5000, height: 400, rule: { ...hnl, stepsPer: 15 } });
  assert.equal(m.builtFloors, 14); assert.equal(m.topSetback, 7);
});
test('zero floors when the footprint is below the minimum plate', () => {
  const m = buildMassing({ ...base, footprint: 2000, minPlate: 2500 });
  assert.equal(m.builtFloors, 0); assert.deepEqual(m.floors, []); assert.equal(m.gfa, 0);
  assert.equal(m.builtHeight, 0); assert.equal(m.stepBacks, 0);
});
test('requested floors round down', () => {
  assert.equal(buildMassing({ ...base, height: 125 }).requestedFloors, 12);
  assert.equal(buildMassing({ ...base, floorHeight: 12 }).requestedFloors, 10);
});
```

- [ ] **Step 2: Run** `node --test tests/massing.test.js`. Expected: FAIL.
- [ ] **Step 3: Implement** `buildMassing` in `js/model/massing.js` following the algorithm above.
- [ ] **Step 4: Run** the same command. Expected: PASS.
- [ ] **Step 5: Commit:** `git add js/model/massing.js tests/massing.test.js && git commit -m "feat(model): massing with stepping modes and viability" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"`

---

### Task 5: Cities and sun (`js/model/cities.js`, `js/model/sun.js`)

**Files:** Create `js/model/cities.js` and `js/model/sun.js`. Test `tests/sun.test.js`.

**Interfaces:**
- Produces from `cities.js`:
  - `CITIES`: an array of `{ id, name, lat, lon, tz }` in §7.1 order: `honolulu`, `miami`, `san-francisco`, `nyc`, `seattle`, with exactly the spec's lat, lon, and zones
  - `getCity(id) → City | undefined`
- Produces from `sun.js` (imports `../../vendor/suncalc/suncalc.js`):
  - `YEAR = 2026`
  - `DAYS = { winter: { label: 'Winter solstice', month: 12, day: 21 }, equinox: { label: 'Spring equinox', month: 3, day: 20 }, summer: { label: 'Summer solstice', month: 6, day: 21 } }`
  - `MIN_ALTITUDE_DEG = 2`
  - `utcOffsetMinutes(timeZone, date) → number`: minutes east of UTC. Use `Intl.DateTimeFormat` with `timeZoneName: 'longOffset'` and parse `GMT±hh:mm`; plain `GMT` means 0.
  - `localToDate(city, dayKey, minutes) → Date`: the instant when the city's clock reads that time on that day. Use the zone's offset at local noon of that date; none of the three days has a DST change.
  - `dateToLocalMinutes(city, dayKey, date) → number` (fractional)
  - `sunWindow(city, dayKey) → { sunrise, sunset, start, end, startMinutes, endMinutes }`. Times come from `getTimes(localNoon, lat, lon, 0, offset)`. `start` = sunrise + 1 h and `end` = sunset − 1 h. `startMinutes = ceil(local(start)/15)·15` and `endMinutes = floor(local(end)/15)·15`.
  - `clampTime(minutes, window) → number`: round to the nearest 15 minutes (ties round up), then clamp to `[startMinutes, endMinutes]`.
  - `sunPosition(city, date) → { altitudeDeg, azimuthDeg }`
  - `towardSun(azimuthDeg) → [sin az, cos az]`: a horizontal unit vector (east, north)
  - `daySamples(city, dayKey, stepMinutes) → Array<{ minutes, date, altitudeDeg, azimuthDeg }>`: every multiple of `stepMinutes` within `[local(start), local(end)]`. Memoized by `city.id|dayKey|step`.
  - `formatClock(minutes) → '2:00 pm'`

- [ ] **Step 1: Write the failing tests:**

```js
const hnl = getCity('honolulu'), nyc = getCity('nyc');
test('city table', () => {
  assert.deepEqual(CITIES.map(c => c.id), ['honolulu', 'miami', 'san-francisco', 'nyc', 'seattle']);
  assert.deepEqual(hnl, { id: 'honolulu', name: 'Honolulu', lat: 21.3069, lon: -157.8583, tz: 'Pacific/Honolulu' });
});
test('UTC offsets follow daylight saving', () => {
  assert.equal(utcOffsetMinutes('Pacific/Honolulu', new Date('2026-12-21T22:00:00Z')), -600);
  assert.equal(utcOffsetMinutes('America/New_York', new Date('2026-03-20T16:00:00Z')), -240);
  assert.equal(utcOffsetMinutes('America/New_York', new Date('2026-12-21T17:00:00Z')), -300);
});
test('local clock time to instant', () => {
  assert.equal(localToDate(hnl, 'winter', 840).toISOString(), '2026-12-22T00:00:00.000Z');
  assert.equal(localToDate(nyc, 'equinox', 480).toISOString(), '2026-03-20T12:00:00.000Z');
});
test('Honolulu winter window is 8:15 am to 4:45 pm on the 15-minute grid', () => {
  const w = sunWindow(hnl, 'winter');
  assert.equal(w.startMinutes, 495); assert.equal(w.endMinutes, 1005);
  near((w.start - w.sunrise) / 60000, 60); near((w.sunset - w.end) / 60000, 60);
});
test('NYC windows use the clock residents see', () => {
  const eq = sunWindow(nyc, 'equinox'); assert.equal(eq.startMinutes, 480); assert.equal(eq.endMinutes, 1080);
  const wi = sunWindow(nyc, 'winter'); assert.equal(wi.startMinutes, 510); assert.equal(wi.endMinutes, 930);
});
test('sun at 2 pm on the Honolulu winter solstice', () => {
  const p = sunPosition(hnl, localToDate(hnl, 'winter', 840));
  near(p.altitudeDeg, 40.17, 0.01); near(p.azimuthDeg, 207.42, 0.01);
});
test('toward-sun vector', () => {
  nearPt(towardSun(180), [0, -1]); nearPt(towardSun(90), [1, 0]); nearPt(towardSun(270), [-1, 0]);
});
test('clampTime snaps and clamps', () => {
  const w = sunWindow(hnl, 'winter');
  assert.equal(clampTime(840, w), 840); assert.equal(clampTime(847, w), 840); assert.equal(clampTime(853, w), 855);
  assert.equal(clampTime(1140, w), 1005); assert.equal(clampTime(0, w), 495);
});
test('every window sample is above 2 degrees', () => {
  for (const c of CITIES) for (const d of Object.keys(DAYS)) {
    const w = sunWindow(c, d), s = daySamples(c, d, 15);
    assert.equal(s[0].minutes, w.startMinutes); assert.equal(s.at(-1).minutes, w.endMinutes);
    assert.ok(s.every(x => x.altitudeDeg > MIN_ALTITUDE_DEG), `${c.id} ${d}`);
  }
});
test('one-minute samples cover the exact window', () => {
  const w = sunWindow(hnl, 'winter'), s = daySamples(hnl, 'winter', 1);
  assert.equal(s[0].minutes, Math.ceil(dateToLocalMinutes(hnl, 'winter', w.start)));
  assert.equal(s.at(-1).minutes, Math.floor(dateToLocalMinutes(hnl, 'winter', w.end)));
});
test('clock labels', () => {
  assert.equal(formatClock(840), '2:00 pm'); assert.equal(formatClock(495), '8:15 am');
  assert.equal(formatClock(720), '12:00 pm'); assert.equal(formatClock(1005), '4:45 pm');
});
```

- [ ] **Step 2: Run** `node --test tests/sun.test.js`. Expected: FAIL.
- [ ] **Step 3: Implement** `cities.js` and `sun.js` with the signatures above.
- [ ] **Step 4: Run** the same command. Expected: PASS.
- [ ] **Step 5: Commit:** `git add js/model/cities.js js/model/sun.js tests/sun.test.js && git commit -m "feat(model): cities and sun window" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"`

---

### Task 6: Shadow geometry (`js/model/shadow.js`)

**Files:** Create `js/model/shadow.js`. Test `tests/shadow.test.js`.

**Interfaces:**
- Consumes: from sun.js, `towardSun` and `MIN_ALTITUDE_DEG`. Also the polygon-clipping default export.
- Types:
  - `Pt = [x, y]`
  - `Box = { corners: Pt[] (convex, counterclockwise, open), z0, z1 }` (world)
  - `Sun = { altitudeDeg, azimuthDeg }`
  - `MultiPoly`: polygon-clipping's output format (polygons → rings → points, with closed rings)
- Produces:
  - `shadowOffset(h, sun) → Pt`: `−h·cot(alt)·towardSun(az)`
  - `convexHull(points) → Pt[]`: monotone chain, counterclockwise, open
  - `boxShadowHull(box, sun, planeZ = 0) → Pt[] | null`: only the part of the box above `planeZ`, with offsets for `(z − planeZ)`. Returns null when `z1 ≤ planeZ`.
  - `groundShadow(boxes, sun) → MultiPoly | null`: the union of hulls. Returns null when `alt < MIN_ALTITUDE_DEG`. Returns `[]` for no boxes.
  - `offsiteShadow(shadow, lotCorners) → MultiPoly`
  - `area(multiPoly) → number`: shoelace, with holes subtracted
  - `pointInConvex(pt, hull) → boolean`: points on the boundary count as inside

- [ ] **Step 1: Write the failing tests:**

```js
const box = { corners: [[-5, -5], [5, -5], [5, 5], [-5, 5]], z0: 0, z1: 10 };
const south45 = { altitudeDeg: 45, azimuthDeg: 180 };
const bbox = mp => { const p = mp.flat(2); const xs = p.map(q => q[0]), ys = p.map(q => q[1]);
  return { minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) }; };

test('shadow points away from the sun', () => nearPt(shadowOffset(10, south45), [0, 10]));
test('10 ft cube under a 45 degree south sun casts a 10 x 20 shadow', () => near(area(groundShadow([box], south45)), 200));
test('zenith sun gives the footprint only', () => near(area(groundShadow([box], { altitudeDeg: 90, azimuthDeg: 0 })), 100));
test('afternoon sun puts the shadow east', () => {
  const b = bbox(groundShadow([box], { altitudeDeg: 30, azimuthDeg: 270 })); near(b.minX, -5); assert.ok(b.maxX > 5);
});
test('winter noon in Honolulu puts the shadow north', () => {
  const c = getCity('honolulu'), w = sunWindow(c, 'winter');
  const sun = sunPosition(c, new Date((w.sunrise.getTime() + w.sunset.getTime()) / 2));
  assert.ok(bbox(groundShadow([box], sun)).maxY > 5);
});
test('an upper floor starts its shadow at its own base offset', () => {
  const s = groundShadow([{ ...box, z0: 10, z1: 20 }], south45);
  near(area(s), 200); near(bbox(s).minY, 5);
});
test('stacked floors count shared shadow once', () => {
  near(area(groundShadow([box, { ...box, z0: 10, z1: 20 }], south45)), 300);
});
test('off-site shadow subtracts the lot', () => {
  const lot = [[-10, -10], [10, -10], [10, 10], [-10, 10]];
  near(area(offsiteShadow(groundShadow([box], south45), lot)), 50);
});
test('non-axis-aligned footprints work (ready for building rotation)', () => {
  const diamond = { corners: [[0, -5], [5, 0], [0, 5], [-5, 0]], z0: 0, z1: 10 };
  near(area(groundShadow([diamond], { altitudeDeg: 90, azimuthDeg: 0 })), 50);
  near(area(groundShadow([diamond], south45)), 150);
});
test('sun below 2 degrees returns null', () => assert.equal(groundShadow([box], { altitudeDeg: 1.5, azimuthDeg: 180 }), null));
test('no boxes, no shadow', () => assert.deepEqual(groundShadow([], south45), []));
test('area subtracts holes', () => {
  near(area([[[[0, 0], [10, 0], [10, 10], [0, 10], [0, 0]], [[4, 4], [4, 6], [6, 6], [6, 4], [4, 4]]]]), 96);
});
test('roof-plane hull ignores the part of a box below the plane', () => {
  assert.equal(boxShadowHull({ ...box, z1: 20 }, south45, 22), null);
  const h = boxShadowHull({ ...box, z1: 30 }, south45, 22);
  near(Math.max(...h.map(p => p[1])), 5 + 8);
});
test('point in convex polygon', () => {
  const sq = [[0, 0], [10, 0], [10, 10], [0, 10]];
  assert.equal(pointInConvex([5, 5], sq), true); assert.equal(pointInConvex([11, 5], sq), false);
  assert.equal(pointInConvex([10, 5], sq), true);
});
```

- [ ] **Step 2: Run** `node --test tests/shadow.test.js`. Expected: FAIL.
- [ ] **Step 3: Implement** `js/model/shadow.js`.
  - `groundShadow` passes all hulls to one `polygonClipping.union(...)` call. Each hull is wrapped as `[[...ring, ring[0]]]`.
- [ ] **Step 4: Run** the same command. Expected: PASS.
- [ ] **Step 5: Commit:** `git add js/model/shadow.js tests/shadow.test.js && git commit -m "feat(model): analytic ground shadows" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"`

---

### Task 7: House in shadow (`js/model/house.js`)

**Files:** Create `js/model/house.js`. Test `tests/house.test.js`.

**Interfaces:**
- Consumes: from shadow.js, `boxShadowHull` and `pointInConvex`. Also `MIN_ALTITUDE_DEG`.
- Produces:
  - `SHADED_THRESHOLD = 13`
  - `roofGrid(corners, n = 5) → Pt[]`: cell centers `c0 + ((i+0.5)/n)·(c1−c0) + ((j+0.5)/n)·(c3−c0)`, i outer and j inner, so `pts[0]` is nearest `c0`
  - `shadedCount(boxes, sun, points, roofZ) → number`
  - `isHouseShaded(boxes, sun, points, roofZ) → boolean`: count ≥ 13
  - `houseMinutes(boxes, samples, points, roofZ) → number`: the number of samples where `isHouseShaded` is true. Samples below `MIN_ALTITUDE_DEG` are skipped.

- [ ] **Step 1: Write the failing tests.** For an 80 × 80 × 120 ft tower with the sun due south at 45°, the roof-plane (22 ft) shadow edge lands at y = 40 + 98 = 138.

```js
const tower = { corners: [[-40, -40], [40, -40], [40, 40], [-40, 40]], z0: 0, z1: 120 };
const sun = { altitudeDeg: 45, azimuthDeg: 180 };
const houseAt = y => [[-15, y], [15, y], [15, y + 40], [-15, y + 40]];

test('roof grid has 25 cell centers', () => {
  const pts = roofGrid(houseAt(100)); assert.equal(pts.length, 25); nearPt(pts[0], [-12, 104]);
});
test('house fully inside the shadow: 25 points', () => assert.equal(shadedCount([tower], sun, roofGrid(houseAt(100)), 22), 25));
test('house fully outside: 0 points', () => assert.equal(shadedCount([tower], sun, roofGrid(houseAt(150)), 22), 0));
test('three rows shaded (15) counts as in shadow', () => {
  assert.equal(shadedCount([tower], sun, roofGrid(houseAt(111)), 22), 15);
  assert.equal(isHouseShaded([tower], sun, roofGrid(houseAt(111)), 22), true);
});
test('two rows shaded (10) does not', () => {
  assert.equal(shadedCount([tower], sun, roofGrid(houseAt(120)), 22), 10);
  assert.equal(isHouseShaded([tower], sun, roofGrid(houseAt(120)), 22), false);
});
test('minutes add up over one-minute samples', () => {
  const s = [sun, sun, { altitudeDeg: 89.9, azimuthDeg: 180 }, sun].map((x, i) => ({ minutes: i, ...x }));
  assert.equal(houseMinutes([tower], s, roofGrid(houseAt(100)), 22), 3);
});
```

- [ ] **Step 2: Run** `node --test tests/house.test.js`. Expected: FAIL.
- [ ] **Step 3: Implement** `js/model/house.js`.
  - Build each box's roof-plane hull once per sample.
  - A point is shaded if it is inside any hull.
- [ ] **Step 4: Run** the same command. Expected: PASS.
- [ ] **Step 5: Commit:** `git add js/model/house.js tests/house.test.js && git commit -m "feat(model): neighbor house minutes in shadow" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"`

---

### Task 8: Metrics, formatting, headline (`js/model/metrics.js`)

**Files:** Create `js/model/metrics.js`. Test `tests/metrics.test.js`.

**Interfaces:**
- Consumes: `Massing` (Task 4) and `Rule` (Task 3).
- Produces: `computeMetrics({ massing, baselineMassing, lotArea, landPrice, efficiency, avgHome }) → Metrics`.
  - `Metrics = { gfa, baselineGfa, net, homes, baselineHomes, far, baselineFar, landPerHome, baselineLandPerHome, builtFloors, requestedFloors, stepBacks }`
  - `homes = floor(gfa·efficiency/avgHome)`, and `landPerHome = homes > 0 ? landPrice·lotArea/homes : null`.
- Produces: `pctChange(value, base) → number | null`. Returns null if base is 0 or either input is null.
- Produces: `fmt` with these formatters:
  - `sqft(x)`: `'68,600 sq ft'`
  - `money(x)`: `'$29,400'`, or `'—'` for null
  - `pct(p)`: `'−11%'`, `'+3%'`, `'0%'`, or `'—'`
  - `far(x)`: `'6.9'`
  - `minutes(m)`: `'1 h 35 min'`, `'1 h'`, `'45 min'`, or `'0 min'`
  - `count(n)`: a signed integer, e.g. `'−8'`, `'+2'`, `'0'`
- Produces: `buildHeadline({ metrics, massing, rule, dayAverage, baselineDayAverage, houseMinutes, baselineHouseMinutes, dayLabel }) → { main, tradeoff }`. Both are HTML strings using only `<strong>`, built from numbers and fixed copy, never user text. `tradeoff` may be null.

**Headline copy** (§8.2). The first case that applies wins:

1. **No floors built:** `No workable building fits these settings: every floor would be smaller than the minimum floor plate.`
2. **The rule is null:** `No height setback applies, so this building is the baseline.`
3. **`massing.topSetback === 0`:** `This setback doesn't change this building. It is no taller than the ${startsAt} ft where the setback starts.`
4. **`gfa === baselineGfa`:** `This setback doesn't change this building. The footprint is already far enough from the yard lines.`
5. **Otherwise:** `This setback removes <strong>${pct}% of the floor area (${homesText})</strong>. In exchange, ${shadowClause}${houseClause} on the ${dayLabel.toLowerCase()}.`
   - `pct`: the rounded absolute percentage.
   - `homesText`: `N homes`, `1 home`, or `less than one home`.
   - `shadowClause`: if `baselineDayAverage ≥ 1`, then `off-site shadow shrinks by <strong>X%</strong>`, where X = round((base − avg)/base·100). Otherwise, `it casts no off-site shadow either way`.
   - `houseClause`:
     - Empty when both minute counts are 0.
     - When they are equal and nonzero: `, and the house behind it still spends <strong>${fmt.minutes(A)}</strong> in shadow`.
     - Otherwise: `, and the house behind it spends <strong>${fmt.minutes(B−A)} less</strong> in shadow (<strong>${fmt.minutes(A)}</strong> instead of <strong>${fmt.minutes(B)}</strong>)`.

**Trade-off line:** null unless case 5 applies and `baselineDayAverage − dayAverage ≥ 1`. The copy is `About <strong>${ratio}</strong> sq ft of housing per sq ft of shadow avoided.`, where ratio = (baselineGfa − gfa)/(shadow avoided). Show 1 decimal below 10, and a whole number with commas otherwise.

- [ ] **Step 1: Write the failing tests:**

```js
const hnl = PRESETS['honolulu-apartment'].rule;
const inp = { lotArea: 10000, lotShape: 'square', yard: 10, footprint: 6400, height: 120, floorHeight: 10, minPlate: 1500, stepping: 'every-floor' };
const massing = buildMassing({ ...inp, rule: hnl }), baselineMassing = buildMassing({ ...inp, rule: null });
const metrics = computeMetrics({ massing, baselineMassing, lotArea: 10000, landPrice: 200, efficiency: 0.8, avgHome: 800 });
const H = o => buildHeadline({ metrics, massing, rule: hnl, dayAverage: 7700, baselineDayAverage: 10000,
  houseMinutes: 130, baselineHouseMinutes: 195, dayLabel: 'Winter solstice', ...o });

test('default metrics', () => {
  assert.equal(metrics.gfa, 68568); assert.equal(metrics.baselineGfa, 76800);
  assert.equal(metrics.homes, 68); assert.equal(metrics.baselineHomes, 76);
  near(metrics.far, 6.8568); near(metrics.landPerHome, 2e6 / 68); assert.equal(metrics.stepBacks, 8);
});
test('formatting and rounding', () => {
  assert.equal(fmt.sqft(68568), '68,600 sq ft'); assert.equal(fmt.money(2e6 / 68), '$29,400');
  assert.equal(fmt.far(6.8568), '6.9'); assert.equal(fmt.pct(pctChange(68568, 76800)), '−11%');
  assert.equal(fmt.pct(-0.2), '0%'); assert.equal(fmt.pct(3.4), '+3%'); assert.equal(fmt.pct(null), '—');
  assert.equal(fmt.minutes(95), '1 h 35 min'); assert.equal(fmt.minutes(60), '1 h');
  assert.equal(fmt.minutes(45), '45 min'); assert.equal(fmt.money(null), '—'); assert.equal(fmt.count(-8), '−8');
});
test('default headline and trade-off', () => {
  const h = H();
  assert.equal(strip(h.main), 'This setback removes 11% of the floor area (8 homes). In exchange, off-site shadow shrinks by 23%, and the house behind it spends 1 h 5 min less in shadow (2 h 10 min instead of 3 h 15 min) on the winter solstice.');
  assert.equal(strip(h.tradeoff), 'About 3.6 sq ft of housing per sq ft of shadow avoided.');
});
test('house clause variants', () => {
  assert.doesNotMatch(strip(H({ houseMinutes: 0, baselineHouseMinutes: 0 }).main), /house/);
  assert.match(strip(H({ houseMinutes: 90, baselineHouseMinutes: 90 }).main), /still spends 1 h 30 min in shadow/);
});
test('no off-site shadow either way', () => {
  const h = H({ dayAverage: 0, baselineDayAverage: 0 });
  assert.match(strip(h.main), /it casts no off-site shadow either way/); assert.equal(h.tradeoff, null);
});
test('headline when nothing changes', () => {
  assert.equal(strip(H({ rule: null }).main), 'No height setback applies, so this building is the baseline.');
  const short = buildMassing({ ...inp, height: 40, rule: hnl });
  assert.match(strip(H({ massing: short }).main), /no taller than the 40 ft/);
  const gap = buildMassing({ ...inp, footprint: 3600, rule: hnl }), gapBase = buildMassing({ ...inp, footprint: 3600, rule: null });
  const gm = computeMetrics({ massing: gap, baselineMassing: gapBase, lotArea: 10000, landPrice: 200, efficiency: 0.8, avgHome: 800 });
  const h = H({ metrics: gm, massing: gap });
  assert.match(strip(h.main), /already far enough from the yard lines/); assert.equal(h.tradeoff, null);
  assert.equal(fmt.pct(pctChange(gm.gfa, gm.baselineGfa)), '0%');
});
test('no-building headline', () => {
  const none = buildMassing({ ...inp, footprint: 2000, minPlate: 2500, rule: hnl });
  const nb = buildMassing({ ...inp, footprint: 2000, minPlate: 2500, rule: null });
  const m = computeMetrics({ massing: none, baselineMassing: nb, lotArea: 10000, landPrice: 200, efficiency: 0.8, avgHome: 800 });
  assert.equal(m.homes, 0); assert.equal(m.landPerHome, null); assert.equal(m.far, 0);
  assert.equal(pctChange(m.gfa, m.baselineGfa), null);
  assert.match(strip(H({ metrics: m, massing: none }).main), /^No workable building fits/);
});
```

- [ ] **Step 2: Run** `node --test tests/metrics.test.js`. Expected: FAIL.
- [ ] **Step 3: Implement** `js/model/metrics.js`. Use `Intl.NumberFormat('en-US')` for commas.
- [ ] **Step 4: Run** the same command. Expected: PASS.
- [ ] **Step 5: Commit:** `git add js/model/metrics.js tests/metrics.test.js && git commit -m "feat(model): metrics, rounding, headline copy" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"`

---

### Task 9: State and share links (`js/model/state.js`, `js/ui/urlstate.js`)

**Files:** Create `js/model/state.js` and `js/ui/urlstate.js`. Test `tests/state.test.js`.

**Interfaces:**
- Consumes: `maxFootprint` (site.js), `PRESETS` and `presetMatching` (rules.js), and `CITIES` (cities.js).
- Produces: `DEFAULT_STATE`, with exactly these values:

```js
{ city: 'honolulu', lotArea: 10000, footprint: 6400, height: 120, landPrice: 200,
  preset: 'honolulu-apartment', startsAt: 40, stepsPer: 10, appliesTo: 'sides-rear', stepping: 'every-floor',
  day: 'winter', time: 840, lotShape: 'square', streetSide: 'S', yard: 10, houseDistance: 15,
  floorHeight: 10, minPlate: 1500, efficiency: 0.8, avgHome: 800 }
```

- Produces: `RANGES`. The first four come from the spec; the rest are this plan's choices.

  | Key | Min | Max | Step |
  |---|---|---|---|
  | `height` | 20 | 400 | 5 |
  | `landPrice` | 25 | 1000 | 5 |
  | `startsAt` | 10 | 120 | 5 |
  | `stepsPer` | 1 | 20 | 0.5 |
  | `yard` | 0 | 20 | 1 |
  | `houseDistance` | 0 | 150 | 5 |
  | `floorHeight` | 8 | 15 | 0.5 |
  | `minPlate` | 500 | 4000 | 100 |
  | `efficiency` | 0.6 | 0.95 | 0.01 |
  | `avgHome` | 400 | 2000 | 50 |

  - `footprint`: `{ step: 1 }`. Its range is `[Math.min(2000, max), max]` with `max = maxFootprint(...)`.
  - `time`: `{ step: 15 }`. It is clamped later by `clampTime`.
- Produces: `OPTIONS`:
  - `lotArea: [5000, 10000, 20000, 40000]`
  - `lotShape: ['square', 'wide', 'long']`
  - `streetSide: ['N', 'E', 'S', 'W']`
  - `appliesTo: ['sides-rear', 'all']`
  - `stepping: ['every-floor', 'every-3', 'single']`
  - `day: ['winter', 'equinox', 'summer']`
  - `preset: ['honolulu-apartment', 'waikiki', 'none', 'custom']`
  - `city`: the city ids
- Produces: `ASSUMPTIONS`, which drives the methodology table and the "?" links. It is an array of `{ key, label, anchor, display(value) }`:
  - `lotShape` 'Lot shape'
  - `streetSide` 'Street side'
  - `yard` 'Required yard'
  - `houseDistance` 'House distance from rear lot line'
  - `floorHeight` 'Floor-to-floor height'
  - `minPlate` 'Minimum floor plate'
  - `efficiency` 'Efficiency (net ÷ gross floor area)'
  - `avgHome` 'Average home size'
  - `landPrice` 'Land price'

  `anchor` = `'assumption-' + kebab(key)`. `display(DEFAULT)` gives: `'Square'`, `'South'`, `'10 ft'`, `'15 ft'`, `'10 ft'`, `'1,500 sq ft'`, `'80%'`, `'800 sq ft'`, `'$200 / sq ft of lot'`.
- Produces: `normalizeState(partial) → State`. Each field falls back to its default on its own:
  - Unknown option → default.
  - Non-numeric → default.
  - Numbers are clamped to their range and rounded to the step: `min + Math.round((v − min)/step)·step`, then `Number(x.toFixed(6))` to drop float noise, so 0.75 stays 0.75.
  - A missing footprint → that lot's max. A given footprint is clamped to its range but **not** rounded to the step, so an exact max such as 6,317.47 survives.
  - `preset`: `'none'` stays `'none'`. Otherwise it becomes `presetMatching(params) ?? 'custom'`.
  - `time`: kept as an integer 0–1439. It is clamped to the window later.
- Produces: `applyChange(state, key, value) → State`:
  - `lotArea`, `lotShape`, or `yard` → footprint resets to the new max.
  - `preset` (not `'custom'`) → copies that preset's params. `'none'` keeps the params.
  - `startsAt`, `stepsPer`, or `appliesTo` → `preset = presetMatching(...) ?? 'custom'`.
  - Every result passes through `normalizeState`.
- Produces from `urlstate.js`:
  - `stateToQuery(state) → string`: no leading `?`. Writes only the fields that differ from `DEFAULT_STATE`. The footprint is written only when it differs from its lot's max by more than 0.5, rounded to whole sq ft.
  - `queryToState(search) → State`
- Query keys:

  | State key | Query key |
  |---|---|
  | city | `city` |
  | lotArea | `lot` |
  | lotShape | `shape` |
  | footprint | `fp` |
  | height | `h` |
  | landPrice | `land` |
  | preset | `rule` |
  | startsAt | `h0` |
  | stepsPer | `n` |
  | appliesTo | `applies` |
  | stepping | `step` |
  | day | `day` |
  | time | `t` |
  | streetSide | `street` |
  | yard | `yard` |
  | houseDistance | `house` |
  | floorHeight | `ff` |
  | minPlate | `plate` |
  | efficiency | `eff` |
  | avgHome | `home` |

- [ ] **Step 1: Write the failing tests:**

```js
test('normalizing the defaults changes nothing', () => assert.deepEqual(normalizeState(DEFAULT_STATE), DEFAULT_STATE));
test('garbage query falls back per field', () => {
  const s = queryToState('?h=abc&city=chicago&land=5000&lot=7000&fp=-5&h0=43&zzz=1');
  assert.equal(s.height, 120); assert.equal(s.city, 'honolulu'); assert.equal(s.landPrice, 1000);
  assert.equal(s.lotArea, 10000); assert.equal(s.footprint, 2000); assert.equal(s.startsAt, 45);
  assert.equal(s.preset, 'custom');
});
test('footprint defaults to and clamps at the lot max', () => {
  assert.equal(normalizeState({ footprint: 9000 }).footprint, 6400);
  near(normalizeState({ lotArea: 20000 }).footprint, maxFootprint(20000, 'square', 10));
  assert.equal(normalizeState({ lotArea: 5000, lotShape: 'wide', footprint: 2500 }).footprint, 2500);
});
test('lot, shape, and yard changes reset the footprint to the max', () => {
  const s = applyChange({ ...DEFAULT_STATE, footprint: 3000 }, 'lotShape', 'wide');
  near(s.footprint, maxFootprint(10000, 'wide', 10));
  near(applyChange(DEFAULT_STATE, 'yard', 15).footprint, 4900);
  near(applyChange(DEFAULT_STATE, 'lotArea', 40000).footprint, 32400);
});
test('presets copy params; editing params finds a match or goes custom', () => {
  const w = applyChange(DEFAULT_STATE, 'preset', 'waikiki'); assert.equal(w.appliesTo, 'all');
  const c = applyChange(DEFAULT_STATE, 'startsAt', 45); assert.equal(c.preset, 'custom');
  assert.equal(applyChange(c, 'startsAt', 40).preset, 'honolulu-apartment');
  const n = applyChange(DEFAULT_STATE, 'preset', 'none'); assert.equal(n.preset, 'none'); assert.equal(n.startsAt, 40);
});
test('share link round trip', () => {
  const s = { ...DEFAULT_STATE, city: 'seattle', height: 200, preset: 'custom', startsAt: 45, stepping: 'single',
              day: 'summer', time: 600, streetSide: 'W', efficiency: 0.75, footprint: 5000 };
  assert.deepEqual(queryToState('?' + stateToQuery(s)), s);
});
test('the default state writes an empty query', () => assert.equal(stateToQuery(DEFAULT_STATE), ''));
test('assumption list matches the defaults', () => {
  const show = Object.fromEntries(ASSUMPTIONS.map(a => [a.key, a.display(DEFAULT_STATE[a.key])]));
  assert.equal(show.yard, '10 ft'); assert.equal(show.minPlate, '1,500 sq ft'); assert.equal(show.efficiency, '80%');
  assert.equal(ASSUMPTIONS.find(a => a.key === 'houseDistance').anchor, 'assumption-house-distance');
});
```

- [ ] **Step 2: Run** `node --test tests/state.test.js`. Expected: FAIL.
- [ ] **Step 3: Implement** `js/model/state.js` and `js/ui/urlstate.js`. Use `URLSearchParams`; no DOM access.
- [ ] **Step 4: Run** the same command. Expected: PASS.
- [ ] **Step 5: Commit:** `git add js/model/state.js js/ui/urlstate.js tests/state.test.js && git commit -m "feat: state defaults, change rules, share links" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"`

---

### Task 10: Scenario pipeline (`js/model/scenario.js`)

**Files:** Create `js/model/scenario.js`. Test `tests/scenario.test.js`.

**Interfaces:**
- Consumes: everything in Tasks 2–9.
- Produces these functions:
  - `buildGeometry(state) → Geometry`
  - `dayStats(geometry, samples15, samples1) → { dayAverage, baselineDayAverage, houseMinutes, baselineHouseMinutes }`
  - `momentShadow(geometry, sun) → { now, baselineNow, offsiteNow, baselineOffsiteNow, houseShadedNow }`
  - `computeDay(state) → DayResult`
  - `computeMoment(state, day) → ScenarioResult`
  - `computeScenario(state) → ScenarioResult`
  - `dayKey(state) → string`: JSON of the normalized state without `time`
- `Geometry = { site, massing, baselineMassing, floorBoxes, baselineFloorBoxes, boxes, baselineBoxes, droppedBoxes, roofPoints }`
  - `site = { lot: { width, depth, area }, rotationDeg, lotCorners, yardCorners, streetBand, house: { corners, height: 22 }, maxFootprint }`. All corners are in world coordinates and counterclockwise.
  - `streetBand` is a 30 ft band just outside the front lot line, the lot's width.
  - `floorBoxes` holds one `Box` per built floor, for drawing.
  - `boxes` merges consecutive floors with identical rects into one `Box`, for shadows.
  - `droppedBoxes` holds only dropped floors with area > 0.
- `DayResult = { state, city, geometry, window, metrics, dayStats, headline }`
  - `state` is normalized.
  - `window` is `sunWindow(...)` plus `startLabel` and `endLabel`.
  - The headline uses the day averages and house minutes.
- `ScenarioResult = { ...DayResult, sun: { date, timeMinutes, timeLabel, altitudeDeg, azimuthDeg }, shadow: { now, baselineNow, offsiteNow, baselineOffsiteNow, dayAverage, baselineDayAverage }, house: { minutes, baselineMinutes, shadedNow } }`
  - `timeMinutes = clampTime(state.time, window)`.
  - When there are no boxes, `offsiteNow` is 0 and `now` is `[]`.
  - The day average is the mean off-site area over the 15-minute samples. Samples below 2° are skipped; if none remain, it is 0.

- [ ] **Step 1: Write the failing tests:**

```js
test('default scenario end to end', () => {
  const r = computeScenario(DEFAULT_STATE);
  assert.equal(r.metrics.gfa, 68568); assert.equal(r.sun.timeMinutes, 840); assert.equal(r.sun.timeLabel, '2:00 pm');
  near(r.sun.altitudeDeg, 40.17, 0.01);
  assert.equal(r.geometry.floorBoxes.length, 12); assert.equal(r.geometry.boxes.length, 9);
  assert.ok(r.shadow.offsiteNow > 0 && r.shadow.offsiteNow < r.shadow.baselineOffsiteNow);
  assert.ok(r.shadow.dayAverage < r.shadow.baselineDayAverage);
  assert.ok(r.house.minutes <= r.house.baselineMinutes);
  assert.match(strip(r.headline.main), /^This setback removes 11% of the floor area \(8 homes\)/);
});
test('turning the street side and the sun together changes nothing', () => {
  const c = getCity('honolulu'), s15 = daySamples(c, 'winter', 15), s1 = daySamples(c, 'winter', 1);
  const ref = dayStats(buildGeometry(DEFAULT_STATE), s15, s1);
  for (const side of ['E', 'N', 'W']) {
    const th = STREET_ROTATION[side];
    const turn = s => s.map(x => ({ ...x, azimuthDeg: (x.azimuthDeg - th + 360) % 360 }));
    const got = dayStats(buildGeometry({ ...DEFAULT_STATE, streetSide: side }), turn(s15), turn(s1));
    near(got.dayAverage, ref.dayAverage, 1e-6); near(got.baselineDayAverage, ref.baselineDayAverage, 1e-6);
    assert.equal(got.houseMinutes, ref.houseMinutes); assert.equal(got.baselineHouseMinutes, ref.baselineHouseMinutes);
  }
});
test('time outside the window clamps to its edge', () => {
  const r = computeScenario({ ...DEFAULT_STATE, time: 1140 });
  assert.equal(r.sun.timeMinutes, 1005); assert.equal(r.sun.timeLabel, '4:45 pm');
});
test('no workable building stays finite', () => {
  const r = computeScenario({ ...DEFAULT_STATE, footprint: 2000, minPlate: 2500 });
  assert.equal(r.metrics.builtFloors, 0); assert.deepEqual(r.geometry.boxes, []);
  assert.equal(r.shadow.offsiteNow, 0); assert.equal(r.house.minutes, 0); assert.equal(r.headline.tradeoff, null);
});
test('Seattle winter 400 ft stays finite', () => {
  const r = computeScenario({ ...DEFAULT_STATE, city: 'seattle', height: 400, time: 0 });
  assert.equal(r.sun.timeMinutes, r.window.startMinutes);
  assert.ok(Number.isFinite(r.shadow.offsiteNow) && r.shadow.offsiteNow > 100000);
});
test('day key ignores the time', () => assert.equal(dayKey({ ...DEFAULT_STATE, time: 600 }), dayKey(DEFAULT_STATE)));
test('fast enough to feel instant', () => {
  const day = computeDay(DEFAULT_STATE);
  let t = performance.now(); for (let i = 0; i < 20; i++) computeMoment({ ...DEFAULT_STATE, time: 495 + 15 * i }, day);
  assert.ok((performance.now() - t) / 20 < 20, 'moment < 20 ms');
  t = performance.now(); computeDay({ ...DEFAULT_STATE, height: 125 }); assert.ok(performance.now() - t < 250, 'day < 250 ms');
});
```

- [ ] **Step 2: Run** `node --test tests/scenario.test.js`. Expected: FAIL.
- [ ] **Step 3: Implement** `js/model/scenario.js`.
  - Turn local rects into world corners with `toWorld`. Rotation keeps the corners counterclockwise.
  - The house's local rect comes from `housePlacement(lot.depth, houseDistance)`. Roof points come from `roofGrid(house.corners)`.
- [ ] **Step 4: Run** `npm test`. Expected: every test file passes.
- [ ] **Step 5: Commit:** `git add js/model/scenario.js tests/scenario.test.js && git commit -m "feat(model): scenario pipeline (day/moment split)" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"`

---

### Task 11: Python cross-check (`tools/verify/`)

**Files:** Create `tools/verify/environment.yml`, `tools/verify/export_cases.js`, and `tools/verify/verify.py`.

**Interfaces:**
- Consumes: `computeDay`, `computeMoment`, `daySamples`, `sunWindow`, and `DEFAULT_STATE`.
- Produces: `tools/verify/cases.json` (gitignored) and a pass/fail exit code.

**Environment** (`environment.yml`): name `shadow-verify`, channel `conda-forge`, with `python=3.12`, `pvlib`, `shapely>=2`, `numpy`, and `pandas`.

**Export** (`node tools/verify/export_cases.js`):
- **Scenarios:**
  - A: defaults.
  - B: defaults with `stepping: 'single'`.
  - C: `preset: 'waikiki'`, `height: 200`, `lotArea: 20000`, `lotShape: 'wide'`, `streetSide: 'W'`.
  - D: `preset: 'custom'`, `startsAt: 45`, `stepsPer: 15`, `height: 300`, `lotArea: 40000`, `lotShape: 'long'`, `streetSide: 'E'`, `stepping: 'every-3'`.
- **Grid:** each scenario × 5 cities × 3 days × times `{startMinutes, 600, 720, 840, endMinutes}` (clamped, with duplicates dropped).
- **Per case:** `{ scenario, city, lat, lon, day, iso, js: { altitudeDeg, azimuthDeg, shadowArea, offsiteArea }, boxes, lotCorners }`.
- **Per scenario × city × day:** `{ houseCorners, roofZ: 22, boxes, windowStartIso, windowEndIso, sunriseIso, sunsetIso, jsMinutes, minuteSamples: [{ iso, altitudeDeg, azimuthDeg }] }`.

**Checks** (`verify.py`). Each check prints its worst case. Exit 1 if any fails.
1. Sun: pvlib `get_solarposition(method='nrel_numpy')`, comparing `apparent_elevation` and `azimuth` with JS. Both must be within 0.5° wherever altitude ≥ 5°. Wrap azimuth differences into ±180°.
2. Sunrise and sunset vs. `pvlib.solarposition.sun_rise_set_transit_spa`: within 2 minutes.
3. Areas: rebuild each box's hull in shapely from the JS sun angles, then `unary_union`, `difference(lot)`, and `.area`. Relative difference ≤ 0.5%.
4. House, grid replica: an independent shapely version of the 5 × 5 roof-grid, 13-point rule, using the JS minute samples. Must be within 2 minutes of `jsMinutes`.
5. House, exact: the roof-plane hull union ∩ roof polygon, with shaded fraction ≥ 0.5. Must be within 15 minutes of `jsMinutes`. This difference is the grid approximation, so record the largest gap.

- [ ] **Step 1:** Write `environment.yml`, then run `conda env create -f tools/verify/environment.yml`. Expected: the env `shadow-verify` is created.
- [ ] **Step 2:** Write `export_cases.js`, then run `node tools/verify/export_cases.js`. Expected: it prints the case counts (300 sun cases before dedup), and `tools/verify/cases.json` exists.
- [ ] **Step 3:** Write `verify.py`, then run `conda run -n shadow-verify python tools/verify/verify.py`. Expected: five check lines and `ALL CHECKS PASSED`.
  - If a check fails, debug the JS model (superpowers:systematic-debugging). Do not loosen a tolerance.
- [ ] **Step 4:** Save the printed summary (worst errors per check) into `tools/verify/LAST_RUN.md`. Task 14's verification section quotes it.
- [ ] **Step 5: Commit:** `git add tools/verify && git commit -m "test: Python cross-check against pvlib and shapely" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"`

---

### Task 12: Simulator page, sidebar, and outputs (no 3D yet)

**Files:** Create `index.html`, `css/style.css`, `js/ui/controls.js`, `js/ui/outputs.js`, `js/main.js`, and `.claude/launch.json`.

**Interfaces:**
- Consumes: `computeDay`, `computeMoment`, and `dayKey` (Task 10). `DEFAULT_STATE`, `RANGES`, `OPTIONS`, `ASSUMPTIONS`, and `applyChange` (Task 9). `stateToQuery` and `queryToState`. `PRESETS`, `CITIES`, `DAYS`, `fmt`, and `pctChange`.
- Produces:
  - `createControls(root, { onChange(key, value), onPlayToggle(), onCopyLink() }) → { render(state, result) }`
  - `createOutputs(root) → { render(result) }`
  - `#view`: an empty element that Task 13 mounts into
  - In `main.js`: `scene` starts as `null`, and every update calls `scene?.update(result)`

**Page** (§5.1, §8):
- Slim header.
- Title *"How Much Shade Does a Height Setback Buy?"* and the spec's subtitle.
- An opener paragraph of 120–180 words covering the three §5.1 points, in plain language.
- `.sim` grid: the sidebar takes 1/3 and `#view` 2/3. Below 900 px they stack, sidebar first.
- `#outputs`.
- The line "How this works: assumptions, rules, and sources →", linking to `methodology.html`.

**Sidebar** (§8.1 order). Every control is a native input with a visible `<label>` and a live readout.
- **Location:** a select.
- **Lot size:** a select.
- **Footprint:** a range with min `Math.min(2000, max)`, max `result.geometry.site.maxFootprint`, and step 1. Readout `fmt.sqft`-style to the nearest 10, plus "(max for this lot)" when within 1 sq ft of the max.
- **Height:** readout "120 ft (12 floors)".
- **Land price:** readout "$200 / sq ft of lot".
- **Height setback:**
  - Presets: segmented buttons with `aria-pressed`. A "Custom" tag shows when the preset is custom.
  - "Starts at", "Steps back" ("1 ft for every 10 ft of height"), and an "Applies to" radio. These three are disabled when the preset is None.
  - "How it steps back": a 3-way segmented control.
- **Sun:**
  - Day: a select.
  - Time: a range over `[window.startMinutes, window.endMinutes]` in steps of 15, with a `formatClock` readout and a ▶/❚❚ play button.
- **Assumptions:** a `<details>` element, closed by default.
  - One control per `ASSUMPTIONS` entry other than land price. Each has a "?" link to `methodology.html#<anchor>`.
  - A "What are these? →" link to `methodology.html#assumptions`.
- **Copy link:** a button that writes `location.href` to the clipboard and shows "Copied" for 2 s.

**Outputs:**
- The headline `main` and `tradeoff`, inserted as HTML. They contain only `<strong>`.
- Nine tiles with `data-tile` set to `gfa`, `homes`, `floors`, `far`, `land`, `shadow-now`, `shadow-day`, `house`, and `step-backs`. Each shows a value and a delta, as below.

  | Tile | Value | Delta |
  |---|---|---|
  | `homes` | count | `'−8 (−11%)'` |
  | `floors` | `'12 / 12'` | `'all built'` or `'−N too small to build'` |
  | `house` | `fmt.minutes` | `'−65 min'` |
  | `step-backs` | count | `'baseline: 0'` |
  | All others | `fmt` value | `fmt.pct(pctChange(...))` |

- When `builtFloors === 0`, every value shows "—".

**main.js:**
- Start with `state = queryToState(location.search)`.
- Cache `computeDay` by `dayKey`.
- `update()` runs `computeMoment` and renders the controls and outputs. It then calls `history.replaceState`, **debounced by 300 ms** (Safari throws after 100 calls in 30 s).
- Play advances `time` by 15 minutes every ~(10 000 ms ÷ the number of samples). It recomputes only the moment and stops at `endMinutes`; when it starts at the end, it jumps to `startMinutes` first.

**Preview:** `.claude/launch.json` defines one configuration, `static`, running `%USERPROFILE%\miniconda3\python.exe -m http.server 8000` on port 8000.

- [ ] **Step 1:** Write the five files and the launch config.
- [ ] **Step 2:** Start the `static` preview and open `http://localhost:8000/`. Check that the console has no errors. Then check the following, with `read_page` or JS evaluation:
  - The `gfa` tile reads `68,600 sq ft` with delta `−11%`, and the `homes` tile reads `68` with `−8 (−11%)`.
  - The headline starts "This setback removes 11% of the floor area (8 homes)".
  - Choosing "Single step" makes `gfa` read `62,500 sq ft` (`−19%`).
  - Changing the lot shape to Wide resets the footprint readout to "6,320 sq ft (max for this lot)".
  - Picking Waikīkī and then dragging "Starts at" shows "Custom".
  - After 300 ms the URL has `step=single…`; reloading that URL restores the same tiles.
  - At 375 px wide (resize to the mobile preset), the sidebar stacks above the view. Reset the viewport afterward.
- [ ] **Step 3: Commit:** `git add index.html css js/ui js/main.js .claude/launch.json && git commit -m "feat(ui): simulator page, sidebar, outputs, share links" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"`

---

### Task 13: Isometric 3D view (`js/view/scene.js`)

**Files:** Create `js/view/scene.js`. Modify `js/main.js` to mount it on `#view`.

**Interfaces:**
- Consumes: the `ScenarioResult` from Task 10, using its `geometry` boxes and corners, `shadow.now`, `shadow.baselineNow`, `house.shadedNow`, and `sun`. Also `towardSun`.
- Produces: `createScene(container) → { update(result), resetView(), dispose() }`. When WebGL is unavailable, the container shows "The 3D view needs WebGL. The numbers below still work." and `update` does nothing.

**Decisions** (§6, §8.3). Styling and camera tuning beyond these are the builder's call.
- **Axes:** z is up (`camera.up = (0, 0, 1)`). The scene uses world feet directly.
- **Camera:** an `OrthographicCamera` at isometric elevation 35.264°. By default it looks from the **north-west**, so the rear (north) wall, where the default setback steps back, and the neighbor house face the viewer.
  - Dragging changes only the camera's azimuth.
  - The wheel and a two-pointer pinch change `camera.zoom`, clamped.
  - A "Reset view" button sits over the view.
  - Auto-fit frames the lot, the house, and the building's height, not the shadow. It refits when that extent changes by more than 25%, or on reset.
- **Rendering:** on demand. Render once after `update` and after each interaction; no continuous loop.
- **Ground:**
  - A large light plane.
  - A grid every 50 ft (a `GridHelper` rotated to the XY plane).
  - A north arrow with an "N" label.
  - The lot outline, a dashed yard line, and a gray street band.
- **Building:** one mesh per `floorBoxes` entry, extruded from its corners (`ExtrudeGeometry`, depth = z1 − z0), using `MeshLambertMaterial` and thin `EdgesGeometry` floor lines.
  - Light: a `DirectionalLight` placed along `towardSun` at the sun's altitude, plus an ambient light. No shadow maps.
- **Ghosts:**
  - The baseline box at the requested height: transparent (opacity ≈ 0.12, `depthWrite: false`) with edges.
  - `droppedBoxes`: red, translucent, with an HTML label "too small to build" when present.
- **Shadow:**
  - `shadow.now` drawn as a `ShapeGeometry`. In each polygon the first ring is the outline and the rest are holes. Dark gray at opacity ≈ 0.35, at z = 0.05.
  - `shadow.baselineNow` drawn as a dashed outline (`LineDashedMaterial` plus `computeLineDistances`).
- **House:** a 30 × 40 × 22 ft flat-roofed box. It darkens and shows an HTML "in shadow" label when `house.shadedNow` is true, so the picture matches the minute count.
- **Sun:** a small marker along the sun's direction, plus a corner readout: "Sun 40° above the horizon, from the SSW (207°)", using a 16-point compass.
- **Updates:** rebuild the building, ghosts, and shadow meshes on each `update`, disposing the old geometries and materials. The ground is built once.

- [ ] **Step 1:** Write `scene.js` and mount it from `main.js`.
- [ ] **Step 2:** In the preview, check each of the following, using screenshots:
  - Defaults: a stepped rear wall faces the viewer.
  - The shadow falls toward the north-north-east.
  - A dashed baseline outline extends beyond the shadow.
  - The house sits behind the building.
  - Dragging the time slider moves the shadow smoothly, and the house's "in shadow" label toggles.
  - Single step shows one setback, and the ghost shows the removed volume.
  - `lot=5000&h=400` shows a red "too small to build" ghost.
  - A drag rotates the view, the wheel zooms, and Reset view restores it.
  - `city=seattle&h=400&t=0` frames the building and doesn't zoom out to the whole shadow.
  - The console has no errors.
- [ ] **Step 3: Commit:** `git add js/view/scene.js js/main.js && git commit -m "feat(view): isometric three.js scene" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"`

---

### Task 14: Methodology page (`methodology.html`)

**Files:** Create `methodology.html`. Test `tests/methodology.test.js`. Modify `css/style.css` if needed.

**Interfaces:**
- Consumes: `ASSUMPTIONS` and `DEFAULT_STATE` (Task 9), `PRESETS` (Task 3), `tools/verify/LAST_RUN.md` (Task 11), and the anchor list in Global Constraints.

**Content.** Static HTML in the ten §5.2 sections, with prose written per the spec. The sections must include:
- An inline SVG cross-section of the slanted plane: the yard line, 40 ft, and a 10:1 slope.
- Each preset with its citation and code link.
- The §7.4 structural note.
- The single-step "toy case" explanation.
- Assumptions:
  - A table with one `<tr id="assumption-…">` per `ASSUMPTIONS` entry. Its default cell is `<td data-default="<key>">` holding exactly `display(DEFAULT_STATE[key])`.
  - Waikīkī's larger real front yards.
  - The street-side explanation.
  - Why the land price doesn't affect the % change in land cost per home.
- The §7.7 off-site definition.
- The §7.8 house definition.
- Limitations, including that a FAR cap can bind first, and that the house doesn't block the ground shadow.
- The verification results, quoting `LAST_RUN.md`.
- The §14 sources.
- A repository link placeholder: `https://github.com/<owner>/shadow-study`. Task 15 fills it in after the user confirms the repo.
- A "Last updated 2026-12-11" line.

- [ ] **Step 1: Write the failing test.** Read the file with `fs.readFileSync` and use regex; no DOM library.

```js
const html = readFileSync(new URL('../methodology.html', import.meta.url), 'utf8');
test('every section anchor exists', () => {
  for (const id of ['what-it-does', 'rules', 'stepping', 'assumptions', 'sun-and-shadow', 'outputs',
                    'limitations', 'verification', 'sources', 'repository'])
    assert.match(html, new RegExp(`id="${id}"`), id);
});
test('assumption rows match the simulator defaults', () => {
  for (const a of ASSUMPTIONS) {
    assert.match(html, new RegExp(`id="${a.anchor}"`), a.anchor);
    const m = html.match(new RegExp(`data-default="${a.key}"[^>]*>([^<]*)<`));
    assert.equal(m?.[1].trim(), a.display(DEFAULT_STATE[a.key]), a.key);
  }
});
test('every preset citation appears', () => {
  for (const p of Object.values(PRESETS)) if (p.citation) assert.ok(html.includes(p.citation), p.id);
});
test('no scripts from vendor on this page', () => assert.doesNotMatch(html, /vendor\//));
```

- [ ] **Step 2: Run** `node --test tests/methodology.test.js`. Expected: FAIL (the file is missing).
- [ ] **Step 3:** Write `methodology.html`.
- [ ] **Step 4: Run** `npm test`. Expected: all pass. Then, in the preview:
  - Every "?" link and "What are these? →" lands on its anchor.
  - The header links work in both directions.
  - The page reads well at 375 px.
- [ ] **Step 5: Commit:** `git add methodology.html tests/methodology.test.js css/style.css && git commit -m "docs: methodology page" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"`

---

### Task 15: README, final verification, deployment gate

**Files:** Create `README.md`. Modify `methodology.html` (the repository link) after the user confirms.

- [ ] **Step 1:** Write `README.md` covering:
  - what the tool is
  - running it locally (`python -m http.server 8000`, or any static server)
  - `npm test`
  - the Python cross-check (the three commands from Task 11)
  - the `tools/vendor.sh` vendoring
  - a link to the spec
- [ ] **Step 2: Fresh verification.**
  - Run `npm test`. Expected: all pass.
  - Run `node tools/verify/export_cases.js`, then `conda run -n shadow-verify python tools/verify/verify.py`. Expected: `ALL CHECKS PASSED`.
  - Re-run the Task 12 and 13 browser checks once, end to end.
- [ ] **Step 3: Commit:** `git add README.md && git commit -m "docs: README" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"`
- [ ] **Step 4: Stop and ask the user** before any outward-facing step. These are creating a public GitHub repository named `shadow-study` under their account, pushing `main`, and turning on Pages from the `main` root. Do them only on an explicit yes.
  - After a yes: run `gh repo create shadow-study --public --source . --push`, then enable Pages (`gh api -X POST repos/<owner>/shadow-study/pages -f "source[branch]=main" -f "source[path]=/"`).
  - Fill in the methodology repository link, commit, and push.
  - Open the Pages URL and confirm both pages load with no console errors.
