// Compass words for the 3D view's sun readout. Pure: no DOM and no three.js, so Node tests can load it.

const COMPASS = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];

export const wrap360 = (deg) => ((deg % 360) + 360) % 360;

// The nearest of 16 compass points; each covers 22.5°, starting at ±11.25° around N.
export function compassPoint(azimuthDeg) {
  return COMPASS[Math.round(wrap360(azimuthDeg) / 22.5) % 16];
}

// "Sun 40° above the horizon, from the SSW (207°)". The compass point is that of the whole-degree
// azimuth shown, so the two always agree (359.6° reads "N (0°)").
export function sunReadout(sun) {
  const az = wrap360(Math.round(sun.azimuthDeg));
  return `Sun ${Math.round(sun.altitudeDeg)}° above the horizon, from the ${compassPoint(az)} (${az}°)`;
}
