// Scenario pipeline: one app state -> geometry, metrics, day statistics, and the moment's shadow. Pure.
import { normalizeState } from './state.js';
import { getCity } from './cities.js';
import { DAYS, MIN_ALTITUDE_DEG, sunWindow, clampTime, localToDate, sunPosition, daySamples, formatClock } from './sun.js';
import { HOUSE, lotDims, maxFootprint, toWorld, housePlacement, STREET_ROTATION } from './site.js';
import { ruleFromState } from './rules.js';
import { buildMassing } from './massing.js';
import { groundShadow, offsiteShadow, area } from './shadow.js';
import { roofGrid, houseMinutes, isHouseShaded } from './house.js';
import { computeMetrics, buildHeadline } from './metrics.js';

const STREET_BAND_FT = 30;

// Local rect -> world corners, counterclockwise.
function worldCorners(r, side) {
  return [[r.xmin, r.ymin], [r.xmax, r.ymin], [r.xmax, r.ymax], [r.xmin, r.ymax]].map(p => toWorld(p, side));
}

const sameRect = (a, b) => a.xmin === b.xmin && a.xmax === b.xmax && a.ymin === b.ymin && a.ymax === b.ymax;

function floorBox(f, side) {
  return { corners: worldCorners(f.rect, side), z0: f.z0, z1: f.z1 };
}

// Merge consecutive floors with identical rects into one box spanning their z-range.
function mergeFloors(floors, side) {
  const boxes = [];
  let prev = null;
  for (const f of floors) {
    if (prev && sameRect(prev.rect, f.rect)) boxes[boxes.length - 1].z1 = f.z1;
    else boxes.push(floorBox(f, side));
    prev = f;
  }
  return boxes;
}

export function buildGeometry(input) {
  const state = normalizeState(input);
  const side = state.streetSide;
  const rule = ruleFromState(state);
  const common = {
    lotArea: state.lotArea, lotShape: state.lotShape, yard: state.yard, footprint: state.footprint,
    height: state.height, floorHeight: state.floorHeight, minPlate: state.minPlate, stepping: state.stepping,
  };
  const massing = buildMassing({ ...common, rule });
  const baselineMassing = buildMassing({ ...common, rule: null });

  const { width, depth } = lotDims(state.lotArea, state.lotShape);
  const lotRect = { xmin: -width / 2, xmax: width / 2, ymin: -depth / 2, ymax: depth / 2 };
  const y = state.yard;
  const yardRect = { xmin: lotRect.xmin + y, xmax: lotRect.xmax - y, ymin: lotRect.ymin + y, ymax: lotRect.ymax - y };
  const bandRect = { xmin: lotRect.xmin, xmax: lotRect.xmax, ymin: lotRect.ymin - STREET_BAND_FT, ymax: lotRect.ymin };
  const houseCorners = worldCorners(housePlacement(depth, state.houseDistance), side);

  const site = {
    lot: { width, depth, area: state.lotArea },
    rotationDeg: STREET_ROTATION[side],
    lotCorners: worldCorners(lotRect, side),
    yardCorners: worldCorners(yardRect, side),
    streetBand: worldCorners(bandRect, side),
    house: { corners: houseCorners, height: HOUSE.height },
    maxFootprint: maxFootprint(state.lotArea, state.lotShape, state.yard),
  };

  return {
    site, massing, baselineMassing,
    floorBoxes: massing.floors.map(f => floorBox(f, side)),
    baselineFloorBoxes: baselineMassing.floors.map(f => floorBox(f, side)),
    boxes: mergeFloors(massing.floors, side),
    baselineBoxes: mergeFloors(baselineMassing.floors, side),
    droppedBoxes: massing.droppedFloors.filter(f => f.area > 0).map(f => floorBox(f, side)),
    roofPoints: roofGrid(houseCorners),
  };
}

// Day statistics for one set of boxes: the average off-site shadow over the 15-minute samples and
// the minutes the house is in shadow. The scenario and the baseline each get one call.
export function boxesDayStats(boxes, lotCorners, roofPoints, samples15, samples1) {
  let sum = 0, n = 0;
  for (const s of samples15) {
    if (s.altitudeDeg < MIN_ALTITUDE_DEG) continue;
    sum += area(offsiteShadow(groundShadow(boxes, s), lotCorners));
    n++;
  }
  return { dayAverage: n ? sum / n : 0, houseMinutes: houseMinutes(boxes, samples1, roofPoints, HOUSE.height) };
}

const joinStats = (a, b) => ({
  dayAverage: a.dayAverage, baselineDayAverage: b.dayAverage,
  houseMinutes: a.houseMinutes, baselineHouseMinutes: b.houseMinutes,
});

export function dayStats(geometry, samples15, samples1) {
  const { boxes, baselineBoxes, roofPoints, site } = geometry;
  return joinStats(
    boxesDayStats(boxes, site.lotCorners, roofPoints, samples15, samples1),
    boxesDayStats(baselineBoxes, site.lotCorners, roofPoints, samples15, samples1),
  );
}

export function momentShadow(geometry, sun) {
  const lot = geometry.site.lotCorners;
  const now = groundShadow(geometry.boxes, sun) ?? [];
  const baselineNow = groundShadow(geometry.baselineBoxes, sun) ?? [];
  return {
    now, baselineNow,
    offsiteNow: area(offsiteShadow(now, lot)),
    baselineOffsiteNow: area(offsiteShadow(baselineNow, lot)),
    houseShadedNow: isHouseShaded(geometry.boxes, sun, geometry.roofPoints, HOUSE.height),
  };
}

