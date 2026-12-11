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
