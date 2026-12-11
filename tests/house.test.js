import test from 'node:test';
import assert from 'node:assert/strict';
import { nearPt } from './helpers.js';
import { SHADED_THRESHOLD, roofGrid, shadedCount, isHouseShaded, houseMinutes } from '../js/model/house.js';

const tower = { corners: [[-40, -40], [40, -40], [40, 40], [-40, 40]], z0: 0, z1: 120 };
const sun = { altitudeDeg: 45, azimuthDeg: 180 };
const houseAt = y => [[-15, y], [15, y], [15, y + 40], [-15, y + 40]];

test('threshold is 13', () => assert.equal(SHADED_THRESHOLD, 13));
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
test('samples below the minimum altitude are skipped', () => {
  const low = { minutes: 0, altitudeDeg: 1, azimuthDeg: 180 };
  assert.equal(houseMinutes([tower], [low], roofGrid(houseAt(100)), 22), 0);
});
