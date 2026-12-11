import * as SunCalc from '../../vendor/suncalc/suncalc.js';

export const YEAR = 2026;
export const DAYS = {
  winter: { label: 'Winter solstice', month: 12, day: 21 },
  equinox: { label: 'Spring equinox', month: 3, day: 20 },
  summer: { label: 'Summer solstice', month: 6, day: 21 },
};
export const MIN_ALTITUDE_DEG = 2;

const formatters = new Map();

// Minutes east of UTC for a time zone at a given instant (daylight saving aware).
export function utcOffsetMinutes(timeZone, date) {
  let fmt = formatters.get(timeZone);
  if (!fmt) {
    fmt = new Intl.DateTimeFormat('en-US', { timeZone, timeZoneName: 'longOffset' });
    formatters.set(timeZone, fmt);
  }
  const name = fmt.formatToParts(date).find(p => p.type === 'timeZoneName').value;
  const m = /^GMT(?:([+−-])(\d{1,2})(?::(\d{2}))?)?$/.exec(name);
  if (!m) throw new Error(`Unrecognized time zone offset: ${name}`);
  if (!m[1]) return 0;
  const mins = Number(m[2]) * 60 + Number(m[3] || 0);
  return m[1] === '+' ? mins : -mins;
}

// The instant when the city's clock reads `minutes` on the given study day.
export function localToDate(city, dayKey, minutes) {
  const { month, day } = DAYS[dayKey];
  const noonUtc = Date.UTC(YEAR, month - 1, day, 12);
  const noonLocal = noonUtc - utcOffsetMinutes(city.tz, new Date(noonUtc)) * 60000;
  const offset = utcOffsetMinutes(city.tz, new Date(noonLocal));
  return new Date(Date.UTC(YEAR, month - 1, day, 0, minutes) - offset * 60000);
}

export function dateToLocalMinutes(city, dayKey, date) {
  return (date.getTime() - localToDate(city, dayKey, 0).getTime()) / 60000;
}

// Shadow-study window: one hour after sunrise to one hour before sunset.
export function sunWindow(city, dayKey) {
  const noon = localToDate(city, dayKey, 720);
  const offset = utcOffsetMinutes(city.tz, noon);
  const t = SunCalc.getTimes(noon, city.lat, city.lon, 0, offset);
  const sunrise = t.sunrise, sunset = t.sunset;
  const start = new Date(sunrise.getTime() + 3600000);
  const end = new Date(sunset.getTime() - 3600000);
  return {
    sunrise, sunset, start, end,
    startMinutes: Math.ceil(dateToLocalMinutes(city, dayKey, start) / 15) * 15,
    endMinutes: Math.floor(dateToLocalMinutes(city, dayKey, end) / 15) * 15,
  };
}

// Round to the nearest 15 minutes (ties up), then clamp into the window.
export function clampTime(minutes, window) {
  const snapped = Math.floor(minutes / 15 + 0.5) * 15;
  return Math.min(window.endMinutes, Math.max(window.startMinutes, snapped));
}

export function sunPosition(city, date) {
  const p = SunCalc.getPosition(date, city.lat, city.lon);
  return { altitudeDeg: p.altitude, azimuthDeg: p.azimuth };
}

// Horizontal unit vector (east, north) pointing toward the sun.
export function towardSun(azimuthDeg) {
  const a = azimuthDeg * Math.PI / 180;
  return [Math.sin(a), Math.cos(a)];
}

const sampleCache = new Map();

// Samples at every multiple of stepMinutes inside the window. Cached; do not mutate.
export function daySamples(city, dayKey, stepMinutes) {
  const key = `${city.id}|${dayKey}|${stepMinutes}`;
  const hit = sampleCache.get(key);
  if (hit) return hit;
  const w = sunWindow(city, dayKey);
  const first = Math.ceil(dateToLocalMinutes(city, dayKey, w.start) / stepMinutes) * stepMinutes;
  const last = Math.floor(dateToLocalMinutes(city, dayKey, w.end) / stepMinutes) * stepMinutes;
  const out = [];
  for (let minutes = first; minutes <= last; minutes += stepMinutes) {
    const date = localToDate(city, dayKey, minutes);
    out.push(Object.freeze({ minutes, date, ...sunPosition(city, date) }));
  }
  Object.freeze(out);
  sampleCache.set(key, out);
  return out;
}

export function formatClock(minutes) {
  const total = Math.round(minutes);
  const h24 = Math.floor(total / 60) % 24;
  const mm = String(total % 60).padStart(2, '0');
  const h = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h}:${mm} ${h24 < 12 ? 'am' : 'pm'}`;
}
