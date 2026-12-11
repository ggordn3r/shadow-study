import test from 'node:test';
import assert from 'node:assert/strict';
import { near, nearPt } from './helpers.js';
import { CITIES, getCity } from '../js/model/cities.js';
import {
  DAYS, MIN_ALTITUDE_DEG, utcOffsetMinutes, localToDate, dateToLocalMinutes,
  sunWindow, clampTime, sunPosition, towardSun, daySamples, formatClock,
} from '../js/model/sun.js';

const hnl = getCity('honolulu'), nyc = getCity('nyc');
test('city table', () => {
  assert.deepEqual(CITIES.map(c => c.id), ['honolulu', 'miami', 'san-francisco', 'nyc', 'seattle']);
  assert.deepEqual(hnl, { id: 'honolulu', name: 'Honolulu', lat: 21.3069, lon: -157.8583, tz: 'Pacific/Honolulu' });
});
test('UTC offsets follow daylight saving', () => {
  assert.equal(utcOffsetMinutes('Pacific/Honolulu', new Date('2026-12-21T22:00:00Z')), -600);
  assert.equal(utcOffsetMinutes('America/New_York', new Date('2026-03-20T16:00:00Z')), -240);
  assert.equal(utcOffsetMinutes('America/New_York', new Date('2026-12-21T17:00:00Z')), -300);
});
test('local clock time to instant', () => {
  assert.equal(localToDate(hnl, 'winter', 840).toISOString(), '2026-12-22T00:00:00.000Z');
  assert.equal(localToDate(nyc, 'equinox', 480).toISOString(), '2026-03-20T12:00:00.000Z');
});
test('Honolulu winter window is 8:15 am to 4:45 pm on the 15-minute grid', () => {
  const w = sunWindow(hnl, 'winter');
  assert.equal(w.startMinutes, 495); assert.equal(w.endMinutes, 1005);
  near((w.start - w.sunrise) / 60000, 60); near((w.sunset - w.end) / 60000, 60);
});
test('NYC windows use the clock residents see', () => {
  const eq = sunWindow(nyc, 'equinox'); assert.equal(eq.startMinutes, 480); assert.equal(eq.endMinutes, 1080);
  const wi = sunWindow(nyc, 'winter'); assert.equal(wi.startMinutes, 510); assert.equal(wi.endMinutes, 930);
});
test('sun at 2 pm on the Honolulu winter solstice', () => {
  const p = sunPosition(hnl, localToDate(hnl, 'winter', 840));
  near(p.altitudeDeg, 40.17, 0.01); near(p.azimuthDeg, 207.42, 0.01);
});
test('toward-sun vector', () => {
  nearPt(towardSun(180), [0, -1]); nearPt(towardSun(90), [1, 0]); nearPt(towardSun(270), [-1, 0]);
});
test('clampTime snaps and clamps', () => {
  const w = sunWindow(hnl, 'winter');
  assert.equal(clampTime(840, w), 840); assert.equal(clampTime(847, w), 840); assert.equal(clampTime(853, w), 855);
  assert.equal(clampTime(1140, w), 1005); assert.equal(clampTime(0, w), 495);
});
test('every window sample is above 2 degrees', () => {
  for (const c of CITIES) for (const d of Object.keys(DAYS)) {
    const w = sunWindow(c, d), s = daySamples(c, d, 15);
    assert.equal(s[0].minutes, w.startMinutes); assert.equal(s.at(-1).minutes, w.endMinutes);
    assert.ok(s.every(x => x.altitudeDeg > MIN_ALTITUDE_DEG), `${c.id} ${d}`);
  }
});
test('one-minute samples cover the exact window', () => {
  const w = sunWindow(hnl, 'winter'), s = daySamples(hnl, 'winter', 1);
  assert.equal(s[0].minutes, Math.ceil(dateToLocalMinutes(hnl, 'winter', w.start)));
  assert.equal(s.at(-1).minutes, Math.floor(dateToLocalMinutes(hnl, 'winter', w.end)));
});
test('clock labels', () => {
  assert.equal(formatClock(840), '2:00 pm'); assert.equal(formatClock(495), '8:15 am');
  assert.equal(formatClock(720), '12:00 pm'); assert.equal(formatClock(1005), '4:45 pm');
});
