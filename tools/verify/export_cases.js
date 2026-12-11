// Exports model inputs and outputs to tools/verify/cases.json for the Python cross-check (verify.py).
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { DEFAULT_STATE } from '../../js/model/state.js';
import { CITIES } from '../../js/model/cities.js';
import { DAYS, clampTime, daySamples } from '../../js/model/sun.js';
import { computeDay, computeMoment } from '../../js/model/scenario.js';

const SCENARIOS = {
  A: { ...DEFAULT_STATE },
  B: { ...DEFAULT_STATE, stepping: 'single' },
  C: { ...DEFAULT_STATE, preset: 'waikiki', height: 200, lotArea: 20000, lotShape: 'wide', streetSide: 'W' },
  D: { ...DEFAULT_STATE, preset: 'custom', startsAt: 45, stepsPer: 15, height: 300, lotArea: 40000, lotShape: 'long', streetSide: 'E', stepping: 'every-3' },
};

const cases = [];
const houses = [];
let beforeDedup = 0;

for (const [scenario, base] of Object.entries(SCENARIOS)) {
  for (const city of CITIES) {
    for (const dayKey of Object.keys(DAYS)) {
      const day = computeDay({ ...base, city: city.id, day: dayKey });
      const w = day.window;
      const times = [w.startMinutes, 600, 720, 840, w.endMinutes].map(t => clampTime(t, w));
      beforeDedup += times.length;
      const boxes = day.geometry.boxes;
      const lotCorners = day.geometry.site.lotCorners;
      for (const time of [...new Set(times)]) {
        const m = computeMoment({ ...base, city: city.id, day: dayKey, time }, day);
        cases.push({
          scenario, city: city.id, lat: city.lat, lon: city.lon, day: dayKey,
          iso: m.sun.date.toISOString(),
          js: {
            altitudeDeg: m.sun.altitudeDeg, azimuthDeg: m.sun.azimuthDeg,
            shadowArea: polyArea(m.shadow.now), offsiteArea: m.shadow.offsiteNow,
          },
          boxes, lotCorners,
        });
      }
      houses.push({
        scenario, city: city.id, lat: city.lat, lon: city.lon, day: dayKey,
        houseCorners: day.geometry.site.house.corners, roofZ: 22, boxes,
        windowStartIso: w.start.toISOString(), windowEndIso: w.end.toISOString(),
        sunriseIso: w.sunrise.toISOString(), sunsetIso: w.sunset.toISOString(),
        jsMinutes: day.dayStats.houseMinutes,
        minuteSamples: daySamples(city, dayKey, 1).map(s => ({ iso: s.date.toISOString(), altitudeDeg: s.altitudeDeg, azimuthDeg: s.azimuthDeg })),
      });
    }
  }
}

// Area of a MultiPolygon [[ring, hole...], ...] via the shoelace formula (holes subtract).
function polyArea(mp) {
  const ring = (r) => { let s = 0; for (let i = 0; i < r.length - 1; i++) s += r[i][0] * r[i + 1][1] - r[i + 1][0] * r[i][1]; return s / 2; };
  let total = 0;
  for (const poly of mp ?? []) poly.forEach((r, i) => { total += (i === 0 ? 1 : -1) * Math.abs(ring(r)); });
  return total;
}

const out = fileURLToPath(new URL('./cases.json', import.meta.url));
writeFileSync(out, JSON.stringify({ cases, houses }));
console.log(`sun cases before dedup: ${beforeDedup}, after dedup: ${cases.length}; house records: ${houses.length}`);
console.log(`wrote ${out}`);
