import test from 'node:test';
import assert from 'node:assert/strict';
import { near, strip } from './helpers.js';
import { buildMassing } from '../js/model/massing.js';
import { PRESETS } from '../js/model/rules.js';
import { computeMetrics, pctChange, fmt, buildHeadline } from '../js/model/metrics.js';

const hnl = PRESETS['honolulu-apartment'].rule;
const inp = { lotArea: 10000, lotShape: 'square', yard: 10, footprint: 6400, height: 120, floorHeight: 10, minPlate: 1500, stepping: 'every-floor' };
const massing = buildMassing({ ...inp, rule: hnl }), baselineMassing = buildMassing({ ...inp, rule: null });
const metrics = computeMetrics({ massing, baselineMassing, lotArea: 10000, landPrice: 200, efficiency: 0.8, avgHome: 800 });
const H = o => buildHeadline({ metrics, massing, rule: hnl, dayAverage: 7700, baselineDayAverage: 10000,
  houseMinutes: 130, baselineHouseMinutes: 195, dayLabel: 'Winter solstice', ...o });

test('default metrics', () => {
  assert.equal(metrics.gfa, 68568); assert.equal(metrics.baselineGfa, 76800);
  assert.equal(metrics.homes, 68); assert.equal(metrics.baselineHomes, 76);
  near(metrics.far, 6.8568); near(metrics.net, 68568 * 0.8); near(metrics.landPerHome, 2e6 / 68); assert.equal(metrics.stepBacks, 8);
});
test('formatting and rounding', () => {
  assert.equal(fmt.sqft(68568), '68,600 sq ft'); assert.equal(fmt.money(2e6 / 68), '$29,400');
  assert.equal(fmt.far(6.8568), '6.9'); assert.equal(fmt.pct(pctChange(68568, 76800)), '−11%');
  assert.equal(fmt.pct(-0.2), '0%'); assert.equal(fmt.pct(3.4), '+3%'); assert.equal(fmt.pct(null), '—');
  assert.equal(fmt.minutes(95), '1 h 35 min'); assert.equal(fmt.minutes(60), '1 h');
  assert.equal(fmt.minutes(45), '45 min'); assert.equal(fmt.money(null), '—'); assert.equal(fmt.count(-8), '−8');
});
test('default headline and trade-off', () => {
  const h = H();
  assert.equal(strip(h.main), 'This setback removes 11% of the floor area (8 homes). In exchange, off-site shadow shrinks by 23%, and the house behind it spends 1 h 5 min less in shadow (2 h 10 min instead of 3 h 15 min) on the winter solstice.');
  assert.equal(strip(h.tradeoff), 'About 3.6 sq ft of housing per sq ft of shadow avoided.');
});
test('house clause variants', () => {
  assert.doesNotMatch(strip(H({ houseMinutes: 0, baselineHouseMinutes: 0 }).main), /house/);
  assert.match(strip(H({ houseMinutes: 90, baselineHouseMinutes: 90 }).main), /still spends 1 h 30 min in shadow/);
});
test('no off-site shadow either way', () => {
  const h = H({ dayAverage: 0, baselineDayAverage: 0 });
  assert.match(strip(h.main), /it casts no off-site shadow either way/); assert.equal(h.tradeoff, null);
});
test('headline when nothing changes', () => {
  assert.equal(strip(H({ rule: null }).main), 'No height setback applies, so this building is the baseline.');
  const short = buildMassing({ ...inp, height: 40, rule: hnl });
  assert.match(strip(H({ massing: short }).main), /no taller than the 40 ft/);
  const gap = buildMassing({ ...inp, footprint: 3600, rule: hnl }), gapBase = buildMassing({ ...inp, footprint: 3600, rule: null });
  const gm = computeMetrics({ massing: gap, baselineMassing: gapBase, lotArea: 10000, landPrice: 200, efficiency: 0.8, avgHome: 800 });
  const h = H({ metrics: gm, massing: gap });
  assert.match(strip(h.main), /already far enough from the yard lines/); assert.equal(h.tradeoff, null);
  assert.equal(fmt.pct(pctChange(gm.gfa, gm.baselineGfa)), '0%');
});
test('no-building headline', () => {
  const none = buildMassing({ ...inp, footprint: 2000, minPlate: 2500, rule: hnl });
  const nb = buildMassing({ ...inp, footprint: 2000, minPlate: 2500, rule: null });
  const m = computeMetrics({ massing: none, baselineMassing: nb, lotArea: 10000, landPrice: 200, efficiency: 0.8, avgHome: 800 });
  assert.equal(m.homes, 0); assert.equal(m.landPerHome, null); assert.equal(m.far, 0);
  assert.equal(pctChange(m.gfa, m.baselineGfa), null);
  assert.match(strip(H({ metrics: m, massing: none }).main), /^No workable building fits/);
});
