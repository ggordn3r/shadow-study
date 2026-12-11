import test from 'node:test';
import assert from 'node:assert/strict';
import { near } from './helpers.js';
import { buildMassing } from '../js/model/massing.js';
import { PRESETS } from '../js/model/rules.js';
import { maxFootprint } from '../js/model/site.js';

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
test('every 5 floors: 5 ft for floors 5-9, 8 ft for 10-12, 65,674 sq ft', () => {
  const m = buildMassing({ ...base, stepping: 'every-5' });
  assert.deepEqual(m.floors.map(f => f.area),
    [6400, 6400, 6400, 6400, 5250, 5250, 5250, 5250, 5250, 4608, 4608, 4608]);
  assert.equal(m.gfa, 65674); assert.equal(m.stepBacks, 2);
});
test('every 10 floors: one block covers all 8 affected floors of the default, like single step', () => {
  const m = buildMassing({ ...base, stepping: 'every-10' });
  assert.equal(m.gfa, 62464); assert.equal(m.stepBacks, 1);
});
test('every 10 floors at 200 ft: 10 ft for floors 5-14, 16 ft for 15-20', () => {
  const m = buildMassing({ ...base, height: 200, stepping: 'every-10' });
  assert.equal(m.builtFloors, 20); assert.equal(m.topSetback, 16);
  assert.equal(m.gfa, 86032); assert.equal(m.stepBacks, 2);
  assert.equal(buildMassing({ ...base, height: 200, stepping: 'single' }).gfa, 74752);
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
test('floors below the plane match the baseline exactly on non-square lots', () => {
  // A few ulps of gap used to leak in as a ~1e-15 ft inset, so the floor areas differed by ~1e-12.
  for (const [lotArea, lotShape, yard] of [[5000, 'wide', 10], [10000, 'long', 7], [10000, 'long', 10], [10000, 'long', 13]]) {
    const args = { ...base, lotArea, lotShape, yard, footprint: maxFootprint(lotArea, lotShape, yard) };
    for (const height of [30, 40, 120]) {
      const a = buildMassing({ ...args, height }), b = buildMassing({ ...args, height, rule: null });
      const low = a.floors.filter(f => f.setback === 0);
      assert.deepEqual(low.map(f => f.area), b.floors.slice(0, low.length).map(f => f.area), `${lotArea} ${lotShape} ${yard} ${height}`);
      if (height <= 40) assert.equal(a.gfa, b.gfa);
    }
  }
});
