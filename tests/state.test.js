import test from 'node:test';
import assert from 'node:assert/strict';
import { near } from './helpers.js';
import { maxFootprint } from '../js/model/site.js';
import { DEFAULT_STATE, normalizeState, applyChange, ASSUMPTIONS } from '../js/model/state.js';
import { stateToQuery, queryToState } from '../js/ui/urlstate.js';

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
test('every 5 and every 10 floors survive a share link', () => {
  for (const stepping of ['every-5', 'every-10']) {
    const s = { ...DEFAULT_STATE, stepping };
    assert.equal(stateToQuery(s), `step=${stepping}`);
    assert.deepEqual(queryToState('?' + stateToQuery(s)), s);
  }
});
test('the default state writes an empty query', () => assert.equal(stateToQuery(DEFAULT_STATE), ''));
test('assumption list matches the defaults', () => {
  const show = Object.fromEntries(ASSUMPTIONS.map(a => [a.key, a.display(DEFAULT_STATE[a.key])]));
  assert.equal(show.yard, '10 ft'); assert.equal(show.minPlate, '1,500 sq ft'); assert.equal(show.efficiency, '80%');
  assert.equal(ASSUMPTIONS.find(a => a.key === 'houseDistance').anchor, 'assumption-house-distance');
});
