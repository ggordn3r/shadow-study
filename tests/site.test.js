import test from 'node:test';
import assert from 'node:assert/strict';
import { near, nearPt } from './helpers.js';
import { LOT_SHAPES, STREET_ROTATION, HOUSE, lotDims, maxFootprint, buildingRect, toWorld, housePlacement } from '../js/model/site.js';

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
test('the largest footprint never has a negative gap, even with float noise', () => {
  // Non-square lots at the largest footprint used to give e a few ulps below zero.
  for (const [a, shape, yard] of [[5000, 'wide', 10], [10000, 'long', 7], [10000, 'long', 10], [10000, 'long', 13]]) {
    const r = buildingRect(a, shape, yard, maxFootprint(a, shape, yard));
    assert.equal(r.e, 0, `${a} ${shape} ${yard}`);
  }
});
