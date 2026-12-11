import test from 'node:test';
import assert from 'node:assert/strict';
import { near, nearPt } from './helpers.js';
import {
  shadowOffset, convexHull, boxShadowHull, groundShadow, offsiteShadow, area, pointInConvex,
} from '../js/model/shadow.js';
import { getCity } from '../js/model/cities.js';
import { sunWindow, sunPosition } from '../js/model/sun.js';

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
test('convexHull drops collinear points and duplicates', () => {
  const h = convexHull([[0, 0], [5, 0], [10, 0], [10, 10], [0, 10], [0, 0], [5, 5]]);
  assert.equal(h.length, 4);
});
