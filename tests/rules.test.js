import test from 'node:test';
import assert from 'node:assert/strict';
import { near } from './helpers.js';
import { PRESETS, topSetback, setbackAt, affectedEdges, presetMatching, ruleFromState } from '../js/model/rules.js';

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
test('ruleFromState', () => {
  assert.equal(ruleFromState({ preset: 'none', startsAt: 40, stepsPer: 10, appliesTo: 'all' }), null);
  assert.deepEqual(ruleFromState({ preset: 'custom', startsAt: 55, stepsPer: 12, appliesTo: 'all' }),
    { type: 'slanted-plane', startsAt: 55, stepsPer: 12, appliesTo: 'all' });
});
