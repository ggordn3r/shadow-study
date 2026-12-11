// Massing: turns lot, footprint, height and a setback rule into the floors actually built.
// Pure module (no DOM). Local frame: street on -y, lot centered on the origin, feet.
import { lotDims, buildingRect } from './site.js';
import { topSetback, setbackAt, affectedEdges } from './rules.js';

// Floors per step for each "How it steps back" option. 'single' is not a block size:
// every affected floor takes the full top setback D.
const STEP_BLOCK = { 'every-floor': 1, 'every-3': 3, 'every-5': 5, 'every-10': 10 };

// Raw setback for each floor index in [from, to) under a plane for a building of height H.
function floorSetbacks(rule, stepping, H, f, from, to) {
  const out = [];
  if (!rule) {
    for (let i = from; i < to; i++) out.push(0);
    return out;
  }
  const affected = i => (i + 1) * f > rule.startsAt;
  const raw = i => (affected(i) ? setbackAt(rule, H, (i + 1) * f) : 0);
  if (stepping === 'single') {
    const top = topSetback(rule, H);
    for (let i = from; i < to; i++) out.push(affected(i) ? top : 0);
  } else if ((STEP_BLOCK[stepping] ?? 1) > 1) {
    // Blocks of n affected floors, starting at the first affected floor.
    // Each block uses its deepest setback, which is its top floor's.
    const n = STEP_BLOCK[stepping];
    let first = 0;
    while (!affected(first)) first++;
    for (let i = from; i < to; i++) {
      if (!affected(i)) { out.push(0); continue; }
      const start = first + n * Math.floor((i - first) / n);
      let s = 0;
      for (let j = start; j < Math.min(start + n, Math.round(H / f)); j++) if (affected(j)) s = Math.max(s, raw(j));
      out.push(s);
    }
  } else {
    for (let i = from; i < to; i++) out.push(raw(i));
  }
  return out;
}

function layoutFloors({ rule, stepping, f, H, from, to, lot, base, yard }) {
  const edges = rule ? affectedEdges(rule) : new Set();
  const gapX = (lot.width - base.width) / 2;
  const gapY = (lot.depth - base.depth) / 2;
  // inset = max(0, yard + s - gap). The gap comes from a subtraction, so an inset under 1e-9 ft is
  // float noise, not a setback: snap it to 0 so floors below the plane match the baseline exactly.
  const inset = (edge, s) => {
    if (!edges.has(edge)) return 0;
    const v = yard + s - (edge === 'left' || edge === 'right' ? gapX : gapY);
    return v > 1e-9 ? v : 0;
  };
  const setbacks = floorSetbacks(rule, stepping, H, f, from, to);
  const floors = [];
  for (let i = from; i < to; i++) {
    const s = setbacks[i - from];
    let xmin = -base.width / 2 + inset('left', s);
    let xmax = base.width / 2 - inset('right', s);
    let ymin = -base.depth / 2 + inset('front', s);
    let ymax = base.depth / 2 - inset('rear', s);
    if (xmax < xmin) xmin = xmax = (xmin + xmax) / 2;
    if (ymax < ymin) ymin = ymax = (ymin + ymax) / 2;
    floors.push({
      index: i, z0: i * f, z1: (i + 1) * f, setback: s,
      rect: { xmin, xmax, ymin, ymax }, area: (xmax - xmin) * (ymax - ymin),
    });
  }
  return floors;
}

export function buildMassing({ lotArea, lotShape, yard, footprint, height, floorHeight, minPlate, rule, stepping }) {
  const lot = lotDims(lotArea, lotShape);
  const { width, depth, e } = buildingRect(lotArea, lotShape, yard, footprint);
  const base = { width, depth, e };
  const f = floorHeight;
  const requestedFloors = Math.floor(height / f + 1e-9);
  const ctx = { rule, stepping, f, lot, base, yard };

  let n = requestedFloors;
  let floors = layoutFloors({ ...ctx, H: n * f, from: 0, to: n });
  while (n > 0 && !floors.every(fl => fl.area >= minPlate)) {
    n--;
    floors = layoutFloors({ ...ctx, H: n * f, from: 0, to: n });
  }

  const droppedFloors = n < requestedFloors
    ? layoutFloors({ ...ctx, H: requestedFloors * f, from: n, to: requestedFloors })
    : [];

  const r = (a, b) => a.xmin === b.xmin && a.xmax === b.xmax && a.ymin === b.ymin && a.ymax === b.ymax;
  let stepBacks = 0;
  for (let i = 1; i < floors.length; i++) if (!r(floors[i].rect, floors[i - 1].rect)) stepBacks++;

  return {
    lot, base, requestedFloors, builtFloors: n, builtHeight: n * f,
    topSetback: rule ? topSetback(rule, n * f) : 0,
    floors, droppedFloors, gfa: floors.reduce((a, fl) => a + fl.area, 0), stepBacks,
  };
}
