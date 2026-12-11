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

export function dayStats(geometry, samples15, samples1) {
  const { boxes, baselineBoxes, roofPoints, site, } = geometry;
  const lot = site.lotCorners;
  let sum = 0, baseSum = 0, n = 0;
  for (const s of samples15) {
    if (s.altitudeDeg < MIN_ALTITUDE_DEG) continue;
    sum += area(offsiteShadow(groundShadow(boxes, s), lot));
    baseSum += area(offsiteShadow(groundShadow(baselineBoxes, s), lot));
    n++;
  }
  return {
    dayAverage: n ? sum / n : 0,
    baselineDayAverage: n ? baseSum / n : 0,
    houseMinutes: houseMinutes(boxes, samples1, roofPoints, HOUSE.height),
    baselineHouseMinutes: houseMinutes(baselineBoxes, samples1, roofPoints, HOUSE.height),
  };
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

export function computeDay(input) {
  const state = normalizeState(input);
  const city = getCity(state.city);
  const geometry = buildGeometry(state);
  const sw = sunWindow(city, state.day);
  const window = { ...sw, startLabel: formatClock(sw.startMinutes), endLabel: formatClock(sw.endMinutes) };
  const metrics = computeMetrics({
    massing: geometry.massing, baselineMassing: geometry.baselineMassing,
    lotArea: state.lotArea, landPrice: state.landPrice, efficiency: state.efficiency, avgHome: state.avgHome,
  });
  const stats = dayStats(geometry, daySamples(city, state.day, 15), daySamples(city, state.day, 1));
  const headline = buildHeadline({
    metrics, massing: geometry.massing, rule: ruleFromState(state),
    dayAverage: stats.dayAverage, baselineDayAverage: stats.baselineDayAverage,
    houseMinutes: stats.houseMinutes, baselineHouseMinutes: stats.baselineHouseMinutes,
    dayLabel: DAYS[state.day].label,
  });
  return { state, city, geometry, window, metrics, dayStats: stats, headline };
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
