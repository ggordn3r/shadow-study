import test from 'node:test';
import assert from 'node:assert/strict';
import { near, strip } from './helpers.js';
import { DEFAULT_STATE } from '../js/model/state.js';
import { getCity } from '../js/model/cities.js';
import { daySamples } from '../js/model/sun.js';
import { STREET_ROTATION } from '../js/model/site.js';
import { computeScenario, computeDay, computeMoment, buildGeometry, dayStats, dayKey, createScenarioCache } from '../js/model/scenario.js';

test('default scenario end to end', () => {
  const r = computeScenario(DEFAULT_STATE);
  assert.equal(r.metrics.gfa, 68568); assert.equal(r.sun.timeMinutes, 840); assert.equal(r.sun.timeLabel, '2:00 pm');
  near(r.sun.altitudeDeg, 40.17, 0.01);
  assert.equal(r.geometry.floorBoxes.length, 12); assert.equal(r.geometry.boxes.length, 9);
  assert.ok(r.shadow.offsiteNow > 0 && r.shadow.offsiteNow < r.shadow.baselineOffsiteNow);
  assert.ok(r.shadow.dayAverage < r.shadow.baselineDayAverage);
  assert.ok(r.house.minutes <= r.house.baselineMinutes);
  assert.match(strip(r.headline.main), /^This setback removes 11% of the floor area \(8 homes\)/);
});
test('turning the street side and the sun together changes nothing', () => {
  const c = getCity('honolulu'), s15 = daySamples(c, 'winter', 15), s1 = daySamples(c, 'winter', 1);
  const ref = dayStats(buildGeometry(DEFAULT_STATE), s15, s1);
  for (const side of ['E', 'N', 'W']) {
    const th = STREET_ROTATION[side];
    const turn = s => s.map(x => ({ ...x, azimuthDeg: (x.azimuthDeg - th + 360) % 360 }));
    const got = dayStats(buildGeometry({ ...DEFAULT_STATE, streetSide: side }), turn(s15), turn(s1));
    near(got.dayAverage, ref.dayAverage, 1e-6); near(got.baselineDayAverage, ref.baselineDayAverage, 1e-6);
    assert.equal(got.houseMinutes, ref.houseMinutes); assert.equal(got.baselineHouseMinutes, ref.baselineHouseMinutes);
  }
});
test('time outside the window clamps to its edge', () => {
  const r = computeScenario({ ...DEFAULT_STATE, time: 1140 });
  assert.equal(r.sun.timeMinutes, 1005); assert.equal(r.sun.timeLabel, '4:45 pm');
});
test('no workable building stays finite', () => {
  const r = computeScenario({ ...DEFAULT_STATE, footprint: 2000, minPlate: 2500 });
  assert.equal(r.metrics.builtFloors, 0); assert.deepEqual(r.geometry.boxes, []);
  assert.equal(r.shadow.offsiteNow, 0); assert.equal(r.house.minutes, 0); assert.equal(r.headline.tradeoff, null);
});
test('Seattle winter 400 ft stays finite', () => {
  const r = computeScenario({ ...DEFAULT_STATE, city: 'seattle', height: 400, time: 0 });
  assert.equal(r.sun.timeMinutes, r.window.startMinutes);
  assert.ok(Number.isFinite(r.shadow.offsiteNow) && r.shadow.offsiteNow > 100000);
});
test('day key ignores the time', () => assert.equal(dayKey({ ...DEFAULT_STATE, time: 600 }), dayKey(DEFAULT_STATE)));
test('fast enough to feel instant', () => {
  const day = computeDay(DEFAULT_STATE);
  let t = performance.now(); for (let i = 0; i < 20; i++) computeMoment({ ...DEFAULT_STATE, time: 495 + 15 * i }, day);
  assert.ok((performance.now() - t) / 20 < 20, 'moment < 20 ms');
  t = performance.now(); computeDay({ ...DEFAULT_STATE, height: 125 }); assert.ok(performance.now() - t < 250, 'day < 250 ms');
});

test('computeMoment returns the moment state, not the cached day state', () => {
  const day = computeDay(DEFAULT_STATE);
  assert.equal(computeMoment({ ...DEFAULT_STATE, time: 900 }, day).state.time, 900);
});

