// Is the neighbor's roof in the tall building's shadow? (pure; no DOM)
import { boxShadowHull, pointInConvex } from './shadow.js';
import { MIN_ALTITUDE_DEG } from './sun.js';

export const SHADED_THRESHOLD = 13;

// n x n cell centers of a quad roof (c0..c3 in order); i along c0->c1 (outer), j along c0->c3 (inner).
export function roofGrid(corners, n = 5) {
  const [c0, c1, , c3] = corners;
  const pts = [];
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      const u = (i + 0.5) / n, v = (j + 0.5) / n;
      pts.push([c0[0] + u * (c1[0] - c0[0]) + v * (c3[0] - c0[0]),
                c0[1] + u * (c1[1] - c0[1]) + v * (c3[1] - c0[1])]);
    }
  }
  return pts;
}

export function shadedCount(boxes, sun, points, roofZ) {
  if (sun.altitudeDeg < MIN_ALTITUDE_DEG) return 0;
  const hulls = [];
  for (const b of boxes) {
    const h = boxShadowHull(b, sun, roofZ);
    if (h && h.length >= 3) hulls.push(h);
  }
  if (!hulls.length) return 0;
  let count = 0;
  for (const p of points) if (hulls.some(h => pointInConvex(p, h))) count++;
  return count;
}

export const isHouseShaded = (boxes, sun, points, roofZ) =>
  shadedCount(boxes, sun, points, roofZ) >= SHADED_THRESHOLD;

export function houseMinutes(boxes, samples, points, roofZ) {
  let n = 0;
  for (const s of samples) {
    if (s.altitudeDeg < MIN_ALTITUDE_DEG) continue;
    if (isHouseShaded(boxes, s, points, roofZ)) n++;
  }
  return n;
}
