import test from 'node:test';
import assert from 'node:assert/strict';
import { near, strip } from './helpers.js';
import { buildMassing } from '../js/model/massing.js';
import { PRESETS } from '../js/model/rules.js';
import { computeMetrics, pctChange, fmt, buildHeadline } from '../js/model/metrics.js';
import { maxFootprint } from '../js/model/site.js';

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
  const short = buildMassing({ ...inp, height: 40, rule: hnl }), shortBase = buildMassing({ ...inp, height: 40, rule: null });
  const sm = computeMetrics({ massing: short, baselineMassing: shortBase, lotArea: 10000, landPrice: 200, efficiency: 0.8, avgHome: 800 });
  assert.match(strip(H({ metrics: sm, massing: short }).main), /no taller than the 40 ft/);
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

// Final review, finding 1: the viability cut can shorten the building to H0 or below, so the
// plane for the built height is zero even though the setback removed most of the floor area.
const wide5000 = { ...inp, lotArea: 5000, lotShape: 'wide', footprint: maxFootprint(5000, 'wide', 10) };
const metricsOf = (a, b) => computeMetrics({ massing: a, baselineMassing: b, lotArea: 5000, landPrice: 200, efficiency: 0.8, avgHome: 800 });
test('headline when the viability cut leaves a building no taller than H0', () => {
  const cut = buildMassing({ ...wide5000, minPlate: 2500, rule: hnl }), full = buildMassing({ ...wide5000, minPlate: 2500, rule: null });
  assert.equal(cut.builtFloors, 4); assert.equal(cut.topSetback, 0); assert.equal(full.builtFloors, 12);
  const h = H({ metrics: metricsOf(cut, full), massing: cut });
  assert.match(strip(h.main), /^This setback removes 67% of the floor area \(20 homes\)\. In exchange, /);
  const one = buildMassing({ ...inp, lotArea: 5000, footprint: maxFootprint(5000, 'square', 10), rule: { ...hnl, startsAt: 10, stepsPer: 1 } });
  const oneBase = buildMassing({ ...inp, lotArea: 5000, footprint: maxFootprint(5000, 'square', 10), rule: null });
  assert.equal(one.builtFloors, 1);
  assert.match(strip(H({ metrics: metricsOf(one, oneBase), massing: one, rule: { ...hnl, startsAt: 10, stepsPer: 1 } }).main), /^This setback removes 92% of the floor area/);
});
test('"no change" headlines tolerate float noise in the floor area', () => {
  const noisy = { ...metrics, gfa: 76800 - 1e-11, baselineGfa: 76800, homes: 76 };
  const tall = { ...massing, topSetback: 3 }, short = { ...massing, topSetback: 0 };
  const a = H({ metrics: noisy, massing: tall });
  assert.match(strip(a.main), /already far enough from the yard lines/); assert.equal(a.tradeoff, null);
  assert.match(strip(H({ metrics: noisy, massing: short }).main), /no taller than the 40 ft/);
});

// Finding 9: a loss that rounds to 0% is "less than 1%".
test('a loss under half a percent reads "less than 1%"', () => {
  const rule = { ...hnl, startsAt: 115, stepsPer: 20 };
  const tiny = buildMassing({ ...inp, rule });
  const m = computeMetrics({ massing: tiny, baselineMassing, lotArea: 10000, landPrice: 200, efficiency: 0.8, avgHome: 800 });
  assert.equal(m.gfa, 76800 - 238);
  assert.match(strip(H({ metrics: m, massing: tiny, rule }).main), /^This setback removes less than 1% of the floor area \(less than one home\)\. In exchange, /);
});

// Finding 10: the baseline has floors, but no floor survives the setback.
test('headline when the setback leaves no workable floor but the baseline has some', () => {
  const rule = { ...hnl, startsAt: 10, stepsPer: 1 };
  const args = { ...wide5000, minPlate: 2500, floorHeight: 15 };
  const none = buildMassing({ ...args, rule }), base = buildMassing({ ...args, rule: null });
  assert.equal(none.builtFloors, 0); assert.equal(base.builtFloors, 8);
  const m = metricsOf(none, base);
  assert.equal(m.baselineBuiltFloors, 8);
  const h = H({ metrics: m, massing: none, rule });
  assert.equal(strip(h.main), 'With this setback, no floor is large enough to build; without it, the building would have 8 floors.');
  assert.equal(h.tradeoff, null);
  const one = buildMassing({ ...args, height: 15, rule }), oneBase = buildMassing({ ...args, height: 15, rule: null });
  assert.match(strip(H({ metrics: metricsOf(one, oneBase), massing: one, rule }).main), /would have 1 floor\.$/);
});
