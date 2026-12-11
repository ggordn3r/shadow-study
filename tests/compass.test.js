import test from 'node:test';
import assert from 'node:assert/strict';
import { compassPoint, sunReadout } from '../js/view/compass.js';

test('compass points split at the half-way azimuths', () => {
  assert.equal(compassPoint(0), 'N');
  assert.equal(compassPoint(11.24), 'N');
  assert.equal(compassPoint(11.25), 'NNE');
  assert.equal(compassPoint(180), 'S');
  assert.equal(compassPoint(207), 'SSW');
  assert.equal(compassPoint(348.74), 'NNW');
  assert.equal(compassPoint(348.75), 'N');
  assert.equal(compassPoint(359.6), 'N');
  assert.equal(compassPoint(-10), 'N');
  assert.equal(compassPoint(370), 'N');
});

test('the sun readout names the compass point of the whole-degree azimuth it shows', () => {
  assert.equal(sunReadout({ altitudeDeg: 40.17, azimuthDeg: 207.4 }), 'Sun 40° above the horizon, from the SSW (207°)');
  assert.equal(sunReadout({ altitudeDeg: 12.6, azimuthDeg: 359.6 }), 'Sun 13° above the horizon, from the N (0°)');
  assert.equal(sunReadout({ altitudeDeg: 30, azimuthDeg: 11.25 }), 'Sun 30° above the horizon, from the N (11°)');
});