export function dayKey(state) {
  const { time, ...rest } = normalizeState(state);
  return JSON.stringify(rest);
}

// The inputs buildGeometry reads. Land price, efficiency, home size, city, day and time are not among them.
export function geometryKey(input) {
  const s = normalizeState(input);
  return JSON.stringify([s.lotArea, s.lotShape, s.yard, s.footprint, s.height, s.floorHeight, s.minPlate,
    s.stepping, s.streetSide, s.houseDistance, ruleFromState(s)]);
}

// The day result around given geometry and day statistics: window, metrics and headline.
function assembleDay(state, city, geometry, stats) {
  const sw = sunWindow(city, state.day);
  const window = { ...sw, startLabel: formatClock(sw.startMinutes), endLabel: formatClock(sw.endMinutes) };
  const metrics = computeMetrics({
    massing: geometry.massing, baselineMassing: geometry.baselineMassing,
    lotArea: state.lotArea, landPrice: state.landPrice, efficiency: state.efficiency, avgHome: state.avgHome,
  });
  const headline = buildHeadline({
    metrics, massing: geometry.massing, rule: ruleFromState(state),
    dayAverage: stats.dayAverage, baselineDayAverage: stats.baselineDayAverage,
    houseMinutes: stats.houseMinutes, baselineHouseMinutes: stats.baselineHouseMinutes,
    dayLabel: DAYS[state.day].label,
  });
  return { state, city, geometry, window, metrics, dayStats: stats, headline };
}

export function computeDay(input) {
  const state = normalizeState(input);
  const city = getCity(state.city);
  const geometry = buildGeometry(state);
  return assembleDay(state, city, geometry, dayStats(geometry, daySamples(city, state.day, 15), daySamples(city, state.day, 1)));
}

export function computeMoment(input, day) {
  const state = normalizeState(input);
  const timeMinutes = clampTime(state.time, day.window);
  const date = localToDate(day.city, state.day, timeMinutes);
  const pos = sunPosition(day.city, date);
  const m = momentShadow(day.geometry, pos);
  return {
    ...day,
    // The state carries the clamped time, so Play, the slider and the link match the picture.
    state: { ...state, time: timeMinutes },
    sun: { date, timeMinutes, timeLabel: formatClock(timeMinutes), altitudeDeg: pos.altitudeDeg, azimuthDeg: pos.azimuthDeg },
    shadow: {
      now: m.now, baselineNow: m.baselineNow, offsiteNow: m.offsiteNow, baselineOffsiteNow: m.baselineOffsiteNow,
      dayAverage: day.dayStats.dayAverage, baselineDayAverage: day.dayStats.baselineDayAverage,
    },
    house: { minutes: day.dayStats.houseMinutes, baselineMinutes: day.dayStats.baselineHouseMinutes, shadedNow: m.houseShadedNow },
  };
}

export const computeScenario = (state) => computeMoment(state, computeDay(state));

// Small least-recently-used maps.
function recall(map, key) {
  if (!map.has(key)) return undefined;
  const value = map.get(key);
  map.delete(key); map.set(key, value);
  return value;
}
function remember(map, key, value, max) {
  map.set(key, value);
  if (map.size > max) map.delete(map.keys().next().value);
  return value;
}

// The simulator's cached pipeline. compute(state) returns { result, pending }; with pending false,
// result equals computeScenario(state). It only skips work:
// - geometry is reused while the inputs buildGeometry reads are unchanged;
// - day statistics are cached per set of boxes (with the lot, the house, the city and the day), so
//   time, land price, efficiency and home size never recompute them, and the baseline's half
//   survives any change to the rule or how it steps back;
// - with { deferStats: true }, missing statistics are not computed: the result carries the last
//   finished statistics and pending is true. Call compute(state) again to finish.
export function createScenarioCache({ maxGeometries = 8, maxStats = 32 } = {}) {
  const geometries = new Map(), stats = new Map();
  let lastStats = null;
  return {
    compute(input, { deferStats = false } = {}) {
      const state = normalizeState(input);
      const city = getCity(state.city);
      const gk = geometryKey(state);
      const geometry = recall(geometries, gk) ?? remember(geometries, gk, buildGeometry(state), maxGeometries);
      const { site, roofPoints } = geometry;
      const sets = [geometry.boxes, geometry.baselineBoxes];
      const keys = sets.map(boxes => JSON.stringify([state.city, state.day, site.lotCorners, site.house.corners, boxes]));
      const halves = keys.map(k => recall(stats, k));
      const pending = deferStats && lastStats !== null && halves.some(h => !h);
      if (!pending) {
        for (let i = 0; i < 2; i++) {
          halves[i] ??= recall(stats, keys[i]) ?? remember(stats, keys[i], boxesDayStats(sets[i], site.lotCorners,
            roofPoints, daySamples(city, state.day, 15), daySamples(city, state.day, 1)), maxStats);
        }
        lastStats = joinStats(halves[0], halves[1]);
      }
      return { result: computeMoment(state, assembleDay(state, city, geometry, lastStats)), pending };
    },
  };
}