test('the moment state carries the clamped time, so Play and the link match the picture', () => {
  // Final review, finding 3: state.time stayed outside the window while the sun used the clamped time.
  const early = computeScenario({ ...DEFAULT_STATE, city: 'seattle', time: 0 });
  assert.equal(early.state.time, early.window.startMinutes); assert.equal(early.state.time, early.sun.timeMinutes);
  const switched = computeScenario({ ...DEFAULT_STATE, city: 'seattle', day: 'winter', time: 375 });
  assert.equal(switched.state.time, switched.window.startMinutes);
  const late = computeScenario({ ...DEFAULT_STATE, time: 1140 });
  assert.equal(late.state.time, 1005);
  assert.equal(computeScenario({ ...DEFAULT_STATE, time: 907 }).state.time, 900);
});

// Final review, finding 2: the simulator's cached pipeline must give exactly computeScenario's result.
test('the cached pipeline equals computeScenario, deferred or not', () => {
  const engine = createScenarioCache();
  const states = [
    DEFAULT_STATE,
    { ...DEFAULT_STATE, time: 600 },                         // time only
    { ...DEFAULT_STATE, time: 600, landPrice: 450 },         // metrics only
    { ...DEFAULT_STATE, efficiency: 0.7, avgHome: 1000 },
    { ...DEFAULT_STATE, preset: 'custom', stepsPer: 12.5 },  // rule: scenario half only
    { ...DEFAULT_STATE, preset: 'custom', startsAt: 45, stepping: 'single' },
    { ...DEFAULT_STATE, height: 130 },                       // both halves
    { ...DEFAULT_STATE, preset: 'none' },
    { ...DEFAULT_STATE, city: 'seattle', day: 'summer', time: 0 },
    { ...DEFAULT_STATE, lotArea: 5000, lotShape: 'wide', minPlate: 2500 },
    { ...DEFAULT_STATE, footprint: 2000, minPlate: 2500 },  // no building
    DEFAULT_STATE,
  ];
  for (const s of states) {
    const want = computeScenario(s);
    const quick = engine.compute(s, { deferStats: true });
    for (const k of ['state', 'geometry', 'window', 'metrics', 'sun']) assert.deepEqual(quick.result[k], want[k], k);
    assert.deepEqual([quick.result.shadow.now, quick.result.shadow.offsiteNow, quick.result.house.shadedNow],
      [want.shadow.now, want.shadow.offsiteNow, want.house.shadedNow]);
    if (!quick.pending) assert.deepEqual(quick.result, want);
    const full = engine.compute(s);
    assert.equal(full.pending, false);
    assert.deepEqual(full.result, want);
  }
});

test('only geometry and sun inputs invalidate the cached day statistics', () => {
  const engine = createScenarioCache();
  engine.compute(DEFAULT_STATE);
  for (const change of [{ time: 600 }, { landPrice: 600 }, { efficiency: 0.65 }, { avgHome: 1200 }]) {
    assert.equal(engine.compute({ ...DEFAULT_STATE, ...change }, { deferStats: true }).pending, false, JSON.stringify(change));
  }
  // The baseline's statistics are keyed without the rule, so "None" reuses them.
  assert.equal(engine.compute({ ...DEFAULT_STATE, preset: 'none' }, { deferStats: true }).pending, false);
  engine.compute(DEFAULT_STATE);
  for (const change of [{ stepsPer: 12 }, { height: 130 }, { day: 'summer' }, { houseDistance: 30 }]) {
    const r = engine.compute({ ...DEFAULT_STATE, ...change }, { deferStats: true });
    assert.equal(r.pending, true, JSON.stringify(change));
    // While pending, the day statistics are the last finished ones (the defaults here).
    assert.deepEqual(r.result.dayStats, computeDay(DEFAULT_STATE).dayStats);
  }
  // Geometry is reused while its inputs are unchanged, so the view can skip rebuilding.
  const a = engine.compute({ ...DEFAULT_STATE, landPrice: 300 }), b = engine.compute({ ...DEFAULT_STATE, time: 900 });
  assert.equal(a.result.geometry, b.result.geometry);
});

test('the headline says whether it uses the day statistics', () => {
  assert.equal(computeScenario(DEFAULT_STATE).headline.usesDayStats, true);
  assert.equal(computeScenario({ ...DEFAULT_STATE, preset: 'none' }).headline.usesDayStats, false);
  assert.equal(computeScenario({ ...DEFAULT_STATE, height: 40 }).headline.usesDayStats, false);
});
