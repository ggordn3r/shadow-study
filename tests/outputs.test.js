import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_STATE } from '../js/model/state.js';
import { computeScenario } from '../js/model/scenario.js';
import { fmt } from '../js/model/metrics.js';
import { tileData } from '../js/ui/outputs.js';

const byId = (tiles) => Object.fromEntries(tiles.map(t => [t.id, t]));

test('default tiles', () => {
  const t = byId(tileData(computeScenario(DEFAULT_STATE)));
  assert.deepEqual(Object.keys(t), ['gfa', 'homes', 'floors', 'far', 'land', 'shadow-now', 'shadow-day', 'house', 'step-backs']);
  assert.equal(t.gfa.value, '68,600 sq ft'); assert.equal(t.gfa.delta, '−11%');
  assert.equal(t.homes.value, '68'); assert.equal(t.homes.delta, '−8 (−11%)');
  assert.equal(t.floors.value, '12 / 12'); assert.equal(t.floors.delta, 'all built');
  assert.equal(t['step-backs'].value, '8');
  assert.ok(Object.values(t).every(x => x.updating === false));
});

test('every tile shows "—" when no building fits', () => {
  const tiles = tileData(computeScenario({ ...DEFAULT_STATE, footprint: 2000, minPlate: 2500 }));
  assert.equal(tiles.length, 9);
  for (const t of tiles) { assert.equal(t.value, '—', t.id); assert.equal(t.delta, '', t.id); assert.equal(t.updating, false, t.id); }
});

// A hand-made result: only the fields tileData reads.
const big = {
  metrics: {
    gfa: 1234567, baselineGfa: 1400000, homes: 1097, baselineHomes: 2345, far: 30.9, baselineFar: 35,
    landPerHome: 7292.6, baselineLandPerHome: 3411.5, builtFloors: 38, requestedFloors: 40, stepBacks: 37,
  },
  shadow: { offsiteNow: 123456, baselineOffsiteNow: 150000, dayAverage: 98765, baselineDayAverage: 120000 },
  house: { minutes: 95, baselineMinutes: 1300 },
};

test('large counts use thousands separators', () => {
  const t = byId(tileData(big));
  assert.equal(t.homes.value, '1,097'); assert.equal(t.homes.delta, '−1,248 (−53%)');
  assert.equal(t.house.delta, '−1,205 min');
  assert.equal(t.floors.delta, '−2 too small to build');
  assert.equal(fmt.count(1248), '+1,248'); assert.equal(fmt.count(-0.2), '0'); assert.equal(fmt.int(12345), '12,345');
});

test('while the day statistics are pending, only their tiles are marked as updating', () => {
  const t = tileData(big, { pending: true });
  assert.deepEqual(t.filter(x => x.updating).map(x => x.id), ['shadow-day', 'house']);
});
